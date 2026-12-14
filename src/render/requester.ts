/**
 * Requesters, drawn as GV21 does (hunk 0, 0x74E4–0x7D8E; SPEC 12.6).
 *
 * A requester replaces the page band with a cleared 3-bitplane 640 × 200
 * screen. Its box is built from 16 × 16 two-plane tiles (a 35-tile sheet in
 * hunk 3), centred; its text is centred in the box, drawn into plane 2 in
 * font C (8 rows per line) or, for lines starting 0xBA, in the double-size
 * font (16 rows per line).
 */

export const REQ_PLANE = 0x3e80; // 80 bytes × 200 rows
export const REQ_ROWS = 200;
export const REQUESTER_PALETTE = [0x444, 0xfff, 0x222, 0x888, 0x000, 0xfff, 0x888, 0x000];

const TILE_SHEET_STRIDE = 0x46; // 35 tiles × 2 bytes per row
const TILE_PLANE = 0x460; // 16 rows × 0x46
import { GLYPHS_GV21, type GlyphLayout } from './page.js';

export interface Rect { x: number; y: number; w: number; h: number } // page-band pixels (hires x, row y)

export interface RequesterView {
  planes: [Uint8Array, Uint8Array, Uint8Array];
  /** Buttons left to right, top to bottom (e.g. OK then CANCEL). */
  buttons: Rect[];
  /** Radio buttons and checkboxes in data order, with their current state. */
  toggles: { rect: Rect; on: boolean; radio: boolean }[];
  /** Text-entry field, if any. */
  field: { rect: Rect; max: number } | null;
}

export interface RequesterInput {
  h2: Uint8Array;
  h3: Uint8Array;
  /** Offset of the requester definition in hunk 3. */
  def: number;
  /** Offset of the tile sheet in hunk 3. */
  tiles: number;
  /** Toggle states overriding the data's initial ones (by data order). */
  toggles?: boolean[];
  /** Text typed into the field. */
  input?: string;
  /** Where the viewer's glyph tables are (font C and the double-size font). */
  glyphs?: GlyphLayout;
  /** Replaces the definition's text list (used for message requesters). */
  texts?: Uint8Array[];
}

export function renderRequester(r: RequesterInput): RequesterView {
  const { h2, h3 } = r;
  const FONT_C = (r.glyphs ?? GLYPHS_GV21).fonts[0]!;
  const FONT_DOUBLE = (r.glyphs ?? GLYPHS_GV21).doubleBoth;
  const dv = new DataView(h3.buffer, h3.byteOffset, h3.byteLength);
  const planes: [Uint8Array, Uint8Array, Uint8Array] = [new Uint8Array(REQ_PLANE), new Uint8Array(REQ_PLANE), new Uint8Array(REQ_PLANE)];
  const box = dv.getUint32(r.def);
  const textList = dv.getUint32(r.def + 8);
  const maxInput = dv.getUint16(r.def + 12);
  const W = dv.getUint16(box);
  const H = dv.getUint16(box + 2);
  const x0 = ((80 - (W - 1) * 2) >> 1) & ~1;
  const y0 = ((((0xb9 - (H - 1) * 16) & 0xfffe) * 80) >> 1);
  const view: RequesterView = { planes, buttons: [], toggles: [], field: null };
  const put = (k: 0 | 1 | 2, o: number, v: number) => { if (o >= 0 && o < REQ_PLANE) planes[k][o] = v; };

  // Box (0x79BA–0x7A5A).
  let rowStart = y0 + x0;
  let p = box + 4;
  let toggleIndex = 0;
  let buttonStart = -1;
  for (;;) {
    let a0 = rowStart;
    for (let col = 0; col < W; col++) {
      let code = h3[p++];
      const tx = (a0 % 80) * 8;
      const ty = Math.floor(a0 / 80);
      if (code === 0x10 || code === 0x11 || code === 0x15 || code === 0x16) {
        const radio = code === 0x10 || code === 0x11;
        const on = r.toggles?.[toggleIndex] ?? (code === 0x11 || code === 0x16);
        code = radio ? (on ? 0x11 : 0x10) : on ? 0x16 : 0x15;
        const right = (x0 + 2 * W) * 8;
        view.toggles.push({ rect: { x: tx, y: ty, w: right - tx, h: 16 }, on, radio });
        toggleIndex++;
      } else if (code === 0x0a) {
        buttonStart = tx;
      } else if (code === 0x0c && buttonStart >= 0) {
        view.buttons.push({ x: buttonStart, y: ty, w: tx + 16 - buttonStart, h: 16 });
        buttonStart = -1;
      } else if (code === 0x12) {
        view.field = { rect: { x: tx, y: ty, w: 0, h: 16 }, max: maxInput };
      } else if (code === 0x14 && view.field) {
        view.field.rect.w = tx + 16 - view.field.rect.x;
      }
      if (code) {
        const src = r.tiles + (code - 1) * 2;
        for (const k of [0, 1] as const) {
          for (let row = 0; row < 16; row++) {
            put(k, a0 + row * 80, h3[src + k * TILE_PLANE + row * TILE_SHEET_STRIDE] ?? 0);
            put(k, a0 + row * 80 + 1, h3[src + k * TILE_PLANE + row * TILE_SHEET_STRIDE + 1] ?? 0);
          }
        }
      }
      a0 += 2;
    }
    rowStart += 0x500;
    if (h3[p] === 0xff) { rowStart -= 0x280; p++; }
    if (h3[p] === 0) break;
  }

  // Text (0x7BF2–0x7D8E).
  const texts = r.texts ?? readTexts(h3, textList);
  let a4 = y0 + x0 + 0x140;
  for (const raw of texts) {
    if (raw[0] === 0xba) {
      const t = raw.subarray(1);
      const off = W - t.length;
      t.forEach((ch, i) => {
        const g = FONT_DOUBLE + ((ch - 0x20) << 1);
        for (let row = 0; row < 16; row++) for (let b = 0; b < 2; b++) put(2, a4 + off + 2 * i + b + row * 80, h2[g + row * 0xc0 + b] ?? 0);
      });
      a4 += 0x500;
    } else {
      const off = W - (raw.length >> 1);
      raw.forEach((ch, i) => drawGlyph(a4 + off + i, ch));
      a4 += 0x280;
    }
  }

  // Typed input, at the field's tile + 4 rows, + 2 bytes (0x7AFC).
  if (view.field && r.input) {
    const at = Math.floor(view.field.rect.y) * 80 + view.field.rect.x / 8 + 0x142;
    [...r.input].forEach((c, i) => drawGlyph(at + i, c.charCodeAt(0)));
  }
  return view;

  function drawGlyph(at: number, ch: number): void {
    const g = FONT_C + 1 + ((ch - 0x20) << 4);
    for (let row = 0; row < 8; row++) put(2, at + row * 80, h2[g + 2 * row] ?? 0);
  }
}

function readTexts(h3: Uint8Array, p: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (;;) {
    const start = p;
    while (p < h3.length && h3[p] !== 0) p++;
    out.push(h3.subarray(start, p));
    p++;
    if (p >= h3.length || h3[p] === 0) break;
  }
  return out;
}

/** Converts a requester screen to RGBA rows for the page band. */
export function requesterPixel(view: RequesterView, x: number, y: number): number {
  const o = y * 80 + (x >> 3);
  const bit = 7 - (x & 7);
  return ((view.planes[0][o]! >> bit) & 1) | (((view.planes[1][o]! >> bit) & 1) << 1) | (((view.planes[2][o]! >> bit) & 1) << 2);
}
