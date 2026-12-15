/**
 * The moiré engine of issues 3 and 4 (SPEC 19.3): an op-art ring pattern shown
 * as two dual-playfield layers drifting on Lissajous paths, colours flashing
 * with the music, and a 3-plane text page "typed" glyph by glyph through
 * growing masks. Mouse only: left = previous page, right = next, both = quit.
 * Built from the unpacked program (src/exe/demounpack.ts); runs at 50 frames/s.
 */
import { findFile, readAdf } from '../core/index.js';
import { demoMemory } from '../exe/demounpack.js';
import { earlyModule } from './earlyviewer.js';

export interface MoireConfig {
  issue: number;
  exe: string;
  text: number; font: number; fontStride: number; pitch: number;
  /** Pattern parameter sets (m1, m2, K, table pointer; 10 bytes each) and the Lissajous table. */
  sets: number; lissa: number;
  masks: number[];
  /** PF1 (text) colours 1–7. */
  textColours: number[];
  /** COLOR00 flash on channel 0 notes. */
  bgFlash: number;
  module: [number, number];
  intro: { a: Picture; b: Picture; aWait: number; bWait: number };
  outro: { picture: Picture; overlay?: Picture & { atRow: number }; palette: number; wait: number; white: number };
  /** Window x offset (lores) of intro pictures: issue 3 shows columns 16–319 from DIW $81; issue 4 all 320 from $7D. */
  introX: number; introFirstCol: number;
}
interface Picture { at: number; planes: number; rows: number; palette: number }

/** Issue 3 (SPEC 19.3). */
export const MOIRE_GV3: MoireConfig = {
  issue: 3, exe: '3.exe', text: 0x4334c, font: 0x47a1c, fontStride: 118, pitch: 16,
  sets: 0x41698, lissa: 0x42f46, masks: [0x4903c, 0x4933c, 0x4963c, 0x4993c],
  textColours: [0xadf, 0x000, 0x5bf, 0x08d, 0x05a, 0x036, 0x023], bgFlash: 0x222,
  module: [0x19d54, 0x407f4],
  intro: { a: { at: 0x58f34, planes: 4, rows: 256, palette: 0x63034 }, b: { at: 0x4c734, planes: 5, rows: 256, palette: 0x62ff4 }, aWait: 350, bWait: 200 },
  outro: { picture: { at: 0x4c734, planes: 5, rows: 256, palette: 0x62ff4 }, overlay: { at: 0x49c3c, planes: 5, rows: 55, palette: 0x62ff4, atRow: 201 }, palette: 0x62ff4, wait: 202, white: 0x62f74 },
  introX: 0x81 - 0x72, introFirstCol: 16,
};
/** Issue 4 (SPEC 19.3). */
export const MOIRE_GV4: MoireConfig = {
  issue: 4, exe: '4.exe', text: 0x225d4, font: 0x270f0, fontStride: 120, pitch: 17,
  sets: 0x20920, lissa: 0x221ce, masks: [0x28770, 0x28a70, 0x28d70, 0x29070],
  textColours: [0xeee, 0xccc, 0xaaa, 0x888, 0x666, 0x444, 0x222], bgFlash: 0x555,
  module: [0x3e3c, 0x1fa86],
  intro: { a: { at: 0x42370, planes: 4, rows: 256, palette: 0x4c4b0 }, b: { at: 0x35b70, planes: 5, rows: 256, palette: 0x4c470 }, aWait: 350, bWait: 200 },
  outro: { picture: { at: 0x29370, planes: 5, rows: 256, palette: 0x4c430 }, palette: 0x4c430, wait: 302, white: 0x4c3b0 },
  introX: 0x7d - 0x72, introFirstCol: 0,
};

