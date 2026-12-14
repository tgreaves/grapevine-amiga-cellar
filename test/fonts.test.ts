import { describe, expect, test } from 'vitest';
import { adf, issue20, issue21 } from './helpers.js';
import { readAdf, findFile, fontGlyph, extractFontsFromExecutable, loadIssue, GRAPEVINE_20, GV21_FONT_LAYOUT } from '../src/core/index.js';

describe('Text fonts (SPEC 11.2)', () => {
  test('12 fonts: 0–6 have 95 glyphs (32–126), 7–11 have 96 (32–127)', () => {
    const fonts = issue21().fonts.get();
    expect(fonts.length).toBe(12);
    expect(fonts.map((f) => f.glyphs.length)).toEqual([95, 95, 95, 95, 95, 95, 95, 96, 96, 96, 96, 96]);
    expect(fonts.map((f) => f.startGlyph)).toEqual([32, 127, 222, 317, 412, 507, 602, 697, 793, 889, 985, 1081]);
    for (const f of fonts) {
      expect(f.firstChar).toBe(32);
      expect([...fontGlyph(f, 32)!]).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      expect(fontGlyph(f, 31)).toBeUndefined();
      expect(fontGlyph(f, 65)!.some((r) => r !== 0)).toBe(true);
    }
    expect(fontGlyph(fonts[0]!, 127)).toBeUndefined();
    expect(fontGlyph(fonts[7]!, 127)).toBeDefined();
  });

  test('row byte for font f, char c, row y is at file offset 143,645 + 16(S_f + c − 32) + 2y (the low byte of each row word)', () => {
    const exe = findFile(readAdf(adf('21-1')), 'GV21')!;
    const fonts = issue21().fonts.get();
    for (const f of fonts) {
      for (const c of [32, 33, 65, 97, 126]) {
        for (let y = 0; y < 8; y++) {
          expect(fontGlyph(f, c)![y]).toBe(exe[143_645 + 16 * (f.startGlyph + c - 32) + 2 * y]);
        }
      }
    }
  });

  test('font 0 is a Topaz-style sans-serif: "I" is a vertical bar shape, "A" differs from font 1 (italic)', () => {
    const [f0, f1] = issue21().fonts.get();
    const I = fontGlyph(f0!, 0x49)!;
    expect(I.filter((r) => r !== 0).length).toBeGreaterThanOrEqual(6);
    expect([...fontGlyph(f0!, 0x41)!]).not.toEqual([...fontGlyph(f1!, 0x41)!]);
  });

  test('a layout that does not match the executable is rejected', () => {
    const exe = findFile(readAdf(adf('21-1')), 'GV21')!;
    expect(() => extractFontsFromExecutable(exe, { ...GV21_FONT_LAYOUT, starts: [33, ...GV21_FONT_LAYOUT.starts.slice(1)] })).toThrow(/not blank/);
    expect(() => extractFontsFromExecutable(exe, { ...GV21_FONT_LAYOUT, hunk: 7 })).toThrow(/no hunk 7/);
    expect(() => extractFontsFromExecutable(exe, { ...GV21_FONT_LAYOUT, rowByte: 'high' })).toThrow(/every glyph is blank/);
  });

  test('issue 20 borrows issue 21 fonts as profile data (SPEC 11.4)', () => {
    expect(GRAPEVINE_20.fonts).toMatchObject({ kind: 'borrowed', fromProfile: 'grapevine-21' });
    const i20 = issue20();
    expect(i20.fonts.source).toBe('borrowed');
    expect(i20.fonts.available).toBe(true);
    expect(i20.fonts.deviation).toMatch(/grapevine-21/);
    expect(i20.notes.some((n) => n.includes('fonts borrowed'))).toBe(true);
    const a = i20.fonts.get();
    const b = issue21().fonts.get();
    expect(a.map((f) => f.glyphs.map((g) => [...g]))).toEqual(b.map((f) => f.glyphs.map((g) => [...g])));
    expect(issue21().fonts.source).toBe('executable');
    expect(issue21().fonts.deviation).toBeNull();
  });

  test('borrowed fonts without the source disks are unavailable with a clear reason', () => {
    const i20 = loadIssue([adf('20-1'), adf('20-2')], GRAPEVINE_20);
    expect(i20.fonts.available).toBe(false);
    expect(i20.fonts.unavailableReason).toMatch(/GV21a:GV21/);
    expect(() => i20.fonts.get()).toThrow(/fonts unavailable/);
    // Wrong disk supplied as the font source.
    expect(() => loadIssue([adf('20-1')], GRAPEVINE_20, { fontSourceDisks: [adf('20-2')] })).toThrow(/GV20b.*not part of issue 21/);
    const noDisk1 = loadIssue([adf('20-1')], GRAPEVINE_20, { fontSourceDisks: [adf('21-2')] });
    expect(noDisk1.fonts.unavailableReason).toMatch(/do not include GV21a/);
  });
});
