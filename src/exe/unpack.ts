/**
 * Decruncher for crunched Grapevine viewers (GV20), SPEC 11.4.
 * A port of the 68000 decruncher in the crunched file's final hunk
 * (offsets 0x0000–0x01D6), and of its hunk relocator.
 */

export interface UnpackedHunk {
  data: Uint8Array;
  /** target hunk → byte offsets of longwords to relocate */
  relocs: Map<number, number[]>;
}

const M32 = 0xffffffff;

/**
 * Unpacks the stream held in the decruncher hunk `code` (header at 0x1F0).
 * Returns the raw unpacked bytes (hunk data followed by relocation info).
 */
export function decrunchStream(code: Uint8Array): Uint8Array {
  const view = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const hdr = headerOffset(code);
  // Two crunchers occur (SPEC 11.4): Huffman/LZ (GV19–GV21) and plain LZ (Gv18),
  // told apart by the instruction after the bit-buffer set-up.
  if (view.getUint16(0x22) === 0x7800) return decrunchLz(code, hdr);
  const total = view.getUint32(hdr);
  const packed = view.getUint32(hdr + 4);
  const start = hdr + 8;
  if (start + packed > code.length) throw new Error('crunched stream: packed size exceeds hunk');
  // Working memory: the packed data at `start`, unpacked backwards in place,
  // followed by the decruncher's table workspace (a6) after the output end.
  const mem = new Uint8Array(start + total + 0x600);
  mem.set(code.subarray(0, start + packed));
  const rw = (a: number) => (mem[a] << 8) | mem[a + 1];
  const ww = (a: number, v: number) => { mem[a] = (v >> 8) & 0xff; mem[a + 1] = v & 0xff; };
  let a1 = start + total;
  let a2 = start + packed;
  const a6 = a1 + 2;
  const nextWord = () => { a2 -= 2; if (a2 < 0) throw new Error('crunched stream: out of data'); return rw(a2); };

  a2 -= 2;
  const first = rw(a2);
  a2 -= 4;
  let d6 = ((rw(a2) << 16) | rw(a2 + 2)) >>> 0;
  let d7 = 16 - first;
  d6 = (d6 >>> d7) >>> 0;
  d7 = first;
  const d3 = 16;

  const rol = (v: number, r: number) => (r ? (((v << r) | (v >>> (32 - r))) >>> 0) : v);
  const ror = (v: number, r: number) => (r ? (((v >>> r) | (v << (32 - r))) >>> 0) : v);

  /** 0xE8: read n bits. */
  const readBits = (n: number): number => {
    const d0 = d6 & 0xffff;
    d6 = (d6 >>> n) >>> 0;
    d7 -= n;
    if (d7 <= 0) {
      d7 += d3;
      d6 = ror(d6, d7 & 31);
      d6 = ((d6 & 0xffff0000) | nextWord()) >>> 0;
      d6 = rol(d6, d7 & 31);
    }
    return d0 & ((1 << n) - 1);
  };

  /** 0xBC: decode one Huffman symbol using limits at a4 and symbols at a0. */
  const decode = (a4: number, a0: number): number => {
    let d1 = 0;
    for (;;) {
      let x: number;
      d7 -= 1;
      if (d7 === 0) {
        d7 = 16;
        const d0 = d6 & 0xffff;
        d6 = (d6 >>> 1) >>> 0;
        d6 = ((d6 << 16) | (d6 >>> 16)) >>> 0;
        d6 = ((d6 & 0xffff0000) | nextWord()) >>> 0;
        d6 = ((d6 << 16) | (d6 >>> 16)) >>> 0;
        x = d0 & 1;
      } else {
        x = d6 & 1;
        d6 = (d6 >>> 1) >>> 0;
      }
      d1 = ((d1 << 1) | x) & 0xffff;
      const limit = rw(a4);
      a4 += 2;
      if (!(limit <= d1)) break;
    }
    d1 = (d1 + rw(a4 + 0x3e)) & 0xffff;
    d1 = (d1 * 2) & 0xffff;
    const off = d1 >= 0x8000 ? d1 - 0x10000 : d1;
    return rw(a0 + off);
  };

  /** 0x120: read a code table. */
  const readTable = (a0: number, a4: number, width: number) => {
    let d5 = readBits(4) - 1;
    let d4 = 0;
    let sum = 0;
    while (d5 >= 0) {
      d4++;
      const v = readBits(Math.min(d4, width));
      ww(a0, v); a0 += 2; sum += v; d5--;
    }
    let n = (sum - 1) & 0xffff;
    if (n >= 0x8000) n -= 0x10000;
    while (n >= 0) { ww(a4, readBits(width)); a4 += 2; n--; }
  };

  /** 0x158: build decoding limits. */
  const build = (a3: number, a4: number) => {
    ww(a4, 0); a4 += 2;
    let d2 = 0;
    let acc = 0;
    for (let i = 0; i < 15; i++) {
      const d6w = rw(a3); a3 += 2;
      ww(a4 + 0x40, acc);
      const d0 = (rw(a4 - 2) * 2) & 0xffff;
      ww(a4 + 0x40, (rw(a4 + 0x40) - d0) & 0xffff);
      acc = (acc + d6w) & 0xffff;
      d2 = (d2 + d6w) & 0xffff;
      ww(a4, d2); a4 += 2;
      d2 = (d2 << 1) & 0xffff;
    }
  };

  for (;;) {
    for (let k = 0; k < 16; k++) ww(a6 + 0x49e + 2 * k, 0);
    readTable(a6 + 0x4be, a6 + 0x9e, 9);
    readTable(a6 + 0x49e, a6 + 0x80, 4);
    build(a6 + 0x4be, a6 - 2);
    build(a6 + 0x49e, a6 + 0x1e);
    let d5 = readBits(16);
    for (;;) {
      const sym = decode(a6, a6 + 0x9e);
      if (sym & 0x100) {
        mem[--a1] = sym & 0xff;
      } else {
        const len = sym;
        const k = decode(a6 + 0x20, a6 + 0x80);
        const bits = k === 0 ? 1 : k;
        const top = k === 0 ? 16 : k;
        let v = (readBits(bits) | (1 << (top & 31))) & 0xffff;
        if (v >= 0x8000) v -= 0x10000;
        let a3 = a1 + 1 + v;
        for (let i = 0; i < len + 3; i++) mem[--a1] = mem[--a3];
      }
      if (a1 < start) throw new Error('crunched stream: output overrun');
      if (--d5 < 0) break;
    }
    if (!readBits(1)) break;
  }
  if (a1 !== start) throw new Error('crunched stream: length mismatch');
  return mem.slice(start, start + total);
}

