/**
 * The page renderer of the older viewers (gv8–gv13), SPEC 17.3: a port of
 * gv13's line renderer (0x1E0E) and glyph drawer (0x2738).
 *
 * Unlike gv14 onwards there is no occupancy map and no clipping: a glyph is
 * written only into the planes whose colour bit is set, and a line that runs
 * past its column simply carries on (past byte 80 it wraps to x = 0 one pixel
 * row lower), because the bitmap is one contiguous block of four planes.
 */

/** Hunk-2 offsets of an old viewer's glyph tables and page data. */
export interface OldGlyphLayout {
  /**
   * Fonts selected by {C}…{I} (gv11 onwards); fonts[0] is the default and {8}
   * toggles it with `secondFont`. gv8–gv10 have one 224-glyph font and no {C}…{I}.
   */
  fonts: number[];
  secondFont: number;
  /** Symbol sets for bytes ≥ 0x80, {B} (default) and {b}, 18 bytes per glyph; null (gv8–gv10): bytes ≥ 0x80 are font glyphs. */
  altLatin1: number | null;
  altCp437: number | null;
  /** gv13: {B}/{b} leave the letter to be drawn; gv11/gv12 consume it. */
  symbolCodeDrawsLetter: boolean;
  /** Double-width strips, {A} and {9}{A}: 16 rows × 0xC0 bytes, 2 bytes per glyph; null (gv8, gv9): no {A}. */
  doubleWidth: number | null;
  doubleBoth: number | null;
  /** What '}' draws as: ':' (gv11 onwards) or a space (gv8–gv10). */
  closeBrace: number;
  /** Page palettes, 20 words: colour and "colour off" (mono). */
  paletteColour: number;
  paletteMono: number;
  /** Flash EOR tables (6 words into colours 9–14): colour and mono. */
  flashColour: number;
  flashMono: number;
  /** The embedded index text and its length. */
  index: number;
  indexLength: number;
  /** "Index", "No such page", "Page 00 of 00" strings. */
  indexTitle: number;
  noSuchPage: number;
  pageOfPages: number;
}

/** gv13 (SPEC 17.3). */
const OLD_COMMON = { paletteColour: 0x28, paletteMono: 0x50, flashColour: 0x78, flashMono: 0x84 };
/** gv8, gv9: codes 1–9 only, one 224-glyph font. */
const OLD_GEN_A = { ...OLD_COMMON, secondFont: 0x1190, altLatin1: null, altCp437: null, symbolCodeDrawsLetter: false, doubleWidth: null, doubleBoth: null, closeBrace: 0x20 };
/** gv10: adds {A}. */
const OLD_GEN_B = { ...OLD_GEN_A, doubleWidth: 0x1f90, doubleBoth: 0x2b90 };
/** gv11, gv12: the gv13 renderer at other offsets. */
const OLD_GEN_C = { ...OLD_COMMON, secondFont: 0x980, altLatin1: 0x4530, altCp437: 0x4e30, symbolCodeDrawsLetter: false, doubleWidth: 0x2d30, doubleBoth: 0x3930, closeBrace: 0x3a };
const FONTS_GV11_12 = (): number[] => [0x390, 0x980, 0xf80, 0x1570, 0x1b60, 0x2150, 0x2740];

