import { GrapevineFormatError } from './errors.js';

/** Big-endian readers with bounds checks (SPEC 2.3). */
export function u8(b: Uint8Array, off: number, where = 'data'): number {
  if (off < 0 || off >= b.length) throw new GrapevineFormatError(where, `read of u8 beyond end (length ${b.length})`, off);
  return b[off]!;
}

export function u16(b: Uint8Array, off: number, where = 'data'): number {
  if (off < 0 || off + 2 > b.length) throw new GrapevineFormatError(where, `read of u16 beyond end (length ${b.length})`, off);
  return (b[off]! << 8) | b[off + 1]!;
}

export function u24(b: Uint8Array, off: number, where = 'data'): number {
  if (off < 0 || off + 3 > b.length) throw new GrapevineFormatError(where, `read of u24 beyond end (length ${b.length})`, off);
  return (b[off]! << 16) | (b[off + 1]! << 8) | b[off + 2]!;
}

export function u32(b: Uint8Array, off: number, where = 'data'): number {
  if (off < 0 || off + 4 > b.length) throw new GrapevineFormatError(where, `read of u32 beyond end (length ${b.length})`, off);
  return ((b[off]! << 24) >>> 0) + ((b[off + 1]! << 16) | (b[off + 2]! << 8) | b[off + 3]!);
}

export function i32(b: Uint8Array, off: number, where = 'data'): number {
  return u32(b, off, where) | 0;
}

/** Bounds-checked sub-view (no copy). */
export function slice(b: Uint8Array, off: number, len: number, where = 'data'): Uint8Array {
  if (off < 0 || len < 0 || off + len > b.length) {
    throw new GrapevineFormatError(where, `range ${off}+${len} exceeds length ${b.length}`, off);
  }
  return b.subarray(off, off + len);
}

/** ISO-8859-1 decode: each byte is one code point. */
export function latin1(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]!);
  return s;
}

/** Four ASCII bytes as a string (for tags and magics). */
export function tag4(b: Uint8Array, off: number, where = 'data'): string {
  return latin1(slice(b, off, 4, where));
}

export function hasMagic(b: Uint8Array, off: number, magic: string): boolean {
  if (off < 0 || off + magic.length > b.length) return false;
  for (let i = 0; i < magic.length; i++) if (b[off + i] !== magic.charCodeAt(i)) return false;
  return true;
}

/** Index of the first occurrence of an ASCII needle at or after `from`, or -1. */
export function indexOfAscii(b: Uint8Array, needle: string, from = 0): number {
  outer: for (let i = from; i + needle.length <= b.length; i++) {
    for (let j = 0; j < needle.length; j++) if (b[i + j] !== needle.charCodeAt(j)) continue outer;
    return i;
  }
  return -1;
}

export function isAllZero(b: Uint8Array): boolean {
  for (let i = 0; i < b.length; i++) if (b[i] !== 0) return false;
  return true;
}

/** Fixed text n: ISO-8859-1, padded with spaces (SPEC 2.3). Trailing spaces and NULs removed. */
export function fixedText(b: Uint8Array): string {
  let end = b.length;
  while (end > 0 && (b[end - 1] === 0x20 || b[end - 1] === 0)) end--;
  return latin1(b.subarray(0, end));
}

/** C string in n: text up to the first NUL; later bytes are ignored (SPEC 2.3). */
export function cString(b: Uint8Array): string {
  const nul = b.indexOf(0);
  return latin1(nul < 0 ? b : b.subarray(0, nul));
}

/** Read `count` big-endian u16 values. */
export function u16Array(b: Uint8Array, off: number, count: number, where = 'data'): number[] {
  slice(b, off, count * 2, where);
  const out: number[] = [];
  for (let i = 0; i < count; i++) out.push((b[off + 2 * i]! << 8) | b[off + 2 * i + 1]!);
  return out;
}
