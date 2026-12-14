/**
 * Screen compositor: builds the whole viewer screen the way GV21's copper
 * list does (SPEC 12.3, 12.5). Output covers PAL lines 40–300, 640 hires
 * pixels wide; lores bands are pixel-doubled horizontally.
 */
import { BYTES_PER_ROW, PAGE_HEIGHT, PAGE_WIDTH, PLANE_SIZE, type PageBitmap } from './page.ts';

export const SCREEN_FIRST_LINE = 40;
export const SCREEN_LAST_LINE = 300;
export const SCREEN_WIDTH = 640;
export const SCREEN_HEIGHT = SCREEN_LAST_LINE - SCREEN_FIRST_LINE + 1; // 261

const STRIP_FIRST = 44;
const STRIP_ROWS = 12;
const PAGE_FIRST = 57;
const PANEL_FIRST = 263;
const PANEL_ROWS = 38;
const PANEL_BYTES = 40;
const PANEL_PLANE = 0x5f0;
const PANEL_OFFSETS = [0x15c18, 0x179c8]; // hunk 1
const PANEL_COPPER_COLOURS = 0x184; // hunk 1: copper MOVEs for the panel palette
const SPRITE_COLOURS = [0x00f, 0x000, 0x77f, 0xaaf]; // colours 16–19
const STATUS_FONT = 0xef8; // font 2 ('E'), hunk 2
const STATUS_PAGE_X = 0x42;

/** A low-resolution picture page (SPEC 7.7). */
export interface PicturePage {
  bytesPerRow: number;
  height: number;
  depth: number;
  planes: Uint8Array; // plane after plane
  palette: number[]; // 32 × 0x0RGB
}

export interface ScreenInput {
  h1: Uint8Array; // GV21 hunk 1
  h2: Uint8Array; // GV21 hunk 2
  page?: PageBitmap; // text page, or…
  picture?: PicturePage; // …a picture page
  palette: number[]; // 8 page colours, 0x0RGB
  flashOn: boolean; // colour 7 shown (true) or swapped for colour 0 (false)
  colourOff: boolean; // F6: page drawn with 1 bitplane (SPEC 12.2)
  panel: 0 | 1;
  statusLeft: string; // "NNN - Title"
  statusRight: string; // "Page NN of NN"
}

/** One step of 0x40EE: moves each RGB nibble one unit towards `to`. */
export function stepColour(from: number, to: number): number {
  let out = 0;
  for (const shift of [8, 4, 0]) {
    let a = (from >> shift) & 15;
    const b = (to >> shift) & 15;
    if (a < b) a++;
    else if (a > b) a--;
    out |= a << shift;
  }
  return out;
}

export function panelPalette(h1: Uint8Array, background: number): number[] {
  const pal = new Array<number>(32).fill(0);
  for (let p = PANEL_COPPER_COLOURS; p < 0x1fc; p += 4) {
    const reg = (h1[p] << 8) | h1[p + 1];
    const val = (h1[p + 2] << 8) | h1[p + 3];
    if (reg >= 0x180 && reg < 0x1c0) pal[(reg - 0x180) >> 1] = val;
  }
  pal.splice(16, 4, ...SPRITE_COLOURS);
  pal[0] = background; // COLOR00 isn't reloaded for the panel band
  return pal;
}

