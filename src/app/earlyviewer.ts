/**
 * The viewer of issues 5–7 (SPEC 18), after GRAPEVINE5.EXE and the issue 6/7
 * grapevine.exe: keyboard driven, a fixed 8-colour page, top and bottom bars,
 * figures A–D, hidden text (R), and in 6/7 a password prompt. main.ts keeps the
 * shell; this class handles the viewer once the intro screens are done.
 */
import { decrunch, findFile, readAdf, type AdfImage } from '../core/index.js';
import { loadViewer } from '../exe/viewer.js';
import { markTerm } from '../search/highlight.js';
import { composeEarlyScreen, earlyPaginate, earlyPicture, renderEarlyPage, type EarlyPicture } from '../render/earlypage.js';

export interface EarlyConfig {
  issue: number;
  /** Folder on the disk holding the viewer and data files. */
  dir: string;
  exe: string;
  /** Articles files; `fileOf(n)` picks one for article n. */
  files: string[];
  fileOf: (n: number) => number;
  /** Intro screens + (6/7) music: a list record. */
  intro: string;
  /** Hunk roles. */
  hunks: { strings: number; font: number; copper: number; password?: number };
  /** Offsets in the strings hunk. */
  titles: number;
  table: number;
  max: number;
  help: number;
  pageString: number;
  digits: number;
  gotoPage: number;
  pageInvalid: number;
  articleInvalid: number;
  /** Panel offset in the copper hunk. */
  panel: number;
  /** gv5: the module in the copper hunk; 6/7: GRAPEDATA2 entry 3. */
  music: { hunk: number; at: number } | 'intro';
  /** gv7: bottom-bar ink for an article whose file isn't resident, per file. */
  fileInk?: number[];
  /** 6/7: password tables in the password hunk. */
  password?: { secret: number; reboot: number; names: number; replies: number; rebootReply: string };
}

/** Issue 5 (GRAPEVINE5.EXE, not crunched). */
export const EARLY_GV5: EarlyConfig = {
  issue: 5, dir: 'grapevine5', exe: 'GRAPEVINE5.EXE', files: ['GRAPEDATA1.BIN'], fileOf: () => 0, intro: 'GRAPEDATA2.BIN',
  hunks: { strings: 2, font: 3, copper: 1 },
  titles: 0x9da, table: 0x122c, max: 0x12fc, help: 0x25c,
  pageString: 0x8dc, digits: 0x95a, gotoPage: 0x90a, pageInvalid: 0x932, articleInvalid: 0x962,
  panel: 0x2eb14, music: { hunk: 1, at: 0x418 },
};
/** Issue 6 (PowerPacker executable). */
export const EARLY_GV6: EarlyConfig = {
  issue: 6, dir: 'GRAPEVINE6', exe: 'grapevine.exe', files: ['GRAPEDATA1.bin'], fileOf: () => 0, intro: 'GRAPEDATA2.bin',
  hunks: { strings: 3, font: 4, copper: 2, password: 1 },
  titles: 0xa18, table: 0x1424, max: 0x1518, help: 0x25e,
  pageString: 0x91a, digits: 0x998, gotoPage: 0x948, pageInvalid: 0x970, articleInvalid: 0x9a0,
  panel: 0x41c, music: 'intro',
  password: { secret: 0x34, reboot: 0x3e, names: 0x4a8, replies: 0x4e8, rebootReply: 'LET ME IN' },
};
/** Issue 7: articles 1–83 in GRAPEDATA0, 84–88 in GRAPEDATA1. */
export const EARLY_GV7: EarlyConfig = {
  ...EARLY_GV6,
  issue: 7, dir: 'GRAPEVINE7', files: ['GRAPEDATA0.bin', 'GRAPEDATA1.bin'], fileOf: (n) => (n <= 0x53 ? 0 : 1),
  titles: 0x9f2, table: 0x1868, max: 0x19d0,
  pageString: 0x8f4, digits: 0x972, gotoPage: 0x922, pageInvalid: 0x94a, articleInvalid: 0x97a,
  fileInk: [0x811, 0x060],
  password: { secret: 0x34, reboot: 0x3e, names: 0x466, replies: 0x4a6, rebootReply: 'LSDACCESS' },
};