/** Splits the unpacked stream into hunks and parses the relocations (0x18C–0x1D6). */
export function splitHunks(raw: Uint8Array, hunkLongs: number[]): UnpackedHunk[] {
  const view = new DataView(raw.buffer, raw.byteOffset, raw.byteLength);
  const hunks: UnpackedHunk[] = [];
  let p = 0;
  for (const n of hunkLongs) {
    hunks.push({ data: raw.slice(p, p + n * 4), relocs: new Map() });
    p += n * 4;
  }
  const word = () => { const v = view.getUint16(p); p += 2; return v; };
  for (;;) {
    const h = word();
    if (h & 0x8000) break;
    if (h >= hunks.length) throw new Error(`crunched relocs: bad hunk ${h}`);
    for (;;) {
      const count = word();
      if (count === 0) break;
      const target = word();
      let off = 0;
      const list = hunks[h].relocs.get(target) ?? [];
      for (let i = 0; i < count; i++) {
        let d = word();
        if (d === 0) { d = view.getUint32(p); p += 4; }
        off += d * 2;
        list.push(off);
      }
      hunks[h].relocs.set(target, list);
    }
  }
  return hunks;
}

/** The stream header: the target of the stub's first instruction, `lea hdr(pc),a2`. */
export function headerOffset(code: Uint8Array): number {
  const view = new DataView(code.buffer, code.byteOffset, code.byteLength);
  if (view.getUint16(0) !== 0x45fa) throw new Error('crunched viewer: unexpected decruncher stub');
  return 2 + view.getInt16(2);
}

