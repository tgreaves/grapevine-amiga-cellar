/**
 * Search worker (SPEC 20): loads the corpus files issue by issue on the first
 * search, keeps a folded copy of each article, and streams the matches of a
 * query back per issue, in chronological order.
 */
import { fold, parseQuery } from './normalize.js';
import type { CorpusIssue } from './corpus.js';
import type { CorpusIndexEntry } from './build.js';

export interface SearchHit {
  key: string; issue: number; disk?: number; engine: string;
  /** Article number in its viewer, title, 0-based display page. */
  n: number; title: string; page: number;
  snippet: string; mark: [number, number];
  /** The first term, as matched (for highlighting in the viewer). */
  term: string;
  score: number;
}
export type WorkerIn = { type: 'search'; id: number; q: string };
export type WorkerOut =
  | { type: 'issue'; id: number; key: string; hits: SearchHit[] }
  | { type: 'progress'; id: number; loaded: number; total: number }
  | { type: 'done'; id: number; total: number; capped: boolean }
  | { type: 'error'; id: number; message: string };

const MAX_HITS = 1000;
interface Folded { a: CorpusIssue['articles'][number]; ft: string; fx: string }
const loaded = new Map<string, { meta: CorpusIndexEntry; arts: Folded[] }>();
let index: CorpusIndexEntry[] | null = null;
let current = 0;

const post = (m: WorkerOut) => (self as unknown as Worker).postMessage(m);

async function issue(e: CorpusIndexEntry): Promise<Folded[]> {
  const have = loaded.get(e.key);
  if (have) return have.arts;
  const r = await fetch(`/${e.file}`);
  if (!r.ok) throw new Error(`${e.file}: HTTP ${r.status}`);
  const c = (await r.json()) as CorpusIssue;
  const arts = c.articles.map((a) => ({ a, ft: fold(a.t), fx: fold(a.x) }));
  loaded.set(e.key, { meta: e, arts });
  return arts;
}

function count(hay: string, t: string): number {
  let n = 0;
  for (let i = hay.indexOf(t); i >= 0 && n < 99; i = hay.indexOf(t, i + t.length)) n++;
  return n;
}

function match(e: CorpusIndexEntry, f: Folded, terms: string[]): SearchHit | null {
  for (const t of terms) if (!f.fx.includes(t) && !f.ft.includes(t)) return null;
  const first = terms[0]!;
  const at = f.fx.indexOf(first);
  const inTitle = f.ft.includes(first);
  let page = 0;
  if (at >= 0) f.a.p.forEach((s, i) => { if (s >= 0 && s <= at) page = i; });
  else page = Math.max(0, f.a.p.findIndex((s) => s >= 0));
  const x = f.a.x;
  let snippet = '';
  let mark: [number, number] = [0, 0];
  if (at >= 0) {
    const s = Math.max(0, x.lastIndexOf(' ', Math.max(0, at - 70)) + 1);
    const end = Math.min(x.length, at + first.length + 90);
    snippet = (s > 0 ? '…' : '') + x.slice(s, end) + (end < x.length ? '…' : '');
    const off = (s > 0 ? 1 : 0) + at - s;
    mark = [off, off + first.length];
  } else snippet = x.slice(0, 140);
  const score = (inTitle ? 100 : 0) + terms.reduce((n, t) => n + count(f.fx, t), 0);
  return { key: e.key, issue: e.issue, ...(e.disk ? { disk: e.disk } : {}), engine: e.engine, n: f.a.n, title: f.a.t, page, snippet, mark, term: x.slice(at, at + first.length) || first, score };
}

async function search(id: number, q: string): Promise<void> {
  const terms = parseQuery(q);
  if (!terms.length) return post({ type: 'done', id, total: 0, capped: false });
  if (!index) {
    const r = await fetch('/search/index.json');
    if (!r.ok) throw new Error(`search/index.json: HTTP ${r.status}`);
    index = (await r.json()) as CorpusIndexEntry[];
  }
  let total = 0;
  let done = 0;
  for (const e of index) {
    const arts = await issue(e);
    if (id !== current) return; // a newer search replaced this one
    const hits: SearchHit[] = [];
    for (const f of arts) {
      if (total + hits.length >= MAX_HITS) break;
      const h = match(e, f, terms);
      if (h) hits.push(h);
    }
    hits.sort((a, b) => b.score - a.score || a.n - b.n);
    total += hits.length;
    post({ type: 'progress', id, loaded: ++done, total: index.length });
    if (hits.length) post({ type: 'issue', id, key: e.key, hits });
    if (total >= MAX_HITS) return post({ type: 'done', id, total, capped: true });
  }
  post({ type: 'done', id, total, capped: false });
}

self.onmessage = (ev: MessageEvent<WorkerIn>) => {
  const m = ev.data;
  if (m.type !== 'search') return;
  current = m.id;
  search(m.id, m.q).catch((err: unknown) => post({ type: 'error', id: m.id, message: (err as Error).message }));
};
