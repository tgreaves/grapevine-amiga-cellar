import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { findFile, readAdf } from '../../src/core/index.js';
import { loadViewer } from '../../src/exe/viewer.js';

const exe = (n: number, path: string) => {
  const img = readAdf(new Uint8Array(readFileSync(`adf/grapevine${n}-1.adf`)));
  return findFile(img, path)!;
};

// Issues 6 and 7: PowerPacker crunched executables; output checked against an emulator run (SPEC 18).
describe('issue 5-7 viewers', () => {
  test.each([
    [6, 'GRAPEVINE6/grapevine.exe', [0x28ac, 0x528, 0x1b8c, 0x28c4, 0x9f0, 0xff44]],
    [7, 'GRAPEVINE7/grapevine.exe', [0x28d0, 0x4e8, 0x18bc, 0x2af8, 0x9f0, 0xff44]],
    [7, 'GRAPEVINE7/GV7INTRO.EXE', [0x1688, 0x10930, 0xb600, 0x6a4]],
  ])('issue %i %s unpacks', (n, path, sizes) => {
    const v = loadViewer(exe(n, path));
    expect(v.crunched).toBe(true);
    expect(v.hunks.map((h) => h.length)).toEqual(sizes);
  });
  test('issue 5 viewer is plain', () => {
    const v = loadViewer(exe(5, 'grapevine5/GRAPEVINE5.EXE'));
    expect(v.crunched).toBe(false);
    expect(v.hunks.map((h) => h.length)).toEqual([0x2588, 0x30554, 0x16e4, 0x9f0, 65348]);
  });
});