/** gv8 (renderer 0x17CA, glyphs 0x1F86). */
export const OLD_GLYPHS_GV8: OldGlyphLayout = { ...OLD_GEN_A, fonts: [0x390], index: 0x208a, indexLength: 0x13aa, indexTitle: 0x3b06, noSuchPage: 0x3add, pageOfPages: 0x3b30 };
/** gv91 (0x1820 / 0x1FCA) and gv92 (same code). */
export const OLD_GLYPHS_GV9A: OldGlyphLayout = { ...OLD_GEN_A, fonts: [0x390], index: 0x208e, indexLength: 0x13d2, indexTitle: 0x3b9b, noSuchPage: 0x3b72, pageOfPages: 0x3bc5 };
export const OLD_GLYPHS_GV9B: OldGlyphLayout = { ...OLD_GEN_A, fonts: [0x390], index: 0x208e, indexLength: 0x0a3a, indexTitle: 0x31e1, noSuchPage: 0x31b8, pageOfPages: 0x320b };
/** gv10a–c (0x1866 / 0x200C). */
export const OLD_GLYPHS_GV10A: OldGlyphLayout = { ...OLD_GEN_B, fonts: [0x390], index: 0x38ae, indexLength: 0x1c98, indexTitle: 0x5c81, noSuchPage: 0x5c58, pageOfPages: 0x5cab };
export const OLD_GLYPHS_GV10B: OldGlyphLayout = { ...OLD_GEN_B, fonts: [0x390], index: 0x38ae, indexLength: 0x2e38, indexTitle: 0x6e21, noSuchPage: 0x6df8, pageOfPages: 0x6e4b };
export const OLD_GLYPHS_GV10C: OldGlyphLayout = { ...OLD_GEN_B, fonts: [0x390], index: 0x38ae, indexLength: 0x0380, indexTitle: 0x4369, noSuchPage: 0x4340, pageOfPages: 0x4393 };
/** gv11 (0x1CF0 / 0x25F8). */
export const OLD_GLYPHS_GV11: OldGlyphLayout = { ...OLD_GEN_C, fonts: FONTS_GV11_12(), index: 0x58aa, indexLength: 0x5086, indexTitle: 0xb257, noSuchPage: 0xb22e, pageOfPages: 0xb281 };
/** gv12 (0x1CD4 / 0x25DC). */
export const OLD_GLYPHS_GV12: OldGlyphLayout = { ...OLD_GEN_C, fonts: FONTS_GV11_12(), index: 0x58aa, indexLength: 0x868e, indexTitle: 0xe849, noSuchPage: 0xe820, pageOfPages: 0xe873 };
/** gv13 (0x1E0E / 0x2738). */
export const OLD_GLYPHS_GV13: OldGlyphLayout = {
  ...OLD_COMMON,
  fonts: [0x3b0, 0x9a0, 0xfa0, 0x1590, 0x1b80, 0x2170, 0x2760],
  secondFont: 0x9a0,
  altLatin1: 0x4610,
  altCp437: 0x4f10,
  symbolCodeDrawsLetter: true,
  doubleWidth: 0x2d50,
  doubleBoth: 0x3950,
  closeBrace: 0x3a,
  index: 0x599e,
  indexLength: 0x94b4,
  indexTitle: 0xf7d1,
  noSuchPage: 0xf7a8,
  pageOfPages: 0xf7fb,
};

export const OLD_PLANE = 0x5000; // 80 bytes × 256 rows
export const OLD_ROW = 80;
export const OLD_LINES = 22;
export const OLD_PAGE_ROWS = 200;
const LEFT = 0xa14 - 0x924; // column origins: row 3, bytes 0 and 40
const RIGHT = 0xa3c - 0x924;

export interface OldPageBitmap {
  /** Four planes, 0x5000 apart, as one block (overflow spills into the next plane). */
  mem: Uint8Array;
  /** `{0` link numbers per line: 0–21 left column, 22–43 right; 0 = none. */
  links: number[];
}

export function newOldBitmap(): OldPageBitmap {
  return { mem: new Uint8Array(4 * OLD_PLANE + 0x2000), links: new Array<number>(44).fill(0) };
}

class Renderer {
  colour = 1;
  font: number;
  sym: number | null;
  flash = 0;
  dh = 0;
  dw = 0;
  esc = 0;
  extra = 0;

  constructor(private bm: OldPageBitmap, private t: Uint8Array, private h2: Uint8Array, private g: OldGlyphLayout, private inverse = 0) {
    this.font = g.fonts[0]!;
    this.sym = g.altLatin1;
  }

