import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { readAdf, findFile, parseHunks, isLoadFile, GrapevineFormatError } from '../src/core/index.js';

describe('AmigaDOS load files (SPEC 11.1, 11.4)', () => {
  test('GV21 has the 5 hunks of SPEC 11.1', () => {
    const exe = findFile(readAdf(adf('21-1')), 'GV21')!;
    const lf = parseHunks(exe);
    expect(lf.residentLibraries).toEqual([]);
    expect(lf.hunks.map((h) => [h.type, h.memory, h.allocSize, h.dataFileOffset])).toEqual([
      ['CODE', 'any', 32_524, 48],
      ['DATA', 'chip', 104_312, 39_016],
      ['DATA', 'any', 77_600, 143_364],
      ['DATA', 'any', 75_316, 221_128],
      ['BSS', 'any', 160_280, null],
    ]);
    expect(lf.hunks[0]!.data.length).toBe(32_524);
    expect(lf.hunks[0]!.relocations.length).toBeGreaterThan(0);
    for (const h of lf.hunks) for (const r of h.relocations) for (const o of r.offsets) expect(o + 4).toBeLessThanOrEqual(h.data.length);
  });

  test('GV20 is a crunched load file: 72-byte stub plus packed data (SPEC 11.4)', () => {
    const exe = findFile(readAdf(adf('20-1')), 'GV20')!;
    expect(exe.length).toBe(59_476);
    const lf = parseHunks(exe);
    expect(lf.hunks.length).toBe(7);
    expect(lf.hunks[0]!.data.length).toBe(72);
    // Header sizes in longwords (SPEC 11.4).
    expect(lf.hunks.map((h) => h.allocSize / 4)).toEqual([0x12, 0x1fc3, 0x65e1, 0x4cbf, 0x4ae0, 0x9c86, 0x1262e]);
    expect(lf.hunks[2]!.memory).toBe('chip');
    // The stub is identical to the one on AdItor.
    const aditor = parseHunks(findFile(readAdf(adf('21-1')), 'Aditor/Aditor')!);
    expect([...aditor.hunks[0]!.data]).toEqual([...lf.hunks[0]!.data]);
  });

  test('rejects non-load files and truncation', () => {
    expect(isLoadFile(new Uint8Array([0, 0, 3, 0xf3]))).toBe(true);
    expect(() => parseHunks(new Uint8Array(8))).toThrow(/HUNK_HEADER/);
    const exe = findFile(readAdf(adf('21-1')), 'GV21')!;
    expect(() => parseHunks(exe.subarray(0, 100_000))).toThrow(GrapevineFormatError);
  });
});
