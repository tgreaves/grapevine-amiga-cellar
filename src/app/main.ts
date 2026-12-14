/**
 * Grapevine Cellar viewer: the original GV20/GV21 interface rebuilt from
 * each issue's own data (SPEC 12, 13.6). Deviations are logged in
 * DEVIATIONS.md.
 */
import { GRAPEVINE_20, GRAPEVINE_21, loadIssue, parseGart, type GartArticle, type Issue, type IssueArticle, type IssueProfile } from '../core/index.js';
import { viewerAssets, type ViewerAssets } from '../exe/viewer.js';
import { pageStarts, renderPage, type PageBitmap } from '../render/page.js';
import { composeScreen, SCREEN_FIRST_LINE, SCREEN_HEIGHT, SCREEN_WIDTH, type PicturePage } from '../render/screen.js';
import { music } from './music.js';

const ISSUES: Record<string, { profile: IssueProfile; files: string[] }> = {
  '20': { profile: GRAPEVINE_20, files: ['adf/grapevine20-1.adf', 'adf/grapevine20-2.adf'] },
  '21': { profile: GRAPEVINE_21, files: ['adf/grapevine21-1.adf', 'adf/grapevine21-2.adf'] },
};
const FLASH_MS = 41 * 20; // 41 PAL frames per flash state (SPEC 7.4)
const LONG_PRESS_MS = 500;
const SAVE_BANNER = [
  '-----------------------------------------------------------------------------',
  "This textfile was taken from LSD's Grapevine Magazine!",
  'If you wish to use it for other productions please check with the author',
  'of the article or LSD.  If this save article function is abused it will',
  'not be included in future versions.',
  '-----------------------------------------------------------------------------',
];

const canvas = document.querySelector<HTMLCanvasElement>('#screen')!;
const ctx = canvas.getContext('2d')!;
const statusEl = document.querySelector<HTMLElement>('#status')!;

interface Loaded {
  key: string;
  issue: Issue;
  assets: ViewerAssets;
  index: GartArticle;
  articles: IssueArticle[]; // global numbering: internal n, displayed n + 1
}

type Prompt = { kind: 'goto' | 'search' | 'number'; text: string } | { kind: 'music' } | null;

const state = {
  loaded: null as Loaded | null,
  mode: 'intro' as 'intro' | 'viewer',
  introStep: 0,
  current: -1, // -1 = index
  page: 0,
  panel: 0 as 0 | 1,
  colourOff: false,
  flashOn: true,
  selecting: null as number | null, // article pad candidate
  prompt: null as Prompt,
  message: '',
  search: null as { term: string; article: number } | null,
  hoverRow: -1, // index line under the mouse (SPEC 12.4)
};

let pageCache: { key: string; bitmap: PageBitmap } | null = null;

// ---------------------------------------------------------------- loading

async function fetchIssue(key: string): Promise<Uint8Array[]> {
  const files = ISSUES[key]!.files;
  return Promise.all(files.map(async (f) => {
    const r = await fetch(f);
    if (!r.ok) throw new Error(`${f}: HTTP ${r.status}`);
    return new Uint8Array(await r.arrayBuffer());
  }));
}

function open(key: string, disks: Uint8Array[]): void {
  const profile = ISSUES[key]!.profile;
  const issue = loadIssue(disks, profile);
  const assets = viewerAssets(issue.executable.bytes);
  const index = parseGart(assets.indexGart, `${issue.executable.name} embedded index`);
  const articles = issue.sections.flatMap((s) => s.articles);
  state.loaded = { key, issue, assets, index, articles };
  state.mode = 'intro';
  state.introStep = 0;
  state.current = -1;
  state.page = 0;
  state.panel = 0;
  state.colourOff = false;
  state.selecting = null;
  state.prompt = null;
  state.search = null;
  pageCache = null;
  for (const b of document.querySelectorAll<HTMLButtonElement>('nav button[data-issue]')) b.setAttribute('aria-pressed', String(b.dataset['issue'] === key));
  music.switchIssue(issue);
  setStatus(issue.notes.length ? `Loaded issue ${key}. ${issue.notes.length} note(s) in the console.` : `Loaded issue ${key}.`);
  for (const n of issue.notes) console.info(n);
  draw();
}

async function openIssue(key: string): Promise<void> {
  try {
    setStatus(`Loading issue ${key}…`);
    open(key, await fetchIssue(key));
  } catch (e) {
    setStatus(`Couldn't load issue ${key}: ${(e as Error).message}`);
    console.error(e);
  }
}

