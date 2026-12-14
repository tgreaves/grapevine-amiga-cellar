/**
 * Article records of Grapevine 8–13 (SPEC 7.8): 'TXT!' texts and 'GFX!'
 * picture sets, in place of the GART containers of later issues.
 *
 * They are returned as GartArticle values so the viewer can treat both
 * generations alike: a text has no clips, palette or flags; a picture set is
 * an article with no text and one picture page per picture.
 */
import { u16, u32, slice, u16Array } from './bytes.js';
import { GrapevineFormatError } from './errors.js';
import { decrunch } from './powerpacker.js';
import { MAX_TEXT_LENGTH, type GartArticle, type PictureEntry } from './gart.js';

/** Width × height of a GFX! picture: 320 × 200 lores, 40 bytes per row. */
export const GFX_WIDTH = 320;
export const GFX_HEIGHT = 200;
const GFX_PLANE = (GFX_WIDTH / 8) * GFX_HEIGHT;
const GFX_HEADER = 4 + 64;

export function isOldRecord(b: Uint8Array): boolean {
  return b.length >= 4 && (tag(b) === 'TXT!' || tag(b) === 'GFX!');
}

function tag(b: Uint8Array): string {
  return String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!);
}

const EMPTY = new Uint8Array(0);

function article(variant: 'txt' | 'gfx', text: Uint8Array, packed: number, pictures: PictureEntry[] | null): GartArticle {
  return {
    framing: { chunks: [], sequence: [], unknownTags: [], variant },
    variant,
    textPackedLength: packed,
    text,
    clipBlock: EMPTY,
    clipSlots: [],
    palette: { a: [], b: [] },
    paltDeclaredLength: 0,
    misc: { raw: EMPTY, m0: 0, m1: 0, m2: null },
    loclChunk: null,
    locl: null,
    pictures,
  };
}

/** Decode a TXT! or GFX! record (SPEC 7.8). */
export function parseOldRecord(record: Uint8Array, where = 'article'): GartArticle {
  const t = tag(record);
  if (t === 'TXT!') return article('txt', decrunch(record, { where, maxLength: MAX_TEXT_LENGTH }), record.length, null);
  if (t !== 'GFX!') throw new GrapevineFormatError(where, `unknown record magic ${JSON.stringify(t)}`, 0);
  const n = u16(record, 4, where);
  if (n < 1 || n > 64) throw new GrapevineFormatError(where, `implausible picture count ${n}`, 4);
  const pictures: PictureEntry[] = [];
  for (let i = 0; i < n; i++) {
    const off = u32(record, 6 + 8 * i, where);
    const len = u32(record, 10 + 8 * i, where);
    const w = `${where} picture ${i}`;
    const raw = decrunch(slice(record, off, len, w), { where: w, maxLength: GFX_HEADER + 8 * GFX_PLANE });
    const depth = u16(raw, 0, w);
    if (depth < 1 || depth > 5) throw new GrapevineFormatError(w, `implausible plane count ${depth}`, 0);
    if (raw.length < GFX_HEADER + depth * GFX_PLANE) throw new GrapevineFormatError(w, `unpacked to ${raw.length} bytes, ${depth} planes need ${GFX_HEADER + depth * GFX_PLANE}`);
    pictures.push({
      key: i,
      offset: off,
      picture: {
        width: GFX_WIDTH,
        height: GFX_HEIGHT,
        depth,
        mode: u16(raw, 2, w),
        palette: u16Array(raw, 4, 32, w),
        planes: raw.slice(GFX_HEADER, GFX_HEADER + depth * GFX_PLANE),
        f: raw.length,
        leftover: raw.length - GFX_HEADER - depth * GFX_PLANE,
        overrun: 0,
      },
    });
  }
  return article('gfx', EMPTY, record.length, pictures);
}
