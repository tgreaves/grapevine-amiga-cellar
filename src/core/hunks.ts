/**
 * AmigaDOS load-file (hunk) parser (SPEC 11.1).
 *
 * Parses HUNK_HEADER and the CODE/DATA/BSS hunks that follow, with their
 * relocation tables. Symbol and debug blocks are skipped. Overlays and
 * external-reference blocks are rejected with a clear error.
 */
import { u16, u32, slice } from './bytes.js';
import { GrapevineFormatError } from './errors.js';

export const HUNK_CODE = 0x3e9;
export const HUNK_DATA = 0x3ea;
export const HUNK_BSS = 0x3eb;
export const HUNK_RELOC32 = 0x3ec;
export const HUNK_RELOC16 = 0x3ed;
export const HUNK_RELOC8 = 0x3ee;
export const HUNK_EXT = 0x3ef;
export const HUNK_SYMBOL = 0x3f0;
export const HUNK_DEBUG = 0x3f1;
export const HUNK_END = 0x3f2;
export const HUNK_HEADER = 0x3f3;
export const HUNK_OVERLAY = 0x3f5;
export const HUNK_BREAK = 0x3f6;
export const HUNK_DREL32 = 0x3f7;
export const HUNK_DREL16 = 0x3f8;
export const HUNK_DREL8 = 0x3f9;
export const HUNK_RELOC32SHORT = 0x3fc;
export const HUNK_RELRELOC32 = 0x3fd;

export type HunkType = 'CODE' | 'DATA' | 'BSS';
export type HunkMemory = 'any' | 'chip' | 'fast' | 'attributes';

export interface Relocation {
  /** Relocation block type (HUNK_RELOC32 etc.). */
  kind: number;
  /** Hunk the patched values point into. */
  targetHunk: number;
  /** Offsets within this hunk's data of the values to patch. */
  offsets: number[];
}

export interface Hunk {
  index: number;
  type: HunkType;
  /** Memory requirement from the header size table. */
  memory: HunkMemory;
  /** Allocation size in bytes, from the header size table. */
  allocSize: number;
  /** Bytes stored in the file (empty for BSS). */
  data: Uint8Array;
  /** File offset of `data`, or null for BSS. */
  dataFileOffset: number | null;
  relocations: Relocation[];
}

export interface LoadFile {
  residentLibraries: string[];
  firstHunk: number;
  lastHunk: number;
  hunks: Hunk[];
}

export function isLoadFile(b: Uint8Array): boolean {
  return b.length >= 4 && b[0] === 0 && b[1] === 0 && b[2] === 0x03 && b[3] === 0xf3;
}

function memoryOf(flags: number): HunkMemory {
  switch (flags) {
    case 0:
      return 'any';
    case 1:
      return 'chip';
    case 2:
      return 'fast';
    default:
      return 'attributes';
  }
}

