/**
 * Grapevine Cellar viewer: the original GV20/GV21 interface rebuilt from
 * each issue's own data (SPEC 12, 13.6). Deviations are logged in
 * DEVIATIONS.md.
 */
import { GRAPEVINE_8, GRAPEVINE_9A, GRAPEVINE_9B, GRAPEVINE_10A, GRAPEVINE_10B, GRAPEVINE_10C, GRAPEVINE_11, GRAPEVINE_12, GRAPEVINE_13, GRAPEVINE_14, GRAPEVINE_15, GRAPEVINE_16, GRAPEVINE_17, GRAPEVINE_18, GRAPEVINE_19, GRAPEVINE_20, GRAPEVINE_21, loadIssue, parseGart, type GartArticle, type Issue, type IssueArticle, type IssueProfile } from '../core/index.js';
import { viewerAssets, type RequesterName, type ViewerAssets } from '../exe/viewer.js';
import { REQUESTER_PALETTE, renderRequester, type RequesterView } from '../render/requester.js';
import { GLYPHS_GV14, GLYPHS_GV15, GLYPHS_GV16, GLYPHS_GV21, pageStarts, renderPage, type GlyphLayout, type PageBitmap } from '../render/page.js';
import { composeScreen, PAD_GV14, PAD_GV15, PAD_GV19, PAD_GV21, SCREEN_FIRST_LINE, SCREEN_HEIGHT, SCREEN_WIDTH, stepColour, type PadLayout, type PicturePage } from '../render/screen.js';
import { music } from './music.js';
import { initFrame, issueOpened, startHint } from './frame.js';
import '../fonts/fonts.css';
import { PlasmaViewer, PLASMA_GV1, PLASMA_GV2, type PlasmaConfig } from './plasma.js';
import { DEMO_HEIGHT, DEMO_WIDTH, MoireViewer, MOIRE_GV3, MOIRE_GV4, type MoireConfig } from './moire.js';
import { EarlyViewer, EARLY_GV5, EARLY_GV6, EARLY_GV7, type EarlyConfig } from './earlyviewer.js';
import { OldViewer, OLD_GV8, OLD_GV9A, OLD_GV9B, OLD_GV10A, OLD_GV10B, OLD_GV10C, OLD_GV11, OLD_GV12, OLD_GV13, type OldIssueConfig } from './oldviewer.js';

/** `old`: issues 8–13 run on the older viewer (src/app/oldviewer.ts, SPEC 17.4); `pad`/`glyphs` are for the GART viewer. */
/**
 * `group`/`disk`: issues 9 and 10 boot each disk on its own (own viewer and
 * index), so each disk is an entry; the issue button opens disk 1 and a disk
 * selector switches between them (DEVIATIONS D-12).
 */