function setStatus(s: string): void { statusEl.textContent = s; }

// ---------------------------------------------------------------- content

function currentArticle(): GartArticle | null {
  const L = state.loaded!;
  if (state.current < 0) return L.index;
  const a = L.articles[state.current];
  if (!a || !a.available) return null;
  return a.load();
}

function articleText(art: GartArticle): Uint8Array {
  const s = state.search;
  if (!s || s.article !== state.current || state.current < 0) return art.text;
  return highlight(art.text, s.term);
}

/** As the original search: each match becomes `{7` + capitals + `{1` (0x5322). */
function highlight(text: Uint8Array, term: string): Uint8Array {
  const src = latin1(text);
  const re = new RegExp(term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
  return fromLatin1(src.replace(re, (m) => `{7${m.toUpperCase()}{1`));
}

function pageCount(art: GartArticle): number {
  if (art.pictures) return art.pictures.length;
  return pageStarts(articleText(art)).length;
}

function pictureFor(art: GartArticle, page: number): PicturePage | undefined {
  const pics = art.pictures;
  if (!pics) return undefined;
  const p = [...pics].sort((a, b) => a.key - b.key)[page]?.picture;
  if (!p) return undefined;
  const bytesPerRow = p.width / 8;
  return { bytesPerRow, height: p.height, depth: p.depth, planes: p.planes, palette: p.palette };
}

function pageBitmap(art: GartArticle): PageBitmap {
  const key = `${state.loaded!.key}/${state.current}/${state.page}/${state.colourOff}/${state.search?.term ?? ''}`;
  if (pageCache?.key === key) return pageCache.bitmap;
  const L = state.loaded!;
  const text = articleText(art);
  const starts = pageStarts(text);
  const bitmap = renderPage({
    h2: L.assets.h2,
    text,
    start: starts[state.page] ?? 0,
    braceAsColon: state.current < 0,
    colourOff: state.colourOff,
    clip: (slot) => {
      const name = art.clipSlots[slot]?.name;
      return name ? L.issue.clip(name) : undefined;
    },
  });
  pageCache = { key, bitmap };
  return bitmap;
}

function pagePalette(art: GartArticle): number[] {
  return art.locl?.pagePalettes.get(state.page) ?? art.palette.a;
}

function titleOf(n: number): string {
  if (n < 0) return 'Index';
  return state.loaded!.articles[n]?.title ?? '';
}

const pad = (n: number, w: number) => String(Math.max(0, n)).padStart(w, '0');

function statusLeft(): string {
  const p = state.prompt;
  if (p?.kind === 'goto') return `Goto page: ${p.text}_`;
  if (p?.kind === 'search') return `Search for: ${p.text}_`;
  if (p?.kind === 'number') return `${p.text}_`;
  if (p?.kind === 'music') return `Music: 1 - 3, 0 = off`;
  if (state.message) return state.message;
  const n = state.selecting ?? state.current;
  if (state.selecting !== null && !state.loaded!.articles[n]) return 'No such article';
  return `${pad(n + 1, 3)} ${state.selecting !== null ? '-' : '-'} ${titleOf(n)}`;
}

// ---------------------------------------------------------------- drawing

function draw(): void {
  const L = state.loaded;
  if (!L) return;
  if (state.mode === 'intro') return drawIntro();
  const art = currentArticle();
  if (!art) {
    state.message = 'No such article';
    state.current = -1;
    return draw();
  }
  const pages = pageCount(art);
  if (state.page >= pages) state.page = Math.max(0, pages - 1);
  const picture = pictureFor(art, state.page);
  const page = picture ? undefined : withHighlight(pageBitmap(art));
  const rgba = composeScreen({
    h1: L.assets.h1,
    h2: L.assets.h2,
    page,
    picture,
    palette: pagePalette(art),
    flashOn: state.flashOn,
    colourOff: state.colourOff,
    panel: state.panel,
    panels: L.assets.panels,
    panelPalette: L.assets.panelPalette,
    statusLeft: statusLeft(),
    statusRight: `Page ${pad(state.page + 1, 2)} of ${pad(pages, 2)}`,
  });
  ctx.putImageData(new ImageData(rgba, SCREEN_WIDTH, SCREEN_HEIGHT), 0, 0);
}

/**
 * Index line highlight (0x39AE–0x3AE2): on the index, the linked line under
 * the mouse has bitplane 0 inverted across the full width, for 9 rows
 * starting one row above the text.
 */
function withHighlight(bm: PageBitmap): PageBitmap {
  const r = state.hoverRow;
  if (state.current >= 0 || r < 0 || !(bm.links[r]! > 0)) return bm;
  const plane0 = bm.planes[0].slice();
  const top = 3 + 9 * r - 1;
  for (let y = top; y < top + 9; y++) for (let x = 0; x < 80; x++) plane0[y * 80 + x] = plane0[y * 80 + x]! ^ 0xff;
  return { ...bm, planes: [plane0, bm.planes[1], bm.planes[2]] };
}

function drawIntro(): void {
  const L = state.loaded!;
  const scr = L.issue.screens[state.introStep];
  const img = ctx.createImageData(SCREEN_WIDTH, SCREEN_HEIGHT);
  if (scr) {
    const s = scr.decode();
    const sx = 640 / s.width;
    const planeSize = (s.width / 8) * s.height;
    for (let y = 0; y < s.height && y + 4 < SCREEN_HEIGHT; y++) {
      for (let x = 0; x < s.width; x++) {
        let idx = 0;
        for (let k = 0; k < s.depth; k++) idx |= ((s.planes[k * planeSize + y * (s.width / 8) + (x >> 3)]! >> (7 - (x & 7))) & 1) << k;
        const c = s.palette[idx] ?? 0;
        for (let d = 0; d < sx; d++) {
          const i = ((y + 4) * SCREEN_WIDTH + x * sx + d) * 4; // display window starts at line 44
          img.data[i] = ((c >> 8) & 15) * 17;
          img.data[i + 1] = ((c >> 4) & 15) * 17;
          img.data[i + 2] = (c & 15) * 17;
          img.data[i + 3] = 255;
        }
      }
    }
  }
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  ctx.putImageData(img, 0, 0);
}

// ---------------------------------------------------------------- actions

function show(n: number, page = 0): void {
  state.current = n;
  state.page = page;
  state.selecting = null;
  state.message = '';
  state.mode = 'viewer';
  draw();
}

function turn(delta: number, toEnd: boolean): void {
  const art = currentArticle();
  if (!art) return;
  const last = pageCount(art) - 1;
  state.page = toEnd ? (delta < 0 ? 0 : last) : Math.min(last, Math.max(0, state.page + delta));
  state.message = '';
  draw();
}

function choose(delta: number, fast: boolean): void {
  const L = state.loaded!;
  let n = (state.selecting ?? state.current) + delta * (fast ? 10 : 1);
  n = Math.max(-1, Math.min(L.articles.length - 1, n));
  state.selecting = n;
  draw();
}

function loadSelected(): void {
  if (state.selecting === null) return;
  const n = state.selecting;
  if (n >= 0 && !state.loaded!.articles[n]) { state.message = 'No such article'; state.selecting = null; draw(); return; }
  show(n);
}

function output(): void {
  const art = currentArticle();
  if (!art) return;
  const text = latin1(art.text).replace(/\{[\s\S]/g, '');
  const blob = new Blob([[...SAVE_BANNER, '', text].join('\n')], { type: 'text/plain' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `GrapevineArticle${pad(state.current + 1, 3)}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function runSearch(term: string): void {
  const L = state.loaded!;
  const t = term.trim().toLowerCase();
  if (!t) return;
  const from = state.search?.term.toLowerCase() === t ? state.current + 1 : Math.max(0, state.current);
  for (let k = 0; k < L.articles.length; k++) {
    const n = (from + k) % L.articles.length;
    const a = L.articles[n]!;
    if (!a.available) continue;
    const plain = latin1(a.load().text).replace(/\{[\s\S]/g, '');
    if (!plain.toLowerCase().includes(t)) continue;
    state.search = { term, article: n };
    pageCache = null;
    state.current = n;
    const text = highlight(a.load().text, term);
    const at = latin1(text).indexOf('{7');
    const starts = pageStarts(text);
    let page = 0;
    while (page + 1 < starts.length && starts[page + 1]! <= at) page++;
    show(n, page);
    return;
  }
  state.message = 'Not found';
  draw();
}

function quit(): void {
  music.stop();
  state.mode = 'intro';
  state.introStep = 0;
  draw();
}

function toggleColour(): void { state.colourOff = !state.colourOff; draw(); }
function otherPanel(): void { state.panel = state.panel ? 0 : 1; draw(); }

// ---------------------------------------------------------------- input

function advanceIntro(): void {
  music.unlock(state.loaded!.issue);
  state.introStep++;
  if (state.introStep >= state.loaded!.issue.screens.length) show(-1);
  else draw();
}

function promptKey(e: KeyboardEvent): boolean {
  const p = state.prompt;
  if (!p) return false;
  e.preventDefault();
  if (p.kind === 'music') {
    if (/^[0-3]$/.test(e.key)) {
      const n = Number(e.key);
      if (n === 0) music.stop(); else music.play(state.loaded!.issue, n - 1);
    }
    state.prompt = null;
    draw();
    return true;
  }
  if (e.key === 'Escape') { state.prompt = null; draw(); return true; }
  if (e.key === 'Enter') {
    state.prompt = null;
    if (p.kind === 'goto') {
      const n = Number(p.text);
      const art = currentArticle();
      if (art && n >= 1 && n <= pageCount(art)) { state.page = n - 1; }
      draw();
    } else if (p.kind === 'search') runSearch(p.text);
    else if (p.kind === 'number') {
      const n = Number(p.text) - 1;
      if (n === -1) show(-1);
      else if (state.loaded!.articles[n]?.available) show(n);
      else { state.message = 'No such article'; draw(); }
    }
    return true;
  }
  if (e.key === 'Backspace') p.text = p.text.slice(0, -1);
  else if (e.key.length === 1) {
    if (p.kind === 'search' ? p.text.length < 30 : /\d/.test(e.key) && p.text.length < 3) p.text += e.key;
  }
  draw();
  return true;
}

function onKey(e: KeyboardEvent): void {
  if (!state.loaded) return;
  if (state.mode === 'intro') { e.preventDefault(); advanceIntro(); return; }
  if (promptKey(e)) return;
  const k = e.key;
  const handled = () => e.preventDefault();
  state.message = '';
  switch (k) {
    case 'ArrowLeft': handled(); return turn(-1, false);
    case 'ArrowRight': handled(); return turn(1, false);
    case 'ArrowUp': handled(); return choose(-1, e.shiftKey);
    case 'ArrowDown': handled(); return choose(1, e.shiftKey);
    case 'Enter': handled(); return loadSelected();
    case 'Delete': case 'F1': case 'i': case 'I': handled(); return show(-1);
    case 'Help': case 'F2': case 'h': case 'H': handled(); return show(0);
    case 'F4': case 'o': case 'O': handled(); return output();
    case 'F5': case 'm': case 'M': handled(); state.prompt = { kind: 'music' }; return draw();
    case 'F6': case 'c': case 'C': handled(); return toggleColour();
    case 'F7': handled(); return turn(-1, true);
    case 'F8': handled(); return turn(1, true);
    case 'F9': case 'g': case 'G': handled(); state.prompt = { kind: 'goto', text: '' }; return draw();
    case 'F10': case 'q': case 'Q': handled(); return quit();
    case 'Tab': handled(); return otherPanel();
    case '/': case 's': case 'S': handled(); state.prompt = { kind: 'search', text: '' }; return draw();
  }
  if (/^\d$/.test(k)) { handled(); state.prompt = { kind: 'number', text: k }; draw(); }
}

/** Canvas point → original mouse units (SPEC 12.5): x in lores pixels, y in line units. */
function toMouse(ev: { clientX: number; clientY: number }): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  const px = ((ev.clientX - r.left) / r.width) * SCREEN_WIDTH;
  const py = ((ev.clientY - r.top) / r.height) * SCREEN_HEIGHT;
  return { x: Math.floor(px / 2), y: Math.floor(py) + SCREEN_FIRST_LINE - 1 };
}

const inBox = (m: { x: number; y: number }, x0: number, x1: number, y0: number, y1: number) => m.x >= x0 && m.x <= x1 && m.y >= y0 && m.y <= y1;
const BUTTONS: [number, number][] = [[4, 46], [50, 91], [95, 136], [140, 180], [186, 226], [230, 272]];

function click(m: { x: number; y: number }, right: boolean): void {
  if (!state.loaded) return;
  if (state.mode === 'intro') return advanceIntro();
  state.message = '';
  state.prompt = null;
  // Page band: index lines, then page edges (0x098E–0x09D2).
  if (m.y >= 56 && m.y <= 260) {
    if (state.current < 0 && m.x > 20 && m.x < 294) {
      const row = Math.floor((m.y - 3 - 0x38) / 9);
      const link = pageCache?.bitmap.links[row] ?? 0;
      if (link > 0) return show(link - 1);
      return;
    }
    if (m.x <= 20) return turn(-1, right);
    if (m.x >= 294) return turn(1, right);
    return;
  }
  // Article pad.
  if (inBox(m, 284, 293, 276, 284)) return turn(-1, right);
  if (inBox(m, 305, 314, 276, 284)) return turn(1, right);
  if (inBox(m, 295, 304, 267, 274)) return choose(-1, right);
  if (inBox(m, 295, 304, 286, 293)) return choose(1, right);
  if (inBox(m, 295, 303, 277, 284)) return loadSelected();
  // Panel buttons.
  const b = BUTTONS.findIndex(([x0, x1]) => inBox(m, x0, x1, 267, 293));
  if (b < 0) return;
  const actions = state.panel === 0
    ? [() => show(0), () => { state.prompt = { kind: 'goto', text: '' }; draw(); }, () => turn(-1, right), () => turn(1, right), () => show(-1), otherPanel]
    : [() => { state.prompt = { kind: 'search', text: state.search?.term ?? '' }; draw(); }, output, () => { state.prompt = { kind: 'music' }; draw(); }, toggleColour, quit, otherPanel];
  actions[b]!();
}

let pressTimer = 0;
let longPressed = false;
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('pointerdown', (e) => {
  canvas.focus();
  if (e.pointerType === 'touch') {
    longPressed = false;
    pressTimer = window.setTimeout(() => { longPressed = true; click(toMouse(e), true); }, LONG_PRESS_MS);
    return;
  }
  click(toMouse(e), e.button === 2);
});
canvas.addEventListener('pointermove', (e) => {
  if (state.mode !== 'viewer' || state.current >= 0 || e.pointerType === 'touch') return;
  const m = toMouse(e);
  const row = m.y >= 56 && m.y <= 260 ? Math.floor((m.y - 3 - 0x38) / 9) : -1;
  const next = row >= 0 && row < 22 ? row : -1;
  if (next !== state.hoverRow) { state.hoverRow = next; draw(); }
});
canvas.addEventListener('pointerleave', () => { if (state.hoverRow >= 0) { state.hoverRow = -1; draw(); } });
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  window.clearTimeout(pressTimer);
  if (!longPressed) click(toMouse(e), false);
});
window.addEventListener('keydown', onKey);

// Flashing colour 7 (SPEC 7.4).
window.setInterval(() => {
  state.flashOn = !state.flashOn;
  if (state.mode === 'viewer') draw();
}, FLASH_MS);

// Display size (SPEC R6). PAL hires/lores pixels are about twice as tall as
// hires pixels are wide, so every line is shown at double height; the zoom
// is a whole-number multiple of that so pixels stay crisp.
const sizeSelect = document.querySelector<HTMLSelectElement>('#size')!;
const PIXEL_ASPECT = 2;
function applySize(): void {
  const choice = sizeSelect.value;
  let scale = Number(choice);
  if (choice === 'fit') {
    const room = (canvas.parentElement?.clientWidth ?? window.innerWidth) - 8;
    const free = window.innerHeight - canvas.getBoundingClientRect().top - 16;
    scale = Math.max(1, Math.min(Math.floor(room / SCREEN_WIDTH), Math.floor(free / (SCREEN_HEIGHT * PIXEL_ASPECT))));
  }
  canvas.style.width = `${SCREEN_WIDTH * scale}px`;
  canvas.style.height = `${SCREEN_HEIGHT * PIXEL_ASPECT * scale}px`;
}
sizeSelect.value = localStorage.getItem('gv-size') ?? 'fit';
sizeSelect.addEventListener('change', () => { localStorage.setItem('gv-size', sizeSelect.value); applySize(); });
window.addEventListener('resize', applySize);
applySize();

// Issue selector and ADF drop.
for (const b of document.querySelectorAll<HTMLButtonElement>('nav button[data-issue]')) b.addEventListener('click', () => void openIssue(b.dataset['issue']!));
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  const files = [...(e.dataTransfer?.files ?? [])];
  const disks = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  for (const [key, { profile }] of Object.entries(ISSUES)) {
    try { open(key, disks); return; } catch (err) { console.info(`not ${profile.id}:`, (err as Error).message); }
  }
  setStatus('Those disks were not recognised as a supported Grapevine issue.');
});

// ---------------------------------------------------------------- utils

function latin1(b: Uint8Array): string {
  let s = '';
  for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return s;
}
function fromLatin1(s: string): Uint8Array {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}

void openIssue(new URLSearchParams(location.search).get('issue') === '20' ? '20' : '21');
