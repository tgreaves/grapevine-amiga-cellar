/**
 * The viewer of the older issues (8–13), after gv13 (SPEC 17.4): its own
 * page renderer, screen layout, pad, keys and requester boxes. main.ts keeps
 * the shell (issue selector, intro, sizing, music, input plumbing) and hands
 * viewer-mode input to this class.
 */
import { findFile, type GartArticle, type Issue } from '../core/index.js';
import { parseOldRecord } from '../core/txt.js';
import { oldViewerAssets, type OldViewerAssets } from '../exe/viewer.js';
import { boxText, drawOldBox, highlightOldLine, oldPaginate, oldPalette, renderOldPage, OLD_GLYPHS_GV8, OLD_GLYPHS_GV9A, OLD_GLYPHS_GV9B, OLD_GLYPHS_GV10A, OLD_GLYPHS_GV10B, OLD_GLYPHS_GV10C, OLD_GLYPHS_GV11, OLD_GLYPHS_GV12, OLD_GLYPHS_GV13, type OldBox, type OldGlyphLayout, type OldPageBitmap } from '../render/oldpage.js';
import { composeOldScreen, OLD_PAD_GV8, OLD_PAD_GV9, OLD_PAD_GV10, OLD_PAD_GV11, OLD_PAD_GV12, OLD_PAD_GV13, type OldPadLayout } from '../render/oldscreen.js';
import type { PicturePage } from '../render/screen.js';
import { music } from './music.js';
import { markTerm } from '../search/highlight.js';

export interface OldIssueConfig {
  glyphs: OldGlyphLayout;
  pad: OldPadLayout;
  /** The hidden article's key phrase (Esc, phrase, Return). */
  secret?: string;
  /** Panel-0 buttons, left to right (gv8 differs). */
  panel0: readonly ('help' | 'goto' | 'first' | 'last' | 'index')[];
  /** Panel-1 button 3 and F5: the tune requester (gv11 on) or sound on/off (gv8–gv10). */
  music: 'requester' | 'toggle';
  /** Tab and the right button on Print print the current page (gv11 on). */
  printPage: boolean;
  /** The Help button, Help and F2 load this article (1 in gv8/gv9). */
  helpArticle: number;
  /** Returning to the index restores its page (not in gv8). */
  saveIndexPage: boolean;
  /** Index hover bar: per column by x ≥ 160 (gv8/gv9), and its width in bytes. */
  hover: { perColumn: boolean; bytes: number };
  /** Goto requester cursor mark: 0xAF (gv8–gv10) or '-'. */
  gotoCursor: number;
  /** Bytes of the save/print banner (0x197 in gv9). */
  bannerLength: number;
  /** Global number of each disk's first article; default: cumulative counts (gv11 starts disk 2 at 99). */
  bases?: number[];
  /**
   * gv8–gv10 (`legacy`): one disk, navigation bounded by the last article, and
   * the phrase makes the secret article an ordinary last article. gv11 on:
   * per-disk tests, the phrase opens it once as "No such page".
   */
  legacy: boolean;
}

const CFG_8_10 = { music: 'toggle', printPage: false, gotoCursor: 0xaf, legacy: true } as const;
const CFG_11_13 = { music: 'requester', printPage: true, gotoCursor: 0x2d, helpArticle: 0, saveIndexPage: true, hover: { perColumn: false, bytes: 80 }, bannerLength: 0x199, legacy: false } as const;
const PANEL0 = ['help', 'goto', 'first', 'last', 'index'] as const;

