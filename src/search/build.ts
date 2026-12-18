/**
 * Writes the search corpus into the built site (SPEC 20): `search/<key>.json`
 * per issue, and `search/index.json` listing them. Run by vite.config.ts.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ISSUES } from '../app/issues.js';
import { buildCorpus } from './corpus.js';

export interface CorpusIndexEntry { key: string; issue: number; disk?: number; engine: string; articles: number; file: string }

export function writeCorpus(root: string, outDir: string): CorpusIndexEntry[] {
  const dir = join(outDir, 'search');
  mkdirSync(dir, { recursive: true });
  const index: CorpusIndexEntry[] = [];
  for (const [key, entry] of Object.entries(ISSUES)) {
    const disks = entry.files.map((f) => new Uint8Array(readFileSync(join(root, f))));
    const corpus = buildCorpus(key, entry, disks);
    if (!corpus) continue;
    const file = `search/${key}.json`;
    writeFileSync(join(outDir, file), JSON.stringify(corpus));
    index.push({ key, issue: corpus.issue, ...(corpus.disk ? { disk: corpus.disk } : {}), engine: corpus.engine, articles: corpus.articles.length, file });
  }
  index.sort((a, b) => a.issue - b.issue || (a.disk ?? 0) - (b.disk ?? 0));
  writeFileSync(join(dir, 'index.json'), JSON.stringify(index));
  return index;
}
