/**
 * The original viewer program (GV20/GV21) as a source of interface assets:
 * fonts and glyph tables (hunk 2), copper list and control panels (hunk 1),
 * and the embedded index article (hunk 2 + 0x1052E). SPEC 11, 12.3–12.5.
 */
import { decrunchStream, hunkSizes, splitHunks } from './unpack.js';
import { decrunch } from '../core/powerpacker.js';

export interface ViewerProgram {
  hunks: Uint8Array[];
  /** hunk index → (target hunk → reloc offsets) */
  relocs: Map<number, number>[] | Map<number, number[]>[];
  crunched: boolean;
}

export type RequesterName =
  | 'music' | 'goto' | 'quit' | 'output' | 'saving' | 'printing'
  | 'continueSearch' | 'searching' | 'search' | 'notFound' | 'message';

/**
 * Requesters are recognised by their own text (SPEC 12.6), so the loader
 * needs no per-build code offsets. Order matters: more specific first.
 */
const REQUESTER_TITLES: [RequesterName, string][] = [
  ['continueSearch', 'OK TO CONTINUE'], ['quit', 'OK TO'], ['music', 'SELECT MUSIC'], ['music', 'CHOOSE MUSIC'],
  ['search', 'ENTER TEXT'], ['goto', 'ENTER PAGE'], ['message', 'ERROR'],
  ['notFound', 'Search string not found'], ['printing', 'PRINTING ARTICLE'],
  ['saving', 'SAVING ARTICLE'], ['output', 'OUTPUT ARTICLE'], ['searching', 'SEARCHING'],
];

export interface ViewerAssets {
  h1: Uint8Array;
  h2: Uint8Array;
  h3: Uint8Array;
  /** Requester definitions (hunk 3 offsets) and their tile sheet. */
  requesters: Record<RequesterName, number>;
  tiles: number;
  /** Offsets of the two control panels in hunk 1. */
  panels: [number, number];
  /** Panel-band palette (32 colours) with colour 0 to be replaced by the page background. */
  panelPalette: number[];
  /** The embedded index article (GART container bytes). */
  indexGart: Uint8Array;
}

const HUNK_HEADER = 0x3f3;
const HUNK_CODE = 0x3e9;
const HUNK_DATA = 0x3ea;
const HUNK_BSS = 0x3eb;
const HUNK_RELOC32 = 0x3ec;
const HUNK_SYMBOL = 0x3f0;
const HUNK_END = 0x3f2;

interface RawHunk { type: number; data: Uint8Array; relocs: Map<number, number[]> }

function parseLoadFile(file: Uint8Array): { sizes: number[]; hunks: RawHunk[] } {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let p = 0;
  const L = () => { if (p + 4 > file.length) throw new Error('viewer: truncated load file'); const x = v.getUint32(p); p += 4; return x; };
  if (L() !== HUNK_HEADER) throw new Error('viewer: not an AmigaDOS load file');
  while (L() !== 0) { /* no resident libraries expected */ }
  L();
  const first = L();
  const last = L();
  const sizes: number[] = [];
  for (let i = first; i <= last; i++) sizes.push(L() & 0x3fffffff);
  const hunks: RawHunk[] = [];
  let cur: RawHunk | null = null;
  while (p < file.length) {
    const t = L() & 0x3fffffff;
    if ((t === HUNK_CODE || t === HUNK_DATA || t === HUNK_BSS) && cur) {
      hunks.push(cur); // no HUNK_END before the next hunk (GV20's empty hunks), as LoadSeg allows
      cur = null;
    }
    if (t === HUNK_CODE || t === HUNK_DATA) {
      const n = (L() & 0x3fffffff) * 4; // size words may repeat the memory flags
      cur = { type: t, data: file.slice(p, p + n), relocs: new Map() };
      p += n;
    } else if (t === HUNK_BSS) {
      cur = { type: t, data: new Uint8Array((L() & 0x3fffffff) * 4), relocs: new Map() };
    } else if (t === HUNK_RELOC32) {
      for (;;) {
        const n = L();
        if (n === 0) break;
        const target = L();
        const list = cur!.relocs.get(target) ?? [];
        for (let i = 0; i < n; i++) list.push(L());
        cur!.relocs.set(target, list);
      }
    } else if (t === HUNK_SYMBOL) {
      for (;;) { const n = L(); if (n === 0) break; p += 4 * n + 4; }
    } else if (t === HUNK_END) {
      if (cur) hunks.push(cur);
      cur = null;
    } else {
      throw new Error(`viewer: unsupported hunk type 0x${t.toString(16)}`);
    }
  }
  if (cur) hunks.push(cur);
  return { sizes, hunks };
}