const u16 = (b: Uint8Array, o: number) => (b[o]! << 8) | b[o + 1]!;
const u32 = (b: Uint8Array, o: number) => ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0;
const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
const latin1 = (b: Uint8Array) => String.fromCharCode(...b);

/** A u32-length-prefixed PowerPacker blob at `o` (SPEC 18.2). */
function blob(b: Uint8Array, o: number, where: string): Uint8Array {
  const n = u32(b, o);
  return decrunch(b.subarray(o + 4, o + 4 + n), { where });
}

/** A list record: u16 type ≠ 0, then zero-terminated u32 blob offsets. */
function listOffsets(b: Uint8Array, o: number): number[] {
  const out: number[] = [];
  for (let k = 0; ; k++) { const f = u32(b, o + 2 + 4 * k); if (f === 0 || k > 64) break; out.push(f); }
  return out;
}

/** The stripped ProTracker module (8-byte sample records, SPEC 18.3) as a standard M.K. module. */
export function earlyModule(m: Uint8Array): Uint8Array {
  let npat = 0;
  for (let i = 0; i < 128; i++) npat = Math.max(npat, m[0xfa + i]!);
  let samples = 0;
  for (let s = 0; s < 31; s++) samples += u16(m, 8 * s) * 2;
  const body = 0x17e + (npat + 1) * 1024 + samples;
  const out = new Uint8Array(1084 + body - 0x17e);
  for (let s = 0; s < 31; s++) {
    const o = 20 + 30 * s + 22;
    out.set(m.subarray(8 * s, 8 * s + 8), o);
    out[o + 2] = 0; // the replayer zeroes finetune
  }
  out[950] = m[0xf8]!;
  out[951] = 0x7f;
  out.set(m.subarray(0xfa, 0xfa + 128), 952);
  out.set(bytes('M.K.'), 1080);
  out.set(m.subarray(0x17e, Math.min(m.length, body)), 1084);
  return out;
}

/** An intro screen (320 × 256, row-interleaved, palette first) as plane-after-plane bitmaps. */
function introScreen(d: Uint8Array, planes: number, colours: number) {
  const palette = Array.from({ length: 32 }, (_, i) => (i < colours ? u16(d, 2 * i) : 0));
  const base = 2 * colours;
  const out = new Uint8Array(planes * 40 * 256);
  for (let y = 0; y < 256; y++) for (let b = 0; b < planes; b++) out.set(d.subarray(base + (y * planes + b) * 40, base + (y * planes + b + 1) * 40), b * 40 * 256 + y * 40);
  return { width: 320, height: 256, depth: planes, planes: out, palette };
}

/** Amiga raw keyboard byte (CIA-A SDR) to a character: keycode = ror8(~sdr, 1). */
const KEYS: Record<number, string> = { 0x40: ' ' };
'QWERTYUIOP'.split('').forEach((c, i) => (KEYS[0x10 + i] = c));
'ASDFGHJKL'.split('').forEach((c, i) => (KEYS[0x20 + i] = c));
'ZXCVBNM'.split('').forEach((c, i) => (KEYS[0x31 + i] = c));
function sdrText(b: Uint8Array, o: number): string {
  let s = '';
  for (let p = o; b[p] !== 0 && p < o + 16; p++) { const k = (~b[p]! & 0xff); s += KEYS[((k >> 1) | (k << 7)) & 0xff] ?? '?'; }
  return s;
}

type Mode = { kind: 'page' } | { kind: 'help'; startup: boolean } | { kind: 'figure'; pic: EarlyPicture }
  | { kind: 'goto'; digits: string } | { kind: 'password'; typed: string } | { kind: 'reply'; text: string };

