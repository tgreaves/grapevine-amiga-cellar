/**
 * Decrunchers for the self-booting programs of issues 1–4 (SPEC 19.1):
 * "Double Action v1.0" (issues 1–3: an LZ pass, then a byte run-length pass,
 * both backwards) and "DEFJAM" (issue 4: LZ with a 256-byte literal table,
 * then a $89 run-length pass). A port of research/issues1-4/gv14unpack.py,
 * which matched an emulator run byte for byte.
 */
import { loadViewer } from './viewer.js';

export interface DemoImage {
  /** Absolute address of the image's first byte. */
  load: number;
  image: Uint8Array;
  entry: number;
}

const u32 = (b: Uint8Array, o: number) => ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0;
const s16 = (b: Uint8Array, o: number) => { const v = (b[o]! << 8) | b[o + 1]!; return v & 0x8000 ? v - 0x10000 : v; };
const u16 = (b: Uint8Array, o: number) => (b[o]! << 8) | b[o + 1]!;
const hex = (s: string) => Uint8Array.from(s.match(/../g)!, (h) => parseInt(h, 16));
function indexOf(hay: Uint8Array, needle: Uint8Array, from = 0, to = hay.length): number {
  outer: for (let i = from; i + needle.length <= to; i++) {
    for (let k = 0; k < needle.length; k++) if (hay[i + k] !== needle[k]) continue outer;
    return i;
  }
  return -1;
}
const same = (a: Uint8Array, at: number, b: Uint8Array) => indexOf(a, b, at, at + b.length) === at;
const fail = (msg: string): never => { throw new Error(`demo decruncher: ${msg}`); };

// ---------------------------------------------------------------- Double Action v1.0

const DA_PROLOGUE = hex('47f900dff000377c4000009a377c');
const DA_SIGNATURE = Uint8Array.from(' Double Action v1.0 ', (c) => c.charCodeAt(0));

/** Backwards longword bit reader, MSB first, sentinel-terminated (lsl.l / roxl.l). */
class DaBits {
  private pos: number;
  private buf: number;
  ended = false;
  constructor(private src: Uint8Array, private lo: number, hi: number) {
    this.pos = hi - 4;
    this.buf = u32(src, this.pos);
  }
  get(n: number): number {
    let v = 0;
    for (let i = 0; i < n; i++) {
      let carry = this.buf >>> 31;
      this.buf = (this.buf << 1) >>> 0;
      if (this.buf === 0) {
        if (this.pos === this.lo) { this.ended = true; throw END; }
        this.pos -= 4;
        const w = u32(this.src, this.pos);
        carry = w >>> 31;
        this.buf = ((w << 1) | 1) >>> 0;
      }
      v = ((v << 1) | carry) & 0xffff;
    }
    return v;
  }
}
const END = new Error('end of stream');

function daLz(packed: Uint8Array, classes: [number, number][], outLen: number): Uint8Array {
  const out = new Uint8Array(outLen);
  let p = outLen;
  const bits = new DaBits(packed, 0, packed.length);
  const three = classes.length === 3;
  const literals = (n: number) => { for (let i = 0; i < n; i++) out[--p] = bits.get(8); };
  const match = (length: number, cls: number) => {
    const [nb, base] = classes[cls]!;
    const off = bits.get(nb) + base;
    if (p + off > outLen) fail('match source above the output');
    for (let i = 0; i < length; i++) { p--; out[p] = out[p + off]!; }
  };
  const sel = () => (bits.get(1) === 0 ? 0 : !three ? 1 : bits.get(1) === 0 ? 1 : 2);
  const literalRun = (c: number) => { literals(c + 1); return bits.get(1) ? 7 : 6; };
  try {
    let group: number | null = null;
    for (;;) {
      if (group === null) {
        const c = bits.get(3);
        if (c < 6) { group = literalRun(c); continue; }
        group = c;
      }
      const g = bits.get(2);
      if (group === 6) {
        if (g === 0) match(2, 0);
        else if (g === 1) match(2, 1);
        else if (g === 2) match(4, three ? sel() : 0);
        else {
          if (bits.get(1) === 0) { group = literalRun(bits.get(3) + 6); continue; }
          const wide = bits.get(1);
          const n = bits.get(wide ? 16 : 10);
          literals(n || 0x10000);
          group = bits.get(1) ? 7 : 6;
          continue;
        }
      } else if (g < 3) {
        if (three) match(3, g);
        else if (g === 0) match(3, 0);
        else match(g === 1 ? 3 : 4, 1);
      } else {
        let h = bits.get(2);
        if (h < 3) match(5 + h, sel());
        else {
          h = bits.get(2);
          if (h < 3) match(8 + h, sel());
          else match(11 + bits.get(8), sel());
        }
      }
      group = null;
    }
  } catch (e) {
    if (e !== END) throw e;
  }
  if (p !== 0) fail(`Double Action LZ pass ended ${p} bytes short`);
  return out;
}