export function composeScreen(input: ScreenInput): Uint8ClampedArray {
  const out = new Uint8ClampedArray(SCREEN_WIDTH * SCREEN_HEIGHT * 4);
  const bg = input.palette[0] ?? 0;
  const pagePalette = input.palette.slice(0, 8);
  if (!input.flashOn) pagePalette[7] = bg;
  const rule = [0, 0, 0, 0].reduce((c) => stepColour(c, 0xfff), bg);
  const stripBg = [0, 0].reduce((c) => stepColour(c, 0x000), bg);

  const put = (line: number, x: number, c: number) => {
    const i = ((line - SCREEN_FIRST_LINE) * SCREEN_WIDTH + x) * 4;
    out[i] = ((c >> 8) & 15) * 17;
    out[i + 1] = ((c >> 4) & 15) * 17;
    out[i + 2] = (c & 15) * 17;
    out[i + 3] = 255;
  };
  const fillLine = (line: number, c: number) => { for (let x = 0; x < SCREEN_WIDTH; x++) put(line, x, c); };

  // Lines 40–56: rules and status strip.
  const strip = drawStatus(input);
  for (let line = SCREEN_FIRST_LINE; line < PAGE_FIRST; line++) {
    const c0 = line === 40 || line === 55 ? rule : line <= 54 ? stripBg : bg;
    const row = line - STRIP_FIRST;
    for (let x = 0; x < SCREEN_WIDTH; x++) {
      const on = row >= 0 && row < STRIP_ROWS && line < 56 && (strip[row * BYTES_PER_ROW + (x >> 3)] >> (7 - (x & 7))) & 1;
      put(line, x, on ? 0xfff : c0);
    }
  }

  // Lines 57–261: page band.
  for (let r = 0; r < PAGE_HEIGHT; r++) {
    const line = PAGE_FIRST + r;
    if (input.picture) {
      drawPictureRow(r, line);
      continue;
    }
    for (let x = 0; x < PAGE_WIDTH; x++) {
      const o = r * BYTES_PER_ROW + (x >> 3);
      const bit = 7 - (x & 7);
      const pl = input.page?.planes;
      let idx = 0;
      if (pl) {
        idx = (pl[0][o] >> bit) & 1;
        if (!input.colourOff) idx |= (((pl[1][o] >> bit) & 1) << 1) | (((pl[2][o] >> bit) & 1) << 2);
      }
      put(line, x, pagePalette[idx]);
    }
  }
  fillLine(262, bg);

  // Lines 263–300: control panel (lores, pixel-doubled).
  const ppal = panelPalette(input.h1, bg);
  const base = PANEL_OFFSETS[input.panel];
  for (let r = 0; r < PANEL_ROWS; r++) {
    for (let x = 0; x < 320; x++) {
      let idx = 0;
      for (let k = 0; k < 5; k++) idx |= ((input.h1[base + k * PANEL_PLANE + r * PANEL_BYTES + (x >> 3)] >> (7 - (x & 7))) & 1) << k;
      put(PANEL_FIRST + r, 2 * x, ppal[idx]);
      put(PANEL_FIRST + r, 2 * x + 1, ppal[idx]);
    }
  }
  return out;

  function drawPictureRow(r: number, line: number): void {
    const pic = input.picture!;
    if (r >= pic.height) { fillLine(line, pic.palette[0]); return; }
    const lores = pic.bytesPerRow === 40;
    const planeSize = pic.bytesPerRow * pic.height;
    for (let x = 0; x < (lores ? 320 : 640); x++) {
      let idx = 0;
      for (let k = 0; k < pic.depth; k++) idx |= ((pic.planes[k * planeSize + r * pic.bytesPerRow + (x >> 3)] >> (7 - (x & 7))) & 1) << k;
      const c = pic.palette[idx];
      if (lores) { put(line, 2 * x, c); put(line, 2 * x + 1, c); } else put(line, x, c);
    }
  }
}

/** The status strip bitmap (1 plane, 80 × 12 bytes), drawn like 0x2092. */
function drawStatus(input: ScreenInput): Uint8Array {
  const strip = new Uint8Array(BYTES_PER_ROW * STRIP_ROWS);
  const text = (s: string, x: number) => {
    for (let i = 0; i < s.length && x + i < BYTES_PER_ROW; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x20) break;
      const src = STATUS_FONT + 1 + ((c - 0x20) << 4);
      for (let r = 0; r < 8; r++) strip[r * BYTES_PER_ROW + x + i] = input.h2[src + 2 * r] ?? 0;
    }
  };
  text(input.statusLeft, 0);
  text(input.statusRight, STATUS_PAGE_X);
  return strip;
}

void PLANE_SIZE;
