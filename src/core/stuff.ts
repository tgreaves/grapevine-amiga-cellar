/**
 * GrapevineStuff blobs and raw screens (SPEC 10).
 */
import { u32, slice, u16Array } from './bytes.js';
import { GrapevineFormatError } from './errors.js';
import { decrunch, powerPackerMagic, readPowerPackerHeader } from './powerpacker.js';

export interface StuffBlob {
  index: number;
  offset: number;
  /** Packed length. */
  length: number;
  /** The PowerPacker stream. */
  packed: Uint8Array;
  /** Declared unpacked length (from the stream trailer). */
  unpackedLength: number;
}

/** Parse the GrapevineStuff blob table (SPEC 10.1). Blobs are not unpacked. */
export function parseStuff(file: Uint8Array, where = 'GrapevineStuff'): StuffBlob[] {
  const first = u32(file, 0, where);
  if (first === 0 || first % 8 !== 0) throw new GrapevineFormatError(where, `first offset ${first} is not a non-zero multiple of 8`, 0);
  const n = first / 8;
  if (first > file.length) throw new GrapevineFormatError(where, `table of ${n} entries runs past the file (${file.length} bytes)`);
  const blobs: StuffBlob[] = [];
  for (let i = 0; i < n; i++) {
    const offset = u32(file, 8 * i, where);
    const length = u32(file, 8 * i + 4, where);
    const w = `${where} blob ${i}`;
    if (offset < first) throw new GrapevineFormatError(w, `offset ${offset} lies inside the blob table`, 8 * i);
    const packed = slice(file, offset, length, w);
    // Blobs are normally PowerPacked; issue 16 stores one screen uncompressed (SPEC 10.1).
    const unpackedLength = powerPackerMagic(packed) ? readPowerPackerHeader(packed, w).unpackedLength : length;
    blobs.push({ index: i, offset, length, packed, unpackedLength });
  }
  return blobs;
}

export function unpackStuffBlob(blob: StuffBlob, where = `GrapevineStuff blob ${blob.index}`): Uint8Array {
  if (!powerPackerMagic(blob.packed)) return blob.packed.slice(); // stored uncompressed
  return decrunch(blob.packed, { where });
}

export interface ScreenGeometry {
  width: number;
  height: number;
  /** Bitplanes D; the palette has 2^D colours. */
  depth: number;
}

export interface RawScreen extends ScreenGeometry {
  /** 2^D colours, 0x0RGB. */
  palette: number[];
  /** D bitplanes, plane after plane, (W/8) × H bytes each. */
  planes: Uint8Array;
}

/** Expected size of a raw screen with the given geometry (SPEC 10.3). */
export function rawScreenSize(g: ScreenGeometry): number {
  return 2 * (1 << g.depth) + g.depth * (g.width / 8) * g.height;
}

/** Decode a raw screen. Geometry comes from the issue profile (SPEC 10.3). */
export function decodeScreen(data: Uint8Array, g: ScreenGeometry, where = 'screen'): RawScreen {
  if (g.width % 8 !== 0 || g.width <= 0 || g.height <= 0 || g.depth < 1 || g.depth > 8) {
    throw new GrapevineFormatError(where, `invalid geometry ${g.width} × ${g.height} × ${g.depth}`);
  }
  const want = rawScreenSize(g);
  if (data.length !== want) {
    throw new GrapevineFormatError(where, `${data.length} bytes, but ${g.width} × ${g.height} in ${g.depth} planes needs ${want}`);
  }
  const colours = 1 << g.depth;
  return { ...g, palette: u16Array(data, 0, colours, where), planes: data.slice(2 * colours) };
}

/** Colour index of pixel (x, y): Σ bit(plane d) × 2^d (SPEC 10.3). */
export function screenPixel(s: { width: number; height: number; depth: number; planes: Uint8Array }, x: number, y: number): number {
  const rowBytes = s.width / 8;
  const planeSize = rowBytes * s.height;
  const byte = y * rowBytes + (x >> 3);
  const bit = 7 - (x & 7);
  let v = 0;
  for (let d = 0; d < s.depth; d++) v |= ((s.planes[d * planeSize + byte]! >> bit) & 1) << d;
  return v;
}

/** Convert planar data to one colour index per pixel (W × H bytes). */
export function planarToIndexed(s: { width: number; height: number; depth: number; planes: Uint8Array }): Uint8Array {
  const out = new Uint8Array(s.width * s.height);
  const rowBytes = s.width / 8;
  const planeSize = rowBytes * s.height;
  for (let y = 0; y < s.height; y++) {
    for (let xb = 0; xb < rowBytes; xb++) {
      for (let d = 0; d < s.depth; d++) {
        const b = s.planes[d * planeSize + y * rowBytes + xb]!;
        if (b === 0) continue;
        const base = y * s.width + xb * 8;
        for (let bit = 0; bit < 8; bit++) if ((b >> (7 - bit)) & 1) out[base + bit]! |= 1 << d;
      }
    }
  }
  return out;
}

export interface ProtrackerModule {
  /** Song title: the first 20 bytes, up to the first NUL. */
  title: string;
  /** The 4-byte signature at offset 1080 ("M.K." for 31-instrument Protracker). */
  signature: string;
  bytes: Uint8Array;
}

/** Describe a module blob. Doesn't validate beyond its size (SPEC 10.3: modules are [I]). */
export function describeModule(data: Uint8Array, where = 'module'): ProtrackerModule {
  if (data.length < 1084) throw new GrapevineFormatError(where, `${data.length} bytes is too short for a Protracker module`);
  let title = '';
  for (let i = 0; i < 20 && data[i] !== 0; i++) title += String.fromCharCode(data[i]!);
  let signature = '';
  for (let i = 1080; i < 1084; i++) signature += String.fromCharCode(data[i]!);
  return { title, signature, bytes: data };
}
