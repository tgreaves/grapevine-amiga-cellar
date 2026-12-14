/**
 * GART article container and its chunks (SPEC 7).
 *
 * Article text is kept as raw unpacked bytes (SPEC R4): control codes are not
 * interpreted here.
 */
import { u16, u32, slice, hasMagic, tag4, cString, isAllZero, u16Array, indexOfAscii } from './bytes.js';
import { GrapevineFormatError } from './errors.js';
import { decrunch, powerPackerMagic } from './powerpacker.js';
import { decodeKlip, type KlipPicture } from './clips.js';

/** Bound on unpacked article text. The largest observed is 57,586 bytes. */
export const MAX_TEXT_LENGTH = 1024 * 1024;
export const CLIP_SLOTS = 24;
export const CLIP_SLOT_SIZE = 38;
export const PALT_SIZE = 32;
export const LOCL_UNPACKED_SIZE = 2304;
export const LOCL_PAGES = 64;
export const PINF_UNPACKED_SIZE = 300;

/** 'txt' and 'gfx' are the records of issues 8–13 (SPEC 17.2), presented as articles. */
export type GartVariant = 'current' | 'older' | 'picture' | 'olderPicture' | 'txt' | 'gfx';

const VARIANTS: Record<'current' | 'older' | 'picture' | 'olderPicture', string> = {
  current: 'TEXT,CLIP,PALT,MISC,LOCL',
  older: 'TEXT,CLIP,PALT,MISC',
  picture: 'TEXT,CLIP,PALT,MISC,PINF,PICS,LOCL',
  // Issue 15: picture articles without LOCL.
  olderPicture: 'TEXT,CLIP,PALT,MISC,PINF,PICS',
};

export interface GartChunk {
  tag: string;
  /** Offset of the tag within the container. */
  offset: number;
  /** The u32 length field as stored (PALT's is meaningless, SPEC 7.4). */
  declaredLength: number;
  /** The bytes consumed as chunk data (32 for PALT). */
  data: Uint8Array;
}

/** Framing only: the chunk list, validated to fill the container exactly. */
export interface GartFraming {
  chunks: GartChunk[];
  /** Known tags in order (unknown tags excluded). */
  sequence: string[];
  /** Tags not defined by SPEC 7, skipped using their length field. */
  unknownTags: string[];
  variant: GartVariant;
}

const KNOWN_TAGS = new Set(['TEXT', 'CLIP', 'PALT', 'MISC', 'LOCL', 'PINF', 'PICS']);

/** Walk the chunks of a GART container (SPEC 7.1). */
export function frameGart(container: Uint8Array, where = 'GART'): GartFraming {
  if (!hasMagic(container, 0, 'GART')) throw new GrapevineFormatError(where, 'missing GART magic', 0);
  const chunks: GartChunk[] = [];
  let p = 4;
  while (p < container.length) {
    if (p + 8 > container.length) throw new GrapevineFormatError(where, `truncated chunk header (${container.length - p} bytes left)`, p);
    const tag = tag4(container, p, where);
    if (!/^[A-Z0-9 ]{4}$/.test(tag)) throw new GrapevineFormatError(where, `invalid chunk tag ${JSON.stringify(tag)}`, p);
    const declaredLength = u32(container, p + 4, where);
    const len = tag === 'PALT' ? PALT_SIZE : declaredLength; // SPEC 7.4: always consume 32 bytes
    const data = slice(container, p + 8, len, `${where} ${tag} chunk`);
    if (chunks.some((c) => c.tag === tag)) throw new GrapevineFormatError(where, `duplicate ${tag} chunk`, p);
    chunks.push({ tag, offset: p, declaredLength, data });
    p += 8 + len;
  }
  if (p !== container.length) throw new GrapevineFormatError(where, `chunks end at ${p}, container is ${container.length} bytes`);
  const sequence = chunks.map((c) => c.tag).filter((t) => KNOWN_TAGS.has(t));
  const unknownTags = chunks.map((c) => c.tag).filter((t) => !KNOWN_TAGS.has(t));
  const seq = sequence.join(',');
  const variant = (Object.keys(VARIANTS) as (keyof typeof VARIANTS)[]).find((v) => VARIANTS[v] === seq);
  if (!variant) throw new GrapevineFormatError(where, `unrecognised chunk sequence ${seq}`);
  return { chunks, sequence, unknownTags, variant };
}

export interface ClipSlot {
  slot: number;
  /** Clip file name, or null for an empty slot. Match it case-insensitively. */
  name: string | null;
  /** The slot text as stored (C string in 38). */
  raw: string;
}

