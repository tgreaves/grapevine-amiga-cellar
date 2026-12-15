/**
 * The plasma engine of issues 1 and 2 (SPEC 19.4): a 16-colour plasma drawn
 * slowly onto the screen with flowing colour cycling, the text on a fifth
 * plane in one near-white tint, and pages that slide down and up. Mouse
 * only: left = previous page, right = next, both = quit. Runs at 50 frames/s.
 */
import { findFile, readAdf } from '../core/index.js';
import { demoMemory } from '../exe/demounpack.js';
import { DEMO_HEIGHT, DEMO_WIDTH, fadeStep, words } from './moire.js';
import type { PlayerOptions } from './music.js';

interface Pic { at: number; bpr: number; planes: number; rows: number; x: number; y: number }
type Step =
  | { kind: 'fade'; to: number; n: 16 | 32; f?: number }
  | { kind: 'wait'; n: number }
  | { kind: 'clear' }
  | { kind: 'show'; pics: Pic[] }
  | { kind: 'text' }
  | { kind: 'slideOut' }
  | { kind: 'cycleTo'; table: number; n: number }
  | { kind: 'black' }
  | { kind: 'restart' };

export interface PlasmaConfig {
  issue: number;
  exe: string;
  text: number; font: number; fontStride: number; pitch: number;
  sine: number; coef: number; ncoef: 6 | 7;
  /** Fixed post-multiplier (issue 1: 16); issue 2 takes it from the set's 7th word. */
  K: number | null;
  palettes: number; npal: number; palette0: number; paletteIndex0: number;
  textColours: number;
  module: [number, number];
  player: PlayerOptions;
  /** Issue 1 clears only bitmap bytes 2–41 of each text row, so x 336–343 is never cleared (SPEC 19.4). */
  partialClear: boolean;
  intro: Step[];
  outro: Step[];
}

const W = 0x5e1ba; // issue 1 tables
const W2 = 0x3fabe; // issue 2 tables

/** Issue 1 (SPEC 19.4). */
export const PLASMA_GV1: PlasmaConfig = {
  issue: 1, exe: '1.exe', text: 0x5e886, font: 0x60b18, fontStride: 120, pitch: 17,
  sine: 0x5e436, coef: 0x5e38a, ncoef: 6, K: 16,
  palettes: 0x5e33c, npal: 6, palette0: 0x5e23c, paletteIndex0: 0, textColours: 0x5e21c,
  module: [0x295ac, 0x5e094], player: { noiseTracker: true, speedOnly: true }, partialClear: true,
  intro: [
    { kind: 'show', pics: [{ at: 0x66a58, bpr: 44, planes: 5, rows: 279, x: 0, y: 0 }] },
    { kind: 'fade', to: W, n: 32 }, { kind: 'fade', to: 0x5e098, n: 32 }, { kind: 'wait', n: 302 }, { kind: 'fade', to: W, n: 32 },
    { kind: 'clear' }, { kind: 'show', pics: [{ at: 0x61298, bpr: 26, planes: 4, rows: 216, x: 64, y: 31 }] },
    ...[[0x5e0d8, 152], [0x5e0f8, 52], [0x5e118, 52], [0x5e138, 52], [0x5e198, 52], [0x5e178, 52], [0x5e158, 52]].flatMap(([p, w]) => [
      { kind: 'fade', to: p!, n: 16 } as Step, { kind: 'wait', n: w! } as Step, { kind: 'fade', to: 0x5e1b8, n: 16 } as Step,
    ]),
    { kind: 'fade', to: 0x5e0d8, n: 16 }, { kind: 'wait', n: 102 }, { kind: 'fade', to: W, n: 16 }, { kind: 'fade', to: 0x5e1fc, n: 16 },
    { kind: 'clear' }, { kind: 'text' },
  ],
  outro: [
    { kind: 'wait', n: 77 }, { kind: 'slideOut' }, { kind: 'cycleTo', table: 0x5e1fc, n: 82 }, { kind: 'clear' },
    { kind: 'fade', to: W, n: 32 }, { kind: 'show', pics: [{ at: 0x61298, bpr: 26, planes: 4, rows: 216, x: 64, y: 31 }] },
    { kind: 'fade', to: 0x5e0d8, n: 16 }, { kind: 'wait', n: 152 }, { kind: 'fade', to: W, n: 16 }, { kind: 'restart' },
  ],
};

