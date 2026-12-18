/**
 * Search across all issues (SPEC 20): the header box, the results panel that
 * replaces the issue rail while open, and the address (`?q=`). The matching
 * runs in src/search/worker.ts; opening a result is main.ts's job.
 */
import type { SearchHit, WorkerOut } from '../search/worker.js';

export type { SearchHit };

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ENGINE_NOTE: Record<string, string> = { early: 'earliest viewer', old: 'older viewer', later: 'later viewer' };

export function initSearch(open: (hit: SearchHit) => void): { run(q: string): void } {
  const form = $<HTMLFormElement>('search-form');
  const input = $<HTMLInputElement>('search');
  const panel = $('results');
  const issues = $('issues');
  const list = $<HTMLOListElement>('results-list');
  const status = $('results-status');
  const title = $('rail-title');
  let worker: Worker | null = null;
  let id = 0;
  let found = 0;

  const show = (on: boolean) => {
    panel.hidden = !on;
    issues.hidden = on;
    title.textContent = on ? 'Search results' : 'Issues';
    const url = new URL(location.href);
    if (on && input.value.trim()) url.searchParams.set('q', input.value.trim()); else url.searchParams.delete('q');
    history.replaceState(null, '', url);
  };

  const item = (h: SearchHit): HTMLLIElement => {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    const where = document.createElement('span');
    where.className = 'where';
    // The number as the viewer shows it: 5–7 count from 0 (00 = index), 8–21 from 001.
    where.textContent = `${h.engine === 'early' ? String(h.n).padStart(2, '0') : String(h.n + 1).padStart(3, '0')} ${h.title} · page ${h.page + 1}`;
    const snip = document.createElement('span');
    snip.className = 'snip';
    const [a, z] = h.mark;
    const m = document.createElement('mark');
    m.textContent = h.snippet.slice(a, z);
    snip.append(h.snippet.slice(0, a), m, h.snippet.slice(z));
    b.append(where, snip);
    b.addEventListener('click', () => open(h));
    li.append(b);
    return li;
  };

  const run = (q: string) => {
    q = q.trim();
    if (!q) return;
    input.value = q;
    worker ??= new Worker(new URL('../search/worker.ts', import.meta.url), { type: 'module' });
    const my = ++id;
    found = 0;
    list.replaceChildren();
    status.textContent = 'Searching…';
    show(true);
    worker.onmessage = (ev: MessageEvent<WorkerOut>) => {
      const m = ev.data;
      if (m.id !== my) return;
      if (m.type === 'progress') status.textContent = `Searching issue files ${m.loaded} of ${m.total}… ${found} found`;
      else if (m.type === 'issue') {
        const h0 = m.hits[0]!;
        const head = document.createElement('h3');
        head.textContent = `Issue ${h0.issue}${h0.disk ? `, disk ${h0.disk}` : ''} · ${ENGINE_NOTE[h0.engine] ?? ''}`;
        list.append(head, ...m.hits.map(item));
        found += m.hits.length;
      } else if (m.type === 'done') {
        status.textContent = m.total === 0 ? 'Nothing found in issues 5–21.' : `${m.total}${m.capped ? '+' : ''} articles found${m.capped ? ' (showing the first 1,000)' : ''}`;
      } else status.textContent = `Search failed: ${m.message}`;
    };
    worker.postMessage({ type: 'search', id: my, q });
  };

  form.addEventListener('submit', (e) => { e.preventDefault(); run(input.value); });
  $('results-close').addEventListener('click', () => { id++; show(false); });
  return { run };
}
