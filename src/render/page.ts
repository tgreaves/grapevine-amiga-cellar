/**
 * Page renderer: a faithful re-implementation of the GV21 line renderer
 * (hunk 0, 0x20E4–0x3802) and clip drawer (0x1D8A–0x1FE0). See SPEC.md 9.
 *
 * It works on the original glyph data in place: `h2` is the data of GV21's
 * hunk 2, and glyph addresses are computed exactly as the 68000 code does,
 * so the original's quirks (e.g. the off-by-one-row `{O` strip for codes
 * >= 'P') are reproduced rather than "fixed".
 */

export const PAGE_WIDTH = 640;
export const PAGE_HEIGHT = 205;
export const BYTES_PER_ROW = 80;
export const PLANE_SIZE = BYTES_PER_ROW * PAGE_HEIGHT; // 0x4010
export const LINES_PER_COLUMN = 22;
export const LINES_PER_PAGE = 44;
const LINE_STRIDE = 9 * BYTES_PER_ROW; // 0x2D0
const FIRST_TEXT_ROW = 3; // page row of text line 0 (hunk 1 + 0xB80 - 0xA90 = 0xF0 = 3 rows)

/**
 * Hunk-2 offsets of the glyph tables the line renderer uses (SPEC 9.1, 9.3,
 * 11.2). They are the same in GV17–GV21 and differ in earlier builds.
 */
export interface GlyphLayout {
  fonts: number[]; // 12 text fonts, selected by codes C–N
  altLatin1: number;
  altCp437: number;
  doubleHeight: number;
  doubleWidth: number;
  doubleBoth: number;
  title4Low: number;
  title4High: number;
  title8Letters: number;
  title8Digits: number;
  bitReverse: number;
}

export const GLYPHS_GV21: GlyphLayout = {
  fonts: [0x318, 0x908, 0xef8, 0x14e8, 0x1ad8, 0x20c8, 0x26b8, 0x2ca8, 0x32a8, 0x38a8, 0x3ea8, 0x44a8],
  altLatin1: 0xf08e, altCp437: 0xf98e,
  doubleHeight: 0x4aa8, doubleWidth: 0x5168, doubleBoth: 0x5d68,
  title4Low: 0x6968, title4High: 0x8468, title8Letters: 0xa0e8, title8Digits: 0xdbf8,
  bitReverse: 0x102a2,
};

/** GV14: hunk 2 starts with smaller pad-arrow images, so the tables sit 0x28 (fonts) or more earlier. */
export const GLYPHS_GV14: GlyphLayout = {
  fonts: [0x2f0, 0x8e0, 0xed0, 0x14c0, 0x1ab0, 0x20a0, 0x2690, 0x2c80, 0x3280, 0x3880, 0x3e80, 0x4480],
  altLatin1: 0xf066, altCp437: 0xf966,
  doubleHeight: 0x4a80, doubleWidth: 0x5140, doubleBoth: 0x5d40,
  title4Low: 0x6a00, title4High: 0x8440, title8Letters: 0xa0c0, title8Digits: 0xdbd0,
  bitReverse: 0x1027a,
};

/** GV15: the 4 × 4 title font's first strip starts a row later (0x6A28); everything else as GV21. */
export const GLYPHS_GV15: GlyphLayout = { ...GLYPHS_GV21, title4Low: 0x6a28 };

/** Gv16: the 4 × 4 title font's first strip is a row shorter, so later tables sit 0xC0 earlier. */
export const GLYPHS_GV16: GlyphLayout = {
  ...GLYPHS_GV21,
  title4High: 0x83a8, title8Letters: 0xa028, title8Digits: 0xdb38,
  altLatin1: 0xefce, altCp437: 0xf8ce, bitReverse: 0x101e2,
};

// Page-bitmap byte offsets of the bounds the original tests against
// (hunk-1 addresses minus the bitmap base 0xA90).
const LIMIT_DOUBLE = 0x45a0 - 0xa90;
const LIMIT_TITLE4 = 0x4000 - 0xa90;
const LIMIT_TITLE8 = 0x34c0 - 0xa90;
const CLIP_ROW_LIMIT = 0xc5;

/** A decoded clip: 1 bitplane, `bytesPerRow` × `height`. */
export interface ClipImage {
  bytesPerRow: number;
  height: number;
  bits: Uint8Array;
}