/** Per-viewer settings (SPEC 17.6). */
export const OLD_GV8: OldIssueConfig = { ...CFG_8_10, glyphs: OLD_GLYPHS_GV8, pad: OLD_PAD_GV8, secret: 'recoded', panel0: ['index', 'help', 'first', 'last', 'goto'], helpArticle: 1, saveIndexPage: false, hover: { perColumn: true, bytes: 40 }, bannerLength: 0x199 };
export const OLD_GV9A: OldIssueConfig = { ...CFG_8_10, glyphs: OLD_GLYPHS_GV9A, pad: OLD_PAD_GV9, secret: 'party', panel0: PANEL0, helpArticle: 1, saveIndexPage: true, hover: { perColumn: true, bytes: 36 }, bannerLength: 0x197 };
export const OLD_GV9B: OldIssueConfig = { ...OLD_GV9A, glyphs: OLD_GLYPHS_GV9B };
export const OLD_GV10A: OldIssueConfig = { ...CFG_8_10, glyphs: OLD_GLYPHS_GV10A, pad: OLD_PAD_GV10, secret: 'bust', panel0: PANEL0, helpArticle: 0, saveIndexPage: true, hover: { perColumn: false, bytes: 80 }, bannerLength: 0x199 };
export const OLD_GV10B: OldIssueConfig = { ...OLD_GV10A, glyphs: OLD_GLYPHS_GV10B };
export const OLD_GV10C: OldIssueConfig = { ...OLD_GV10A, glyphs: OLD_GLYPHS_GV10C };
export const OLD_GV11: OldIssueConfig = { ...CFG_11_13, panel0: PANEL0, glyphs: OLD_GLYPHS_GV11, pad: OLD_PAD_GV11, secret: 'quartz', bases: [0, 99] };
export const OLD_GV12: OldIssueConfig = { ...CFG_11_13, panel0: PANEL0, glyphs: OLD_GLYPHS_GV12, pad: OLD_PAD_GV12, secret: 'bastard' };
export const OLD_GV13: OldIssueConfig = { ...CFG_11_13, panel0: PANEL0, glyphs: OLD_GLYPHS_GV13, pad: OLD_PAD_GV13, secret: 'ho ho ho' };

type Box = { kind: 'music' } | { kind: 'quit' } | { kind: 'goto'; digits: string };
type Entry = Issue['sections'][number]['articles'][number];

const SEP = '-'.repeat(80);
const BOXES: Record<Box['kind'], OldBox> = {
  music: { x: 20, y: 80, d2: 40, d3: 80 },
  quit: { x: 27, y: 80, d2: 27, d3: 50 },
  goto: { x: 28, y: 100, d2: 24, d3: 50 },
};

export class OldViewer {
  readonly assets: OldViewerAssets;
  /** First global number of each disk's articles. */
  private bases: number[];
  current = -1;
  selection = -1;
  page = 0;
  indexPage = 0;
  panel: 0 | 1 = 0;
  colourOff = false;
  flashOn = true;
  hoverRow = -1;
  hoverCol: 0 | 1 = 0;
  box: Box | null = null;
  private code: string | null = null;
  /** gv11 on: the secret article is open (shown as "No such page"). */
  private secretOpen = false;
  /** gv8–gv10: the phrase made the secret an ordinary last article. */
  private secretRaised = false;
  private mouse = { x: 0, y: 0 };
  private saveCount = 0;
  private cache = new Map<string, OldPageBitmap>();
  private paged = new Map<Uint8Array, { starts: number[]; pages: number }>();
  private texts: { music: number | null; quit: number; goto: number; banner: number };

  constructor(private issue: Issue, private cfg: OldIssueConfig, private hooks: { redraw(): void; quit(): void }) {
    this.assets = oldViewerAssets(issue.executable.bytes);
    let b = 0;
    this.bases = cfg.bases ?? issue.sections.map((s) => { const at = b; b += s.articles.length; return at; });
    const h2 = this.assets.h2;
    // Box texts start after a NUL or line feed; the save banner (not NUL-ended)
    // runs straight into the quit box's text.
    const line = (needle: string, stop: (b: number) => boolean) => {
      const at = find(h2, needle);
      if (at < 0) return null;
      let p = at;
      while (p > 0 && !stop(h2[p - 1]!)) p--;
      return p;
    };
    const must = (v: number | null, what: string) => { if (v === null) throw new Error(`viewer: "${what}" not found`); return v; };
    const ctrl = (b: number) => b < 0x20;
    this.texts = {
      music: cfg.music === 'requester' ? must(line('CHOOSE A MODULE', ctrl), 'CHOOSE A MODULE') : null,
      quit: must(line('OK TO QUIT', ctrl), 'OK TO QUIT'),
      goto: must(line('GOTO PAGE', ctrl), 'GOTO PAGE'),
      banner: must(line('This textfile was leeched', (b) => b === 0), 'banner'),
    };
  }

  get hidePointer(): boolean { return this.box?.kind === 'goto'; }

  // ------------------------------------------------------------ content

  private get g(): OldGlyphLayout { return this.cfg.glyphs; }

  private indexText(): Uint8Array { return this.assets.h2.subarray(this.g.index, this.g.index + this.g.indexLength); }

