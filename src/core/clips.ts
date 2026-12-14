/**
 * ClipStore, GPK clipart and KLIP pictures (SPEC 8, 7.7).
 */
import { u16, u32, slice, hasMagic, latin1, u16Array, tag4 } from './bytes.js';
import { GrapevineFormatError } from './errors.js';
import { decrunch } from './powerpacker.js';

/** Largest clip accepted: a full 640-pixel row width by 512 rows. */
export const MAX_CLIP_BYTES_PER_ROW = 80;
export const MAX_CLIP_HEIGHT = 512;
/** Largest KLIP picture accepted: 8 bitplanes of 320 × 512 (plus header). */
export const MAX_KLIP_EXPANDED = 68 + 8 * 40 * 512;

export interface RleResult {
  /** Expanded bytes, exactly the computed size. */
  data: Uint8Array;
  /** Input bytes consumed. */
  consumed: number;
  /** Input bytes left unread after the image was complete (SPEC 8.3). */
  leftover: number;
  /** Expanded bytes discarded from the final run, which overshot the size. */
  overrun: number;
}

/**
 * Expand the Grapevine RLE scheme (SPEC 8.3) from `src`.
 *
 * `targetFromHeader` is called once `headerBytes` have been expanded and returns
 * the total expanded size; expansion stops there and later input is ignored.
 * Output never exceeds `maxOutput`. Running out of input before the target is
 * reached is an error.
 */
export function expandRle(
  src: Uint8Array,
  headerBytes: number,
  targetFromHeader: (header: Uint8Array) => number,
  maxOutput: number,
  where = 'RLE stream',
): RleResult {
  let buf = new Uint8Array(headerBytes);
  let len = 0;
  let target = -1; // unknown until the header is expanded
  let i = 0;
  let overrun = 0;
  while (target < 0 || len < target) {
    if (i >= src.length) {
      throw new GrapevineFormatError(where, `input ended after ${len} of ${target < 0 ? `${headerBytes} header` : target} expanded bytes`, i);
    }
    const b = src[i++]!;
    let v = b;
    let n = 1;
    if (b === 0x55) {
      if (i + 2 > src.length) throw new GrapevineFormatError(where, 'run code 0x55 truncated', i - 1);
      n = src[i]! + 1;
      v = src[i + 1]!;
      i += 2;
    }
    while (n > 0) {
      const limit = target < 0 ? headerBytes : target;
      const take = Math.min(n, limit - len);
      buf.fill(v, len, len + take);
      len += take;
      n -= take;
      if (target < 0 && len === headerBytes) {
        // The header words may themselves be run-encoded (SPEC 8.2): only now
        // is the total size known. Bound it before allocating.
        target = targetFromHeader(buf);
        if (target < headerBytes) throw new GrapevineFormatError(where, `header gives total size ${target}, smaller than the header`);
        if (target > maxOutput) throw new GrapevineFormatError(where, `header gives total size ${target}, over the limit ${maxOutput}`);
        const full = new Uint8Array(target);
        full.set(buf);
        buf = full;
      } else if (target >= 0 && len >= target) {
        overrun = n; // rest of the run is surplus
        break;
      }
    }
  }
  return { data: buf, consumed: i, leftover: src.length - i, overrun };
}

/** 1-bit clipart image (SPEC 8.2). */
export interface ClipImage {
  width: number;
  height: number;
  /** Width in bytes, Wb. */
  bytesPerRow: number;
  /** Wb × H bytes, rows top to bottom, MSB = leftmost pixel; set bits are ink. */
  bits: Uint8Array;
  /** Header field F (= 10 + Wb × H). */
  f: number;
  /** Bytes of RLE input after the image was complete. */
  leftover: number;
  /** Expanded bytes beyond the image size, discarded (SPEC 8.3 "left over"). */
  overrun: number;
}

/** Ink test for a 1-bit clip. */
export function clipPixel(img: ClipImage, x: number, y: number): boolean {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return false;
  return ((img.bits[y * img.bytesPerRow + (x >> 3)]! >> (7 - (x & 7))) & 1) === 1;
}

function checkRecord(record: Uint8Array, kind: 'CLIP' | 'KLIP', where: string, expectedLength?: number): void {
  if (!hasMagic(record, 0, 'GPAK')) throw new GrapevineFormatError(where, 'missing GPAK magic', 0);
  const len = u32(record, 4, where);
  if (len !== record.length) throw new GrapevineFormatError(where, `GPAK record length ${len}, but ${record.length} bytes available`, 4);
  if (expectedLength !== undefined && len !== expectedLength) {
    throw new GrapevineFormatError(where, `GPAK record length ${len}, directory says ${expectedLength}`, 4);
  }
  const t = tag4(record, 8, where);
  if (t !== kind) throw new GrapevineFormatError(where, `record tag "${t}", expected "${kind}"`, 8);
}