/** Issue 2 (SPEC 19.4). */
export const PLASMA_GV2: PlasmaConfig = {
  issue: 2, exe: '2.exe', text: 0x40230, font: 0x42c18, fontStride: 126, pitch: 16,
  sine: 0x3fde0, coef: 0x3fd1a, ncoef: 7, K: null,
  palettes: 0x3fcc0, npal: 9, palette0: 0x3fc20, paletteIndex0: 8, textColours: 0x3fb40,
  module: [0x239d8, 0x3f956], player: { speedOnly: true }, partialClear: false,
  intro: [
    { kind: 'fade', to: W2, n: 32 }, { kind: 'show', pics: [{ at: 0x59a40, bpr: 44, planes: 4, rows: 277, x: 0, y: 0 }] },
    { kind: 'fade', to: 0x3f99c, n: 16 }, { kind: 'wait', n: 202 }, { kind: 'fade', to: W2, n: 32 },
    { kind: 'clear' }, { kind: 'show', pics: [{ at: 0x50300, bpr: 32, planes: 5, rows: 121, x: 48, y: 13 }, { at: 0x54ea0, bpr: 32, planes: 5, rows: 121, x: 48, y: 134 }] },
    { kind: 'fade', to: 0x3f95c, n: 32 }, { kind: 'wait', n: 302 }, { kind: 'fade', to: W2, n: 32 },
    { kind: 'clear' }, { kind: 'fade', to: 0x3fc20, n: 32 }, { kind: 'text' },
  ],
  outro: [
    { kind: 'wait', n: 77 }, { kind: 'slideOut' }, { kind: 'cycleTo', table: 0x3fb00, n: 82 }, { kind: 'black' }, { kind: 'clear' },
    { kind: 'show', pics: [{ at: 0x433f8, bpr: 40, planes: 5, rows: 265, x: 16, y: 0 }] },
    { kind: 'fade', to: 0x3f9bc, n: 32 }, { kind: 'wait', n: 302 }, { kind: 'fade', to: W2, n: 32 }, { kind: 'fade', to: 0x3fb00, n: 32 }, { kind: 'restart' },
  ],
};

const BW = 352;
const BH = 279;
const PLASMA_ROWS = 278;
/** [E] ≈15 s per full plasma (SPEC 19.4): 352 × 278 pixels over ≈750 frames. */
const PIXELS_PER_FRAME = 131;
const SLIDE = Array.from({ length: 28 }, (_, i) => 35 + 10 * i);
const VIS_X0 = 5;

export class PlasmaViewer {
  private mem: Uint8Array;
  readonly module: { bytes: Uint8Array; options: PlayerOptions };
  private pages: [number, number][] = [];
  private sine: number[];
  // display
  private colours = new Array<number>(32).fill(0);
  private screen = new Uint8Array(BW * BH); // intro/outro pictures, colour indices
  private plasma = new Uint8Array(BW * BH);
  private textA = new Uint8Array(BW * BH);
  private textB = new Uint8Array(BW * BH);
  private front = this.textA;
  private back = this.textB;
  private phase: 'idle' | 'sequence' | 'text' = 'idle';
  private steps: Step[] = [];
  // text phase
  private page = 0;
  private drawPos = 0;
  private coefIndex = 12;
  private coefCount = 3;
  private paletteIndex = 0;
  private table = 0; // the palette flowing in through COLOR15
  private cycleOn = false;
  private cyclePos = 15;
  private tint = 14;
  private toggle = 0;
  private frames = 0;
  private plane5 = false;
  /** The plasma (not a picture) is on screen: from the text phase until the outro clears it. */
  private showingPlasma = false;
  private slide: { stage: 'out' | 'in'; k: number; then?: () => void } | null = null;
  private d = 35;
  private latched = 0;
  private quitting = false;
  private busy = false;
  buttons = 0;