  /** The table entry for global article n. */
  private entry(n: number): Entry | undefined {
    for (let i = this.bases.length - 1; i >= 0; i--) {
      if (n >= this.bases[i]!) return this.issue.sections[i]?.articles[n - this.bases[i]!];
    }
    return undefined;
  }

  /** Global number of the secret article: disk 1's uncounted last entry. */
  private get secretIndex(): number { return this.issue.sections[0]?.articles.length ?? 0; }

  private isSecret(n: number): boolean {
    return (this.secretOpen && n === this.current) || (this.secretRaised && n === this.secretIndex);
  }

  /** Last selectable article in gv8–gv10 ("max"). */
  private get max(): number { return this.secretRaised ? this.secretIndex : this.secretIndex - 1; }

  private article(n = this.current): GartArticle | null {
    if (n < 0) return null;
    if (this.isSecret(n)) return this.secret()?.article ?? null;
    const a = this.entry(n);
    return a?.available ? a.load() : null;
  }

  /** The uncounted last entry of disk 1's table, "Secret Article" (gv13 0x06D4). */
  private secret(): { title: string; article: GartArticle } | null {
    const ref = this.issue.profile.sections[0]!.file;
    const f = this.issue.disks[0] && findFile(this.issue.disks[0], ref.name);
    if (!f) return null;
    const c = (f[0]! << 8) | f[1]!;
    const e = 2 + 48 * (c - 1);
    const u32 = (o: number) => ((f[o]! << 24) | (f[o + 1]! << 16) | (f[o + 2]! << 8) | f[o + 3]!) >>> 0;
    const off = u32(e + 40);
    const len = u32(e + 44);
    if (off + len > f.length || len < 8) return null;
    try { return { title: latin1(f.subarray(e, e + 40)), article: parseOldRecord(f.subarray(off, off + len), 'secret article') }; } catch { return null; }
  }

  private text(): Uint8Array | null {
    if (this.current < 0) return this.indexText();
    const a = this.article();
    if (!a || a.variant !== 'txt') return null;
    const m = this.mark;
    if (!m || m.n !== this.current || this.secretOpen) return a.text;
    // A search match flashes ({7 on, {7 off), like the later viewers' search (SPEC 20).
    if (m.text?.source !== a.text) m.text = { source: a.text, marked: markTerm(a.text, m.term, () => ['{7', '{7']) };
    return m.text.marked;
  }

  /** A search result (SPEC 20): article n at display page `page`, with `term` flashing. */
  private mark: { n: number; term: string; text?: { source: Uint8Array; marked: Uint8Array } } | null = null;
  openAt(n: number, page: number, term: string): void {
    this.box = null;
    this.mark = { n, term };
    this.cache.clear();
    this.load(n);
    this.page = Math.max(0, Math.min(page, this.pageCount() - 1));
    this.hooks.redraw();
  }

  private pagination(t: Uint8Array): { starts: number[]; pages: number } {
    let p = this.paged.get(t);
    if (!p) { p = oldPaginate(t); this.paged.set(t, p); }
    return p;
  }

  pageCount(): number {
    const a = this.article();
    if (this.current >= 0 && a?.pictures) return a.pictures.length;
    const t = this.text();
    return t ? this.pagination(t).pages : 1;
  }

  private picture(): PicturePage | undefined {
    const a = this.article();
    const p = a?.pictures?.[this.page]?.picture;
    return p ? { bytesPerRow: p.width / 8, height: p.height, depth: p.depth, planes: p.planes, palette: p.palette } : undefined;
  }

  private bitmap(): OldPageBitmap | undefined {
    const t = this.text();
    if (!t) return undefined;
    const key = `${this.current}/${this.secretOpen}/${this.page}/${this.mark?.n === this.current ? this.mark.term : ''}`;
    let bm = this.cache.get(key);
    if (!bm) {
      bm = renderOldPage(this.assets.h2, this.g, t, this.pagination(t).starts, this.page);
      if (this.cache.size > 64) this.cache.clear();
      this.cache.set(key, bm);
    }
    return bm;
  }

  private exists(n: number): boolean {
    if (n === -1) return true;
    if (this.secretRaised && n === this.secretIndex) return true;
    return !!this.entry(n)?.available;
  }

  /** Disk of global article n: its first number and article count; null in a gap or past the end. */
  private diskOf(n: number): { base: number; count: number } | null {
    for (let i = this.bases.length - 1; i >= 0; i--) {
      if (n >= this.bases[i]!) {
        const count = this.issue.sections[i]?.articles.length ?? 0;
        return n - this.bases[i]! < count ? { base: this.bases[i]!, count } : null;
      }
    }
    return null;
  }