/** Decode a GPK clipart record ("GPAK" len "CLIP" RLE…), SPEC 8.2–8.3. */
export function decodeGpk(record: Uint8Array, where = 'GPK record'): ClipImage {
  checkRecord(record, 'CLIP', where);
  const maxOut = 6 + MAX_CLIP_BYTES_PER_ROW * MAX_CLIP_HEIGHT;
  const r = expandRle(
    record.subarray(12),
    6,
    (h) => {
      const wb = u16(h, 2) + 1;
      const hh = u16(h, 4) + 1;
      if (wb > MAX_CLIP_BYTES_PER_ROW || hh > MAX_CLIP_HEIGHT) {
        throw new GrapevineFormatError(where, `implausible clip size ${wb * 8} × ${hh}`);
      }
      return 6 + wb * hh;
    },
    maxOut,
    where,
  );
  const f = u16(r.data, 0);
  const bytesPerRow = u16(r.data, 2) + 1;
  const height = u16(r.data, 4) + 1;
  if (f !== 10 + bytesPerRow * height) {
    throw new GrapevineFormatError(where, `size field F = ${f}, expected 10 + ${bytesPerRow} × ${height} = ${10 + bytesPerRow * height}`);
  }
  return { width: bytesPerRow * 8, height, bytesPerRow, bits: r.data.slice(6), f, leftover: r.leftover, overrun: r.overrun };
}

/** Planar picture from a KLIP record (SPEC 7.7). */
export interface KlipPicture {
  width: number;
  height: number;
  /** Number of bitplanes D (low byte of the mode word). */
  depth: number;
  /** Raw mode word (0x4C02 observed). */
  mode: number;
  /** 32 colours, 0x0RGB. */
  palette: number[];
  /** D bitplanes, plane after plane, 40 bytes per row. */
  planes: Uint8Array;
  /** Header field F (= 4 + expanded length). */
  f: number;
  leftover: number;
  overrun: number;
}

/** Decode a KLIP picture record ("GPAK" len "KLIP" RLE…). */
export function decodeKlip(record: Uint8Array, where = 'KLIP record'): KlipPicture {
  checkRecord(record, 'KLIP', where);
  const r = expandRle(
    record.subarray(12),
    2,
    (h) => {
      const f = u16(h, 0);
      if (f < 4 + 68) throw new GrapevineFormatError(where, `size field F = ${f} too small for a picture header`);
      return f - 4;
    },
    MAX_KLIP_EXPANDED,
    where,
  );
  const d = r.data;
  const f = u16(d, 0);
  const mode = u16(d, 2);
  const depth = mode & 0xff;
  if (depth < 1 || depth > 8) throw new GrapevineFormatError(where, `mode word 0x${mode.toString(16)} gives ${depth} bitplanes`);
  const palette = u16Array(d, 4, 32, where);
  const planeBytes = d.length - 68;
  const rowBytes = 40;
  if (planeBytes % (rowBytes * depth) !== 0) {
    throw new GrapevineFormatError(where, `${planeBytes} bitplane bytes do not divide into ${depth} planes of ${rowBytes}-byte rows`);
  }
  const height = planeBytes / (rowBytes * depth);
  return { width: rowBytes * 8, height, depth, mode, palette, planes: d.slice(68), f, leftover: r.leftover, overrun: r.overrun };
}

export interface ClipEntry {
  index: number;
  /** Name from the directory, e.g. "FIST2.GPK". */
  name: string;
  /** Offset of the record within the unpacked ClipStore. */
  offset: number;
  length: number;
  /** The GPK record bytes. */
  record: Uint8Array;
}

export interface ClipStore {
  /** Unpacked size of the ClipStore. */
  unpackedLength: number;
  clips: ClipEntry[];
  /** Case-insensitive lookup (SPEC 7.3). */
  find(name: string): ClipEntry | undefined;
}

/** Parse the ClipStore file (one PowerPacker stream, SPEC 8.1). Records are not decoded. */
export function parseClipStore(file: Uint8Array, where = 'ClipStore'): ClipStore {
  const data = decrunch(file, { where: `${where} (PowerPacker)` });
  const n = u16(data, 0, where);
  slice(data, 2, n * 40, where);
  const clips: ClipEntry[] = [];
  const byName = new Map<string, ClipEntry>();
  for (let i = 0; i < n; i++) {
    const e = 2 + 40 * i;
    const offset = u32(data, e, where);
    const length = u32(data, e + 4, where);
    const rawName = data.subarray(e + 8, e + 40);
    const nul = rawName.indexOf(0);
    const name = latin1(nul < 0 ? rawName : rawName.subarray(0, nul)).replace(/ +$/, '');
    if (name.length === 0) throw new GrapevineFormatError(where, `clip ${i} has an empty name`, e + 8);
    if (offset < 2 + 40 * n) throw new GrapevineFormatError(where, `clip ${i} "${name}" offset ${offset} lies inside the directory`, e);
    const record = slice(data, offset, length, `${where} clip ${i} "${name}"`);
    const key = name.toUpperCase();
    if (byName.has(key)) throw new GrapevineFormatError(where, `duplicate clip name "${name}"`, e + 8);
    const entry: ClipEntry = { index: i, name, offset, length, record };
    clips.push(entry);
    byName.set(key, entry);
  }
  return {
    unpackedLength: data.length,
    clips,
    find: (name: string) => byName.get(name.trim().toUpperCase()),
  };
}

/** Decode a ClipStore entry, checking that the record length matches the directory. */
export function decodeClipEntry(entry: ClipEntry): ClipImage {
  const where = `clip "${entry.name}"`;
  checkRecord(entry.record, 'CLIP', where, entry.length);
  return decodeGpk(entry.record, where);
}