export class EarlyViewer {
  private disk: AdfImage;
  private strs: Uint8Array;
  private font: Uint8Array;
  private copper: Uint8Array;
  private pw: Uint8Array | null;
  private data: Uint8Array[];
  private max: number;
  /** The decoded intro screens and module, for main.ts's shared intro and music. */
  readonly screens: ReturnType<typeof introScreen>[];
  readonly module: Uint8Array;
  current = 0;
  selection = 0;
  private half = false; // one digit typed
  page = 0;
  private resident = 0;
  private mode: Mode = { kind: 'page' };
  private reveal = false;
  private cycle = 0;
  private secret = false;
  private flash: number | undefined;
  private rightMsg = '';
  private names: { name: string; reply: string }[] = [];
  private cache: { key: string; text: Uint8Array | null; starts: number[]; pics: number[] | null } | null = null;

  constructor(disks: Uint8Array[], readonly cfg: EarlyConfig, private hooks: { redraw(): void; quit(): void; filter?(): void }) {
    this.disk = readAdf(disks[0]!);
    const file = (name: string) => {
      const f = findFile(this.disk, `${cfg.dir}/${name}`);
      if (!f) throw new Error(`issue ${cfg.issue}: ${cfg.dir}/${name} not found`);
      return f;
    };
    const { hunks } = loadViewer(file(cfg.exe));
    this.strs = hunks[cfg.hunks.strings]!;
    this.font = hunks[cfg.hunks.font]!;
    this.copper = hunks[cfg.hunks.copper]!;
    this.pw = cfg.hunks.password !== undefined ? hunks[cfg.hunks.password]! : null;
    this.max = u16(this.strs, cfg.max);
    this.data = cfg.files.map(file);
    const intro = file(cfg.intro);
    const offs = listOffsets(intro, 0);
    this.screens = offs.slice(0, 2).map((o, k) => {
      const d = blob(intro, o, `${cfg.intro} screen ${k + 1}`);
      return d.length === 40992 ? introScreen(d, 4, 16) : introScreen(d, 5, 32);
    });
    const mod = cfg.music === 'intro' ? blob(intro, offs[2]!, `${cfg.intro} music`) : hunks[cfg.music.hunk]!.subarray(cfg.music.at);
    this.module = earlyModule(mod);
    if (this.pw && cfg.password) {
      const P = cfg.password;
      for (let i = 0; i < 16; i++) {
        const r = u32(this.pw, P.replies + 4 * i);
        this.names.push({ name: sdrText(this.pw, u32(this.pw, P.names + 4 * i)), reply: latin1(this.pw.subarray(r + 2, r + 2 + u16(this.pw, r))) });
      }
    }
  }

  /** After the intro: the help page with blank bars, then the index (gv5 0x558). */
  start(): void { this.mode = { kind: 'help', startup: true }; this.hooks.redraw(); }

  // ------------------------------------------------------------ content

  private title(n: number): Uint8Array { return this.strs.subarray(this.cfg.titles + 0x26 * n, this.cfg.titles + 0x26 * n + 37); }

  /** Article n's record: (buffer, offset). The index and the secret article live in the viewer. */
  private record(n: number): [Uint8Array, number] {
    const v = u32(this.strs, this.cfg.table + 4 * n);
    if (n === 0 || (this.pw && n === this.max)) return [this.strs, v];
    return [this.data[this.cfg.fileOf(n)]!, v];
  }

  private content(): { text: Uint8Array | null; starts: number[]; pics: number[] | null } {
    const mark = this.mark?.n === this.current ? this.mark.term : '';
    const key = `${this.current}/${mark}`;
    if (this.cache?.key === key) return this.cache;
    const [b, o] = this.record(this.current);
    let r: { key: string; text: Uint8Array | null; starts: number[]; pics: number[] | null };
    if (u16(b, o) === 0) {
      let text = blob(b, o + 0x12, `article ${this.current}`);
      if (mark) text = this.marked(text, mark);
      r = { key, text, starts: earlyPaginate(text), pics: null };
    } else {
      const pics = listOffsets(b, o).map((f) => o + f);
      r = { key, text: null, starts: pics.map((_, i) => i), pics };
    }
    this.cache = r;
    return r;
  }

  private lastPage(): number { return this.content().starts.length - 1; }

