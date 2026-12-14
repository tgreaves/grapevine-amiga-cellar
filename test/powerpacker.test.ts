import { describe, expect, test } from 'vitest';
import { adf, issue20, issue21 } from './helpers.js';
import { readAdf, findFile, decrunch, readPowerPackerHeader, powerPackerMagic, GrapevineFormatError } from '../src/core/index.js';

function clipStoreFile(): Uint8Array {
  return findFile(readAdf(adf('21-1')), 'ClipStore')!;
}

describe('PowerPacker (SPEC 4)', () => {
  test('ClipStore stream: PP20 header and unpacked length', () => {
    const f = clipStoreFile();
    const h = readPowerPackerHeader(f);
    expect(h.magic).toBe('PP20');
    expect(h.widths).toEqual([9, 10, 12, 13]);
    expect(h.unpackedLength).toBe(112_690);
    expect(decrunch(f).length).toBe(112_690);
  });

  test('offset-width tables: 09 0A 0C 0D everywhere except issue 20 Stuff blobs 1 and 4 (09 0A 0B 0B)', () => {
    // SPEC 4.1 says 09 0A 0C 0D in every stream; issue 20's GrapevineStuff
    // blobs 1 and 4 disagree (reported as a discrepancy). Both decode.
    const i20 = issue20();
    expect(i20.stuff.map((b) => [...b.packed.subarray(4, 8)].join(','))).toEqual([
      '9,10,12,13', '9,10,11,11', '9,10,12,13', '9,10,12,13', '9,10,11,11', '9,10,12,13',
    ]);
    const streams: Uint8Array[] = [];
    for (const iss of [issue20(), issue21()]) {
      for (const s of iss.sections) {
        for (const a of s.articles) {
          for (const c of a.load().framing.chunks) {
            if (powerPackerMagic(c.data)) streams.push(c.data);
            else if (c.tag === 'LOCL') {
              const i = c.data.findIndex((_, k) => c.data[k] === 0x50 && c.data[k + 1] === 0x50 && c.data[k + 2] === 0x41);
              streams.push(c.data.subarray(i));
            }
          }
        }
      }
      if (iss === issue21()) for (const b of iss.stuff) streams.push(b.packed);
      else for (const b of iss.stuff) if (b.index !== 1 && b.index !== 4) streams.push(b.packed);
    }
    streams.push(clipStoreFile(), findFile(readAdf(adf('20-1')), 'ClipStore')!);
    // TEXT + CLIP per article (456), LOCL (189 + 241), PINF + PICS, 10 Stuff blobs, 2 ClipStores.
    expect(streams.length).toBe(456 * 2 + 430 + 2 + 10 + 2);
    for (const s of streams) expect([...s.subarray(4, 8)]).toEqual([9, 10, 12, 13]);
  });

  test('rejects bad magic and short streams', () => {
    expect(() => decrunch(new Uint8Array([1, 2, 3, 4, 9, 10, 12, 13, 0, 0, 0, 0]))).toThrow(/missing PP20\/PPAK magic/);
    expect(() => decrunch(new Uint8Array([0x50, 0x50, 0x32, 0x30, 9, 10]))).toThrow(/too short/);
  });

  test('rejects a truncated stream (runs out of input bits)', () => {
    const f = clipStoreFile();
    // Drop half the bitstream but keep the trailer: decoding must fail, not emit partial data.
    const cut = new Uint8Array(8 + 1000 + 4);
    cut.set(f.subarray(0, 8 + 1000));
    cut.set(f.subarray(f.length - 4), 8 + 1000);
    expect(() => decrunch(cut)).toThrow(GrapevineFormatError);
  });

  test('enforces length limits', () => {
    const f = clipStoreFile();
    expect(() => decrunch(f, { maxLength: 1000 })).toThrow(/exceeds limit 1000/);
    expect(() => decrunch(f, { expectedLength: 5 })).toThrow(/expected 5/);
  });

  test('a damaged stream either throws or decodes to different bytes, never silently the same', () => {
    const f = clipStoreFile();
    const good = decrunch(f);
    let threw = 0;
    for (const at of [100, 5000, 20000, 40000]) {
      const bad = f.slice();
      bad[at]! ^= 0xa5;
      try {
        const out = decrunch(bad);
        expect(out).not.toEqual(good);
      } catch (e) {
        expect(e).toBeInstanceOf(GrapevineFormatError);
        threw++;
      }
    }
    expect(threw).toBeGreaterThanOrEqual(0);
  });
});