/** Output: 340 lores pixels (doubled) × 279 lines (PAL 34–312). */
export const DEMO_WIDTH = 680;
export const DEMO_HEIGHT = 279;
const BW = 352; // bitmap width
const PH = 347; // pattern rows
const TH = 279; // text bitmap rows
const VIS_X0 = 5;
const FADE = 45;
const SWAP_COUNT = 50;
const PATTERN_FRAMES = 2200; // [E] three pattern draws (SPEC 19.3)
const ORDER = [7, 5, 4, 3, 2, 1, 0]; // after set 8; then 8, 7, 6, … 0 repeating
const BLACK = new Array<number>(32).fill(0);

const u16 = (b: Uint8Array, o: number) => (b[o]! << 8) | b[o + 1]!;
const u32 = (b: Uint8Array, o: number) => ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0;
export const words = (b: Uint8Array, o: number, n: number) => Array.from({ length: n }, (_, i) => u16(b, o + 2 * i));

/** One step of the fade (0x37A6-style): component `c` (0 R, 1 G, 2 B) of every colour 1 toward the target. */
export function fadeStep(pal: number[], target: number[], c: number): void {
  const sh = 8 - 4 * c;
  for (let i = 0; i < pal.length; i++) {
    const a = (pal[i]! >> sh) & 15;
    const b = ((target[i] ?? 0) >> sh) & 15;
    const v = a < b ? a + 1 : a > b ? a - 1 : a;
    pal[i] = (pal[i]! & ~(15 << sh)) | (v << sh);
  }
}

type Step = { kind: 'fade'; to: number[]; f: number } | { kind: 'wait'; n: number } | { kind: 'show'; pic: Uint8Array[] | null } | { kind: 'text' } | { kind: 'restart' };

export class MoireViewer {
  private mem: Uint8Array;
  readonly module: Uint8Array;
  private pages: [number, number][] = [];
  private patterns = new Map<number, Uint8Array>();
  private lissa: number[];
  // sequencer
  private steps: Step[] = [];
  private palette = BLACK.slice();
  private picture: Uint8Array[] | null = null; // intro/outro screen: one colour index per lores pixel, per row
  private phase: 'idle' | 'sequence' | 'text' = 'idle';
  // text phase
  private page = 0;
  private text = new Uint8Array(BW * TH);
  private queue: { x: number; y: number; g: number }[] = [];
  private step = 0;
  private tick = 0;
  private maskSet = 3;
  private busy = false;
  private quitting = false;
  private front: Uint8Array | null = null;
  private visibleSet = 8;
  private orderPos = -1;
  private patternClock = 0;
  private countdown = SWAP_COUNT;
  private phases = [0, 0x80, 0x32, 0xb2];
  private colours = { c0: 0x444, c9: 0x800, c10: 0x080, c11: 0x008 };
  private latched = 0;
  buttons = 0;

  constructor(disks: Uint8Array[], readonly cfg: MoireConfig, private hooks: { quit(): void; notes(): number[] }) {
    const exe = findFile(readAdf(disks[0]!), cfg.exe);
    if (!exe) throw new Error(`issue ${cfg.issue}: ${cfg.exe} not found`);
    this.mem = demoMemory(exe);
    const m = this.mem;
    this.module = earlyModule(m.subarray(cfg.module[0], cfg.module[1]));
    this.lissa = words(m, cfg.lissa, 512);
    // Pages: between one 'x' and the next, from the leading "xx" (SPEC 19.2).
    if (m[cfg.text] !== 0x78 || m[cfg.text + 1] !== 0x78) throw new Error(`issue ${cfg.issue}: text not found`);
    let p = cfg.text + 1;
    while (m[p + 1] !== 0x78) {
      const s = p + 2;
      let e = s;
      while (m[e] !== 0x78) e++;
      this.pages.push([s, e]);
      p = e;
    }
  }

  get pageCount(): number { return this.pages.length; }

  // ------------------------------------------------------------ assets

