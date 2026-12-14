/**
 * Screen compositor for the older viewers (gv8–gv13), after gv13's copper
 * list at H1+0 (SPEC 17.4). Output covers PAL lines 40–300 like composeScreen.
 *
 * Lines 40–43 black; 44–54 the status strip (background 0x008, text 0xFFF on
 * 46–53); 55 page colour 0; 56–255 the page (hires, 4 planes, 200 rows) or a
 * picture; 256–262 black; 263–299 the control panel (lores, 5 planes); 300
 * black (the display window ends at 299).
 */
import { OLD_PLANE, OLD_ROW, OLD_PAGE_ROWS, renderOldLine, type OldGlyphLayout, type OldPageBitmap } from './oldpage.js';
import { SCREEN_FIRST_LINE, SCREEN_HEIGHT, SCREEN_WIDTH, type PicturePage } from './screen.js';

const STRIP_FIRST = 46;
const PAGE_FIRST = 56;
const PANEL_FIRST = 263;
const PANEL_LAST = 299;
const PANEL_BYTES = 40;
const PANEL_PLANE = 0x5f0;

/** Pad arrow: panel offset, lit and dim images in hunk 2, rows (SPEC 17.4). */
export interface OldPadArrow { at: number; lit: number; dim: number; rows: number }
export interface OldPadLayout {
  left: OldPadArrow; right: OldPadArrow; top: OldPadArrow; bottom: OldPadArrow;
  /** Image planes copied (gv13: 4 of the 5 stored, `move.w #3,d7`). */
  planes: number;
}

/** gv13 (0x23AA). */
export const OLD_PAD_GV13: OldPadLayout = {
  left: { at: 0x253, lit: 0x090, dim: 0x16c, rows: 11 },
  right: { at: 0x256, lit: 0x0fe, dim: 0x1da, rows: 11 },
  top: { at: 0x0ed, lit: 0x248, dim: 0x2fc, rows: 9 },
  bottom: { at: 0x40d, lit: 0x2a2, dim: 0x356, rows: 9 },
  planes: 4,
};

export interface OldScreenInput {
  h1: Uint8Array;
  h2: Uint8Array;
  glyphs: OldGlyphLayout;
  page?: OldPageBitmap;
  picture?: PicturePage;
  /** Page colours 0–19 (0x0RGB), already in the flash phase to show. */
  palette: number[];
  statusLeft: Uint8Array;
  statusRight: Uint8Array;
  panel: 0 | 1;
  panels: [number, number];
  panelPalette: number[];
  pad: { left: boolean; right: boolean; top: boolean; bottom: boolean };
  padLayout: OldPadLayout;
}

export function composeOldScreen(input: OldScreenInput): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(SCREEN_WIDTH * SCREEN_HEIGHT * 4);
  const put = (line: number, x: number, c: number) => {
    const i = ((line - SCREEN_FIRST_LINE) * SCREEN_WIDTH + x) * 4;
    out[i] = ((c >> 8) & 15) * 17;
    out[i + 1] = ((c >> 4) & 15) * 17;
    out[i + 2] = (c & 15) * 17;
    out[i + 3] = 255;
  };
  const fill = (line: number, c: number) => { for (let x = 0; x < SCREEN_WIDTH; x++) put(line, x, c); };

  // Status strip: 1 plane, 80 bytes per row, text from row 0 on line 46.
  const strip = new Uint8Array(OLD_ROW * 16);
  renderOldLine(input.h2, input.glyphs, strip, 0, input.statusLeft);
  renderOldLine(input.h2, input.glyphs, strip, 0x42, input.statusRight);
  for (let line = SCREEN_FIRST_LINE; line <= 54; line++) {
    if (line < 44) { fill(line, 0x000); continue; }
    const r = line - STRIP_FIRST;
    for (let x = 0; x < SCREEN_WIDTH; x++) {
      const on = r >= 0 && r < 8 && (strip[r * OLD_ROW + (x >> 3)]! >> (7 - (x & 7))) & 1;
      put(line, x, on ? 0xfff : 0x008);
    }
  }

  // Page band.
  const pic = input.picture;
  fill(55, pic ? pic.palette[0]! : input.palette[0]!);
  for (let r = 0; r < OLD_PAGE_ROWS; r++) {
    const line = PAGE_FIRST + r;
    if (pic) {
      const lores = pic.bytesPerRow === 40;
      const planeSize = pic.bytesPerRow * pic.height;
      for (let x = 0; x < (lores ? 320 : 640); x++) {
        let idx = 0;
        for (let k = 0; k < pic.depth; k++) idx |= ((pic.planes[k * planeSize + r * pic.bytesPerRow + (x >> 3)]! >> (7 - (x & 7))) & 1) << k;
        // COLOR00–15 come from the picture (all 32 with 5 planes); 16–19 stay the text palette's.
        const c = idx < 16 || pic.depth >= 5 ? pic.palette[idx]! : input.palette[idx] ?? 0;
        if (lores) { put(line, 2 * x, c); put(line, 2 * x + 1, c); } else put(line, x, c);
      }
      continue;
    }
    const mem = input.page?.mem;
    for (let x = 0; x < SCREEN_WIDTH; x++) {
      let idx = 0;
      if (mem) {
        const o = r * OLD_ROW + (x >> 3);
        const s = 7 - (x & 7);
        for (let k = 0; k < 4; k++) idx |= ((mem[k * OLD_PLANE + o]! >> s) & 1) << k;
      }
      put(line, x, input.palette[idx] ?? 0);
    }
  }
  for (let line = 256; line < PANEL_FIRST; line++) fill(line, 0x000);

  // Control panel, with the pad arrows copied in.
  const start = input.panels[input.panel];
  const panel = input.h1.slice(start, start + PANEL_PLANE * 5);
  for (const name of ['left', 'right', 'top', 'bottom'] as const) {
    const a = input.padLayout[name];
    let src = input.pad[name] ? a.lit : a.dim;
    for (let k = 0; k < input.padLayout.planes; k++) {
      for (let r = 0; r < a.rows; r++) {
        const o = k * PANEL_PLANE + a.at + r * PANEL_BYTES;
        panel[o] = input.h2[src] ?? 0;
        panel[o + 1] = input.h2[src + 1] ?? 0;
        src += 2;
      }
    }
  }
  const ppal = input.panelPalette.slice();
  ppal[0] = 0x000; // set explicitly by the copper (unlike gv21)
  for (let r = 0; r <= PANEL_LAST - PANEL_FIRST; r++) {
    for (let x = 0; x < 320; x++) {
      let idx = 0;
      for (let k = 0; k < 5; k++) idx |= ((panel[k * PANEL_PLANE + r * PANEL_BYTES + (x >> 3)]! >> (7 - (x & 7))) & 1) << k;
      put(PANEL_FIRST + r, 2 * x, ppal[idx]!);
      put(PANEL_FIRST + r, 2 * x + 1, ppal[idx]!);
    }
  }
  fill(300, 0x000);
  return out;
}