/**
 * PowerPacker's crunched-executable form (issues 6 and 7, SPEC 18): a 0x224-byte
 * stub hunk ending in 'NF' + 2 bytes, whose offset-width table sits at +0x21C and
 * crunched length at +0x20, and a data hunk holding the PP20 stream body. The
 * stream unpacks to an ordinary load file.
 */
function powerPackedExe(hunks: RawHunk[]): Uint8Array | null {
  const stub = hunks[0]?.data;
  const body = hunks[1]?.data;
  if (hunks.length !== 2 || !stub || !body || stub.length !== 0x224 || stub[0x220] !== 0x4e || stub[0x221] !== 0x46) return null;
  const c = new DataView(stub.buffer, stub.byteOffset, stub.byteLength).getUint32(0x20);
  if (c > body.length || c < 8) throw new Error('viewer: PowerPacker executable length out of range');
  const stream = new Uint8Array(8 + c);
  stream.set([0x50, 0x50, 0x32, 0x30], 0);
  stream.set(stub.subarray(0x21c, 0x220), 4);
  stream.set(body.subarray(0, c), 8);
  return decrunch(stream, { where: 'PowerPacker executable', maxLength: 4 * 1024 * 1024 });
}

/** Loads a viewer, unpacking a crunched one (SPEC 11.4, 17.1, 18). */
export function loadViewer(file: Uint8Array): { hunks: Uint8Array[]; relocs: Map<number, number[]>[]; crunched: boolean } {
  const { hunks: outer } = parseLoadFile(file);
  const inner = powerPackedExe(outer);
  if (inner) {
    const { hunks: h } = parseLoadFile(inner);
    return { hunks: h.map((x) => x.data), relocs: h.map((x) => x.relocs), crunched: true };
  }
  const hunks = outer;
  const empty = hunks.filter((h) => h.type !== HUNK_BSS && h.data.length === 0).length;
  if (empty === 0) return { hunks: hunks.map((h) => h.data), relocs: hunks.map((h) => h.relocs), crunched: false };
  const packer = hunks[hunks.length - 1];
  const sizes = hunkSizes(packer.data, hunks.length - 2);
  const unpacked = splitHunks(decrunchStream(packer.data), sizes);
  return { hunks: unpacked.map((h) => h.data), relocs: unpacked.map((h) => h.relocs), crunched: true };
}

/** The assets of an older viewer (gv8–gv13, SPEC 17.4): no requester tiles or embedded GART index. */
export interface OldViewerAssets {
  h1: Uint8Array;
  h2: Uint8Array;
  panels: [number, number];
  panelPalette: number[];
}

export function oldViewerAssets(file: Uint8Array): OldViewerAssets {
  const { hunks, relocs } = loadViewer(file);
  const h1 = hunks[1];
  const h2 = hunks[2];
  if (!h1 || !h2) throw new Error('viewer: missing data hunks');
  const self = [...(relocs[1]?.get(1) ?? [])].sort((a, b) => a - b);
  if (self.length !== 2) throw new Error(`viewer: expected 2 panel pointers, found ${self.length}`);
  const dv1 = new DataView(h1.buffer, h1.byteOffset, h1.byteLength);
  return { h1, h2, panels: [dv1.getUint32(self[0]), dv1.getUint32(self[1])], panelPalette: panelPaletteFromCopper(h1) };
}

/** Extracts the interface assets the recreation needs. */
export function viewerAssets(file: Uint8Array): ViewerAssets {
  const { hunks, relocs } = loadViewer(file);
  const h1 = hunks[1];
  const h2 = hunks[2];
  if (!h1 || !h2) throw new Error('viewer: missing data hunks');
  // The panel pointer table is the only self-relocated data in hunk 1 (SPEC 12.5).
  const self = [...(relocs[1]?.get(1) ?? [])].sort((a, b) => a - b);
  if (self.length !== 2) throw new Error(`viewer: expected 2 panel pointers, found ${self.length}`);
  const dv1 = new DataView(h1.buffer, h1.byteOffset, h1.byteLength);
  const panels: [number, number] = [dv1.getUint32(self[0]), dv1.getUint32(self[1])];
  const h0 = hunks[0]!;
  const h3 = hunks[3];
  if (!h3) throw new Error('viewer: missing hunk 3');
  const index = findBytes(h2, "GARTTEXT", 0); // the embedded index is hunk 2's only GART (SPEC 12.4)
  if (index < 0) throw new Error('viewer: embedded index not found');
  return {
    h1, h2, h3, panels,
    requesters: findRequesters(h3, relocs[3]?.get(3) ?? []),
    tiles: findTileSheet(h0, relocs[0]?.get(3) ?? []),
    panelPalette: panelPaletteFromCopper(h1),
    indexGart: gartAt(h2, index),
  };
}