/** `early`: issues 5–7 run on the earliest viewer (src/app/earlyviewer.ts, SPEC 18) and have no IssueProfile. */
/** `demo`: issues 3–4 are self-booting demo programs (src/app/moire.ts, SPEC 19). */
const ISSUES: Record<string, { profile?: IssueProfile; files: string[]; pad?: PadLayout; glyphs?: GlyphLayout; old?: OldIssueConfig; early?: EarlyConfig; demo?: MoireConfig; plasma?: PlasmaConfig; group?: string; disk?: number }> = {
  '1': { files: ['adf/grapevine1-1.adf'], plasma: PLASMA_GV1 },
  '2': { files: ['adf/grapevine2-1.adf'], plasma: PLASMA_GV2 },
  '3': { files: ['adf/grapevine3-1.adf'], demo: MOIRE_GV3 },
  '4': { files: ['adf/grapevine4-1.adf'], demo: MOIRE_GV4 },
  '5': { files: ['adf/grapevine5-1.adf'], early: EARLY_GV5 },
  '6': { files: ['adf/grapevine6-1.adf'], early: EARLY_GV6 },
  '7': { files: ['adf/grapevine7-1.adf'], early: EARLY_GV7 },
  '8': { profile: GRAPEVINE_8, files: ['adf/grapevine8-1.adf'], old: OLD_GV8 },
  '9a': { profile: GRAPEVINE_9A, files: ['adf/grapevine9-1.adf'], old: OLD_GV9A, group: '9', disk: 1 },
  '9b': { profile: GRAPEVINE_9B, files: ['adf/grapevine9-2.adf'], old: OLD_GV9B, group: '9', disk: 2 },
  '10a': { profile: GRAPEVINE_10A, files: ['adf/grapevine10-1.adf'], old: OLD_GV10A, group: '10', disk: 1 },
  '10b': { profile: GRAPEVINE_10B, files: ['adf/grapevine10-2.adf'], old: OLD_GV10B, group: '10', disk: 2 },
  '10c': { profile: GRAPEVINE_10C, files: ['adf/grapevine10-3.adf'], old: OLD_GV10C, group: '10', disk: 3 },
  '11': { profile: GRAPEVINE_11, files: ['adf/grapevine11-1.adf', 'adf/grapevine11-2.adf'], old: OLD_GV11 },
  '12': { profile: GRAPEVINE_12, files: ['adf/grapevine12-1.adf', 'adf/grapevine12-2.adf', 'adf/grapevine12-3.adf'], old: OLD_GV12 },
  '13': { profile: GRAPEVINE_13, files: ['adf/grapevine13-1.adf', 'adf/grapevine13-2.adf', 'adf/grapevine13-3.adf'], old: OLD_GV13 },
  '14': { profile: GRAPEVINE_14, files: ['adf/grapevine14-1.adf', 'adf/grapevine14-2.adf', 'adf/grapevine14-3.adf'], pad: PAD_GV14, glyphs: GLYPHS_GV14 },
  '15': { profile: GRAPEVINE_15, files: ['adf/grapevine15-1.adf', 'adf/grapevine15-2.adf', 'adf/grapevine15-3.adf'], pad: PAD_GV15, glyphs: GLYPHS_GV15 },
  '16': { profile: GRAPEVINE_16, files: ['adf/grapevine16-1.adf', 'adf/grapevine16-2.adf', 'adf/grapevine16-3.adf'], pad: PAD_GV19, glyphs: GLYPHS_GV16 },
  '17': { profile: GRAPEVINE_17, files: ['adf/grapevine17-1.adf', 'adf/grapevine17-2.adf', 'adf/grapevine17-3.adf'], pad: PAD_GV19 },
  '18': { profile: GRAPEVINE_18, files: ['adf/grapevine18-1.adf', 'adf/grapevine18-2.adf', 'adf/grapevine18-3.adf'], pad: PAD_GV19 },
  '19': { profile: GRAPEVINE_19, files: ['adf/grapevine19-1.adf', 'adf/grapevine19-2.adf', 'adf/grapevine19-3.adf'], pad: PAD_GV19 },
  '20': { profile: GRAPEVINE_20, files: ['adf/grapevine20-1.adf', 'adf/grapevine20-2.adf'], pad: PAD_GV21 },
  '21': { profile: GRAPEVINE_21, files: ['adf/grapevine21-1.adf', 'adf/grapevine21-2.adf'], pad: PAD_GV21 },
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
  /** The older viewer, for issues 8–13; the GART fields below are then unused. */
  old: OldViewer | null;
  /** The earliest viewer, for issues 5–7 (the GART fields and most of `issue` unused). */
  early?: EarlyViewer | null;
  /** The demo programs of issues 1–4. */
  demo?: MoireViewer | PlasmaViewer | null;
  issue: Issue;
  assets: ViewerAssets;
  index: GartArticle;
  articles: IssueArticle[]; // global numbering: internal n, displayed n + 1
}

type Prompt = { kind: 'number'; text: string } | null;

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
  search: null as { term: string; article: number; all: boolean } | null,
  hoverRow: -1, // index line under the mouse (SPEC 12.4)
  indexPage: 0, // index page saved when an index line is clicked (0x0956), restored on return (0x5BBE)
  req: null as Req | null, // open requester (SPEC 12.6)
  /** Fades (SPEC 7.4, 12.5): shown background and status ink, stepped towards their targets. */
  fadeBg: -1,
  statusInk: 0xfff,
};
const FADE_STEP_MS = 40; // one step per 2 PAL frames (0x4098: two vertical-blank waits)
let fadeTimer = 0;

/** Starts the article-open fade: background from the old colour to the new, then status text up to white. */
function startFade(fromBg: number): void {
  state.fadeBg = fromBg;
  state.statusInk = 0;
  window.clearInterval(fadeTimer);
  fadeTimer = window.setInterval(() => {
    const art = state.mode === 'viewer' && !state.req ? currentArticle() : null;
    const target = art ? pagePalette(art)[0]! : state.fadeBg;
    if (state.fadeBg !== target) state.fadeBg = stepColour(state.fadeBg, target);
    else if (state.statusInk !== 0xfff) state.statusInk = (state.statusInk + 0x111) & 0xfff;
    else { window.clearInterval(fadeTimer); state.fadeBg = -1; }
    draw();
  }, FADE_STEP_MS);
}