  private tx(i: number): number { return i >= 0 && i < this.t.length ? this.t[i]! : 0; }
  private hb(o: number): number { return o >= 0 && o < this.h2.length ? this.h2[o]! : 0; }
  private put(off: number, v: number): void { if (off >= 0 && off < this.bm.mem.length) this.bm.mem[off] = v & 0xff; }

  /** 0x1FE0: `{0` scans for '}', skips repeats, reads three digits. */
  private link(a1: number, a6: number): number {
    let a5 = a1;
    for (let d0 = 1; ; d0++) {
      if (d0 === 0x50) return a1; // no '}': the '0' is drawn
      if (this.tx(a5++) === 0x7d) break;
    }
    while (this.tx(a5++) === 0x7d) { /* skip */ }
    const v = ((this.tx(a5 - 1) - 0x30) * 100 + (this.tx(a5) - 0x30) * 10 + (this.tx(a5 + 1) - 0x30)) & 0xffff;
    if (a6 < 44) this.bm.links[a6] = v;
    return a1 + 1;
  }

  /** 0x2738: draws one glyph at a0; returns the text pointer. */
  private glyph(a0: number, a1: number, a2: number, d5: number): number {
    this.extra = 0;
    const planes = (c: number) => [0, 1, 2].filter((k) => (c >> k) & 1).concat(this.flash ? [3] : []);
    if (this.dh && !this.dw) { // 0x29B0: current font, rows doubled
      for (const k of planes(this.colour)) {
        for (let r = 0; r < 8; r++) {
          const v = this.hb(a2 + 1 + 2 * r);
          this.put(a0 + k * OLD_PLANE + 2 * r * OLD_ROW, v);
          this.put(a0 + k * OLD_PLANE + (2 * r + 1) * OLD_ROW, v);
        }
      }
      return a1;
    }
    if (this.dw) { // 0x2B72 / 0x2B7C
      const strip = (this.dh ? this.g.doubleBoth : this.g.doubleWidth)!;
      const nxt = this.tx(a1);
      const nxtS = nxt >= 0x80 ? nxt - 256 : nxt; // signed compares
      if (d5 === 0x20 && nxtS > 0x20) return a1; // a lone space: one cell, nothing drawn
      const src = strip + (((d5 - 0x20) & 0xffff) << 1);
      for (const k of planes(this.colour)) {
        for (let r = 0; r < 16; r++) {
          for (let b = 0; b < 2; b++) this.put(a0 + k * OLD_PLANE + r * OLD_ROW + b, this.hb(src + r * 0xc0 + b));
        }
      }
      this.extra = 1;
      if (!(nxtS < 0x20)) a1 += 1; // the following byte is eaten
      return a1;
    }
    if (d5 >= 0x80 && this.sym !== null) { // 0x288E: symbol set, 9 rows (gv8–gv10 use the font)
      const src = this.sym + (d5 - 0x80) * 18;
      for (const k of planes(this.colour & 7)) {
        for (let r = 0; r < 9; r++) this.put(a0 + k * OLD_PLANE + r * OLD_ROW, this.hb(src + 1 + 2 * r));
      }
      return a1;
    }
    let c = this.colour & 7; // 0x275A: normal, 8 rows
    if (c !== 1 && this.inverse) c ^= 1;
    for (let k = 0; k < 3; k++) {
      if (!((c >> k) & 1)) continue;
      for (let r = 0; r < 8; r++) {
        let v = this.hb(a2 + 1 + 2 * r);
        if (k === 0) v ^= this.inverse;
        this.put(a0 + k * OLD_PLANE + r * OLD_ROW, v);
      }
    }
    if (this.flash) for (let r = 0; r < 8; r++) this.put(a0 + 3 * OLD_PLANE + r * OLD_ROW, this.hb(a2 + 1 + 2 * r));
    return a1;
  }