  /** The next / previous existing article after n (gv11 skips its gap, 94 ↔ 99). */
  private nextExisting(n: number): number | null {
    for (let m = n + 1; m <= n + 8; m++) if (this.exists(m)) return m;
    return null;
  }
  private prevExisting(n: number): number {
    for (let m = n - 1; m > n - 8; m--) if (m < 0 || this.exists(m)) return Math.max(m, -1);
    return Math.max(n - 1, -1);
  }

  // ------------------------------------------------------------ drawing

  private statusLeft(): Uint8Array {
    const n = this.selection;
    const num = String((n + 1 + 1000) % 1000).padStart(3, '0');
    const h2 = this.assets.h2;
    const fixed = (o: number) => latin1(h2.subarray(o, o + 40));
    let title: string;
    if (n < 0) title = fixed(this.g.indexTitle);
    else if (this.secretOpen && n === this.current) title = fixed(this.g.noSuchPage); // past the counted table
    else if (this.secretRaised && n === this.secretIndex) title = this.secret()?.title ?? fixed(this.g.noSuchPage);
    else title = this.entry(n) ? this.entry(n)!.title.padEnd(40) : fixed(this.g.noSuchPage);
    return bytes(`${num} - ${title}`);
  }

  private statusRight(): Uint8Array {
    const two = (v: number) => String(v % 100).padStart(2, '0');
    return bytes(`Page ${two(this.page + 1)} of ${two(this.pageCount())}`);
  }

  private padState() {
    const P = this.cfg.pad;
    const last = this.pageCount() - 1;
    const n = this.selection;
    let top: boolean;
    if (this.cfg.legacy) top = n < this.max;
    else {
      const d = this.diskOf(n);
      top = (P.topLitBelow !== null && n < P.topLitBelow) || (d !== null && n - d.base < d.count - 1);
    }
    const bottom = P.bottomLitNeedsMax ? n >= 0 && n <= this.max : n >= 0;
    return { left: this.page > 0, right: this.page < last, top, bottom };
  }

  render(): Uint8ClampedArray<ArrayBuffer> {
    const A = this.assets;
    const picture = this.box ? undefined : this.picture();
    let page = picture ? undefined : this.bitmap();
    let palette = oldPalette(A.h2, this.g, this.colourOff, this.flashOn);
    if (page && this.current < 0 && !this.box) page = highlightOldLine(page, this.hoverRow, this.hoverCol, this.cfg.hover.bytes);
    if (this.box) {
      const base = page ?? { mem: new Uint8Array(4 * 0x5000 + 0x2000), links: [] };
      page = drawOldBox(base, A.h2, this.g, BOXES[this.box.kind], this.boxText(this.box));
      palette = oldPalette(A.h2, this.g, false, this.flashOn); // boxes always use the colour palette
    }
    return composeOldScreen({
      h1: A.h1, h2: A.h2, glyphs: this.g, page, picture, palette,
      statusLeft: this.statusLeft(), statusRight: this.statusRight(),
      panel: this.panel, panels: A.panels, panelPalette: A.panelPalette,
      pad: this.padState(), padLayout: this.cfg.pad,
    });
  }

  private boxText(b: Box): Uint8Array {
    const h2 = this.assets.h2;
    const t = boxText(h2, this.texts[b.kind]!);
    if (b.kind === 'goto') {
      const at = find(t, 'GOTO:{4');
      if (at >= 0) {
        const d = at + 7;
        t[d] = b.digits.charCodeAt(0) || 0x20;
        t[d + 1] = b.digits.charCodeAt(1) || 0x20;
        // The cursor mark sits 0x18 bytes after the digits (gv13 H2+0xF1DB/0xF1DC).
        const mark = this.cfg.gotoCursor;
        if (d + 0x19 < t.length) { t[d + 0x18] = b.digits.length === 0 ? mark : 0x20; t[d + 0x19] = b.digits.length === 0 ? 0x20 : mark; }
      }
    }
    return t;
  }

  // ------------------------------------------------------------ actions

  /** Loads article n (−1 = index, at its saved page where the viewer keeps one). */
  load(n: number): void {
    if (n !== -1 && !this.exists(n)) return;
    this.secretOpen = false;
    this.current = n;
    this.selection = n;
    this.page = n < 0 && this.cfg.saveIndexPage ? this.indexPage : 0;
    this.page = Math.min(this.page, this.pageCount() - 1);
    this.hooks.redraw();
  }