interface Req {
  kind: RequesterName;
  input: string;
  toggles?: boolean[];
  texts?: Uint8Array[];
  ok?: (r: Req) => void;
  cancel?: () => void;
}
let reqView: RequesterView | null = null;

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
  const cfg = ISSUES[key]!;
  const isDemo = !!(cfg.demo || cfg.plasma);
  setCanvas(isDemo ? DEMO_WIDTH : SCREEN_WIDTH, isDemo ? DEMO_HEIGHT : SCREEN_HEIGHT);
  if (isDemo) {
    const demo = cfg.demo ? new MoireViewer(disks, cfg.demo, { quit, notes: () => music.takeNotes() }) : new PlasmaViewer(disks, cfg.plasma!, { quit });
    const mod = demo instanceof PlasmaViewer ? demo.module : { bytes: demo.module, options: { speedOnly: true } };
    const issue = { screens: [], modules: [{ load: () => mod }], notes: [] } as unknown as Issue;
    state.loaded = { key, old: null, demo, issue, assets: null as unknown as ViewerAssets, index: null as unknown as GartArticle, articles: [] };
    return started(key, cfg, issue);
  }
  if (cfg.early) {
    const early = new EarlyViewer(disks, cfg.early, { redraw: () => draw(), quit, filter: () => music.toggleFilter() });
    // Only the intro screens and the module are read from `issue` for these issues.
    const issue = {
      screens: early.screens.map((s) => ({ width: s.width, height: s.height, depth: s.depth, decode: () => s })),
      modules: [{ load: () => ({ bytes: early.module }) }],
      notes: [],
    } as unknown as Issue;
    state.loaded = { key, old: null, early, issue, assets: null as unknown as ViewerAssets, index: null as unknown as GartArticle, articles: [] };
    return started(key, cfg, issue);
  }
  const issue = loadIssue(disks, cfg.profile!);
  const articles = issue.sections.flatMap((s) => s.articles);
  if (cfg.old) {
    const old = new OldViewer(issue, cfg.old, { redraw: () => draw(), quit });
    // The GART viewer's assets and index aren't used for these issues.
    state.loaded = { key, old, issue, assets: null as unknown as ViewerAssets, index: null as unknown as GartArticle, articles };
  } else {
    const assets = viewerAssets(issue.executable.bytes);
    const index = parseGart(assets.indexGart, `${issue.executable.name} embedded index`);
    state.loaded = { key, old: null, issue, assets, index, articles };
  }
  started(key, cfg, issue);
}

function started(key: string, cfg: (typeof ISSUES)[string], issue: Issue): void {
  state.mode = 'intro';
  state.introStep = 0;
  state.current = -1;
  state.page = 0;
  state.indexPage = 0;
  state.panel = 0;
  state.colourOff = false;
  state.selecting = null;
  state.prompt = null;
  state.search = null;
  pageCache = null;
  const group = cfg.group ?? key;
  for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-issue]')) b.setAttribute('aria-pressed', String(b.dataset['issue'] === group));
  showDisks(key);
  music.switchIssue(issue);
  setStatus('');
  for (const n of issue.notes) console.info(n);
  issueOpened(Number(group), cfg.disk, sendKey);
  startHint(true);
  // Shareable address and the last issue read.
  const url = new URL(location.href);
  url.searchParams.set('issue', group);
  if (cfg.disk) url.searchParams.set('disk', String(cfg.disk)); else url.searchParams.delete('disk');
  history.replaceState(null, '', url);
  localStorage.setItem('gv-issue', key);
  canvas.focus(); // so keys go to the magazine, not the button just clicked
  draw();
}

/** The disk selector of a separately booted multi-disk issue (9, 10). */
function showDisks(key: string): void {
  const el = document.querySelector<HTMLElement>('#disks')!;
  const group = ISSUES[key]!.group;
  const parts = group ? Object.entries(ISSUES).filter(([, c]) => c.group === group) : [];
  el.hidden = parts.length === 0;
  // In the rail, right under the issue's button.
  if (group) document.querySelector(`button[data-issue="${group}"]`)?.after(el);
  el.replaceChildren(...(parts.length ? [document.createTextNode('Disk:')] : []), ...parts.map(([k, c]) => {
    const b = document.createElement('button');
    b.textContent = String(c.disk);
    b.title = `Reboot with disk ${c.disk} of issue ${group}`;
    b.setAttribute('aria-pressed', String(k === key));
    b.addEventListener('click', () => void openIssue(k));
    return b;
  }));
}

