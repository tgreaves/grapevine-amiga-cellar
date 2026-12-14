/**
 * Article records of Grapevine 8–13 (SPEC 17.2): 'TXT!' texts and 'GFX!'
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

/** A GFX! picture is 200 rows, 320 lores or 640 hires pixels wide. */
export const GFX_HEIGHT = 200;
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

/** Decode a TXT! or GFX! record (SPEC 17.2). */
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
    const raw = decrunch(slice(record, off, len, w), { where: w, maxLength: GFX_HEADER + 6 * 16000 });
    // u16 planes, u16 hires flag, 32 colours, then the planes (gv13 0x304E, SPEC 17.2).
    const depth = u16(raw, 0, w);
    const hires = u16(raw, 2, w);
    if (depth < 1 || depth > 6 || hires > 1) throw new GrapevineFormatError(w, `implausible header: ${depth} planes, hires ${hires}`, 0);
    const width = hires ? 640 : 320;
    const plane = (width / 8) * GFX_HEIGHT;
    if (raw.length < GFX_HEADER + depth * plane) throw new GrapevineFormatError(w, `unpacked to ${raw.length} bytes, ${depth} planes need ${GFX_HEADER + depth * plane}`);
    pictures.push({
      key: i,
      offset: off,
      picture: {
        width,
        height: GFX_HEIGHT,
        depth,
        mode: hires,
        palette: u16Array(raw, 4, 32, w),
        planes: raw.slice(GFX_HEADER, GFX_HEADER + depth * plane),
        f: raw.length,
        leftover: raw.length - GFX_HEADER - depth * plane,
        overrun: 0,
      },
    });
  }
  return article('gfx', EMPTY, record.length, pictures);
}