  /** A row-interleaved lores picture (40 bytes per plane row) as colour indices. */
  private picturePixels(p: Picture): Uint8Array[] {
    const m = this.mem;
    const rows: Uint8Array[] = [];
    for (let y = 0; y < p.rows; y++) {
      const r = new Uint8Array(320);
      for (let x = 0; x < 320; x++) {
        let v = 0;
        for (let b = 0; b < p.planes; b++) v |= ((m[p.at + (y * p.planes + b) * 40 + (x >> 3)]! >> (7 - (x & 7))) & 1) << b;
        r[x] = v;
      }
      rows.push(r);
    }
    return rows;
  }

  /** Moiré pattern n: P(x,y) = ((S[((x+80)m1)&511] + S[((y+109)m2)&511]) × K & 0xFFFF) >> 11 & 1. */
  private pattern(n: number): Uint8Array {
    let p = this.patterns.get(n);
    if (p) return p;
    const m = this.mem;
    const o = this.cfg.sets + 10 * n;
    const m1 = u16(m, o), m2 = u16(m, o + 2), K = u16(m, o + 4);
    const S = words(m, u32(m, o + 6), 512);
    p = new Uint8Array(BW * PH);
    for (let y = 0; y < PH; y++) {
      const sy = S[((y + 0x6d) * m2) & 511]!;
      for (let x = 0; x < BW; x++) p[y * BW + x] = ((((S[((x + 0x50) * m1) & 511]! + sy) * K) & 0xffff) >> 11) & 1;
    }
    this.patterns.set(n, p);
    return p;
  }

  // ------------------------------------------------------------ sequence

  /** Intro (SPEC 19.3): picture A fades in, holds while the first pattern is computed, then picture B. */
  start(): void {
    const I = this.cfg.intro;
    const pal = (p: Picture) => words(this.mem, p.palette, 32);
    this.palette = BLACK.slice();
    this.phase = 'sequence';
    this.steps = [
      { kind: 'show', pic: this.picturePixels(I.a) }, { kind: 'fade', to: pal(I.a), f: 0 }, { kind: 'wait', n: I.aWait },
      { kind: 'fade', to: BLACK, f: 0 }, { kind: 'show', pic: this.picturePixels(I.b) }, { kind: 'fade', to: pal(I.b), f: 0 }, { kind: 'wait', n: I.bWait },
      { kind: 'fade', to: BLACK, f: 0 }, { kind: 'text' },
    ];
  }

  private beginText(): void {
    this.phase = 'text';
    this.picture = null;
    this.front = null; // the first 50-frame countdown shows an empty front buffer
    this.visibleSet = 8;
    this.orderPos = -1;
    this.countdown = SWAP_COUNT;
    this.patternClock = 0;
    this.colours = { c0: 0x444, c9: 0x800, c10: 0x080, c11: 0x008 };
    this.maskSet = 3;
    this.page = 0;
    this.quitting = false;
    this.render(0);
  }

  private outro(): void {
    const O = this.cfg.outro;
    const pic = this.picturePixels(O.picture);
    if (O.overlay) {
      const strip = this.picturePixels(O.overlay);
      strip.forEach((r, i) => { if (O.overlay!.atRow + i < pic.length) pic[O.overlay!.atRow + i] = r; });
    }
    this.phase = 'sequence';
    this.palette = BLACK.slice();
    this.steps = [
      { kind: 'show', pic }, { kind: 'fade', to: words(this.mem, O.palette, 32), f: 0 }, { kind: 'wait', n: O.wait },
      { kind: 'fade', to: BLACK, f: 0 }, { kind: 'fade', to: words(this.mem, O.white, 32), f: 0 }, { kind: 'restart' },
    ];
  }

  // ------------------------------------------------------------ text

  /** Clears the text and queues the page's characters for typing (0x1660A). */
  private render(page: number): void {
    const [s, e] = this.pages[page]!;
    const m = this.mem;
    this.text.fill(0);
    this.queue = [];
    let p = s;
    let line = 0;
    while (p < e) {
      let q = p;
      while (m[q]! >= 0x20) q++;
      const d1 = 20 - (q - p);
      let col = 1;
      while (m[p]! >= 0x20 && m[p] !== 0x78) {
        const ch = m[p] === 0x61 ? 0x20 : m[p]!; // 'a' pads as a space
        this.queue.push({ x: 8 + 16 * col + 8 * d1, y: 8 + this.cfg.pitch * line, g: ch - 0x20 });
        col++; p++;
      }
      if (p >= e || m[p] === 0x78) break;
      line++; p++;
    }
    this.step = 0;
    this.busy = true;
    this.maskSet = (this.maskSet + 3) % 4; // 2, 1, 0, 3, … (decremented before use)
  }