export interface PageRenderInput {
  /** The viewer's hunk 2 data, and where its glyph tables are. */
  h2: Uint8Array;
  glyphs?: GlyphLayout;
  /** The article's unpacked TEXT. */
  text: Uint8Array;
  /** Byte offset in `text` where the page starts (see pageStarts). */
  start: number;
  /** Looks up the clip in CLIP slot `slot` (0–31); undefined if empty. */
  clip: (slot: number) => ClipImage | undefined;
  /** Mode flag at hunk 3 + 0x1E2C: draws '}' as ':' (SPEC 9.3). */
  braceAsColon?: boolean;
  /** "Colour off" (F6): clips are not drawn (SPEC 12.2). */
  colourOff?: boolean;
}

export interface PageBitmap {
  planes: [Uint8Array, Uint8Array, Uint8Array];
  /** Text offset where the page ended (start of the next page). */
  end: number;
  /**
   * Index links per text line (0–21): the number stored by `{0` codes, 0 for
   * none. Both columns write into the same table, so the right column
   * overwrites the left (SPEC 9.3, 12.4).
   */
  links: number[];
}

interface ClipRecord {
  at: number; // plane byte offset of the cell's top row
  selector: number;
  line: number;
  colour: number;
}

/** Byte offsets of each page start: one page = 44 lines (SPEC 9.2). */
/**
 * The display pages of a GART article (0x56F0–0x578A): one per 44 text lines,
 * with picture k inserted after the page holding the column its PINF key
 * names (two column pointers per page); a non-zero MISC m1 hides page 0.
 */
export function gartPages(text: Uint8Array, pictureKeys: number[], m1: number): ({ start: number } | { picture: number })[] {
  type P = { start: number } | { picture: number };
  const cols: (P | null)[] = [];
  for (const start of pageStarts(text)) cols.push({ start }, null);
  let k = 0;
  for (let col = 0; col < cols.length && k < pictureKeys.length; col++) {
    if (pictureKeys[k] !== col) continue;
    cols.splice(col + 2, 0, { picture: k++ }, null);
  }
  const pages = cols.filter((_, i) => i % 2 === 0) as P[];
  return m1 !== 0 && pages.length > 1 ? pages.slice(1) : pages;
}

export function pageStarts(text: Uint8Array): number[] {
  const starts = [0];
  let lines = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === 0x0a) {
      lines++;
      if (lines % LINES_PER_PAGE === 0 && i + 1 < text.length) starts.push(i + 1);
    }
  }
  return starts;
}