  private turn(delta: number, toEnd: boolean): void {
    const last = this.pageCount() - 1;
    this.page = toEnd ? (delta < 0 ? 0 : last) : Math.min(last, Math.max(0, this.page + delta));
    this.selection = this.current;
    this.hooks.redraw();
  }

  /** Steps the selection without loading (right button on the pad, cursor keys). */
  private step(delta: number): void {
    const s = this.selection;
    if (this.cfg.legacy) {
      if (delta > 0 && s < this.max) this.selection = s + 1;
      if (delta < 0 && s >= 0 && s <= this.max) this.selection = s - 1;
    } else if (delta > 0) {
      const n = this.nextExisting(s);
      this.selection = Math.min(998, n !== null && n > s + 1 && this.diskOf(s) ? n : s + 1);
    } else this.selection = this.prevExisting(s);
    this.hooks.redraw();
  }

  /** Loads the next article (gv13 0x0AAE). */
  private next(): void {
    if (this.cfg.legacy) { if (this.current < this.max) this.load(this.current + 1); return; }
    const d = this.diskOf(this.current);
    if (this.current < 0 || (d && this.current - d.base < d.count - 1)) return this.load(this.current + 1);
    const n = this.nextExisting(this.selection);
    if (n !== null) this.load(n);
  }

  /** Loads the previous article (gv13 0x0B68: the one before the selection; gv8–gv10: before the current one). */
  private previous(): void {
    if (this.current < 0) return;
    this.load(this.cfg.legacy ? this.current - 1 : this.prevExisting(this.selection));
  }

  private loadSelection(): void {
    if (this.selection !== this.current && this.exists(this.selection)) this.load(this.selection);
  }

  private open(box: Box): void { this.box = box; this.hooks.redraw(); }
  private close(): void { this.box = null; this.hooks.redraw(); }

  private toggleColour(): void { this.colourOff = !this.colourOff; this.hooks.redraw(); }
  private otherPanel(): void { this.panel = this.panel ? 0 : 1; this.hooks.redraw(); }

  /** Panel-1 button 3 / F5: the tune requester, or sound on/off in gv8–gv10. */
  private musicButton(): void {
    if (this.cfg.music === 'requester') return this.open({ kind: 'music' });
    music.toggleSound();
  }

  /** The music box (gv13 0x0FB6): item = (y − 161) / 9 within x 85–235, y 161–197. */
  private musicChoice(m: { x: number; y: number }): void {
    const b = BOXES.music;
    const y0 = 56 + b.y + 7 + 18;
    const x0 = b.x * 4 + 5;
    const x1 = (b.x + b.d2) * 4 - 5;
    const tunes = this.issue.modules.length;
    const rows = tunes + 1;
    this.box = null;
    if (m.x < x0 || m.x > x1 || m.y < y0 || m.y > y0 + 9 * rows) return this.hooks.redraw();
    const item = Math.min(Math.floor((m.y - y0) / 9), rows); // the row after the list repeats the last tune
    if (item === tunes) music.stop();
    else music.play(this.issue, Math.min(item, tunes - 1));
    this.load(-1); // gv13 0x1010: a new tune ends on the index
  }

  /** Quit box: OK only at the OK text (gv13 0x132A); anything else cancels. */
  private quitChoice(m: { x: number; y: number }): void {
    this.box = null;
    if (m.x >= 152 && m.x <= 173 && m.y >= 161 && m.y <= 166) return this.hooks.quit();
    this.hooks.redraw();
  }

  private gotoKey(e: KeyboardEvent, b: { kind: 'goto'; digits: string }): void {
    if (/^\d$/.test(e.key)) b.digits = b.digits.length === 0 ? e.key : b.digits[0] + e.key;
    else if (e.key === 'Backspace' || e.key === 'Delete') b.digits = '';
    else if (e.key === 'Escape') return this.close();
    else if (e.key === 'Enter') {
      this.box = null;
      const v = Number(b.digits || 'NaN') - 1;
      if (Number.isInteger(v) && v >= 0 && v < this.pageCount()) this.page = v;
      return this.hooks.redraw();
    }
    this.hooks.redraw();
  }

  // ------------------------------------------------------------ output