  /** Cookie-cut blit of glyph g at (x, y) through mask frame f: dest = M ? glyph : dest. */
  private blit(x: number, y: number, g: number, f: number): void {
    const m = this.mem;
    const C = this.cfg;
    const mask = C.masks[this.maskSet]!;
    for (let r = 0; r < 16; r++) {
      const yy = y + r;
      if (yy < 0 || yy >= TH) continue;
      for (let p = 0; p < 3; p++) {
        const M = u16(m, mask + (3 * r + p) * 16 + 2 * f);
        if (!M) continue;
        const G = u16(m, C.font + (3 * r + p) * C.fontStride + 2 * g);
        const bit = 1 << p;
        for (let k = 0; k < 16; k++) {
          if (!((M >> (15 - k)) & 1)) continue;
          const xx = x + k;
          if (xx < 0 || xx >= BW) continue;
          const o = yy * BW + xx;
          this.text[o] = (G >> (15 - k)) & 1 ? this.text[o]! | bit : this.text[o]! & ~bit;
        }
      }
    }
  }

  /** One typing step (every 2nd frame): entries t…t+7, entry t+k at mask frame 7 − k. */
  private typeStep(): void {
    const n = this.queue.length;
    for (let k = 0; k < 8; k++) {
      const j = this.step + k - 8;
      if (j >= 0 && j < n) { const c = this.queue[j]!; this.blit(c.x, c.y, c.g, 7 - k); }
    }
    this.step++;
    if (this.step >= n + 8) this.busy = false;
  }

  // ------------------------------------------------------------ frames

  /** Advances one PAL frame (50 Hz). */
  frame(): void {
    if (this.phase === 'sequence') return this.sequenceFrame();
    if (this.phase !== 'text') return;
    this.tick++;
    // Buttons, sampled every frame: 3 = quit; else latched when not busy (SPEC 19.3).
    if (this.buttons === 3) this.quitting = true;
    else if (this.buttons && !this.busy && !this.latched) this.latched = this.buttons;
    if (this.quitting && !this.busy) { this.text.fill(0); return this.outro(); }
    if (this.latched && !this.busy) {
      const d = this.latched === 1 ? -1 : 1;
      this.latched = 0;
      const p = this.page + d;
      if (p >= 0 && p < this.pages.length) { this.page = p; this.render(p); }
    }
    if (this.busy && this.tick % 2 === 0) this.typeStep();
    // Lissajous phases.
    const ph = this.phases;
    ph[0] = (ph[0]! + 5) & 511; ph[1] = (ph[1]! + 7) & 511; ph[2] = (ph[2]! + 8) & 511; ph[3] = (ph[3]! + 6) & 511;
    // Pattern schedule: a 50-frame dark countdown, then the swap.
    if (this.countdown > 0) {
      if (--this.countdown === 0) {
        this.front = this.pattern(this.visibleSet);
        this.patternClock = PATTERN_FRAMES;
      }
    } else if (--this.patternClock <= 0) {
      this.orderPos++;
      this.visibleSet = this.orderPos < ORDER.length ? ORDER[this.orderPos]! : 8 - ((this.orderPos - ORDER.length) % 9);
      this.countdown = SWAP_COUNT;
    }
    // Music flashes, then the fade every 2 frames.
    const notes = this.hooks.notes();
    if (this.countdown === 0) {
      for (const ch of notes) {
        if (ch === 0) this.colours.c0 = this.cfg.bgFlash;
        else if (ch === 1) this.colours.c9 = 0x800;
        else if (ch === 2) this.colours.c10 = 0x080;
        else this.colours.c11 = 0x008;
      }
    }
    if (this.tick % 2 === 0) {
      const dec = (c: number, s: number) => { let o = 0; for (const sh of [8, 4, 0]) { const v = (c >> sh) & 15; o |= Math.max(0, v - ((s >> sh) & 15)) << sh; } return o; };
      const C = this.colours;
      C.c0 = dec(C.c0, 0x111); C.c9 = dec(C.c9, 0x100); C.c10 = dec(C.c10, 0x010); C.c11 = dec(C.c11, 0x001);
    }
  }