  constructor(disks: Uint8Array[], readonly cfg: PlasmaConfig, private hooks: { quit(): void }) {
    const exe = findFile(readAdf(disks[0]!), cfg.exe);
    if (!exe) throw new Error(`issue ${cfg.issue}: ${cfg.exe} not found`);
    this.mem = demoMemory(exe);
    const m = this.mem;
    this.module = { bytes: m.slice(cfg.module[0], cfg.module[1]), options: cfg.player };
    this.sine = words(m, cfg.sine, 512);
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

  // ------------------------------------------------------------ sequence

  start(): void {
    this.showingPlasma = false;
    this.colours.fill(0);
    this.screen.fill(0);
    this.phase = 'sequence';
    this.plane5 = false;
    this.cycleOn = false;
    this.steps = this.cfg.intro.map((s) => ({ ...s }));
  }

  private showPictures(pics: Pic[]): void {
    const m = this.mem;
    for (const p of pics) {
      for (let y = 0; y < p.rows; y++) {
        for (let x = 0; x < p.bpr * 8; x++) {
          let v = 0;
          for (let b = 0; b < p.planes; b++) v |= ((m[p.at + (y * p.planes + b) * p.bpr + (x >> 3)]! >> (7 - (x & 7))) & 1) << b;
          const X = p.x + x, Y = p.y + y;
          if (X < BW && Y < BH) this.screen[Y * BW + X] = v;
        }
      }
    }
  }

  private beginText(): void {
    const C = this.cfg;
    this.phase = 'text';
    this.plasma.fill(0);
    this.textA.fill(0); this.textB.fill(0);
    this.front = this.textA; this.back = this.textB;
    this.drawPos = 0;
    this.coefIndex = 12;
    this.coefCount = 3;
    this.paletteIndex = C.paletteIndex0;
    this.table = C.palette0;
    this.cycleOn = true;
    this.cyclePos = 15;
    this.tint = 14;
    this.quitting = false;
    this.latched = 0;
    this.page = 0;
    this.plane5 = true;
    this.showingPlasma = true;
    this.render(0);
    this.startSlide();
  }

  private sequenceFrame(): void {
    for (;;) {
      const s = this.steps[0];
      if (!s) return;
      switch (s.kind) {
        case 'show': this.showPictures(s.pics); this.steps.shift(); continue;
        case 'clear': this.screen.fill(0); this.plasma.fill(0); this.showingPlasma = false; this.steps.shift(); continue;
        case 'black': this.colours.fill(0); this.steps.shift(); continue;
        case 'text': this.steps.shift(); return this.beginText();
        case 'restart': this.steps.shift(); this.phase = 'idle'; return this.hooks.quit();
        case 'wait': if (--s.n <= 0) this.steps.shift(); return;
        case 'fade': {
          const target = words(this.mem, s.to, s.n);
          const pal = this.colours.slice(0, s.n);
          s.f ??= 0;
          fadeStep(pal, target, s.f % 3);
          for (let i = 0; i < s.n; i++) this.colours[i] = pal[i]!;
          if (++s.f >= 45) this.steps.shift();
          return;
        }
        default: return;
      }
    }
  }

  // ------------------------------------------------------------ text

  /** Clears the back buffer and ORs the page's glyphs into it (0x2870E). */
  private render(page: number): void {
    const [s, e] = this.pages[page]!;
    const m = this.mem;
    const C = this.cfg;
    const t = this.back;
    if (C.partialClear) for (let y = 0; y < BH; y++) t.fill(0, y * BW + 16, y * BW + 336);
    else t.fill(0);
    let p = s;
    let line = 0;
    while (p < e) {
      let q = p;
      while (m[q]! >= 0x20) q++;
      const d1 = 20 - (q - p);
      let col = 1;
      while (m[p]! >= 0x20 && m[p] !== 0x78) {
        const g = (m[p] === 0x61 ? 0x20 : m[p]!) - 0x20;
        const x0 = 8 + 16 * col + 8 * d1;
        const y0 = 8 + C.pitch * line;
        for (let r = 0; r < 16; r++) {
          const w = (m[C.font + r * C.fontStride + 2 * g]! << 8) | m[C.font + r * C.fontStride + 2 * g + 1]!;
          if (!w || y0 + r >= BH) continue;
          for (let k = 0; k < 16; k++) if ((w >> (15 - k)) & 1 && x0 + k < BW) t[(y0 + r) * BW + x0 + k] = 1;
        }
        col++; p++;
      }
      if (p >= e || m[p] === 0x78) break;
      line++; p++;
    }
  }

  /** The vertical slide (SPEC 19.4): the old page down and off, swap, the new page up. */
  private startSlide(onlyOut = false, then?: () => void): void {
    this.busy = true;
    this.slide = { stage: 'out', k: 0, then };
    if (onlyOut) this.slide.then = then ?? (() => {});
  }

  private slideFrame(): void {
    const s = this.slide!;
    if (s.stage === 'out') {
      if (s.k < SLIDE.length) { this.d = SLIDE[s.k++]!; return; }
      if (s.then) { this.slide = null; this.busy = false; return s.then(); }
      [this.front, this.back] = [this.back, this.front]; // sentinel frame: swap, d stays 305
      s.stage = 'in';
      s.k = SLIDE.length - 1;
      return;
    }
    this.d = SLIDE[s.k--]!;
    if (s.k < 0) { this.slide = null; this.busy = false; }
  }

  /** Plasma value (0x28938): six sine lookups, × K, >> 11, & 15. */
  private plasmaStep(): void {
    const C = this.cfg;
    const k = words(this.mem, C.coef + 2 * C.ncoef * this.coefIndex, C.ncoef);
    const K = C.K ?? k[6]!;
    const S = this.sine;
    for (let n = 0; n < PIXELS_PER_FRAME; n++) {
      const x = this.drawPos % BW;
      const y = Math.floor(this.drawPos / BW);
      const v = S[(x * k[0]!) & 511]! + S[(x * k[1]!) & 511]! + S[(x * k[2]!) & 511]! + S[(y * k[3]!) & 511]! + S[(y * k[4]!) & 511]! + S[(y * k[5]!) & 511]!;
      this.plasma[this.drawPos] = (((v * K) & 0xffff) >> 11) & 15;
      if (++this.drawPos >= BW * PLASMA_ROWS) {
        this.drawPos = 0;
        this.paletteIndex = this.paletteIndex > 0 ? this.paletteIndex - 1 : C.npal - 1;
        const pt = this.mem;
        const o = C.palettes + 4 * this.paletteIndex;
        this.table = ((pt[o]! << 24) | (pt[o + 1]! << 16) | (pt[o + 2]! << 8) | pt[o + 3]!) >>> 0;
        this.cyclePos = 15;
        if (--this.coefCount === 0) { this.coefCount = 3; this.coefIndex = this.coefIndex > 0 ? this.coefIndex - 1 : 12; }
        return;
      }
    }
  }

  // ------------------------------------------------------------ frames

  frame(): void {
    this.frames++;
    // Level-3 handler: colour cycling every 2 frames, text tint every 4.
    this.toggle ^= 1;
    if (this.toggle === 0 && this.cycleOn) {
      const c = this.colours;
      for (let n = 1; n < 15; n++) c[n] = c[n + 1]!;
      c[15] = (this.mem[this.table + 2 * this.cyclePos]! << 8) | this.mem[this.table + 2 * this.cyclePos + 1]!;
      this.cyclePos = this.cyclePos > 0 ? this.cyclePos - 1 : 15;
      if (this.frames % 4 < 2) {
        const tc = (this.mem[this.cfg.textColours + 2 * this.tint]! << 8) | this.mem[this.cfg.textColours + 2 * this.tint + 1]!;
        for (let n = 16; n < 32; n++) c[n] = tc;
        this.tint = this.tint > 0 ? this.tint - 1 : 15;
      }
    }
    if (this.phase === 'sequence') return this.outroFrame();
    if (this.phase !== 'text') return;
    if (this.buttons === 3) this.quitting = true;
    else if (this.buttons && !this.busy && !this.latched) this.latched = this.buttons;
    if (this.quitting) return this.beginOutro();
    if (this.slide) this.slideFrame();
    else if (this.latched) {
      const p = this.page + (this.latched === 1 ? -1 : 1);
      this.latched = 0;
      if (p >= 0 && p < this.pages.length) { this.page = p; this.render(p); this.startSlide(); }
    }
    this.plasmaStep();
  }

  private beginOutro(): void {
    this.quitting = false;
    this.slide = null; // a slide in progress is abandoned
    this.busy = false;
    this.phase = 'sequence';
    this.steps = this.cfg.outro.map((s) => ({ ...s }));
  }

  /** Outro steps that need the text phase (slide out, cycling to black), then the shared sequencer. */
  private outroFrame(): void {
    const s = this.steps[0];
    if (s?.kind === 'slideOut') {
      if (!this.slide) this.startSlide(true, () => { this.plane5 = false; this.steps.shift(); });
      else this.slideFrame();
      this.plasmaStep();
      return;
    }
    if (s?.kind === 'cycleTo') {
      this.table = s.table;
      this.plane5 = false;
      if (--s.n <= 0) { this.cycleOn = false; this.steps.shift(); }
      return;
    }
    this.sequenceFrame();
  }

  /** Keyboard alternatives (DEVIATIONS D-19): Left/Right pages, Escape or Q quits. */
  key(e: KeyboardEvent): void {
    const k = e.key;
    if (!['ArrowLeft', 'ArrowRight', 'Escape', 'q', 'Q'].includes(k)) return;
    e.preventDefault();
    if (this.phase !== 'text') return;
    if (k === 'Escape' || k === 'q' || k === 'Q') this.quitting = true;
    else if (!this.busy && !this.latched) this.latched = k === 'ArrowLeft' ? 1 : 2;
  }

  // ------------------------------------------------------------ drawing

  draw(out: Uint8ClampedArray): void {
    const put = (i: number, c: number) => { out[i] = ((c >> 8) & 15) * 17; out[i + 1] = ((c >> 4) & 15) * 17; out[i + 2] = (c & 15) * 17; out[i + 3] = 255; };
    const C = this.colours;
    const showPlasma = this.showingPlasma;
    const src = showPlasma ? this.plasma : this.screen;
    const dEff = this.d + (this.d >= 255 ? 1 : 0);
    for (let y = 0; y < DEMO_HEIGHT; y++) {
      const line = 34 + y;
      const R = line - 35;
      const tr = line - dEff;
      for (let X = 0; X < 340; X++) {
        let c = C[0]!;
        if (R >= 0 && R < 277) {
          const col = X + VIS_X0;
          c = C[src[R * BW + col]!]!;
          if (showPlasma && this.plane5 && tr >= 0 && tr < BH && this.front[tr * BW + col]) c = C[16]!;
        }
        const i = (y * DEMO_WIDTH + 2 * X) * 4;
        put(i, c); put(i + 4, c);
      }
    }
  }
}
