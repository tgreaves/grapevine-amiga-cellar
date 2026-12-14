/**
 * Screen compositor: builds the whole viewer screen the way GV21's copper
 * list does (SPEC 12.3, 12.5). Output covers PAL lines 40–300, 640 hires
 * pixels wide; lores bands are pixel-doubled horizontally.
 */
import { BYTES_PER_ROW, PAGE_HEIGHT, PAGE_WIDTH, PLANE_SIZE, type PageBitmap } from './page.js';
import { REQ_ROWS, requesterPixel, type RequesterView } from './requester.js';
import { GLYPHS_GV21, type GlyphLayout } from './page.js';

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
  picture?: PicturePage; // …a picture page, or…
  requester?: RequesterView; // …a requester screen (palette: REQUESTER_PALETTE)
  /** Where the viewer's glyph tables are (the status strip uses font 2). */
  glyphs?: GlyphLayout;
  /** Status-strip text colour; fades up to 0xFFF (SPEC 12.5). */
  statusInk?: number;
  palette: number[]; // 8 page colours, 0x0RGB
  flashOn: boolean; // colour 7 shown (true) or swapped for colour 0 (false)
  colourOff: boolean; // F6: page drawn with 1 bitplane (SPEC 12.2)
  panel: 0 | 1;
  /** Panel offsets in hunk 1 and the panel-band palette (from viewerAssets). */
  panels: [number, number];
  panelPalette: number[];
  /** Article-pad arrows lit (move possible) or dimmed, and the issue's pad layout (SPEC 12.5). */
  pad: { left: boolean; right: boolean; top: boolean; bottom: boolean };
  padLayout: PadLayout;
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

export function composeScreen(input: ScreenInput): Uint8ClampedArray<ArrayBuffer> {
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
      put(line, x, on ? (input.statusInk ?? 0xfff) : c0);
    }
  }

  // Lines 57–261: page band.
  for (let r = 0; r < PAGE_HEIGHT; r++) {
    const line = PAGE_FIRST + r;
    if (input.picture) {
      drawPictureRow(r, line);
      continue;
    }
    if (input.requester) {
      for (let x = 0; x < PAGE_WIDTH; x++) put(line, x, r < REQ_ROWS ? input.palette[requesterPixel(input.requester, x, r)]! : bg);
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
  const ppal = input.panelPalette.slice();
  ppal[0] = bg; // COLOR00 isn't reloaded for the panel band
  const panel = panelWithArrows(input);
  const base = 0;
  for (let r = 0; r < PANEL_ROWS; r++) {
    for (let x = 0; x < 320; x++) {
      let idx = 0;
      for (let k = 0; k < 5; k++) idx |= ((panel[base + k * PANEL_PLANE + r * PANEL_BYTES + (x >> 3)]! >> (7 - (x & 7))) & 1) << k;
      put(PANEL_FIRST + r, 2 * x, ppal[idx]);
      put(PANEL_FIRST + r, 2 * x + 1, ppal[idx]);
    }
  }
  return out;

  function drawPictureRow(r: number, line: number): void {
    const pic = input.picture!;
    // The viewer shows 200 picture rows (0x3EDE, mulu #$C8); anything below is not displayed.
    if (r >= Math.min(pic.height, 200)) { fillLine(line, pic.palette[0]); return; }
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

/**
 * The article-pad arrows (0x3B88–0x3C4E): 16 × 9, 5-plane images in hunk 2,
 * lit or dimmed, copied into the shown panel (0x3B5A: 2 bytes per row, rows
 * 40 bytes apart, planes 0x5F0 apart; source rows follow one another).
 */
/** `rows`: rows in this arrow's image (default 9; 8 for the GV14 side arrows). */
export interface PadArrow { at: number; lit: number; dim: number; rows?: number }
export interface PadLayout {
  left: PadArrow; right: PadArrow; top: PadArrow; bottom: PadArrow;
  /** Which way the top square moves through the articles (issue 19: next; 20–21: previous). */
  top_moves: 'previous' | 'next';
}

/** GV20/GV21 (0x3B88). */
export const PAD_GV21: PadLayout = {
  left: { at: 0x22b, lit: 0x48, dim: 0xfc },
  right: { at: 0x22e, lit: 0xa2, dim: 0x156 },
  top: { at: 0xc5, lit: 0x1b0, dim: 0x264 },
  bottom: { at: 0x3bd, lit: 0x20a, dim: 0x2be },
  top_moves: 'previous',
};

/** GV14 (0x3B30): 8-row side arrows (move.w #7,d1), 9-row top and bottom (#8), at their own positions. */
export const PAD_GV14: PadLayout = {
  left: { at: 0x27b, lit: 0x48, dim: 0xe8, rows: 8 },
  right: { at: 0x27e, lit: 0x98, dim: 0x138, rows: 8 },
  top: { at: 0xed, lit: 0x188, dim: 0x23c },
  bottom: { at: 0x3e5, lit: 0x1e2, dim: 0x296 },
  top_moves: 'next',
};

/** GV15 (0x3B7C): as Gv19, but the top arrow is a row lower too. */
export const PAD_GV15: PadLayout = {
  left: { at: 0x253, lit: 0x48, dim: 0xfc },
  right: { at: 0x256, lit: 0xa2, dim: 0x156 },
  top: { at: 0xed, lit: 0x1b0, dim: 0x264 },
  bottom: { at: 0x3e5, lit: 0x20a, dim: 0x2be },
  top_moves: 'next',
};

/** Gv19 (0x3AA4): side arrows a row lower; the top square moves to the next article. */
export const PAD_GV19: PadLayout = {
  left: { at: 0x253, lit: 0x48, dim: 0xfc },
  right: { at: 0x256, lit: 0xa2, dim: 0x156 },
  top: { at: 0xc5, lit: 0x1b0, dim: 0x264 },
  bottom: { at: 0x3e5, lit: 0x20a, dim: 0x2be },
  top_moves: 'next',
};

function panelWithArrows(input: ScreenInput): Uint8Array {
  const start = input.panels[input.panel];
  const panel = input.h1.slice(start, start + PANEL_PLANE * 5);
  for (const name of ['left', 'right', 'top', 'bottom'] as const) {
    const a = input.padLayout[name];
    let src = input.pad[name] ? a.lit : a.dim;
    for (let k = 0; k < 5; k++) {
      for (let r = 0; r < (a.rows ?? 9); r++) {
        const o = k * PANEL_PLANE + a.at + r * PANEL_BYTES;
        panel[o] = input.h2[src] ?? 0;
        panel[o + 1] = input.h2[src + 1] ?? 0;
        src += 2;
      }
    }
  }
  return panel;
}

/** The status strip bitmap (1 plane, 80 × 12 bytes), drawn like 0x2092. */
function drawStatus(input: ScreenInput): Uint8Array {
  const strip = new Uint8Array(BYTES_PER_ROW * STRIP_ROWS);
  const text = (s: string, x: number) => {
    for (let i = 0; i < s.length && x + i < BYTES_PER_ROW; i++) {
      const c = s.charCodeAt(i);
      if (c < 0x20) break;
      const src = (input.glyphs ?? GLYPHS_GV21).fonts[2]! + 1 + ((c - 0x20) << 4);
      for (let r = 0; r < 8; r++) strip[r * BYTES_PER_ROW + x + i] = input.h2[src + 2 * r] ?? 0;
    }
  };
  text(input.statusLeft, 0);
  text(input.statusRight, STATUS_PAGE_X);
  return strip;
}

void PLANE_SIZE;