  /** Articles for the search corpus (SPEC 20): 1…max, without the index (0) or the private area of 6–7. */
  corpusArticles(): { n: number; title: string; text: Uint8Array | null; pages: number }[] {
    const out: { n: number; title: string; text: Uint8Array | null; pages: number }[] = [];
    const last = this.pw ? this.max - 1 : this.max;
    for (let n = 1; n <= last; n++) {
      const [b, o] = this.record(n);
      const title = latin1(this.title(n)).trim();
      if (u16(b, o) === 0) out.push({ n, title, text: blob(b, o + 0x12, `article ${n}`), pages: 0 });
      else out.push({ n, title, text: null, pages: listOffsets(b, o).length });
    }
    return out;
  }

  private figure(k: number): EarlyPicture | null {
    const [b, o] = this.record(this.current);
    if (u16(b, o) !== 0) return null;
    const f = u32(b, o + 2 + 4 * k);
    return f ? earlyPicture(blob(b, o + f, `figure ${'ABCD'[k]}`)) : null;
  }

  private picturePage(): EarlyPicture | null {
    const c = this.content();
    if (!c.pics) return null;
    const [b] = this.record(this.current);
    return earlyPicture(blob(b, c.pics[this.page]!, `picture ${this.page}`));
  }

  // ------------------------------------------------------------ drawing

  private str(o: number, n = 40): Uint8Array { return this.strs.slice(o, o + n); }

  private statusLeft(): Uint8Array {
    const m = this.mode;
    if (m.kind === 'password') return bytes(`Please Enter Password: ${m.typed}`.padEnd(40).slice(0, 40));
    if (m.kind === 'reply') return bytes(m.text.slice(0, 40));
    const d = this.str(this.cfg.digits, 2);
    if (this.half) return d.slice(0, 1);
    if (this.selection > this.max) return Uint8Array.of(...d, 0x20, ...this.str(this.cfg.articleInvalid, 37));
    return Uint8Array.of(...bytes(String(this.selection).padStart(2, '0')), 0x20, ...this.title(this.selection));
  }

  private statusRight(): Uint8Array {
    const m = this.mode;
    if (m.kind === 'reply') return bytes(m.text.slice(40, 80));
    if (m.kind === 'goto') {
      const s = this.str(this.cfg.gotoPage);
      s[0x26] = m.digits.charCodeAt(0) || 0x20;
      s[0x27] = m.digits.charCodeAt(1) || 0x20;
      return s;
    }
    if (this.rightMsg === 'invalid') return this.str(this.cfg.pageInvalid);
    return new Uint8Array(0);
  }

  /** gv7: dark red / green when the selection's file isn't in memory (0xF2A). */
  private statusInk(): number {
    const ink = this.cfg.fileInk;
    const s = this.selection;
    if (!ink || this.half || s <= 0 || s >= this.max) return 0x000;
    const f = this.cfg.fileOf(s);
    return f !== this.resident ? ink[f]! : 0x000;
  }

  render(): Uint8ClampedArray<ArrayBuffer> {
    const m = this.mode;
    const base = { font: this.font, cycle: this.cycle, reveal: this.reveal, panel: this.copper.subarray(this.cfg.panel), flash: this.flash };
    const status = { left: this.statusLeft(), right: this.statusRight(), ink: this.statusInk() };
    if (m.kind === 'help') {
      const t = this.strs.subarray(this.cfg.help, this.strs.indexOf(0, this.cfg.help));
      const page = renderEarlyPage(this.font, t, 0);
      return composeEarlyScreen({ ...base, page, top: m.startup ? { left: new Uint8Array(0), right: new Uint8Array(0) } : this.top(),
        status: m.startup ? { left: new Uint8Array(0), right: new Uint8Array(0), ink: 0 } : status });
    }
    if (m.kind === 'figure') return composeEarlyScreen({ ...base, picture: m.pic, status });
    const c = this.content();
    if (c.pics) return composeEarlyScreen({ ...base, picture: this.picturePage() ?? undefined, status });
    const page = renderEarlyPage(this.font, c.text!, c.starts[this.page] ?? 0);
    return composeEarlyScreen({ ...base, page, top: this.top(), status });
  }