function findBytes(hay: Uint8Array, text: string, from: number): number {
  const n = [...text].map((c) => c.charCodeAt(0));
  outer: for (let i = from; i + n.length <= hay.length; i++) {
    for (let k = 0; k < n.length; k++) if (hay[i + k] !== n[k]) continue outer;
    return i;
  }
  return -1;
}

/** Requester definitions: three consecutive self-relocated pointers (box, ?, texts) in hunk 3. */
function findRequesters(h3: Uint8Array, selfRelocs: number[]): Record<RequesterName, number> {
  const dv = new DataView(h3.buffer, h3.byteOffset, h3.byteLength);
  const rel = new Set(selfRelocs);
  const found: Partial<Record<RequesterName, number>> = {};
  for (const o of [...rel].sort((a, b) => a - b)) {
    if (!rel.has(o + 4) || !rel.has(o + 8)) continue;
    const box = dv.getUint32(o);
    const texts = dv.getUint32(o + 8);
    if (box + 4 > h3.length || texts >= h3.length) continue;
    const w = dv.getUint16(box);
    const h = dv.getUint16(box + 2);
    if (w < 4 || w > 40 || h < 3 || h > 13) continue;
    const title = firstText(h3, texts);
    const hit = REQUESTER_TITLES.find(([, t]) => title.startsWith(t));
    if (hit && found[hit[0]] === undefined) found[hit[0]] = o;
  }
  const missing = REQUESTER_TITLES.map(([n]) => n).filter((n) => found[n] === undefined);
  if (missing.length) throw new Error(`viewer: requesters not found: ${missing.join(', ')}`);
  return found as Record<RequesterName, number>;
}

function firstText(h3: Uint8Array, p: number): string {
  for (let guard = 0; guard < 8 && p < h3.length; guard++) {
    let q = p;
    while (q < h3.length && h3[q] !== 0) q++;
    const s = String.fromCharCode(...h3.subarray(h3[p] === 0xba ? p + 1 : p, q)).trim();
    if (s) return s;
    p = q + 1;
  }
  return '';
}

/** The tile sheet: `lea <hunk 3>,a1` followed by `cmp.w #$10,d0` (SPEC 12.6, 0x7A5C). */
function findTileSheet(h0: Uint8Array, relocsTo3: number[]): number {
  const dv = new DataView(h0.buffer, h0.byteOffset, h0.byteLength);
  for (const o of relocsTo3) {
    if (o < 2 || o + 8 > h0.length) continue;
    if (dv.getUint16(o - 2) === 0x43f9 && dv.getUint16(o + 4) === 0xb07c && dv.getUint16(o + 6) === 0x0010) return dv.getUint32(o);
  }
  throw new Error('viewer: requester tile sheet not found');
}

/** Panel colours: the MOVEs after the copper WAIT for line 262 (v=6, mask 0xFF00). */
function panelPaletteFromCopper(h1: Uint8Array): number[] {
  const pal = new Array<number>(32).fill(0);
  let seen = false;
  for (let p = 0; p + 4 <= Math.min(h1.length, 0x800); p += 4) {
    const w1 = (h1[p] << 8) | h1[p + 1];
    const w2 = (h1[p + 2] << 8) | h1[p + 3];
    if (w1 === 0xffff && w2 === 0xfffe) break;
    if (w1 & 1) {
      if (seen) break;
      if (w1 >> 8 === 6 && w2 === 0xff00) seen = true;
    } else if (seen && w1 >= 0x180 && w1 < 0x1c0) {
      pal[(w1 - 0x180) >> 1] = w2;
    }
  }
  if (!seen) throw new Error('viewer: panel palette not found in copper list');
  return pal;
}

/** Returns the GART container starting at `off` (its chunks, with the PALT length quirk). */
function gartAt(h2: Uint8Array, off: number): Uint8Array {
  const dv = new DataView(h2.buffer, h2.byteOffset, h2.byteLength);
  if (String.fromCharCode(...h2.subarray(off, off + 4)) !== 'GART') throw new Error('viewer: embedded index not found');
  let p = off + 4;
  for (;;) {
    const tag = String.fromCharCode(...h2.subarray(p, p + 4));
    if (!/^[A-Z]{4}$/.test(tag)) break;
    const len = tag === 'PALT' ? 32 : dv.getUint32(p + 4);
    p += 8 + len;
    if (p > h2.length) throw new Error('viewer: embedded index overruns hunk');
  }
  return h2.slice(off, p);
}