  /** 0x1E0E: one 22-line column at a0; returns the text pointer after it. */
  column(a0: number, a1: number, linkBase: number, lines = OLD_LINES): number {
    const G = this.g;
    this.sym = G.altLatin1;
    this.colour = 1;
    let a6 = linkBase;
    let a3 = a0;
    for (let d6 = 1; ; d6++) {
      a0 = a3;
      this.flash = this.dh = this.dw = 0;
      this.font = G.fonts[0]!;
      if (a6 < 44) this.bm.links[a6] = 0;
      for (;;) {
        let d0 = this.tx(a1);
        const d5 = d0;
        if (d0 < 0x20) break;
        a1++;
        if (d0 === 0x7d) d0 = G.closeBrace; // '}' draws as ':' (a space in gv8–gv10)
        let draw = true;
        if (!this.esc && d0 === 0x7b) {
          this.esc = 1;
          const d1 = this.tx(a1);
          if (d1 === 0x7b) draw = false;
          else {
            this.esc = 0;
            let handled = true;
            if (d1 === 0x37) { this.flash ^= 1; a1++; }
            else if (d1 === 0x30) a1 = this.link(a1, a6);
            else if (d1 === 0x39) { this.dh ^= 1; a1++; }
            else if (d1 === 0x38) { this.font = this.font === G.secondFont ? G.fonts[0]! : G.secondFont; a1++; }
            else if (d1 === 0x41 && G.doubleWidth !== null) { this.dw ^= 1; a1++; }
            else if ((d1 === 0x42 || d1 === 0x62) && G.altLatin1 !== null) {
              this.sym = d1 === 0x42 ? G.altLatin1 : G.altCp437;
              if (!G.symbolCodeDrawsLetter) a1++; // gv13 draws the letter too
            }
            else if (d1 >= 0x43 && d1 <= 0x49 && G.fonts.length > 1) { this.font = G.fonts[d1 - 0x43] ?? G.fonts[0]!; a1++; }
            else if (d1 >= 0x31 && d1 <= 0x36) { this.colour = d1 - 0x30; a1++; }
            else handled = false;
            if (handled) continue;
          }
        }
        if (draw) {
          this.esc = 0;
          const a2 = this.font + (((d0 - 0x20) & 0xff) << 4);
          a1 = this.glyph(a0, a1, a2, d5);
          a0 += 1 + this.extra;
        }
        if (this.tx(a1) < 0x20) break;
      }
      a6++;
      if (d6 === lines) return a1 + 1;
      a3 += 9 * OLD_ROW;
      a1++;
      if (this.tx(a1) === 0) return a1 + 1;
    }
  }
}

/** Column starts (one per 22 lines) and the page count (0x3A46, 0x3DC0). */
export function oldPaginate(text: Uint8Array): { starts: number[]; pages: number } {
  let total = -1;
  for (const c of text) if (c < 0x20) total++;
  if (total <= 0) return { starts: [0], pages: 1 };
  const starts: number[] = [];
  let a0 = 0;
  let d5 = 0;
  for (;;) {
    starts.push(a0);
    let d7 = 0;
    while (d7 < 22) {
      const c = a0 < text.length ? text[a0]! : 0;
      a0++;
      if (c < 0x20) {
        d7++;
        d5++;
        if (d5 === total) return { starts, pages: Math.floor(total / 44) + 1 };
      }
      if (a0 > text.length + 1) return { starts, pages: Math.floor(total / 44) + 1 };
    }
  }
}

/** Renders page `page` (left column from starts[2p], right column carrying on). */
export function renderOldPage(h2: Uint8Array, g: OldGlyphLayout, text: Uint8Array, starts: number[], page: number): OldPageBitmap {
  const bm = newOldBitmap();
  const r = new Renderer(bm, text, h2, g);
  const a1 = r.column(LEFT, starts[2 * page] ?? text.length, 0);
  r.column(RIGHT, a1, 22);
  return bm;
}

/** Renders one line of text into a 1-plane strip of 80-byte rows (status strip, 0x215A / 0x3BB2). */
export function renderOldLine(h2: Uint8Array, g: OldGlyphLayout, strip: Uint8Array, x: number, text: Uint8Array): void {
  const bm: OldPageBitmap = { mem: strip, links: new Array<number>(44).fill(0) };
  const t = new Uint8Array(text.length + 2);
  t.set(text);
  new Renderer(bm, t, h2, g).column(x, 0, 44, 1);
}