/**
 * The plain LZ decruncher of Gv18 (its final hunk, 0x0000–0x00D8). Backwards and
 * in place like the Huffman one, with the same bit reader. A set flag bit is a
 * literal byte; otherwise a prefix-coded length (special value 0x16 = a run of
 * 15 + n literals) and a prefix-coded distance select a copy of length + 1 bytes.
 */
function decrunchLz(code: Uint8Array, hdr: number): Uint8Array {
  const view = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const total = view.getUint32(hdr);
  const packed = view.getUint32(hdr + 4);
  const start = hdr + 8;
  if (start + packed > code.length) throw new Error('crunched stream: packed size exceeds hunk');
  const mem = new Uint8Array(start + total + 16);
  mem.set(code.subarray(0, start + packed));
  const rw = (a: number) => (mem[a] << 8) | mem[a + 1];
  let a1 = start + total;
  let a2 = start + packed;
  const nextWord = () => { a2 -= 2; if (a2 < 0) throw new Error('crunched stream: out of data'); return rw(a2); };
  a2 -= 2;
  const first = rw(a2);
  a2 -= 4;
  let d6 = ((rw(a2) << 16) | rw(a2 + 2)) >>> 0;
  let d7 = 16 - first;
  d6 = (d6 >>> d7) >>> 0;
  d7 = first;
  const bit = (): number => {
    let x: number;
    d7 -= 1;
    if (d7 === 0) {
      d7 = 16;
      x = d6 & 1;
      d6 = (d6 >>> 1) >>> 0;
      d6 = ((d6 << 16) | (d6 >>> 16)) >>> 0;
      d6 = ((d6 & 0xffff0000) | nextWord()) >>> 0;
      d6 = ((d6 << 16) | (d6 >>> 16)) >>> 0;
    } else {
      x = d6 & 1;
      d6 = (d6 >>> 1) >>> 0;
    }
    return x;
  };
  const bits = (n: number): number => {
    const d0 = d6 & 0xffff;
    d6 = (d6 >>> n) >>> 0;
    d7 -= n;
    if (d7 <= 0) {
      d7 += 16;
      const r = d7 & 31;
      if (r) d6 = ((d6 >>> r) | (d6 << (32 - r))) >>> 0;
      d6 = ((d6 & 0xffff0000) | nextWord()) >>> 0;
      if (r) d6 = ((d6 << r) | (d6 >>> (32 - r))) >>> 0;
    }
    return d0 & ((1 << n) - 1);
  };
  while (a1 > start) {
    let literals = -1;
    if (bit()) literals = 0;
    else {
      let n: number;
      let run: number;
      if (!bit()) { n = 1; run = 1; } else if (!bit()) { n = 2; run = 3; } else if (!bit()) { n = 4; run = 7; } else { n = 8; run = 0x17; }
      run += bits(n);
      if (run === 0x16) literals = 0xe + (bit() ? bits(5) : bits(14));
      else {
        if (run > 0x16) run -= 1;
        let base: number;
        if (!bit()) { n = 9; base = 0x20; } else if (!bit()) { n = 5; base = 0; } else { n = 14; base = 0x220; }
        let d = (bits(n) + base) & 0xffff;
        if (d >= 0x8000) d -= 0x10000;
        let a3 = a1 + d;
        for (let i = 0; i <= run; i++) mem[--a1] = mem[--a3];
      }
    }
    for (let i = 0; i <= literals; i++) mem[--a1] = bits(8);
    if (a1 < start) throw new Error('crunched stream: output overrun');
  }
  if (a1 !== start) throw new Error('crunched stream: length mismatch');
  return mem.slice(start, start + total);
}

/**
 * Hunk longword counts from the decruncher's table: the `slots` longwords
 * just before the header, one per hunk the load file declares besides the
 * stub and the packer (5 in gv13–gv21, 4 in gv8–gv12); a zero ends it early
 * (the BSS hunk of gv13 onwards).
 */
export function hunkSizes(code: Uint8Array, slots = 5): number[] {
  const view = new DataView(code.buffer, code.byteOffset, code.byteLength);
  const sizes: number[] = [];
  for (let o = headerOffset(code) - 4 * slots, k = 0; k < slots && o + 4 <= code.length; o += 4, k++) {
    const n = view.getUint32(o);
    if (n === 0) break;
    sizes.push(n);
  }
  return sizes;
}

void M32;
