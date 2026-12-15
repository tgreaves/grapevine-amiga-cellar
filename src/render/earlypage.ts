/**
 * Page renderer and screen of the earliest viewers (issues 5–7), SPEC 18:
 * a port of gv5's page drawer (0x10A8/0x110C) and glyph drawer (0x1210), and
 * of the page and figure copper lists (identical in all three issues).
 */
import { SCREEN_FIRST_LINE, SCREEN_HEIGHT, SCREEN_WIDTH } from './screen.js';

export const EARLY_PLANE = 16000; // 640 × 200 hires, 80 bytes per row
const ROW = 80;
const LINE = 0x280; // 8 rows
const FONT_ROW = 0x13e;
const PAGE_LINES = 22;

/** Page starts: a new page every 44 line feeds (gv5 0xFC8). The last page index is starts.length − 1. */
export function earlyPaginate(text: Uint8Array): number[] {
  const starts = [0];
  let n = 44;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === 10 && --n === 0) { starts.push(i + 1); n = 44; }
  }
  return starts;
}

/** ORs glyph g into a 1-plane, 80-byte-row bitmap at (col, line) (gv5 0x1210). */
export function earlyGlyph(font: Uint8Array, plane: Uint8Array, col: number, line: number, g: number): void {
  const base = line * LINE + (col & 0xfe);
  const sh = col & 1 ? 8 : 0;
  for (let r = 0; r < 8; r++) {
    const o = g * 2 + r * FONT_ROW;
    const w = o + 1 < font.length ? ((font[o]! << 8) | font[o + 1]!) >> sh : 0;
    const p = base + r * ROW;
    if (p + 1 < plane.length) { plane[p] |= w >> 8; plane[p + 1] |= w & 0xff; }
  }
}

/** Renders a page: 2 columns of 22 lines, colours {1}–{7} into 3 planes; no wrapping. */
export function renderEarlyPage(font: Uint8Array, text: Uint8Array, start: number): Uint8Array[] {
  const planes = [0, 1, 2].map(() => new Uint8Array(EARLY_PLANE));
  let colour = 1;
  let colsLeft = 1;
  let line = 0;
  let x0 = 0;
  let x = 0;
  let p = start;
  while (p < text.length) {
    let c = text[p++]!;
    if (c === 10) {
      if (++line === PAGE_LINES) {
        if (--colsLeft < 0) break;
        x0 = 0x28; line = 0;
      }
      x = x0;
      continue;
    }
    if (c === 0x7b) {
      c = p < text.length ? text[p]! : 0;
      p++;
      if (c !== 0x7b && c >= 0x31 && c <= 0x37) { colour = c - 0x30; continue; }
      // '{{' draws '{'; any other '{x' drops the '{' and draws x
    }
    const g = (c - 0x20) & 0xff;
    for (let b = 0; b < 3; b++) if ((colour >> b) & 1) earlyGlyph(font, planes[b]!, x, line, g);
    x++;
  }
  return planes;
}

/** Draws text into a bar strip (1 plane, 80 × 8) from column `col`. */
export function earlyStrip(font: Uint8Array, strip: Uint8Array, col: number, text: Uint8Array): void {
  for (let i = 0; i < text.length && col + i < 80; i++) earlyGlyph(font, strip, col + i, 0, (text[i]! - 0x20) & 0xff);
}

/** A figure or picture page (decrunched): u16 planes, u16 hires, 32 colours, 200 row-interleaved rows. */
export interface EarlyPicture { planes: number; hires: boolean; palette: number[]; data: Uint8Array }

export function earlyPicture(d: Uint8Array): EarlyPicture {
  const w = (o: number) => (d[o]! << 8) | d[o + 1]!;
  return { planes: w(0), hires: w(2) !== 0, palette: Array.from({ length: 32 }, (_, i) => w(4 + 2 * i)), data: d };
}

export const EARLY_PAGE_PALETTE = [0x000, 0xccc, 0xf31, 0x5f2, 0x25f, 0xff0, 0x0ff, 0x000];
const PANEL_PALETTE = [0x888, 0xaaa, 0x999, 0x777, 0x666, 0x555, 0x444, 0x333];
/** Lores images start 7 lores pixels left of the hires page (DDF 0x30 / delay 8 against DDF 0x34 / delay 15). */
const LORES_SHIFT = -14;