  private top(): { left: Uint8Array; right: Uint8Array } {
    const s = this.str(this.cfg.pageString);
    const two = (v: number) => bytes(String(v % 100).padStart(2, '0'));
    s.set(two(this.page), 0x23);
    s.set(two(this.lastPage()), 0x26);
    return { left: this.title(this.current), right: s };
  }

  /** Inks 5 and 6 fall in 15 steps every third frame (gv5 0x1358). Returns true if a redraw is needed. */
  tick(): boolean {
    this.cycle = (this.cycle + 1) % 15;
    return true;
  }

  // ------------------------------------------------------------ actions

  /** A search result (SPEC 20): article n at page `page`, the term in red (green on red text), then the ink it interrupted. */
  private mark: { n: number; term: string } | null = null;
  openAt(n: number, page: number, term: string): void {
    this.mark = { n, term };
    this.half = false;
    this.selection = n;
    this.load(n);
    this.page = Math.max(0, Math.min(page, this.lastPage()));
    this.hooks.redraw();
  }

  private marked(text: Uint8Array, term: string): Uint8Array {
    // The ink at each position: 1 at every page start, then the last {1–7 (renderEarlyPage).
    const ink = new Uint8Array(text.length);
    const starts = new Set(earlyPaginate(text));
    let c = 1;
    for (let i = 0; i < text.length; i++) {
      if (starts.has(i)) c = 1;
      if (text[i] === 0x7b && i + 1 < text.length && text[i + 1]! >= 0x31 && text[i + 1]! <= 0x37) c = text[i + 1]! - 0x30;
      ink[i] = c;
    }
    return markTerm(text, term, (at) => { const was = ink[at]!; return [was === 2 ? '{3' : '{2', `{${was}`]; });
  }

  private load(n: number): void {
    if (n > 0 && n < this.max) this.resident = this.cfg.fileOf(n);
    this.current = n;
    this.page = 0;
    this.rightMsg = '';
    this.cache = null;
    this.mode = { kind: 'page' };
    this.hooks.redraw();
  }

  private turn(d: number): void {
    const p = this.page + d;
    if (p < 0 || p > this.lastPage()) return;
    this.page = p;
    this.rightMsg = '';
    this.hooks.redraw();
  }

  /** Return (gv5 0x74E): load the selection unless half typed, too high, current, or the locked secret. */
  private confirm(): void {
    const s = this.selection;
    if (this.half || s > this.max || s === this.current) return;
    if (this.pw && s === this.max && !this.secret) return;
    this.load(s);
  }

  private step(d: number): void {
    if (this.half || this.selection > this.max) this.selection = this.current;
    this.half = false;
    if (d > 0 && this.selection < this.max) this.selection++;
    if (d < 0 && this.selection > 0) this.selection--;
    this.hooks.redraw();
  }

  private digit(k: string): void {
    if (!this.half) { this.tens = k; this.half = true; this.patchDigits(k, ' '); }
    else { this.half = false; this.selection = Number(this.tens + k); this.patchDigits(this.tens, k); }
    this.hooks.redraw();
  }
  private tens = '0';
  /** The bar shows the typed digits from the viewer's own digit string (gv5 H2+0x95A). */
  private patchDigits(a: string, b: string): void {
    this.strs[this.cfg.digits] = a.charCodeAt(0);
    this.strs[this.cfg.digits + 1] = b.charCodeAt(0);
  }

  private password(typed: string): void {
    const P = this.cfg.password!;
    const pw = this.pw!;
    this.mode = { kind: 'page' };
    if (!typed) return this.hooks.redraw();
    if (typed === sdrText(pw, P.secret)) {
      this.secret = !this.secret;
      let n = 0;
      const t = globalThis.setInterval(() => { this.flash = n++ % 2 ? 0xff0 : 0xf0f; this.hooks.redraw(); if (n > 8) { globalThis.clearInterval(t); this.flash = undefined; this.hooks.redraw(); } }, 40);
      return;
    }
    if (typed === sdrText(pw, P.reboot)) {
      this.mode = { kind: 'reply', text: this.rebootText() };
      this.hooks.redraw();
      globalThis.setTimeout(() => { this.mode = { kind: 'page' }; this.hooks.quit(); }, 4000); // the original reboots (DEVIATIONS D-18)
      return;
    }
    const hit = this.names.find((x) => x.name === typed);
    if (hit) { this.mode = { kind: 'reply', text: hit.reply }; return this.hooks.redraw(); }
    this.hooks.redraw();
  }

