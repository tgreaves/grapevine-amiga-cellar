import { describe, expect, test } from 'vitest';
import { issue20, issue21, sha256 } from './helpers.js';
import { expandRle, decodeGpk, clipPixel, GrapevineFormatError, type Issue } from '../src/core/index.js';

describe('ClipStore (SPEC 8.1)', () => {
  test('clip counts and unpacked sizes', () => {
    expect([issue21().clipStore.clips.length, issue21().clipStore.unpackedLength]).toEqual([77, 112_690]);
    expect([issue20().clipStore.clips.length, issue20().clipStore.unpackedLength]).toEqual([45, 59_256]);
  });

  test('every clip in both issues decodes; record lengths match the directory', () => {
    for (const iss of [issue20(), issue21()]) {
      for (const c of iss.clipStore.clips) {
        expect(c.record.length).toBe(c.length);
        const img = iss.clip(c.name)!;
        expect(img.bits.length).toBe(img.bytesPerRow * img.height);
        expect(img.f).toBe(10 + img.bytesPerRow * img.height);
        expect(img.width).toBe(img.bytesPerRow * 8);
        // Not blank.
        expect(img.bits.some((b) => b !== 0)).toBe(true);
      }
    }
  });

  test('about half the records expand past the image size; the surplus is discarded (SPEC 8.3)', () => {
    const all = [...issue20().clipStore.clips.map((c) => issue20().clip(c.name)!), ...issue21().clipStore.clips.map((c) => issue21().clip(c.name)!)];
    // The surplus is the tail of the final run: no record has unread input.
    expect(all.filter((c) => c.leftover > 0).length).toBe(0);
    expect(all.filter((c) => c.overrun > 0).length).toBe(43 + 25);
  });

  test('decoded clips match the Python prototype byte for byte (tools/gpk.py)', () => {
    const h = (iss: Issue) => sha256(...iss.clipStore.clips.map((c) => iss.clip(c.name)!.bits));
    expect(h(issue21())).toBe('2852fc958ab565a6ee896756ec1d908c6f24d6dfa26edabdf49744398f25e80c');
    expect(h(issue20())).toBe('59ea47181c622dc5ec0b050eba95189a7c56df40fdd157b10d09b89c9ac5888b');
  });

  test('issue 21 test vectors (SPEC 8.4)', () => {
    const want: [string, number, number][] = [
      ['FIST3.GPK', 72, 48],
      ['FIST2.GPK', 144, 98],
      ['1200.GPK', 152, 39],
      ['PISS.GPK', 208, 79],
      ['HUMP.GPK', 320, 168],
    ];
    for (const [name, w, h] of want) {
      const img = issue21().clip(name)!;
      expect([name, img.width, img.height]).toEqual([name, w, h]);
    }
    expect(issue21().clip('fist3.gpk')).toBe(issue21().clip('FIST3.GPK'));
    expect(issue21().clip('NOPE.GPK')).toBeUndefined();
  });

  test('run-encoded headers expand before parsing (CURRY.GPK, SHREIK.GPK)', () => {
    let seen = 0;
    for (const iss of [issue20(), issue21()]) {
      for (const name of ['CURRY.GPK', 'SHREIK.GPK']) {
        const e = iss.clipStore.find(name);
        if (!e) continue;
        seen++;
        // The RLE stream begins inside the 6-byte header with a run code.
        const rle = e.record.subarray(12);
        const firstRun = rle.indexOf(0x55);
        expect(firstRun).toBeGreaterThanOrEqual(0);
        expect(firstRun).toBeLessThan(6);
        expect(iss.clip(name)!.height).toBeGreaterThan(0);
      }
    }
    expect(seen).toBeGreaterThanOrEqual(2);
  });
});

describe('RLE (SPEC 8.3)', () => {
  const header = (wb: number, h: number) => [(10 + wb * h) >> 8, (10 + wb * h) & 255, 0, wb - 1, 0, h - 1];
  const gpk = (rle: number[]) => {
    const r = new Uint8Array(12 + rle.length);
    r.set([0x47, 0x50, 0x41, 0x4b, 0, 0, 0, 0, 0x43, 0x4c, 0x49, 0x50]);
    new DataView(r.buffer).setUint32(4, r.length);
    r.set(rle, 12);
    return r;
  };

  test('literal 0x55 is 55 00 55; runs; leftover ignored', () => {
    const img = decodeGpk(gpk([...header(2, 2), 0x55, 0x00, 0x55, 0x55, 0x02, 0xff, 0x99, 0x99]));
    expect([img.width, img.height]).toEqual([16, 2]);
    expect([...img.bits]).toEqual([0x55, 0xff, 0xff, 0xff]);
    expect(img.leftover).toBe(2);
    expect(clipPixel(img, 1, 0)).toBe(true);
    expect(clipPixel(img, 0, 0)).toBe(false);
  });

  test('a run crossing the header boundary continues into the image', () => {
    // Header 00 0E 00 01 00 01 → F = 14, Wb = 2, H = 2; the last header byte
    // and the first image bytes come from one run of 0x01.
    const img = decodeGpk(gpk([0x00, 0x0e, 0x00, 0x01, 0x00, 0x55, 0x02, 0x01, 0x07, 0x08]));
    expect([img.bytesPerRow, img.height]).toEqual([2, 2]);
    expect([...img.bits]).toEqual([0x01, 0x01, 0x07, 0x08]);
  });

  test('truncated input, bad F and oversize headers throw', () => {
    expect(() => decodeGpk(gpk([...header(2, 2), 1, 2]))).toThrow(/input ended/);
    expect(() => decodeGpk(gpk([...header(2, 2), 0x55]))).toThrow(/truncated/);
    expect(() => decodeGpk(gpk([0, 99, 0, 1, 0, 1, 1, 2, 3, 4]))).toThrow(/size field F/);
    expect(() => decodeGpk(gpk([0xff, 0xff, 0x7f, 0xff, 0x7f, 0xff]))).toThrow(GrapevineFormatError);
    expect(() => decodeGpk(new Uint8Array(20))).toThrow(/GPAK/);
  });

  test('output is bounded', () => {
    expect(() => expandRle(new Uint8Array([0, 0xff]), 2, () => 1e9, 1000)).toThrow(/over the limit/);
  });
});