export interface EarlyScreenInput {
  font: Uint8Array;
  page?: Uint8Array[];
  picture?: EarlyPicture;
  /** Top bar (title, page string); omitted while a figure or picture is up. */
  top?: { left: Uint8Array; right: Uint8Array };
  status: { left: Uint8Array; right: Uint8Array; ink: number };
  /** Colour-cycling step (0–14) for inks 5 and 6, and R held (ink 7 white). */
  cycle: number;
  reveal: boolean;
  /** The 320 × 44 lores 3-plane panel, rows of 3 × 40 bytes. */
  panel: Uint8Array;
  /** COLOR00 override for the password flash. */
  flash?: number;
}

export function composeEarlyScreen(input: EarlyScreenInput): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(SCREEN_WIDTH * SCREEN_HEIGHT * 4);
  const put = (line: number, x: number, c: number) => {
    if (x < 0 || x >= SCREEN_WIDTH) return;
    const i = ((line - SCREEN_FIRST_LINE) * SCREEN_WIDTH + x) * 4;
    out[i] = ((c >> 8) & 15) * 17;
    out[i + 1] = ((c >> 4) & 15) * 17;
    out[i + 2] = (c & 15) * 17;
    out[i + 3] = 255;
  };
  const fill = (line: number, c: number) => { for (let x = 0; x < SCREEN_WIDTH; x++) put(line, x, c); };
  const grey = input.flash ?? 0x888;
  const pal = EARLY_PAGE_PALETTE.slice();
  pal[5] = 0xff0 - 0x110 * (input.cycle % 15);
  pal[6] = 0x0ff - 0x011 * (input.cycle % 15);
  if (input.reveal) pal[7] = 0xfff;
  const bar = (line: number, strip: Uint8Array, row: number, ink: number) => {
    for (let x = 0; x < SCREEN_WIDTH; x++) put(line, x, (strip[row * ROW + (x >> 3)]! >> (7 - (x & 7))) & 1 ? ink : grey);
  };
  const strip = (l: Uint8Array, r: Uint8Array) => {
    const s = new Uint8Array(ROW * 8);
    earlyStrip(input.font, s, 0, l);
    earlyStrip(input.font, s, 40, r);
    return s;
  };
  const top = input.top ? strip(input.top.left, input.top.right) : null;
  const status = strip(input.status.left, input.status.right);
  const pic = input.picture;
  const bevel: Record<number, number> = { 52: 0x666, 53: 0x444, 54: 0x222, 242: 0x222, 243: 0x444, 244: 0x666 };

  for (let line = SCREEN_FIRST_LINE; line < SCREEN_FIRST_LINE + SCREEN_HEIGHT; line++) {
    if (pic && line >= 42 && line <= 241) { pictureRow(line, line - 42); continue; }
    if (line >= 42 && line <= 49) { if (top) bar(line, top, line - 42, 0x000); else fill(line, grey); continue; }
    if (line >= 60 && line <= 235) {
      const r = line - 60;
      for (let x = 0; x < SCREEN_WIDTH; x++) {
        let idx = 0;
        if (input.page) for (let b = 0; b < 3; b++) idx |= ((input.page[b]![r * ROW + (x >> 3)]! >> (7 - (x & 7))) & 1) << b;
        put(line, x, pal[idx]!);
      }
      continue;
    }
    if (line >= 247 && line <= 254) { bar(line, status, line - 247, input.status.ink); continue; }
    if (line >= 256 && line <= 299) {
      const r = line - 256;
      fill(line, grey);
      for (let x = 0; x < 320; x++) {
        let idx = 0;
        for (let b = 0; b < 3; b++) idx |= ((input.panel[r * 120 + b * 40 + (x >> 3)]! >> (7 - (x & 7))) & 1) << b;
        put(line, 2 * x + LORES_SHIFT, PANEL_PALETTE[idx]!);
        put(line, 2 * x + 1 + LORES_SHIFT, PANEL_PALETTE[idx]!);
      }
      continue;
    }
    const c = bevel[line] ?? ((line >= 55 && line <= 59) || (line >= 236 && line <= 241) ? 0x000 : grey);
    fill(line, c);
  }
  return out;

  function pictureRow(line: number, y: number): void {
    const p = pic!;
    const rb = p.hires ? 80 : 40;
    fill(line, p.palette[0]!);
    for (let x = 0; x < rb * 8; x++) {
      let idx = 0;
      for (let b = 0; b < p.planes; b++) {
        const o = 0x44 + (y * p.planes + b) * rb + (x >> 3);
        if (o < p.data.length && (p.data[o]! >> (7 - (x & 7))) & 1) idx |= 1 << b;
      }
      const c = p.palette[idx]!;
      if (p.hires) put(line, x, c);
      else { put(line, 2 * x + LORES_SHIFT, c); put(line, 2 * x + 1 + LORES_SHIFT, c); }
    }
  }
}
