/**
 * The search corpus (SPEC 20): built when the site is built, from the same
 * disk images and decoders the site uses, one file per issue (or separately
 * booted disk). Issues 1–4 have no articles and are left out.
 */
import { loadIssue } from '../core/index.js';
import { EarlyViewer } from '../app/earlyviewer.js';
import type { IssueEntry } from '../app/issues.js';
import { gartPages } from '../render/page.js';
import { oldPaginate } from '../render/oldpage.js';
import { earlyPaginate } from '../render/earlypage.js';
import { normalize, type Dialect } from './normalize.js';

export type SearchEngine = 'early' | 'old' | 'later';

export interface CorpusArticle {
  /** The article's number in its viewer (the index the viewer's own navigation uses). */
  n: number;
  /** Title. */
  t: string;
  /** Normalised text ('' for picture articles). */
  x: string;
  /** For each displayed page, the offset in `x` where it starts, or −1 for a picture page. */
  p: number[];
}

export interface CorpusIssue {
  key: string;
  issue: number;
  disk?: number;
  engine: SearchEngine;
  articles: CorpusArticle[];
}

/** Offset in the normalised text of the first character at or after byte `raw`. */
function normOffset(map: Int32Array, raw: number): number {
  let lo = 0, hi = map.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (map[mid]! < raw) lo = mid + 1; else hi = mid; }
  return lo;
}

function article(n: number, title: string, raw: Uint8Array | null, dialect: Dialect, starts: (number | null)[]): CorpusArticle {
  if (!raw) return { n, t: title, x: '', p: starts.map(() => -1) };
  const { text, map } = normalize(raw, dialect);
  return { n, t: title, x: text, p: starts.map((s) => (s === null ? -1 : normOffset(map, s))) };
}

export function engineOf(entry: IssueEntry): SearchEngine | null {
  if (entry.early) return 'early';
  if (entry.old) return 'old';
  if (entry.demo || entry.plasma) return null;
  return 'later';
}

export function buildCorpus(key: string, entry: IssueEntry, disks: Uint8Array[]): CorpusIssue | null {
  const engine = engineOf(entry);
  if (!engine) return null;
  const issueNo = Number(entry.group ?? key);
  const out: CorpusIssue = { key, issue: issueNo, ...(entry.disk ? { disk: entry.disk } : {}), engine, articles: [] };

  if (engine === 'early') {
    const v = new EarlyViewer(disks, entry.early!, { redraw: () => {}, quit: () => {} });
    for (const a of v.corpusArticles()) {
      out.articles.push(a.text ? article(a.n, a.title, a.text, 'early', earlyPaginate(a.text)) : article(a.n, a.title, null, 'early', new Array<null>(a.pages).fill(null)));
    }
    return out;
  }

  const issue = loadIssue(disks, entry.profile!);
  if (engine === 'old') {
    let b = 0;
    const bases = entry.old!.bases ?? issue.sections.map((s) => { const at = b; b += s.articles.length; return at; });
    issue.sections.forEach((s, i) => s.articles.forEach((a, j) => {
      if (!a.available) return;
      const g = a.load();
      const n = bases[i]! + j;
      if (g.variant === 'gfx') out.articles.push(article(n, a.title, null, 'txt', new Array<null>(g.pictures?.length ?? 0).fill(null)));
      else out.articles.push(article(n, a.title, g.text, 'txt', oldPaginate(g.text).starts.filter((_, k) => k % 2 === 0)));
    }));
    return out;
  }

  issue.sections.flatMap((s) => s.articles).forEach((a, n) => {
    if (!a.available) return;
    const g = a.load();
    const pages = gartPages(g.text, (g.pictures ?? []).map((p) => p.key), g.misc.m1).map((pg) => ('start' in pg ? pg.start : null));
    out.articles.push(article(n, a.title, g.text, 'gart', pages));
  });
  return out;
}