export interface ArticlePalette {
  /** Set A, colours 0–7, 0x0RGB: the normal palette. */
  a: number[];
  /** Set B, colours 0–7, 0x0RGB: colour 7's flash partner (SPEC 7.4). */
  b: number[];
}

export interface ArticleMisc {
  /** Raw chunk data: 6 bytes (current/picture variant) or 4 (older). */
  raw: Uint8Array;
  m0: number;
  m1: number;
  /** Absent in the older variant. */
  m2: number | null;
}

export interface LocalPalettes {
  /** Count of bytes before the PPAK stream (SPEC 7.6 observed 4, 8, 12, 20). */
  padding: number;
  /** The bytes before the PPAK stream, kept raw. */
  prefix: Uint8Array;
  /** Whether those bytes are all zero (SPEC 7.6 says they are; one article disagrees). */
  prefixAllZero: boolean;
  /** The unpacked 2,304-byte block, kept for re-analysis. */
  raw: Uint8Array;
  /** The 64-entry page table (0 = use PALT; otherwise slot offset + 1). */
  pageTable: number[];
  /** Page → 8 colours (0x0RGB), for pages with a local palette (SPEC 7.6). */
  pagePalettes: Map<number, number[]>;
  /** Whether the whole unpacked block is zero. */
  allZero: boolean;
}

export interface PictureEntry {
  /** PINF key (observed 0, 2, 4, 6; meaning unknown, OQ-14). */
  key: number;
  /** Offset of the record within the unpacked PICS data. */
  offset: number;
  picture: KlipPicture;
}

export interface GartArticle {
  framing: GartFraming;
  variant: GartVariant;
  /** Packed TEXT stream length. */
  textPackedLength: number;
  /** Unpacked article text, byte-exact (SPEC R4). */
  text: Uint8Array;
  /** The unpacked 912-byte CLIP block. */
  clipBlock: Uint8Array;
  clipSlots: ClipSlot[];
  palette: ArticlePalette;
  /** PALT length field as stored (0x390 observed; ignored). */
  paltDeclaredLength: number;
  misc: ArticleMisc;
  /** Raw LOCL chunk data (packed), or null if the chunk is absent. */
  loclChunk: Uint8Array | null;
  locl: LocalPalettes | null;
  /** Picture pages in PINF order, or null if this isn't a picture article. */
  pictures: PictureEntry[] | null;
}

function ppChunk(chunk: GartChunk, where: string, opts: { expectedLength?: number; maxLength?: number }): Uint8Array {
  if (!powerPackerMagic(chunk.data)) throw new GrapevineFormatError(where, `${chunk.tag} data is not a PowerPacker stream`, chunk.offset + 8);
  return decrunch(chunk.data, { where: `${where} ${chunk.tag}`, ...opts });
}

/** Decode the CLIP block's 24 slots (SPEC 7.3). */
export function parseClipSlots(block: Uint8Array, where = 'CLIP'): ClipSlot[] {
  if (block.length !== CLIP_SLOTS * CLIP_SLOT_SIZE) throw new GrapevineFormatError(where, `unpacked to ${block.length} bytes, expected 912`);
  const slots: ClipSlot[] = [];
  for (let i = 0; i < CLIP_SLOTS; i++) {
    const raw = cString(block.subarray(i * CLIP_SLOT_SIZE, (i + 1) * CLIP_SLOT_SIZE));
    const prefix = `${String(i).padStart(2, '0')} - `;
    // An empty slot reads "NN - "; tolerate a missing trailing space.
    if (!raw.startsWith(prefix) && raw !== prefix.trimEnd()) {
      throw new GrapevineFormatError(where, `slot ${i} reads ${JSON.stringify(raw)}, expected prefix ${JSON.stringify(prefix)}`, i * CLIP_SLOT_SIZE);
    }
    const name = raw.slice(prefix.length).trim();
    slots.push({ slot: i, name: name.length > 0 ? name : null, raw });
  }
  return slots;
}