/** The page palette, 20 words (0x2FCE), with colours 9–14 dark in the flash's off phase. */
export function oldPalette(h2: Uint8Array, g: OldGlyphLayout, mono: boolean, flashOn: boolean): number[] {
  const w = (o: number) => (h2[o]! << 8) | h2[o + 1]!;
  const base = mono ? g.paletteMono : g.paletteColour;
  const pal = Array.from({ length: 20 }, (_, i) => w(base + 2 * i));
  if (!flashOn) {
    const x = mono ? g.flashMono : g.flashColour;
    for (let i = 0; i < 6; i++) pal[9 + i] = pal[9 + i]! ^ w(x + 2 * i);
  }
  return pal;
}

/**
 * Index hover (gv13 0x21D2): XOR plane 0 for 9 rows from row 3 + 9L − 1, over
 * `bytes` bytes from the column's left edge: the full width from gv10, one
 * column's link in gv8 (40 bytes) and gv9 (36).
 */
export function highlightOldLine(bm: OldPageBitmap, line: number, column: 0 | 1 = 0, bytes = OLD_ROW): OldPageBitmap {
  if (line < 0 || line >= 22 || !bm.links[22 * column + line]) return bm;
  const mem = bm.mem.slice();
  const base = LEFT + 40 * column + line * 9 * OLD_ROW - OLD_ROW;
  for (let y = 0; y < 9; y++) for (let b = 0; b < bytes; b++) mem[base + y * OLD_ROW + b] ^= 0xff;
  return { mem, links: bm.links };
}

/** A requester box (0x24D0): position in bytes/rows, width − 1 bytes, height − 8 rows. */
export interface OldBox { x: number; y: number; d2: number; d3: number }

/**
 * Draws a requester box over the page (0x24D0): white interior (plane 0 set,
 * planes 1–3 clear), a black-gapped white outline, then `text` (lines ended by
 * NUL, the list by an empty line) rendered inverted at row y + 7, byte x + 2.
 */
export function drawOldBox(bm: OldPageBitmap, h2: Uint8Array, g: OldGlyphLayout, box: OldBox, text: Uint8Array): OldPageBitmap {
  const out: OldPageBitmap = { mem: bm.mem.slice(), links: bm.links.slice() };
  const m = out.mem;
  const { x, y, d2, d3 } = box;
  const last = y + d3 + 7;
  for (let r = y; r <= last; r++) {
    for (let b = x; b <= x + d2; b++) {
      const o = r * OLD_ROW + b;
      m[o] = 0xff;
      for (let k = 1; k < 4; k++) m[k * OLD_PLANE + o] = 0;
    }
    const row = (l: number, mid: number, rt: number) => {
      m[r * OLD_ROW + x] = l;
      for (let b = x + 1; b < x + d2; b++) m[r * OLD_ROW + b] = mid;
      m[r * OLD_ROW + x + d2] = rt;
    };
    if (r === y || r === last) row(0, 0, 0);
    else if (r === y + 1 || r === last - 1) row(0x3f, 0xff, 0xfc);
    else if (r === y + 2 || r === y + 3 || r === last - 3 || r === last - 2) row(0x30, 0x00, 0x0c);
    else row(0x30, 0xff, 0x0c);
  }
  const t = new Uint8Array(text.length + 2);
  t.set(text);
  new Renderer(out, t, h2, g, 0xff).column((y + 7) * OLD_ROW + x + 2, 0, 44, 22);
  return out;
}

/** The NUL-separated lines of a box text in hunk 2, up to its empty line. */
export function boxText(h2: Uint8Array, at: number): Uint8Array {
  let p = at;
  while (p < h2.length && !(h2[p] === 0 && (h2[p + 1] === 0 || p === at))) p++;
  return h2.slice(at, p + 2);
}