/** Backwards run-length pass: forward-order `v n ESC_RUN` (n × v) and `n ESC_ZERO` (n × 0), n = 0 meaning 256. */
function daRle(data: Uint8Array, outLen: number, escRun: number, escZero: number): Uint8Array {
  const out = new Uint8Array(outLen);
  let q = outLen;
  let i = data.length;
  for (;;) {
    i--;
    if (i < 0) break;
    const d0 = data[i]!;
    if (i === 0) { out[--q] = d0; break; }
    let n: number;
    let v: number;
    if (d0 === escRun) {
      i -= 2;
      if (i < 0) fail('run-length escape crosses the start');
      n = data[i + 1]!; v = data[i]!;
    } else if (d0 === escZero) {
      i -= 1;
      if (i < 0) fail('run-length escape crosses the start');
      n = data[i]!; v = 0;
    } else { out[--q] = d0; continue; }
    n = n || 256;
    q -= n;
    if (q < 0) fail('run-length output overflow');
    out.fill(v, q, q + n);
    if (i === 0) break;
  }
  if (q !== 0) fail(`Double Action run-length pass ended ${q} bytes short`);
  return out;
}

function unpackDoubleAction(code: Uint8Array): DemoImage {
  let base = 0;
  // Issue 3: a memory-check preamble, then the stub proper (its bne.w at +8 branches to it).
  if (same(code, 0, hex('2c780004')) && same(code, 8, hex('6600'))) base = 10 + s16(code, 10);
  if (!same(code, base, DA_PROLOGUE)) fail('unknown Double Action stub');
  const dec = base + 0x30 + s16(code, base + 0x30);
  const P = base + 0x34 + s16(code, base + 0x34) - 0x16;
  const data = base + 0x44 + s16(code, base + 0x44);
  const lzEnd = u32(code, P);
  const packedEnd = u32(code, P + 4);
  const escRun = code[P + 8]!;
  const escZero = code[P + 9]!;
  const packedDest = u32(code, P + 10);
  const finalEnd = u32(code, P + 14);
  const entry = u32(code, P + 18);
  const margin = u32(code, P + 26);
  const nPacked = packedEnd - packedDest;
  if (data !== P + 0x22 || nPacked % 4 !== 0 || data + nPacked > code.length) fail('Double Action parameter block out of range');
  // Issue 1's decoder has a third offset class (343C 0302: move.w #$302,d2).
  const classes: [number, number][] = indexOf(code, hex('343c0302'), dec, P) >= 0 ? [[8, 2], [9, 0x102], [10, 0x302]] : [[7, 2], [8, 0x82]];
  const lz = daLz(code.subarray(data, data + nPacked), classes, lzEnd - packedDest);
  const load = packedDest + margin;
  if (load !== entry) fail('Double Action load address and entry differ');
  return { load, image: daRle(lz, finalEnd - load, escRun, escZero), entry };
}

// ---------------------------------------------------------------- DEFJAM (issue 4)

/** Backwards longword bit reader, LSB first, sentinel-terminated (lsr.l / roxr.l, X = 1). */
class LsbBits {
  private pos: number;
  private buf: number;
  constructor(private src: Uint8Array, end: number) { this.pos = end - 4; this.buf = u32(src, this.pos); }
  bit(): number {
    let c = this.buf & 1;
    this.buf >>>= 1;
    if (this.buf === 0) {
      this.pos -= 4;
      const w = u32(this.src, this.pos);
      c = w & 1;
      this.buf = ((w >>> 1) | 0x80000000) >>> 0;
    }
    return c;
  }
  get(n: number): number { let v = 0; for (let i = 0; i < n; i++) v = (v << 1) | this.bit(); return v; }
}

