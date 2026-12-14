/**
 * PowerPacker decruncher for PP20 / PPAK streams (SPEC 4).
 *
 * The stream length must be known from the container: PowerPacker carries no
 * length of its own. Any corrupt stream (bad magic, implausible header, input
 * exhausted, match reaching past the output) throws GrapevineFormatError.
 */
import { GrapevineFormatError } from './errors.js';

/** Default bound on unpacked size (bytes). Every Grapevine stream is well under 1 MiB. */
export const DEFAULT_MAX_UNPACKED = 4 * 1024 * 1024;

export interface DecrunchOptions {
  /** Name of the stream for error messages. */
  where?: string;
  /** Reject streams whose declared unpacked length exceeds this. */
  maxLength?: number;
  /** Require exactly this unpacked length. */
  expectedLength?: number;
}

/**
 * Stream magics. Besides PowerPacker's own PP20/PPAK, Grapevine 8–13 put other
 * four-byte tags in the same place, with the stream unchanged after them
 * (SPEC 17.1): 'TXT!' on article texts, 0x19CCE7A2 and '????' on GrapevineStuff
 * blobs in issues 8–10.
 */
export type PowerPackerMagic = 'PP20' | 'PPAK' | 'TXT!' | 'LSD1' | '????';

/** The magic of a PowerPacker stream, or null if `b` doesn't start with one. */
export function powerPackerMagic(b: Uint8Array): PowerPackerMagic | null {
  if (b.length < 4) return null;
  const t = String.fromCharCode(b[0]!, b[1]!, b[2]!, b[3]!);
  if (t === 'PP20' || t === 'PPAK' || t === 'TXT!' || t === '????') return t;
  if (b[0] === 0x19 && b[1] === 0xcc && b[2] === 0xe7 && b[3] === 0xa2) return 'LSD1';
  return null;
}

export interface PowerPackerHeader {
  magic: PowerPackerMagic;
  /** Offset-width table W[0..3], in bits. */
  widths: [number, number, number, number];
  /** Unpacked length L. */
  unpackedLength: number;
  /** Skip count S. */
  skipBits: number;
  /** Length of the packed bitstream n. */
  packedBits: number;
}

/** Validate and read the fixed fields of a stream without decoding it. */
export function readPowerPackerHeader(stream: Uint8Array, where = 'PowerPacker stream'): PowerPackerHeader {
  const magic = powerPackerMagic(stream);
  if (!magic) throw new GrapevineFormatError(where, 'missing PP20/PPAK magic', 0);
  if (stream.length < 12) throw new GrapevineFormatError(where, `stream of ${stream.length} bytes is too short (minimum 12)`);
  const widths: [number, number, number, number] = [stream[4]!, stream[5]!, stream[6]!, stream[7]!];
  for (const w of widths) {
    if (w < 1 || w > 16) throw new GrapevineFormatError(where, `implausible offset width ${w} in table ${widths.join(',')}`, 4);
  }
  const n = stream.length;
  const unpackedLength = (stream[n - 4]! << 16) | (stream[n - 3]! << 8) | stream[n - 2]!;
  const skipBits = stream[n - 1]!;
  if (skipBits > 31) throw new GrapevineFormatError(where, `implausible skip count ${skipBits}`, n - 1);
  return { magic, widths, unpackedLength, skipBits, packedBits: n - 12 };
}

/** Decrunch one complete PowerPacker stream. */
export function decrunch(stream: Uint8Array, options: DecrunchOptions = {}): Uint8Array {
  const where = options.where ?? 'PowerPacker stream';
  const hdr = readPowerPackerHeader(stream, where);
  const L = hdr.unpackedLength;
  const max = options.maxLength ?? DEFAULT_MAX_UNPACKED;
  if (L > max) throw new GrapevineFormatError(where, `unpacked length ${L} exceeds limit ${max}`);
  if (options.expectedLength !== undefined && L !== options.expectedLength) {
    throw new GrapevineFormatError(where, `unpacked length ${L}, expected ${options.expectedLength}`);
  }
  const W = hdr.widths;
  const out = new Uint8Array(L);
  const start = 8; // first byte of the bitstream
  let pos = stream.length - 4; // one past the last bitstream byte
  let cur = 0; // byte being consumed, LSB first
  let have = 0; // bits left in `cur`

  // Reading bytes backwards and taking bits LSB first is equivalent to the
  // accumulator formulation in SPEC 4.2.
  const read = (m: number): number => {
    let v = 0;
    for (let i = 0; i < m; i++) {
      if (have === 0) {
        if (pos <= start) throw new GrapevineFormatError(where, `ran out of input bits with ${o} bytes still to write`);
        cur = stream[--pos]!;
        have = 8;
      }
      v = (v << 1) | (cur & 1);
      cur >>>= 1;
      have--;
    }
    return v;
  };

  let o = L;
  read(hdr.skipBits);
  while (o > 0) {
    if (read(1) === 0) {
      let t = 1;
      let x: number;
      do {
        x = read(2);
        t += x;
      } while (x === 3);
      if (t > o) throw new GrapevineFormatError(where, `literal run of ${t} overruns output (${o} bytes left)`);
      for (let i = 0; i < t; i++) out[--o] = read(8);
      if (o === 0) break;
    }
    const x = read(2);
    let width = W[x]!;
    let t = x + 2;
    let d: number;
    if (x === 3) {
      if (read(1) === 0) width = 7;
      d = read(width);
      let y: number;
      do {
        y = read(3);
        t += y;
      } while (y === 7);
    } else {
      d = read(width);
    }
    if (t > o) throw new GrapevineFormatError(where, `match of ${t} overruns output (${o} bytes left)`);
    if (o + d >= L) throw new GrapevineFormatError(where, `match offset ${d} reaches past the end of the output at ${o}`);
    for (let i = 0; i < t; i++) {
      o--;
      out[o] = out[o + 1 + d]!;
    }
  }
  return out;
}