/** An issue button's key: the issue itself, or disk 1 of a multi-boot issue. */
function issueKey(id: string, disk = 1): string | undefined {
  if (ISSUES[id] && !ISSUES[id]!.group) return id;
  return Object.keys(ISSUES).find((k) => ISSUES[k]!.group === id && ISSUES[k]!.disk === disk)
    ?? Object.keys(ISSUES).find((k) => ISSUES[k]!.group === id);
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

/**
 * The article's pages (0x56F0–0x578A): one per 44 text lines, with each picture
 * inserted after the page holding the column its PINF key names (the page table
 * holds two column pointers per page). A non-zero MISC m1 hides page 0 (0x3D38).
 */
type Page = { start: number } | { picture: PicturePage };
let pagesCache: { art: GartArticle; key: string; pages: Page[] } | null = null;
function pagesOf(art: GartArticle): Page[] {
  const key = state.search?.term ?? '';
  if (pagesCache?.art === art && pagesCache.key === key) return pagesCache.pages;
  const cols: (Page | null)[] = [];
  for (const start of pageStarts(articleText(art))) cols.push({ start }, null);
  const pics = art.pictures ?? [];
  let k = 0;
  for (let col = 0; col < cols.length && k < pics.length; col++) {
    if (pics[k]!.key !== col) continue;
    const p = pics[k++]!.picture;
    cols.splice(col + 2, 0, { picture: { bytesPerRow: p.width / 8, height: p.height, depth: p.depth, planes: p.planes, palette: p.palette } }, null);
  }
  let pages = cols.filter((_, i) => i % 2 === 0) as Page[];
  if (art.misc.m1 !== 0 && pages.length > 1) pages = pages.slice(1);
  pagesCache = { art, key, pages };
  return pages;
}

function pageCount(art: GartArticle): number {
  return pagesOf(art).length;
}

function pictureFor(art: GartArticle, page: number): PicturePage | undefined {
  const p = pagesOf(art)[page];
  return p && 'picture' in p ? p.picture : undefined;
}

function pageBitmap(art: GartArticle): PageBitmap {
  const key = `${state.loaded!.key}/${state.current}/${state.page}/${state.colourOff}/${state.search?.term ?? ''}`;
  if (pageCache?.key === key) return pageCache.bitmap;
  const L = state.loaded!;
  const text = articleText(art);
  const pg = pagesOf(art)[state.page];
  const bitmap = renderPage({
    h2: L.assets.h2,
    glyphs: ISSUES[L.key]!.glyphs ?? GLYPHS_GV21,
    text,
    start: pg && 'start' in pg ? pg.start : 0,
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
  if (p?.kind === 'number') return `${p.text}_`;
  if (state.message) return state.message;
  const n = state.selecting ?? state.current;
  if (state.selecting !== null && !state.loaded!.articles[n]) return 'No such article';
  return `${pad(n + 1, 3)} ${state.selecting !== null ? '-' : '-'} ${titleOf(n)}`;
}

// ---------------------------------------------------------------- drawing

function draw(): void {
  const L = state.loaded;
  if (!L) return;
  if (L.demo) {
    canvas.style.cursor = 'none';
    const img = ctx.createImageData(DEMO_WIDTH, DEMO_HEIGHT);
    if (state.mode === 'viewer') L.demo.draw(img.data);
    else for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255; // black until the first click starts it
    return ctx.putImageData(img, 0, 0);
  }
  // The pointer is visible unless a viewer hides it (set on every draw, so it can't leak between issues).
  canvas.style.cursor = 'default';
  if (state.mode === 'intro') return drawIntro();
  if (L.early) {
    canvas.style.cursor = 'none'; // the early viewers show no pointer
    return ctx.putImageData(new ImageData(L.early.render(), SCREEN_WIDTH, SCREEN_HEIGHT), 0, 0);
  }
  if (L.old) {
    canvas.style.cursor = L.old.hidePointer ? 'none' : 'default';
    L.old.flashOn = state.flashOn;
    return ctx.putImageData(new ImageData(L.old.render(), SCREEN_WIDTH, SCREEN_HEIGHT), 0, 0);
  }
  if (state.req) return drawRequester();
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
    palette: state.fadeBg >= 0 ? [state.fadeBg, ...pagePalette(art).slice(1)] : pagePalette(art),
    statusInk: state.statusInk,
    // 0x558E: MISC m2 non-zero switches the colour-7 flash off (SPEC 7.5).
    flashOn: state.flashOn || (art.misc.m2 ?? 0) !== 0,
    colourOff: state.colourOff,
    panel: state.panel,
    panels: L.assets.panels,
    panelPalette: L.assets.panelPalette, pad: padState(), padLayout: ISSUES[L.key]!.pad!, glyphs: ISSUES[L.key]!.glyphs ?? GLYPHS_GV21,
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
/** Which pad arrows are lit (0x3B88): page back/forward possible; article up/down possible. */
function padState(): { left: boolean; right: boolean; top: boolean; bottom: boolean } {
  const L = state.loaded!;
  const art = state.mode === 'viewer' ? currentArticle() : null;
  const last = art ? pageCount(art) - 1 : 0;
  const n = state.selecting ?? state.current;
  const previous = n >= 0;
  const next = n < L.articles.length - 1;
  const topNext = ISSUES[L.key]!.pad!.top_moves === 'next';
  return { left: state.page > 0, right: state.page < last, top: topNext ? next : previous, bottom: topNext ? previous : next };
}

function withHighlight(bm: PageBitmap): PageBitmap {
  const r = state.hoverRow;
  if (state.current >= 0 || r < 0 || !(bm.links[r]! > 0)) return bm;
  const plane0 = bm.planes[0].slice();
  const top = 3 + 9 * r - 1;
  for (let y = top; y < top + 9; y++) for (let x = 0; x < 80; x++) plane0[y * 80 + x] = plane0[y * 80 + x]! ^ 0xff;
  return { ...bm, planes: [plane0, bm.planes[1], bm.planes[2]] };
}

function drawRequester(): void {
  const L = state.loaded!;
  const r = state.req!;
  reqView = renderRequester({ h2: L.assets.h2, h3: L.assets.h3, glyphs: ISSUES[L.key]!.glyphs ?? GLYPHS_GV21, def: L.assets.requesters[r.kind], tiles: L.assets.tiles, toggles: r.toggles, input: r.input, texts: r.texts });
  r.toggles ??= reqView.toggles.map((t) => t.on);
  const art = currentArticle();
  const pages = art ? pageCount(art) : 1;
  const rgba = composeScreen({
    h1: L.assets.h1, h2: L.assets.h2, requester: reqView, palette: REQUESTER_PALETTE,
    flashOn: true, colourOff: false, panel: state.panel, panels: L.assets.panels, panelPalette: L.assets.panelPalette, pad: padState(), padLayout: ISSUES[L.key]!.pad!, glyphs: ISSUES[L.key]!.glyphs ?? GLYPHS_GV21,
    statusLeft: statusLeft(), statusRight: `Page ${pad(state.page + 1, 2)} of ${pad(pages, 2)}`,
  });
  ctx.putImageData(new ImageData(rgba, SCREEN_WIDTH, SCREEN_HEIGHT), 0, 0);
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

/** Shows the index at the page saved when an index line was last clicked. */
function showIndex(): void { show(-1, state.indexPage); }

function show(n: number, page = 0): void {
  const before = state.mode === 'viewer' ? currentArticle() : null;
  const fromBg = before ? pagePalette(before)[0]! : 0x000;
  const changed = n !== state.current || state.mode !== 'viewer';
  state.current = n;
  state.page = page;
  state.selecting = null;
  state.message = '';
  state.mode = 'viewer';
  if (changed) startFade(fromBg); else draw();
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
  if (n >= 0 && !state.loaded!.articles[n]) { state.selecting = null; return messageReq('No such article'); }
  show(n);
}

// ---------------------------------------------------------------- requesters

function openReq(r: Req): void { state.req = r; state.prompt = null; reqView = null; draw(); }
function closeReq(): void { state.req = null; reqView = null; draw(); }
function reqOk(): void {
  const r = state.req!;
  state.req = null;
  reqView = null;
  if (r.ok) r.ok(r); else draw();
}
function reqCancel(): void {
  const r = state.req!;
  state.req = null;
  reqView = null;
  if (r.cancel) r.cancel(); else draw();
}

/** The message requester (0x7416): ERROR title, the message, OK. */
function messageReq(msg: string): void {
  openReq({ kind: 'message', input: '', texts: [' ', '\xbaERROR', ' ', ' ', msg, ' ', ' ', 'OK'].map(fromLatin1) });
}

function quitReq(): void { openReq({ kind: 'quit', input: '', ok: quit }); }

function musicReq(): void {
  const p = music.playing;
  openReq({
    kind: 'music', input: '', toggles: [p === 0, p === 1, p === 2, p < 0],
    ok: (r) => {
      const i = r.toggles!.indexOf(true);
      const want = i < 0 || i >= 3 ? -1 : i;
      // 0x0EB4: choosing the tune already playing changes nothing.
      if (want !== music.playing) { if (want < 0) music.stop(); else music.play(state.loaded!.issue, want); }
      draw();
    },
  });
}

function gotoReq(): void {
  openReq({
    kind: 'goto', input: '',
    ok: (r) => {
      const n = Number(r.input);
      const art = currentArticle();
      if (art && n >= 1 && n <= pageCount(art)) state.page = n - 1;
      draw();
    },
  });
}

function searchReq(): void {
  const prev = state.search;
  const fresh = () => openReq({
    kind: 'search', input: prev?.term ?? '',
    ok: (r) => runSearch(r.input, r.toggles?.[0] ?? false, false),
  });
  if (prev?.all) {
    openReq({ kind: 'continueSearch', input: '', ok: () => runSearch(prev.term, true, true), cancel: fresh });
  } else fresh();
}

function outputReq(): void {
  openReq({ kind: 'output', input: '', ok: (r) => doOutput(r.toggles ?? []) });
}

/** Output: CURRENT PAGE ONLY, WRITE TO DISK, SEND FORMFEEDS, CHECK PRINTER READY, PRINT TEXT, PRINT GRAPHICS. */
function doOutput(t: boolean[]): void {
  const [pageOnly, toDisk, , , printText, printGraphics] = t;
  openReq({ kind: toDisk ? 'saving' : 'printing', input: '', cancel: () => { window.clearTimeout(timer); draw(); } });
  const timer = window.setTimeout(() => {
    closeReq();
    if (toDisk) saveArticle(!!pageOnly); else printArticle(!!pageOnly, printText !== false, printGraphics !== false);
  }, 600);
}

/** Saves "twice in one file": first as on screen (2 columns), then as a single column (Help article). */
function saveArticle(pageOnly: boolean): void {
  const art = currentArticle();
  if (!art) return;
  const lines = latin1(art.text).split('\n').map((l) => l.replace(/\{[\s\S]/g, ''));
  const first = pageOnly ? state.page : 0;
  const last = pageOnly ? state.page : Math.max(0, Math.ceil(lines.length / 44) - 1);
  const screen: string[] = [];
  for (let p = first; p <= last; p++) {
    for (let i = 0; i < 22; i++) screen.push(((lines[44 * p + i] ?? '').padEnd(40)).slice(0, 40) + (lines[44 * p + 22 + i] ?? ''));
    screen.push('');
  }
  const single = lines.slice(first * 44, (last + 1) * 44);
  const body = [...SAVE_BANNER, '', ...screen, SAVE_BANNER[0]!, '', ...single].join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
  a.download = `GrapevineArticle${pad(state.current + 1, 3)}.txt`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Prints pages as the screen shows them (2 columns), black on white; clipart is not printed (Help article). */
function printArticle(pageOnly: boolean, text: boolean, graphics: boolean): void {
  const art = currentArticle();
  if (!art) return;
  const L = state.loaded!;
  const total = pageCount(art);
  const pages = pageOnly ? [state.page] : [...Array(total).keys()];
  const images: string[] = [];
  const list = pagesOf(art);
  for (const p of pages) {
    const c = document.createElement('canvas');
    c.width = 640; c.height = 410;
    const g = c.getContext('2d')!;
    g.fillStyle = '#fff'; g.fillRect(0, 0, 640, 410);
    const pic = pictureFor(art, p);
    if (pic && graphics) {
      const d = g.createImageData(640, 410);
      const planeSize = pic.bytesPerRow * pic.height;
      for (let y = 0; y < Math.min(pic.height, 205); y++) for (let x = 0; x < 640; x++) {
        const sx = pic.bytesPerRow === 40 ? x >> 1 : x;
        let idx = 0;
        for (let k = 0; k < pic.depth; k++) idx |= ((pic.planes[k * planeSize + y * pic.bytesPerRow + (sx >> 3)]! >> (7 - (sx & 7))) & 1) << k;
        const col = pic.palette[idx] ?? 0;
        const lum = Math.round((((col >> 8) & 15) * 3 + ((col >> 4) & 15) * 6 + (col & 15)) * 255 / 150);
        for (const yy of [2 * y, 2 * y + 1]) { const i = (yy * 640 + x) * 4; d.data[i] = d.data[i + 1] = d.data[i + 2] = lum; d.data[i + 3] = 255; }
      }
      g.putImageData(d, 0, 0);
    } else if (!pic && text) {
      const entry = list[p];
      const bm = renderPage({ h2: L.assets.h2, glyphs: ISSUES[L.key]!.glyphs ?? GLYPHS_GV21, text: articleText(art), start: entry && 'start' in entry ? entry.start : 0, colourOff: true, braceAsColon: state.current < 0, clip: () => undefined });
      g.fillStyle = '#000';
      for (let y = 0; y < 205; y++) for (let x = 0; x < 640; x++) {
        const o = y * 80 + (x >> 3);
        if ((bm.planes[0][o]! | bm.planes[1][o]! | bm.planes[2][o]!) >> (7 - (x & 7)) & 1) g.fillRect(x, 2 * y, 1, 2);
      }
    }
    images.push(c.toDataURL());
  }
  const frame = document.createElement('iframe');
  frame.style.display = 'none';
  document.body.append(frame);
  const doc = frame.contentDocument!;
  doc.body.innerHTML = images.map((src) => `<img src="${src}" style="width:100%;page-break-after:always">`).join('');
  window.setTimeout(() => { frame.contentWindow!.print(); window.setTimeout(() => frame.remove(), 1000); }, 100);
}

function runSearch(term: string, all: boolean, cont: boolean): void {
  const L = state.loaded!;
  const t = term.trim().toLowerCase();
  if (!t) return draw();
  const found = (n: number) => {
    const a = n < 0 ? null : L.articles[n];
    if (!a?.available) return false;
    return latin1(a.load().text).replace(/\{[\s\S]/g, '').toLowerCase().includes(t);
  };
  let hit = -1;
  if (!all) hit = found(state.current) ? state.current : -1;
  else {
    const from = cont ? state.current + 1 : Math.max(0, state.current);
    for (let k = 0; k < L.articles.length && hit < 0; k++) { const n = from + k; if (n < L.articles.length && found(n)) hit = n; }
  }
  if (hit < 0) { state.search = null; openReq({ kind: 'notFound', input: '' }); return; }
  state.search = { term, article: hit, all };
  pageCache = null;
  const art = L.articles[hit]!.load();
  const at = latin1(highlight(art.text, term)).indexOf('{7');
  state.current = hit; // so pagesOf sees the highlighted text
  const list = pagesOf(art);
  let page = 0;
  list.forEach((pg, i) => { if ('start' in pg && pg.start <= at) page = i; });
  show(hit, page);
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
  startHint(false);
  music.unlock(state.loaded!.issue);
  state.introStep++;
  const old = state.loaded!.old;
  if (state.introStep >= state.loaded!.issue.screens.length) {
    const early = state.loaded!.early;
    const demo = state.loaded!.demo;
    if (demo) { state.mode = 'viewer'; demo.start(); }
    else if (early) { state.mode = 'viewer'; early.start(); }
    else if (old) { state.mode = 'viewer'; old.indexPage = 0; old.load(-1); } else show(-1);
  }
  else draw();
}

/** Article number typed on the keyboard, shown in the status strip (Help article). */
function promptKey(e: KeyboardEvent): boolean {
  const p = state.prompt;
  if (!p) return false;
  e.preventDefault();
  if (e.key === 'Escape') { state.prompt = null; draw(); return true; }
  if (e.key === 'Enter') {
    state.prompt = null;
    const n = Number(p.text) - 1;
    if (n === -1) showIndex();
    else if (state.loaded!.articles[n]?.available) show(n);
    else messageReq('No such article');
    return true;
  }
  if (e.key === 'Backspace') p.text = p.text.slice(0, -1);
  else if (/^\d$/.test(e.key) && p.text.length < 3) p.text += e.key;
  draw();
  return true;
}

function reqKey(e: KeyboardEvent): void {
  const r = state.req!;
  e.preventDefault();
  if (e.key === 'Enter') return reqOk();
  if (e.key === 'Escape') return reqCancel();
  const field = reqView?.field;
  if (!field) return;
  if (e.key === 'Backspace') r.input = r.input.slice(0, -1);
  else if (e.key.length === 1 && r.input.length < field.max && (r.kind !== 'goto' || /\d/.test(e.key))) r.input += r.kind === 'search' ? e.key : e.key;
  draw();
}

function reqClick(m: { x: number; y: number }): void {
  const r = state.req!;
  if (!reqView || m.y < 56 || m.y > 260) return;
  const px = m.x * 2;
  const row = m.y - 56;
  const inRect = (q: { x: number; y: number; w: number; h: number }) => px >= q.x && px < q.x + q.w && row >= q.y && row < q.y + q.h;
  const b = reqView.buttons.findIndex(inRect);
  if (b === 0) return reqOk();
  if (b > 0) return reqCancel();
  const t = reqView.toggles.findIndex((q) => inRect(q.rect));
  if (t >= 0 && r.toggles) {
    if (reqView.toggles[t]!.radio) r.toggles = r.toggles.map((_, i) => i === t);
    else r.toggles[t] = !r.toggles[t];
    draw();
  }
}

function onKey(e: KeyboardEvent): void {
  if (!state.loaded) return;
  if (state.mode === 'intro') { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); advanceIntro(); } return; } // 0x1278: Return or left click
  if (state.loaded.demo) return state.loaded.demo.key(e);
  if (state.loaded.early) return state.loaded.early.key(e);
  if (state.loaded.old) return state.loaded.old.key(e);
  if (state.req) return reqKey(e);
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
    case 'Delete': case 'F1': case 'i': case 'I': handled(); return showIndex();
    case 'Help': case 'F2': case 'h': case 'H': handled(); return show(0);
    case 'F4': case 'o': case 'O': handled(); return outputReq();
    case 'F5': case 'm': case 'M': handled(); return musicReq();
    case 'F6': case 'c': case 'C': handled(); return toggleColour();
    case 'F7': handled(); return turn(-1, true);
    case 'F8': handled(); return turn(1, true);
    case 'F9': case 'g': case 'G': handled(); return gotoReq();
    case 'F10': case 'q': case 'Q': handled(); return quitReq();
    case 'Tab': handled(); return otherPanel();
    case '/': case 's': case 'S': handled(); return searchReq();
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
  if (state.loaded.demo) return; // buttons are sampled every frame (see demoButtons)
  if (state.loaded.early) return state.loaded.early.click(right);
  if (state.loaded.old) return state.loaded.old.click(m, right);
  if (state.req) return reqClick(m);
  state.message = '';
  state.prompt = null;
  // Page band: index lines, then page edges (0x098E–0x09D2).
  if (m.y >= 56 && m.y <= 260) {
    if (state.current < 0 && m.x > 20 && m.x < 294) {
      const row = Math.floor((m.y - 3 - 0x38) / 9);
      const link = pageCache?.bitmap.links[row] ?? 0;
      if (link > 0) { state.indexPage = state.page; return show(link - 1); }
      return;
    }
    if (m.x <= 20) return turn(-1, right);
    if (m.x >= 294) return turn(1, right);
    return;
  }
  // Article pad.
  if (inBox(m, 284, 293, 276, 284)) return turn(-1, right);
  if (inBox(m, 305, 314, 276, 284)) return turn(1, right);
  const topStep = ISSUES[state.loaded.key]!.pad!.top_moves === 'next' ? 1 : -1;
  if (inBox(m, 295, 304, 267, 274)) return choose(topStep, right);
  if (inBox(m, 295, 304, 286, 293)) return choose(-topStep, right);
  if (inBox(m, 295, 303, 277, 284)) return loadSelected();
  // Panel buttons.
  const b = BUTTONS.findIndex(([x0, x1]) => inBox(m, x0, x1, 267, 293));
  if (b < 0) return;
  const actions = state.panel === 0
    ? [() => show(0), gotoReq, () => turn(-1, right), () => turn(1, right), showIndex, otherPanel]
    : [searchReq, outputReq, musicReq, toggleColour, quitReq, otherPanel];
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
  // Issues 5–7: a held button keeps turning pages (gv5 polls the buttons every pass).
  if (state.loaded?.early && state.mode === 'viewer') {
    const right = e.button === 2;
    window.clearInterval(holdTimer);
    holdTimer = window.setInterval(() => state.loaded?.early?.click(right), 200);
  }
});
let holdTimer = 0;
/** Issues 3–4 read the mouse buttons every frame: left 1, right 2, both 3 (= quit). Touch: left/right half of the screen. */
function demoButtons(e: PointerEvent, down: boolean): void {
  const demo = state.loaded?.demo;
  if (!demo) return;
  if (e.pointerType === 'touch') {
    const r = canvas.getBoundingClientRect();
    demo.buttons = down ? (e.clientX - r.left > r.width / 2 ? 2 : 1) : 0;
  } else demo.buttons = e.buttons & 3;
}
canvas.addEventListener('pointerdown', (e) => demoButtons(e, true));
canvas.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') demoButtons(e, true); });
window.addEventListener('pointerup', (e) => demoButtons(e, false));
const stopHold = () => window.clearInterval(holdTimer);
window.addEventListener('pointerup', stopHold);
window.addEventListener('pointercancel', stopHold);
canvas.addEventListener('pointermove', (e) => {
  const old = state.loaded?.old;
  if (old && state.mode === 'viewer' && e.pointerType !== 'touch') return old.move(toMouse(e));
  if (state.mode !== 'viewer' || state.current >= 0 || e.pointerType === 'touch') return;
  const m = toMouse(e);
  const row = m.y >= 56 && m.y <= 260 ? Math.floor((m.y - 3 - 0x38) / 9) : -1;
  const next = row >= 0 && row < 22 ? row : -1;
  if (next !== state.hoverRow) { state.hoverRow = next; draw(); }
});
canvas.addEventListener('pointerleave', () => {
  if (state.loaded?.old) return state.loaded.old.leave();
  if (state.hoverRow >= 0) { state.hoverRow = -1; draw(); }
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'touch') return;
  window.clearTimeout(pressTimer);
  if (!longPressed) click(toMouse(e), false);
});
window.addEventListener('keydown', onKey);
window.addEventListener('keyup', (e) => { if (state.mode === 'viewer') state.loaded?.early?.keyUp(e); });

// Issues 3–4: the demo programs run at 50 frames per second.
let demoClock = 0;
function demoLoop(t: number): void {
  const demo = state.loaded?.demo;
  if (demo && state.mode === 'viewer') {
    if (!demoClock || t - demoClock > 500) demoClock = t;
    let n = 0;
    while (t - demoClock >= 20 && n < 10) { demo.frame(); demoClock += 20; n++; }
    if (n) draw();
  } else demoClock = 0;
  requestAnimationFrame(demoLoop);
}
requestAnimationFrame(demoLoop);

// Issues 5–7: inks 5 and 6 cycle every third frame (60 ms).
window.setInterval(() => {
  const early = state.loaded?.early;
  if (early && state.mode === 'viewer' && early.tick()) draw();
}, 60);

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
  const W = canvas.width;
  const H = canvas.height;
  let scale = Number(choice);
  if (document.fullscreenElement) {
    scale = Math.max(1, Math.min(Math.floor(window.innerWidth / W), Math.floor(window.innerHeight / (H * PIXEL_ASPECT))));
  } else if (choice === 'fit') {
    const stage = document.querySelector<HTMLElement>('#stage .body');
    const room = (stage?.clientWidth ?? window.innerWidth) - 20;
    const free = window.innerHeight - (canvas.getBoundingClientRect().top + window.scrollY) - 16;
    scale = Math.max(1, Math.min(Math.floor(room / W), Math.floor(free / (H * PIXEL_ASPECT))));
    if (room < W) scale = room / W; // phones: shrink below 1× rather than overflow
  }
  canvas.style.width = `${W * scale}px`;
  canvas.style.height = `${H * PIXEL_ASPECT * scale}px`;
}
/** The demo programs of issues 3–4 use an overscan screen (680 × 279); the viewers 640 × 261. */
function setCanvas(w: number, h: number): void {
  if (canvas.width === w && canvas.height === h) return;
  canvas.width = w;
  canvas.height = h;
  applySize();
}
sizeSelect.value = localStorage.getItem('gv-size') ?? 'fit';
sizeSelect.addEventListener('change', () => { localStorage.setItem('gv-size', sizeSelect.value); applySize(); });
window.addEventListener('resize', applySize);
applySize();

// Issue selector and ADF drop.
for (const b of document.querySelectorAll<HTMLButtonElement>('button[data-issue]')) b.addEventListener('click', () => { const k = issueKey(b.dataset['issue']!); if (k) void openIssue(k); });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  const files = [...(e.dataTransfer?.files ?? [])];
  const disks = await Promise.all(files.map(async (f) => new Uint8Array(await f.arrayBuffer())));
  for (const key of Object.keys(ISSUES)) {
    try { open(key, disks); return; } catch (err) { console.info(`not issue ${key}:`, (err as Error).message); }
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

const params = new URLSearchParams(location.search);
const lastRead = localStorage.getItem('gv-issue') ?? '';
void openIssue(issueKey(params.get('issue') ?? '', Number(params.get('disk') ?? 1)) ?? (lastRead in ISSUES ? lastRead : '21'));

/** On-screen keypad keys (issues 5–7 on touch screens) go through the normal key handling. */
function sendKey(key: string): void {
  onKey({ key, repeat: false, shiftKey: false, preventDefault() {} } as unknown as KeyboardEvent);
  canvas.focus();
}
initFrame(applySize, () => canvas.focus());