function defjamLz(packed: Uint8Array, table: Uint8Array, offBits: number): Uint8Array {
  const nOut = u32(packed, packed.length - 4);
  const out = new Uint8Array(nOut);
  let p = nOut;
  const b = new LsbBits(packed, packed.length - 4);
  for (;;) {
    let n = b.get(3);
    if (n === 7) {
      if (b.bit() === 0) n = b.get(2) + 7;
      else {
        n = b.get(8);
        if (n) n += 10;
        else { n = b.get(12); n = n ? n + 0x109 : b.get(15) + 0x110b; }
      }
    }
    for (let i = 0; i < n; i++) {
      let idx: number;
      if (b.bit() === 0) idx = b.get(6) + 8;
      else if (b.bit() === 0) idx = b.get(3);
      else if (b.bit() === 0) idx = b.get(6) + 0x48;
      else idx = b.get(7) + 0x88;
      if (idx > 255) fail('literal index past the table');
      out[--p] = table[idx]!;
    }
    if (p <= 0) break;
    let length: number;
    if (b.bit() === 0) length = b.bit() === 0 ? 3 : 2;
    else {
      const k = b.get(2);
      length = k === 0 ? 4 : k === 1 ? 5 + b.get(1) : k === 2 ? 7 + b.get(3) : 15 + b.get(8);
    }
    const off = b.get(offBits);
    if (off === 0 || p + off > nOut) fail('bad match offset');
    for (let i = 0; i < length; i++) { p--; out[p] = out[p + off]!; }
    if (p <= 0) break;
  }
  if (p !== 0) fail(`DEFJAM LZ overran by ${-p} bytes`);
  return out;
}

/** Forward run-length pass: ESC 00 = one ESC byte; ESC n v (n > 0) = n + 3 copies of v. */
function defjamRle(data: Uint8Array, esc: number, outLen: number): Uint8Array {
  const out = new Uint8Array(outLen);
  let o = 0;
  let i = 0;
  while (i < data.length && o < outLen) {
    let c = data[i++]!;
    if (c === esc) {
      const n = data[i++]!;
      if (n) { c = data[i++]!; out.fill(c, o, Math.min(outLen, o + n + 2)); o += n + 2; }
    }
    if (o < outLen) out[o] = c;
    o++;
  }
  if (o !== outLen) fail(`DEFJAM run-length pass gave ${o} bytes, expected ${outLen}`);
  return out;
}

const DJ_STAGE0 = hex('4df900dff0007e00303c7fff3d4000963d40009a3d40009c3d40009e');
const DJ_SIGNATURE = Uint8Array.from(' DEFJAM ', (c) => c.charCodeAt(0));

function unpackDefjam(code: Uint8Array): DemoImage {
  if (!same(code, 0, DJ_STAGE0)) fail('unknown DEFJAM stub');
  const blk = 0x40 + s16(code, 0x40);
  const blkLen = u16(code, 0x4a) + 1;
  const entry = u32(code, 0x54);
  const packed = 0x5e + s16(code, 0x5e);
  const lzEntry = u16(code, 0x68);
  const b = (off: number) => blk + off;
  const esc = code[b(1)]!;
  const rleOut = u32(code, b(4));
  const rleStop = u32(code, b(0xa));
  const nPacked = u32(code, b(lzEntry + 2));
  const lzOut = u32(code, b(0x5a));
  const table = b(0x60) + s16(code, b(0x60));
  if (u32(code, 0x38) !== 0x7f000 || packed !== blk + blkLen || table + 256 !== packed || entry !== rleOut) fail('DEFJAM stub layout not recognised');
  const widths = new Set([0x10c, 0x13a, 0x15a, 0x168, 0x16e].map((o) => code[b(o) + 1]!));
  if (widths.size !== 1) fail('DEFJAM offset widths differ');
  const lz = defjamLz(code.subarray(packed, packed + nPacked), code.subarray(table, table + 256), [...widths][0]!);
  if (lzOut + lz.length > rleStop) fail('DEFJAM LZ output too long');
  // The stub reads $400 bytes past the LZ output (it stops on the input pointer); the real
  // data ends exactly at rleStop on the output side, so the image is clipped there (SPEC 19.1).
  return { load: rleOut, image: defjamRle(lz, esc, rleStop - rleOut), entry };
}

/** Unpacks an issue 1–4 executable. */
export function unpackDemo(exe: Uint8Array): DemoImage {
  const code = loadViewer(exe).hunks[0]!;
  if (indexOf(code, DA_SIGNATURE) >= 0) return unpackDoubleAction(code);
  if (indexOf(code, DJ_SIGNATURE, 0, 0x80) >= 0) return unpackDefjam(code);
  return fail('unknown cruncher');
}

/** The unpacked program as a memory image from address 0 (these programs use absolute addresses). */
export function demoMemory(exe: Uint8Array, size = 0x80000): Uint8Array {
  const { load, image } = unpackDemo(exe);
  const mem = new Uint8Array(Math.max(size, load + image.length));
  mem.set(image, load);
  return mem;
}
