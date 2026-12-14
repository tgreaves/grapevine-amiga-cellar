/**
 * The original viewer program (GV20/GV21) as a source of interface assets:
 * fonts and glyph tables (hunk 2), copper list and control panels (hunk 1),
 * and the embedded index article (hunk 2 + 0x1052E). SPEC 11, 12.3–12.5.
 */
import { decrunchStream, hunkSizes, splitHunks } from './unpack.js';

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
 * Code offsets (hunk 0, identical in GV20 and GV21) of the address operands
 * that point at each requester definition and at the tile sheet (SPEC 12.6).
 */
const REQUESTER_OPERANDS: Record<RequesterName, number> = {
  music: 0x0e4a, goto: 0x10a6, quit: 0x116e, output: 0x41b4, saving: 0x43a2, printing: 0x43b8,
  continueSearch: 0x50e6, searching: 0x50f8, search: 0x510e, notFound: 0x517a, message: 0x747a,
};
const TILE_SHEET_OPERAND = 0x7a5e;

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
const INDEX_GART = 0x1052e;
const SPRITE_COLOURS = [0x00f, 0x000, 0x77f, 0xaaf];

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
      const n = L() * 4;
      cur = { type: t, data: file.slice(p, p + n), relocs: new Map() };
      p += n;
    } else if (t === HUNK_BSS) {
      cur = { type: t, data: new Uint8Array(L() * 4), relocs: new Map() };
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

/** Loads GV20/GV21, unpacking a crunched viewer (SPEC 11.4). */
export function loadViewer(file: Uint8Array): { hunks: Uint8Array[]; relocs: Map<number, number[]>[]; crunched: boolean } {
  const { hunks } = parseLoadFile(file);
  const empty = hunks.filter((h) => h.type !== HUNK_BSS && h.data.length === 0).length;
  if (empty === 0) return { hunks: hunks.map((h) => h.data), relocs: hunks.map((h) => h.relocs), crunched: false };
  const packer = hunks[hunks.length - 1];
  const sizes = hunkSizes(packer.data);
  const unpacked = splitHunks(decrunchStream(packer.data), sizes);
  return { hunks: unpacked.map((h) => h.data), relocs: unpacked.map((h) => h.relocs), crunched: true };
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
  const dv0 = new DataView(h0.buffer, h0.byteOffset, h0.byteLength);
  const requesters = Object.fromEntries(
    Object.entries(REQUESTER_OPERANDS).map(([name, off]) => [name, dv0.getUint32(off)]),
  ) as Record<RequesterName, number>;
  return {
    h1, h2, h3, panels, requesters,
    tiles: dv0.getUint32(TILE_SHEET_OPERAND),
    panelPalette: panelPaletteFromCopper(h1),
    indexGart: gartAt(h2, INDEX_GART),
  };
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
  pal.splice(16, 4, ...SPRITE_COLOURS);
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
