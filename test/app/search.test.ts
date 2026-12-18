import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { normalize, parseQuery, fold } from '../../src/search/normalize.js';
import { markTerm } from '../../src/search/highlight.js';
import { buildCorpus } from '../../src/search/corpus.js';
import { ISSUES } from '../../src/app/issues.js';
import { OldViewer } from '../../src/app/oldviewer.js';
import { loadIssue } from '../../src/core/index.js';

const bytes = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0));
const disks = (key: string) => ISSUES[key]!.files.map((f) => new Uint8Array(readFileSync(f)));

// SPEC 20: search across issues 5–21.
describe('search', () => {
  test('normalising: codes go, hyphenated words rejoin, padding collapses, positions map back', () => {
    const n = normalize(bytes('{9{A  TITLE\n\n{1Some re-\n   coding {{here} and {Zmore'), 'txt');
    expect(n.text).toBe('TITLE Some recoding {here} and Zmore');
    expect(n.map[n.text.indexOf('coding')]).toBe(27);
    expect(normalize(bytes('{j{\x82clip {3red'), 'gart').text).toBe('clip red');
    expect(normalize(bytes('{9big {2red'), 'early').text).toBe('9big red');
  });

  test('queries: words and quoted phrases, folded', () => {
    expect(parseQuery('Hardness  "LSD chart"  Café')).toEqual(['hardness', 'lsd chart', 'cafe']);
    expect(fold('ÉCOLE')).toBe('ecole');
  });

  test('marking wraps each match, not code selectors', () => {
    expect(String.fromCharCode(...markTerm(bytes('Pazza {Pazza pazza'), 'pazza', () => ['<', '>']))).toBe('<Pazza> {Pazza <pazza>');
  });

  test.each([['6', 'early', 'HARD-NUT'], ['13', 'old', 'Hardness clinic'], ['21', 'later', 'Editorial']])('corpus of issue %s (%s viewer)', (key, engine, title) => {
    const c = buildCorpus(key, ISSUES[key]!, disks(key))!;
    expect(c.engine).toBe(engine);
    const a = c.articles.find((x) => x.t.includes(title))!;
    expect(a).toBeDefined();
    expect(a.p[0]).toBe(0);
    expect(a.p.every((p, i) => p === -1 || i === 0 || p > 0)).toBe(true);
    expect(c.articles.every((x) => !/\{[0-9A-I]/.test(x.x.slice(0, 200)))).toBe(true);
  });

  test('no corpus for the demo issues', () => {
    expect(buildCorpus('3', ISSUES['3']!, disks('3'))).toBeNull();
  });

  test('the older viewer opens a result at its page with the term flashing', () => {
    const issue = loadIssue(disks('13'), ISSUES['13']!.profile!);
    const v = new OldViewer(issue, ISSUES['13']!.old!, { redraw: () => {}, quit: () => {} });
    v.openAt(13, 1, 'hardness');
    expect([v.current, v.page]).toEqual([13, 1]);
    v.render();
  });
});
