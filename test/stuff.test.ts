import { describe, expect, test } from 'vitest';
import { issue20, issue21 } from './helpers.js';
import { decodeScreen, screenPixel, planarToIndexed, parseStuff, GrapevineFormatError, type Issue } from '../src/core/index.js';

const table = (iss: Issue) => iss.stuff.map((b) => [b.index, b.length, b.unpackedLength]);

describe('GrapevineStuff (SPEC 10)', () => {
  test('issue 21 contents (SPEC 10.2)', () => {
    expect(table(issue21())).toEqual([
      [0, 79_408, 130_976],
      [1, 16_000, 81_952],
      [2, 28_256, 81_952],
      [3, 18_244, 51_264],
      [4, 120_464, 183_792],
      [5, 69_400, 114_866],
    ]);
  });

  test('issue 20 contents (SPEC 10.4)', () => {
    expect(table(issue20())).toEqual([
      [0, 72_732, 96_842],
      [1, 13_532, 51_264],
      [2, 14_184, 51_264],
      [3, 19_092, 51_264],
      [4, 45_828, 78_280],
      [5, 56_492, 107_534],
    ]);
  });

  test('blobs unpack to their declared sizes', () => {
    for (const iss of [issue20(), issue21()]) {
      for (const m of iss.modules) expect(m.load().bytes.length).toBe(m.unpackedLength);
    }
  });

  test('modules are 31-instrument Protracker files with the expected titles', () => {
    // SPEC 10.2 calls module 0 "drifting land"; the stored title is "drifting landscape".
    expect(issue21().modules.map((m) => [m.index, m.load().title, m.load().signature])).toEqual([
      [0, 'drifting landscape', 'M.K.'],
      [4, 'nemoralis', 'M.K.'],
      [5, 'junki', 'M.K.'],
    ]);
    expect(issue20().modules.map((m) => [m.index, m.load().title, m.load().signature])).toEqual([
      [0, 'zeus', 'M.K.'],
      [4, 'c_1', 'M.K.'],
      [5, 'mag3', 'M.K.'],
    ]);
  });

  test('screens decode with the profile geometry, in display order (SPEC 10.3, R14)', () => {
    expect(issue21().screens.map((s) => [s.index, s.role, s.width, s.height, s.decode().palette.length])).toEqual([
      [1, 'presents', 640, 256, 16],
      [2, 'title', 640, 256, 16],
      [3, 'notice', 320, 256, 32],
    ]);
    expect(issue20().screens.map((s) => [s.index, s.role, s.width, s.height, s.decode().palette.length])).toEqual([
      [1, 'presents', 320, 256, 32],
      [2, 'title', 320, 256, 32],
      [3, 'notice', 320, 256, 32],
    ]);
    for (const iss of [issue20(), issue21()]) {
      for (const s of iss.screens) {
        const scr = s.decode();
        const idx = planarToIndexed(scr);
        expect(idx.length).toBe(s.width * s.height);
        // Spot-check planar → indexed against the per-pixel formula.
        for (const [x, y] of [[0, 0], [123, 45], [s.width - 1, s.height - 1], [s.width >> 1, s.height >> 1]] as const) {
          expect(idx[y * s.width + x]).toBe(screenPixel(scr, x, y));
        }
        // Uses more than 2 colours: a real picture, not noise or blank.
        expect(new Set(idx).size).toBeGreaterThan(2);
        expect(idx.reduce((m, v) => Math.max(m, v), 0)).toBeLessThan(1 << s.depth);
      }
    }
  });

  test('wrong geometry and malformed tables throw', () => {
    const data = issue21().screens[0]!.decode();
    const raw = new Uint8Array(81_952);
    expect(() => decodeScreen(raw, { width: 320, height: 256, depth: 5 })).toThrow(/needs 51264/);
    expect(decodeScreen(raw, { width: 640, height: 256, depth: 4 }).palette.length).toBe(16);
    expect(data.planes.length).toBe(81_920);
    expect(() => parseStuff(new Uint8Array([0, 0, 0, 7]))).toThrow(GrapevineFormatError);
    expect(() => parseStuff(new Uint8Array([0, 0, 0, 8, 0, 0, 0, 100, 0, 0, 0, 0]))).toThrow(GrapevineFormatError);
  });
});