  private columns(): string[][] {
    const t = this.text();
    if (!t) return [];
    const lines = latin1(t).split(/[\x00-\x1f]/).map((l) => l.replace(/\{\{/g, '\x01').replace(/\{[\s\S]/g, '').replace(/\x01/g, '{').replace(/\}/g, ' '));
    const cols: string[][] = [];
    for (let c = 0; c < this.pagination(t).pages * 2; c++) cols.push(Array.from({ length: 22 }, (_, i) => lines[22 * c + i] ?? ''));
    return cols;
  }

  private banner(): string {
    const h2 = this.assets.h2;
    return latin1(h2.subarray(this.texts.banner, this.texts.banner + this.cfg.bannerLength));
  }

  /** Two-column pages as print-article writes them (0x31E6). */
  private pagesText(only?: number): string {
    const cols = this.columns();
    let s = '';
    for (let p = 0; p * 2 < cols.length; p++) {
      if (only !== undefined && p !== only) continue;
      for (let i = 0; i < 22; i++) s += cols[2 * p]![i]!.padEnd(40).slice(0, 40) + cols[2 * p + 1]![i]! + '\n';
      s += SEP + '\n';
    }
    return s;
  }

  private save(): void {
    if (!this.text() || this.current < 0) return;
    const single = this.columns().map((c) => c.join('\n') + '\n' + SEP + '\n').join('');
    const body = `${this.banner()}\n${this.pagesText()}\n${SEP}\n\n${single}`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
    a.download = `GrapevineArticle${String(this.saveCount++ % 100).padStart(2, '0')}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  private print(pageOnly: boolean): void {
    if (!this.text() || this.current < 0) return;
    const body = `${this.banner()}\n${this.pagesText(pageOnly ? this.page : undefined)}`;
    const frame = document.createElement('iframe');
    frame.style.display = 'none';
    document.body.append(frame);
    const pre = frame.contentDocument!.createElement('pre');
    pre.style.font = '10px monospace';
    pre.textContent = body;
    frame.contentDocument!.body.append(pre);
    window.setTimeout(() => { frame.contentWindow!.print(); window.setTimeout(() => frame.remove(), 1000); }, 100);
  }

  // ------------------------------------------------------------ input

  key(e: KeyboardEvent): void {
    const k = e.key;
    const done = () => e.preventDefault();
    const b = this.box;
    if (b) {
      done();
      if (b.kind === 'goto') return this.gotoKey(e, b);
      if (k === 'Enter') return b.kind === 'music' ? this.musicChoice(this.mouse) : this.quitChoice(this.mouse); // Return clicks at the pointer
      if (k === 'Escape') return this.close();
      return;
    }
    if (this.code !== null) { // Esc, phrase, Return (gv13 0x06D4)
      done();
      if (k === 'Enter') {
        const hit = this.cfg.secret !== undefined && this.code === this.cfg.secret && this.secret() !== null;
        this.code = null;
        if (!hit) return;
        if (this.cfg.legacy) { this.secretRaised = true; return this.load(this.secretIndex); }
        this.current = this.selection = this.secretIndex;
        this.secretOpen = true;
        this.page = 0;
        this.hooks.redraw();
        return;
      }
      if (k.length === 1 && this.code.length < 30) this.code += k;
      else if (k.length !== 1 && k !== 'Shift') this.code = null;
      return;
    }
    const isText = this.current >= 0 && !!this.text();
    switch (k) {
      case 'Escape': done(); this.code = ''; return;
      case 'F1': case 'Delete': case 'i': case 'I': done(); return this.load(-1);
      case 'F2': case 'Help': case 'h': case 'H': done(); return this.load(this.cfg.helpArticle);
      case 'F3': case 'p': case 'P': done(); if (isText) this.print(false); return;
      case 'Tab': done(); if (isText && this.cfg.printPage) this.print(true); return;
      case 'F4': case 's': case 'S': done(); if (isText) this.save(); return;
      case 'F5': case 'm': case 'M': done(); return this.musicButton();
      case 'F6': case 'c': case 'C': done(); return this.toggleColour();
      case 'F7': done(); return this.turn(-1, true);
      case 'F8': done(); return this.turn(1, true);
      case 'F9': case 'g': case 'G': done(); return this.open({ kind: 'goto', digits: '' });
      case 'F10': case 'q': case 'Q': done(); return this.open({ kind: 'quit' });
      case 'ArrowUp': done(); return this.step(1);
      case 'ArrowDown': done(); return this.step(-1);
      case 'ArrowLeft': done(); return this.turn(-1, false);
      case 'ArrowRight': done(); return this.turn(1, false);
      case 'Enter': done(); return this.loadSelection();
    }
    if (/^\d$/.test(k)) { // rolling three-digit number (gv13 0x07C2)
      done();
      const s = String((this.selection + 1 + 1000) % 1000).padStart(3, '0').slice(1) + k;
      this.selection = Number(s) - 1;
      this.hooks.redraw();
    }
  }

  /** The index link under the pointer: row (y − 56) / 9, in the column under x for gv8/gv9. */
  private linkAt(m: { x: number; y: number }): { row: number; col: 0 | 1; link: number } | null {
    if (this.current >= 0 || m.y < 56 || m.y > 255) return null;
    const row = Math.floor((m.y - 56) / 9);
    const col: 0 | 1 = this.cfg.hover.perColumn && m.x >= 160 ? 1 : 0;
    const link = row < 22 ? this.bitmap()?.links[22 * col + row] ?? 0 : 0;
    return link > 0 ? { row, col, link } : null;
  }

  move(m: { x: number; y: number }): void {
    this.mouse = m;
    if (this.box) return;
    const hit = this.linkAt(m);
    const row = hit ? hit.row : -1;
    const col = hit ? hit.col : 0;
    if (row !== this.hoverRow || col !== this.hoverCol) { this.hoverRow = row; this.hoverCol = col; this.hooks.redraw(); }
  }

  leave(): void { if (this.hoverRow >= 0) { this.hoverRow = -1; this.hooks.redraw(); } }

  click(m: { x: number; y: number }, right: boolean): void {
    this.mouse = m;
    if (this.box) {
      if (this.box.kind === 'music') return this.musicChoice(m);
      if (this.box.kind === 'quit') return this.quitChoice(m);
      return; // goto: keyboard only
    }
    const inBox = (x0: number, x1: number, y0: number, y1: number) => m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1;
    const hit = this.linkAt(m);
    if (hit) {
      if (this.cfg.saveIndexPage) this.indexPage = this.page;
      this.selection = hit.link - 1;
      if (this.exists(hit.link - 1)) this.load(hit.link - 1); else this.hooks.redraw();
      return;
    }
    if (inBox(-3, 20, 56, 260)) return this.turn(-1, right);
    if (inBox(294, 317, 56, 260)) return this.turn(1, right);
    if (inBox(284, 293, 276, 284)) return this.turn(-1, right);
    if (inBox(305, 314, 276, 284)) return this.turn(1, right);
    const forward = () => (right ? this.step(1) : this.next());
    const back = () => (right ? this.step(-1) : this.previous());
    const nextTop = this.cfg.pad.nextSquare === 'top';
    if (inBox(295, 304, 267, 274)) return nextTop ? forward() : back();
    if (inBox(295, 304, 286, 293)) return nextTop ? back() : forward();
    if (inBox(295, 303, 277, 284)) return this.loadSelection();
    if (inBox(230, 272, 267, 293)) return this.otherPanel();
    const buttons: [number, number][] = [[4, 46], [50, 91], [95, 136], [140, 180], [186, 226]];
    const b = buttons.findIndex(([x0, x1]) => inBox(x0, x1, 267, 293));
    if (b < 0) return;
    const isText = this.current >= 0 && !!this.text();
    if (this.panel === 0) {
      const act = this.cfg.panel0[b];
      if (act === 'help') return this.load(this.cfg.helpArticle);
      if (act === 'goto') return this.open({ kind: 'goto', digits: '' });
      if (act === 'first') return this.turn(-1, true);
      if (act === 'last') return this.turn(1, true);
      if (act === 'index') return this.load(-1);
      return;
    }
    const actions = [
      () => { if (isText) this.print(right && this.cfg.printPage); },
      () => { if (isText) this.save(); },
      () => this.musicButton(),
      () => this.toggleColour(),
      () => this.open({ kind: 'quit' }),
    ];
    actions[b]!();
  }
}

function find(hay: Uint8Array, text: string): number {
  const n = [...text].map((c) => c.charCodeAt(0));
  outer: for (let i = 0; i + n.length <= hay.length; i++) {
    for (let k = 0; k < n.length; k++) if (hay[i + k] !== n[k]) continue outer;
    return i;
  }
  return -1;
}

function latin1(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return s;
}

function bytes(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}
