/**
 * Text fonts embedded in the viewer executable (SPEC 11.2).
 *
 * The glyph table lies in a data hunk. Each glyph is 8 rows; each row is a u16
 * whose LOW byte is the pattern (MSB = leftmost pixel). Fonts are unevenly
 * spaced in the table; each starts with a blank glyph for character 32.
 */
import { GrapevineFormatError } from './errors.js';
import { parseHunks, type LoadFile } from './hunks.js';

export const GLYPH_ROWS = 8;
export const FIRST_CHAR = 32;

/** Where a font table lives in an executable: profile data, not code. */
export interface FontTableLayout {
  /** Hunk holding the glyph table. */
  hunk: number;
  /** Offset of glyph 0 within that hunk's data. */
  glyph0Offset: number;
  /** Bytes per glyph (8 rows × 2 bytes). */
  glyphStride: number;
  /** Bytes per row word. */
  rowStride: number;
  /** Which byte of the row word holds the pattern. */
  rowByte: 'low' | 'high';
  /** Start glyph S_f of each font. */
  starts: number[];
  /** Glyph index one past the last font's last glyph. */
  end: number;
}

export interface Font {
  index: number;
  firstChar: number;
  /** glyphs[c − firstChar] is the 8-byte glyph for character code c. */
  glyphs: Uint8Array[];
  /** Start glyph index S_f in the executable's table. */
  startGlyph: number;
}

/** Glyph for a character code, or undefined if the font doesn't cover it. */
export function fontGlyph(font: Font, code: number): Uint8Array | undefined {
  return font.glyphs[code - font.firstChar];
}

/** Extract the text fonts from a parsed (uncrunched) load file. */
export function extractFonts(exe: LoadFile, layout: FontTableLayout, where = 'font table'): Font[] {
  const hunk = exe.hunks[layout.hunk];
  if (!hunk) throw new GrapevineFormatError(where, `executable has no hunk ${layout.hunk}`);
  const rowOff = layout.rowByte === 'low' ? 1 : 0;
  const fonts: Font[] = [];
  for (let f = 0; f < layout.starts.length; f++) {
    const start = layout.starts[f]!;
    const stop = layout.starts[f + 1] ?? layout.end;
    if (stop <= start) throw new GrapevineFormatError(where, `font ${f}: start ${start} not before next start ${stop}`);
    const glyphs: Uint8Array[] = [];
    for (let g = start; g < stop; g++) {
      const base = layout.glyph0Offset + g * layout.glyphStride;
      if (base + GLYPH_ROWS * layout.rowStride > hunk.data.length) {
        throw new GrapevineFormatError(where, `font ${f} glyph ${g} lies beyond hunk ${layout.hunk} (${hunk.data.length} bytes)`, base);
      }
      const glyph = new Uint8Array(GLYPH_ROWS);
      for (let y = 0; y < GLYPH_ROWS; y++) glyph[y] = hunk.data[base + y * layout.rowStride + rowOff]!;
      glyphs.push(glyph);
    }
    // Each font starts with a blank space glyph (SPEC 11.2): a check that the layout fits this executable.
    if (glyphs[0]!.some((r) => r !== 0)) {
      throw new GrapevineFormatError(where, `font ${f}: glyph ${start} (character 32) is not blank; the font layout does not match this executable`);
    }
    if (glyphs.every((g) => g.every((r) => r === 0))) {
      throw new GrapevineFormatError(where, `font ${f}: every glyph is blank; the font layout does not match this executable`);
    }
    fonts.push({ index: f, firstChar: FIRST_CHAR, glyphs, startGlyph: start });
  }
  return fonts;
}

/** Parse an executable and extract its fonts. */
export function extractFontsFromExecutable(file: Uint8Array, layout: FontTableLayout, where = 'executable'): Font[] {
  return extractFonts(parseHunks(file, where), layout, `${where} font table`);
}