export function renderPage(input: PageRenderInput): PageBitmap {
  const planes: [Uint8Array, Uint8Array, Uint8Array] = [
    new Uint8Array(PLANE_SIZE),
    new Uint8Array(PLANE_SIZE),
    new Uint8Array(PLANE_SIZE),
  ];
  const occupied = new Uint8Array(LINES_PER_COLUMN * 80);
  const clips: ClipRecord[] = [];
  const links = new Array<number>(LINES_PER_COLUMN).fill(0);
  const { h2, text } = input;
  const G = input.glyphs ?? GLYPHS_GV21;
  const h2b = (off: number): number => (off >= 0 && off < h2.length ? h2[off] : 0);
  const tx = (pos: number): number => (pos >= 0 && pos < text.length ? text[pos] : 0x0a);

  let pos = input.start;
  for (const column of [0, 40]) {
    pos = renderColumn(column, pos);
  }
  if (!input.colourOff) drawClips();
  return { planes, end: pos, links };

  function renderColumn(column: number, startPos: number): number {
    // State reset at the start of each column (0x20E4–0x2100).
    let font = G.fonts[0]!;
    let alt = G.altLatin1;
    let colour = 1;
    let p = startPos;
    for (let line = 0; line < LINES_PER_COLUMN; line++) {
      // Per-line flags (0x2114–0x2126).
      let dh = false;
      let dw = false;
      let t4 = false;
      let t8 = false;
      let cell = 0;
      const rowBase = (FIRST_TEXT_ROW + 9 * line) * BYTES_PER_ROW + column;
      const occBase = line * 80 + column;
      for (;;) {
        if (tx(p) === 0x0a) break;
        let c = tx(p++);
        if (c < 0x20) break;
        if (c === 0x7b) {
          const s = tx(p++);
          if (s >= 0x31 && s <= 0x37) { colour = s - 0x30; continue; }
          if (s === 0x39) { dh = !dh; continue; }
          let toggled = false;
          if (s === 0x41) { dw = !dw; toggled = true; }
          else if (s === 0x4f) { t4 = !t4; toggled = true; }
          else if (s === 0x50) { t8 = !t8; toggled = true; }
          if (toggled) {
            if (lookAhead(p)) continue;
            c = 0; // the original falls through with d0 = 0 (SPEC 9.3)
          } else if (s === 0x43) { font = G.fonts[0]!; continue; }
          else if (s === 0x42) { alt = G.altLatin1; continue; }
          else if (s === 0x62) { alt = G.altCp437; continue; }
          else if (s >= 0x44 && s <= 0x4e) { font = G.fonts[s - 0x43]!; continue; }
          else if (s === 0x6a) continue;
          else if (s === 0x30) { parseLink(p, line); continue; }
          else if (s >= 0x80) {
            if (tx(p - 3) === 0x6a) clips.push({ at: rowBase + cell, selector: s, line, colour });
            continue;
          } else c = s; // unrecognised selector: drawn as a character
        }
        if (c === 0x7d && input.braceAsColon) c = 0x3a;
        drawChar(c, cell, rowBase, occBase, line);
        cell++;
        if (tx(p) === 0x0a) break;
      }
      p++; // skip the LF, or the byte after a control byte (0x2382)

      function drawChar(ch: number, cl: number, rb: number, ob: number, ln: number): void {
        const at = rb + cl;
        // The original's bounds tests compare a0, the column's line-start pointer.
        const a0 = (FIRST_TEXT_ROW + 9 * ln) * BYTES_PER_ROW + column;
        if (t8) return drawTitle8(ch, cl, at, ob, a0);
        if (t4) return drawTitle4(ch, cl, at, ob, a0);
        if (dh) return dw ? drawDoubleWidth(ch, cl, at, ob, a0) : drawDoubleHeight(ch, cl, at, ob, a0);
        if (dw) return drawDoubleWidth(ch, cl, at, ob, a0);
        if (!claim(ob + cl)) return;
        if (ch >= 0x80) {
          const src = alt + 1 + (ch - 0x80) * 18;
          blit(at, 9, 1, (r) => h2b(src + 2 * r));
        } else {
          const src = font + 1 + ((ch - 0x20) << 4);
          blit(at, 9, 1, (r) => (r < 8 ? h2b(src + 2 * r) : 0));
        }
      }

      function drawDoubleHeight(ch: number, cl: number, at: number, ob: number, a0: number): void {
        if (a0 > LIMIT_DOUBLE) return;
        if (occupied[ob + cl] || occupied[ob + cl + 80] || ch === 0x20) return;
        occupied[ob + cl] = occupied[ob + cl + 80] = 0xff;
        const src = G.doubleHeight + (ch - 0x20);
        blit(at, 18, 1, (r) => h2b(src + r * 0x60));
      }

      function drawDoubleWidth(ch: number, cl: number, at: number, ob: number, a0: number): void {
        if (a0 > LIMIT_DOUBLE || ch === 0x20) return;
        if (occupied[ob + cl] || occupied[ob + cl + 1]) return;
        if (dh) {
          if (occupied[ob + cl + 80] || occupied[ob + cl + 81]) return;
          occupied[ob + cl + 80] = occupied[ob + cl + 81] = 0xff;
        }
        occupied[ob + cl] = occupied[ob + cl + 1] = 0xff;
        const src = (dh ? G.doubleBoth : G.doubleWidth) + ((ch - 0x20) << 1);
        blit(at, 16, 2, (r, b) => h2b(src + r * 0xc0 + b));
      }

      function drawTitle4(ch: number, cl: number, at: number, ob: number, a0: number): void {
        if (a0 > LIMIT_TITLE4) return;
        for (let l = 0; l < 4; l++) for (let b = 0; b < 4; b++) if (occupied[ob + cl + l * 80 + b]) return;
        if (ch === 0x20) return;
        for (let l = 0; l < 4; l++) for (let b = 0; b < 4; b++) occupied[ob + cl + l * 80 + b] = 0xff;
        const src = (ch < 0x50 ? G.title4Low : G.title4High) + ((ch - 0x20) << 2);
        blit(at, 36, 4, (r, b) => h2b(src + r * 0xc0 + b));
      }

      function drawTitle8(ch: number, cl: number, at: number, ob: number, a0: number): void {
        if (a0 > LIMIT_TITLE8 || ch === 0x20) return;
        for (let l = 0; l < 7; l++) for (let b = 0; b < 8; b++) if (occupied[ob + cl + l * 80 + b]) return;
        for (let l = 0; l < 7; l++) for (let b = 0; b < 8; b++) occupied[ob + cl + l * 80 + b] = 0xff;
        let src: number;
        let stride: number;
        if (ch >= 0x30 && ch <= 0x39) { src = G.title8Digits + (ch - 0x30) * 8; stride = 0x50; }
        else if (ch >= 0x41 && ch <= 0x5a) { src = G.title8Letters + (ch - 0x41) * 8; stride = 0xf0; }
        else return; // reserved but not drawn (0x35F8)
        blit(at, 63, 8, (r, b) => h2b(src + r * stride + b));
      }

      /** Writes a glyph into each plane: copied where the colour bit is set, cleared where not. */
      function blit(at: number, rows: number, width: number, px: (row: number, byte: number) => number): void {
        for (let k = 0; k < 3; k++) {
          const on = (colour >> k) & 1;
          const plane = planes[k];
          for (let r = 0; r < rows; r++) {
            for (let b = 0; b < width; b++) {
              const o = at + r * BYTES_PER_ROW + b;
              if (o >= 0 && o < PLANE_SIZE) plane[o] = on ? px(r, b) : 0;
            }
          }
        }
      }
    }
    return p;
  }

  function claim(o: number): boolean {
    if (occupied[o]) return false;
    occupied[o] = 0xff;
    return true;
  }

  /** 0x38D6: `{0` index link: the 3 digits after the next run of `}`. */
  function parseLink(p: number, line: number): void {
    let i = p;
    let n = 0;
    for (;;) {
      if (++n === 0xa0) return;
      if (tx(i++) === 0x7d) break;
    }
    while (tx(i++) === 0x7d) { /* skip repeats */ }
    const d = (k: number) => tx(k) - 0x30;
    links[line] = d(i - 1) * 100 + d(i) * 10 + d(i + 1);
  }

  /** 0x1D3C: true if a printable, non-space character follows on this line. */
  function lookAhead(p: number): boolean {
    for (let i = p; ; i++) {
      const c = tx(i);
      if (c === 0x0a) return false;
      if (c === 0x7b) { i++; continue; }
      if (c !== 0x20) return true;
    }
  }

  function drawClips(): void {
    for (const rec of clips) {
      let slot = rec.selector;
      while (slot >= 0xa0) slot -= 0x20;
      slot -= 0x80;
      const img = input.clip(slot);
      if (!img) continue;
      const mirror = rec.selector >= 0xa0 && (rec.selector < 0xc0 || rec.selector >= 0xe0);
      const flip = rec.selector >= 0xc0;
      let rows = img.height;
      const lastRow = img.height - 1 + rec.line * 9;
      if (lastRow >= CLIP_ROW_LIMIT) rows -= lastRow - CLIP_ROW_LIMIT + 1;
      for (let k = 0; k < 3; k++) {
        if (!((rec.colour >> k) & 1)) continue;
        const plane = planes[k];
        for (let r = 0; r < rows; r++) {
          const destRow = flip ? rows - 1 - r : r;
          for (let b = 0; b < img.bytesPerRow; b++) {
            let v = img.bits[r * img.bytesPerRow + b];
            let x = b;
            if (mirror) { v = h2b(G.bitReverse + v); x = img.bytesPerRow - 1 - b; }
            const o = rec.at + destRow * BYTES_PER_ROW + x;
            if (o >= 0 && o < PLANE_SIZE) plane[o] |= v;
          }
        }
      }
    }
  }
}

/** Converts the 3-plane page to RGBA using an 8-colour 0x0RGB palette. */
export function pageToRgba(bm: PageBitmap, palette: number[]): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(PAGE_WIDTH * PAGE_HEIGHT * 4);
  for (let y = 0; y < PAGE_HEIGHT; y++) {
    for (let x = 0; x < PAGE_WIDTH; x++) {
      const o = y * BYTES_PER_ROW + (x >> 3);
      const bit = 7 - (x & 7);
      const idx = ((bm.planes[0][o] >> bit) & 1) | (((bm.planes[1][o] >> bit) & 1) << 1) | (((bm.planes[2][o] >> bit) & 1) << 2);
      const c = palette[idx] ?? 0;
      const i = (y * PAGE_WIDTH + x) * 4;
      out[i] = ((c >> 8) & 15) * 17;
      out[i + 1] = ((c >> 4) & 15) * 17;
      out[i + 2] = (c & 15) * 17;
      out[i + 3] = 255;
    }
  }
  return out;
}