  /** The reboot reply: the string just before the secret password in the password hunk. */
  private rebootText(): string {
    const pw = this.pw!;
    const i = latin1(pw).search(/Har Har Har|We wish you a merry Xmas/);
    if (i < 0) return '';
    let e = i;
    while (e < pw.length && pw[e]! >= 0x20) e++;
    return latin1(pw.subarray(i, e));
  }

  // ------------------------------------------------------------ input

  key(e: KeyboardEvent): void {
    if (e.repeat) { e.preventDefault(); return; }
    const k = e.key;
    const m = this.mode;
    const done = () => e.preventDefault();
    if (m.kind === 'figure') { done(); this.mode = { kind: 'page' }; return this.hooks.redraw(); } // the key is consumed
    if (m.kind === 'reply') { if (/^[a-z ]$/i.test(k) || k === 'Enter') { done(); this.mode = { kind: 'page' }; this.hooks.redraw(); } return; }
    if (m.kind === 'password') {
      done();
      if (k === 'Enter') return this.password(m.typed);
      if (/^[a-z ]$/i.test(k)) { m.typed += k.toUpperCase(); if (m.typed.length >= 12) return this.password(m.typed); this.hooks.redraw(); }
      return;
    }
    if (m.kind === 'goto') {
      done();
      if (/^\d$/.test(k)) { m.digits = m.digits.length < 2 ? m.digits + k : k; return this.hooks.redraw(); }
      if (k === 'Escape') { this.mode = { kind: 'page' }; return this.hooks.redraw(); } // DEVIATIONS D-18: the original can't cancel
      if (k === 'Enter' && m.digits.length === 2) {
        const v = Number(m.digits);
        this.mode = { kind: 'page' };
        if (v > this.lastPage()) this.rightMsg = 'invalid'; else { this.page = v; this.rightMsg = ''; }
        this.hooks.redraw();
      }
      return;
    }
    if (m.kind === 'help') { this.mode = { kind: 'page' }; if (m.startup) this.load(0); else this.hooks.redraw(); } // the key also acts
    const isText = !this.content().pics;
    switch (k) {
      case 'Escape': if (this.pw) { done(); this.mode = { kind: 'password', typed: '' }; this.hooks.redraw(); } return;
      case 'ArrowLeft': done(); return this.turn(-1);
      case 'ArrowRight': done(); return this.turn(1);
      case 'f': case 'F': done(); return void this.hooks.filter?.();
      case 'Delete': case 'i': case 'I': done(); return this.load(0);
      case 'r': case 'R': done(); if (isText) { this.reveal = true; this.hooks.redraw(); } return;
      case 'a': case 'A': case 'b': case 'B': case 'c': case 'C': case 'd': case 'D': {
        done();
        if (!isText) return;
        const pic = this.figure('abcd'.indexOf(k.toLowerCase()));
        if (pic) { this.mode = { kind: 'figure', pic }; this.hooks.redraw(); }
        return;
      }
      case 'g': case 'G': done(); this.mode = { kind: 'goto', digits: '' }; return this.hooks.redraw();
      case 'Help': case 'h': case 'H': case 'F1': done(); if (isText) { this.mode = { kind: 'help', startup: false }; this.hooks.redraw(); } return;
      case 'Enter': done(); return this.confirm();
      case 'ArrowUp': done(); return this.step(1);
      case 'ArrowDown': done(); return this.step(-1);
    }
    if (/^\d$/.test(k)) { done(); this.digit(k); }
  }

  keyUp(e: KeyboardEvent): void {
    if ((e.key === 'r' || e.key === 'R') && this.reveal) { this.reveal = false; this.hooks.redraw(); }
  }

  /** Left button: previous page; right: next (held: repeats, handled by main). */
  click(right: boolean): void {
    if (this.mode.kind !== 'page') return;
    this.turn(right ? 1 : -1);
  }
}