/** Decode a LOCL chunk's data (SPEC 7.6). */
export function parseLocl(data: Uint8Array, where = 'LOCL'): LocalPalettes {
  const at = indexOfAscii(data, 'PPAK');
  if (at < 0) throw new GrapevineFormatError(where, 'no PPAK stream in chunk');
  // SPEC 7.6 calls these zero padding; issue 21's "Advert Editor Adverts" has
  // non-zero bytes here, so they are kept, not validated.
  const prefix = data.subarray(0, at);
  const raw = decrunch(data.subarray(at), { where, expectedLength: LOCL_UNPACKED_SIZE });
  const pageTable: number[] = [];
  const pagePalettes = new Map<number, number[]>();
  for (let page = 0; page < LOCL_PAGES; page++) {
    const v = u32(raw, 2048 + 4 * page, where);
    pageTable.push(v);
    if (v === 0) continue;
    const off = v - 1;
    if (off % 32 !== 0 || off + 32 > 2048) {
      throw new GrapevineFormatError(where, `page ${page} entry ${v} is not a palette slot offset + 1`, 2048 + 4 * page);
    }
    pagePalettes.set(page, u16Array(raw, off, 8, where));
  }
  return { padding: at, prefix, prefixAllZero: isAllZero(prefix), raw, pageTable, pagePalettes, allZero: isAllZero(raw) };
}

/** Decode a picture article's PINF and PICS chunks (SPEC 7.7). */
export function parsePictures(pinf: GartChunk, pics: GartChunk, where = 'GART'): PictureEntry[] {
  const info = ppChunk(pinf, where, { expectedLength: PINF_UNPACKED_SIZE });
  const data = ppChunk(pics, where, {});
  const entries: PictureEntry[] = [];
  for (let p = 0; ; p += 6) {
    if (p + 2 > info.length) throw new GrapevineFormatError(`${where} PINF`, 'no 0xFFFF terminator', p);
    const key = u16(info, p);
    if (key & 0x8000) break; // 0xFFFF (issues 19–21) or 0x8000 (issue 14): never a column number (SPEC 7.7)
    const offset = u32(info, p + 2, `${where} PINF`);
    const w = `${where} PICS record at ${offset}`;
    if (!hasMagic(data, offset, 'GPAK')) throw new GrapevineFormatError(w, 'missing GPAK magic', offset);
    const len = u32(data, offset + 4, w);
    const record = slice(data, offset, len, w);
    entries.push({ key, offset, picture: decodeKlip(record, w) });
  }
  return entries;
}

/** Fully decode a GART container. */
export function parseGart(container: Uint8Array, where = 'GART'): GartArticle {
  const framing = frameGart(container, where);
  const get = (t: string): GartChunk | undefined => framing.chunks.find((c) => c.tag === t);
  const must = (t: string): GartChunk => {
    const c = get(t);
    if (!c) throw new GrapevineFormatError(where, `missing ${t} chunk`);
    return c;
  };
  const textChunk = must('TEXT');
  const text = ppChunk(textChunk, where, { maxLength: MAX_TEXT_LENGTH });
  const clipBlock = ppChunk(must('CLIP'), where, { expectedLength: CLIP_SLOTS * CLIP_SLOT_SIZE });
  const clipSlots = parseClipSlots(clipBlock, `${where} CLIP`);
  const palt = must('PALT');
  const colours = u16Array(palt.data, 0, 16, `${where} PALT`);
  const palette = { a: colours.slice(0, 8), b: colours.slice(8, 16) };
  const miscChunk = must('MISC');
  const mlen = miscChunk.data.length;
  // SPEC 7.5: 6 bytes in the current variant, 4 in the older one, 2 (m0 only) in some issue 15 articles.
  if (mlen !== 2 && mlen !== 4 && mlen !== 6) throw new GrapevineFormatError(where, `MISC is ${mlen} bytes, expected 2, 4 or 6`, miscChunk.offset);
  const misc: ArticleMisc = {
    raw: miscChunk.data,
    m0: u16(miscChunk.data, 0),
    m1: mlen >= 4 ? u16(miscChunk.data, 2) : 0,
    m2: mlen === 6 ? u16(miscChunk.data, 4) : null,
  };
  const loclC = get('LOCL');
  const locl = loclC ? parseLocl(loclC.data, `${where} LOCL`) : null;
  let pictures: PictureEntry[] | null = null;
  if (framing.variant === 'picture' || framing.variant === 'olderPicture') {
    pictures = parsePictures(must('PINF'), must('PICS'), where);
  }
  return {
    framing,
    variant: framing.variant,
    textPackedLength: textChunk.data.length,
    text,
    clipBlock,
    clipSlots,
    palette,
    paltDeclaredLength: palt.declaredLength,
    misc,
    loclChunk: loclC ? loclC.data : null,
    locl,
    pictures,
  };
}

/** Convert a 12-bit Amiga colour (0x0RGB) to [r, g, b] 8-bit (gun × 17, SPEC 2.3). */
export function amigaColourToRgb(c: number): [number, number, number] {
  return [((c >> 8) & 15) * 17, ((c >> 4) & 15) * 17, (c & 15) * 17];
}