  private sequenceFrame(): void {
    for (;;) {
      const s = this.steps[0];
      if (!s) return;
      if (s.kind === 'show') { this.picture = s.pic; this.steps.shift(); continue; }
      if (s.kind === 'text') { this.steps.shift(); return this.beginText(); }
      if (s.kind === 'restart') { this.steps.shift(); this.phase = 'idle'; return this.hooks.quit(); }
      if (s.kind === 'wait') { if (--s.n <= 0) this.steps.shift(); return; }
      fadeStep(this.palette, s.to, s.f % 3);
      if (++s.f >= FADE) this.steps.shift();
      return;
    }
  }

  /** Keyboard alternatives (DEVIATIONS D-19): Left/Right pages, Escape quits. */
  key(e: KeyboardEvent): void {
    const k = e.key;
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Escape' || k === 'q' || k === 'Q') {
      e.preventDefault();
      if (this.phase !== 'text') return;
      if (k === 'Escape' || k === 'q' || k === 'Q') this.quitting = true;
      else if (!this.busy && !this.latched) this.latched = k === 'ArrowLeft' ? 1 : 2;
    }
  }

  // ------------------------------------------------------------ drawing

  draw(out: Uint8ClampedArray): void {
    const put = (i: number, c: number) => { out[i] = ((c >> 8) & 15) * 17; out[i + 1] = ((c >> 4) & 15) * 17; out[i + 2] = (c & 15) * 17; out[i + 3] = 255; };
    if (this.phase !== 'text') {
      // Intro/outro screen: lines 45–299 show picture rows 0–254 (PAL line 34 = output row 0).
      const pal = this.palette;
      const C = this.cfg;
      for (let y = 0; y < DEMO_HEIGHT; y++) {
        const r = this.picture?.[y - 11];
        for (let X = 0; X < 340; X++) {
          const col = X - C.introX + C.introFirstCol;
          const c = r && y - 11 <= 254 && col >= C.introFirstCol && col < 320 ? pal[r[col]!]! : pal[0]!;
          const i = (y * DEMO_WIDTH + 2 * X) * 4;
          put(i, c); put(i + 4, c);
        }
      }
      return;
    }
    const C = this.colours;
    const tc = this.cfg.textColours;
    const P = this.front;
    const L = this.lissa;
    const x1 = L[this.phases[0]!]! >> 2, y1 = L[this.phases[1]!]! >> 2, x2 = L[this.phases[2]!]! >> 2, y2 = L[this.phases[3]!]! >> 2;
    const n = BW * PH;
    for (let y = 0; y < DEMO_HEIGHT; y++) {
      const Y = y - 1; // bitmap row 0 is line 35
      for (let X = 0; X < 340; X++) {
        let c = C.c0;
        if (Y >= 0 && Y < 277) {
          const t = this.text[Y * BW + X + VIS_X0]!;
          if (t) c = tc[t - 1]!;
          else if (P) {
            const l1 = P[((Y + y1) * BW + X + 2 + x1) % n]!;
            const l2 = P[((Y + y2) * BW + X + 17 - x2) % n]!;
            const v = l1 | (l2 << 1);
            c = v === 1 ? C.c9 : v === 2 ? C.c10 : v === 3 ? C.c11 : C.c0;
          }
        }
        const i = (y * DEMO_WIDTH + 2 * X) * 4;
        put(i, c); put(i + 4, c);
      }
    }
  }
}