/** Parse an AmigaDOS load file. */
export function parseHunks(file: Uint8Array, where = 'load file'): LoadFile {
  if (!isLoadFile(file)) throw new GrapevineFormatError(where, 'missing HUNK_HEADER (0x3F3)', 0);
  if (file.length % 4 !== 0) throw new GrapevineFormatError(where, `length ${file.length} is not a multiple of 4`);
  let p = 4;
  const L = (): number => {
    const v = u32(file, p, where);
    p += 4;
    return v;
  };
  const residentLibraries: string[] = [];
  for (;;) {
    const n = L();
    if (n === 0) break;
    const s = slice(file, p, n * 4, where);
    p += n * 4;
    let str = '';
    for (const c of s) if (c !== 0) str += String.fromCharCode(c);
    residentLibraries.push(str);
  }
  const tableSize = L();
  const firstHunk = L();
  const lastHunk = L();
  if (lastHunk < firstHunk || lastHunk - firstHunk + 1 > tableSize || tableSize > 4096) {
    throw new GrapevineFormatError(where, `bad hunk table: size ${tableSize}, first ${firstHunk}, last ${lastHunk}`);
  }
  const count = lastHunk - firstHunk + 1;
  const sizes: { allocSize: number; memory: HunkMemory }[] = [];
  for (let i = 0; i < count; i++) {
    const v = L();
    const flags = v >>> 30;
    if (flags === 3) L(); // extra memory-attribute longword
    sizes.push({ allocSize: (v & 0x3fffffff) * 4, memory: memoryOf(flags) });
  }

  const hunks: Hunk[] = [];
  let current: Hunk | null = null;
  const finish = () => {
    if (current) hunks.push(current);
    current = null;
  };
  while (p < file.length) {
    const raw = L();
    const type = raw & 0x3fffffff;
    switch (type) {
      case HUNK_CODE:
      case HUNK_DATA:
      case HUNK_BSS: {
        // HUNK_END is optional between hunks: LoadSeg starts a new hunk at the
        // next CODE/DATA/BSS block (GV20's crunched header relies on this).
        finish();
        const idx = hunks.length;
        const info = sizes[idx];
        if (!info) throw new GrapevineFormatError(where, `more hunks than the header declares (${count})`, p - 4);
        const longs = L();
        const t: HunkType = type === HUNK_CODE ? 'CODE' : type === HUNK_DATA ? 'DATA' : 'BSS';
        let data: Uint8Array = new Uint8Array(0);
        let dataFileOffset: number | null = null;
        if (t !== 'BSS') {
          if (longs * 4 > info.allocSize) {
            throw new GrapevineFormatError(where, `hunk ${idx}: ${longs * 4} data bytes exceed allocation ${info.allocSize}`, p - 4);
          }
          data = slice(file, p, longs * 4, where);
          dataFileOffset = p;
          p += longs * 4;
        }
        current = { index: idx, type: t, memory: info.memory, allocSize: info.allocSize, data, dataFileOffset, relocations: [] };
        break;
      }
      case HUNK_RELOC32:
      case HUNK_RELOC16:
      case HUNK_RELOC8:
      case HUNK_DREL32:
      case HUNK_DREL16:
      case HUNK_DREL8: {
        const h = current as Hunk | null;
        if (!h) throw new GrapevineFormatError(where, `relocation block outside a hunk`, p - 4);
        for (;;) {
          const n = L();
          if (n === 0) break;
          const target = L();
          if (target >= count) throw new GrapevineFormatError(where, `hunk ${h.index}: relocation to missing hunk ${target}`, p - 4);
          const offsets: number[] = [];
          for (let i = 0; i < n; i++) offsets.push(L());
          h.relocations.push({ kind: type, targetHunk: target, offsets });
        }
        break;
      }
      case HUNK_RELOC32SHORT:
      case HUNK_RELRELOC32: {
        const h = current as Hunk | null;
        if (!h) throw new GrapevineFormatError(where, `relocation block outside a hunk`, p - 4);
        let words = 0;
        const W = (): number => {
          const v = u16(file, p, where);
          p += 2;
          words++;
          return v;
        };
        for (;;) {
          const n = W();
          if (n === 0) break;
          const target = W();
          if (target >= count) throw new GrapevineFormatError(where, `hunk ${h.index}: relocation to missing hunk ${target}`, p - 2);
          const offsets: number[] = [];
          for (let i = 0; i < n; i++) offsets.push(W());
          h.relocations.push({ kind: type, targetHunk: target, offsets });
        }
        if (words % 2 === 1) p += 2;
        break;
      }
      case HUNK_SYMBOL: {
        for (;;) {
          const n = L() & 0xffffff;
          if (n === 0) break;
          p += n * 4 + 4;
        }
        break;
      }
      case HUNK_DEBUG: {
        const n = L();
        p += n * 4;
        break;
      }
      case HUNK_END:
        if (!current) throw new GrapevineFormatError(where, 'HUNK_END without a hunk', p - 4);
        finish();
        break;
      case HUNK_BREAK:
      case HUNK_OVERLAY:
        throw new GrapevineFormatError(where, `overlaid load files are not supported (block 0x${type.toString(16)})`, p - 4);
      case HUNK_EXT:
        throw new GrapevineFormatError(where, 'HUNK_EXT in a load file is not supported', p - 4);
      default:
        throw new GrapevineFormatError(where, `unknown hunk block type 0x${type.toString(16)}`, p - 4);
    }
    if (p > file.length) throw new GrapevineFormatError(where, 'block runs past the end of the file', p);
  }
  if (current) finish(); // tolerate a missing final HUNK_END
  if (hunks.length !== count) throw new GrapevineFormatError(where, `file holds ${hunks.length} hunks, header declares ${count}`);
  return { residentLibraries, firstHunk, lastHunk, hunks };
}
