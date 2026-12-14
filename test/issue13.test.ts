import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_13 } from '../src/core/index.js';
import { loadViewer } from '../src/exe/viewer.js';

// Issue 13 (05-12-92): the older generation, TXT!/GFX! records (SPEC 7.8).
describe('issue 13', () => {
  const issue = loadIssue([adf('13-1'), adf('13-2'), adf('13-3')], GRAPEVINE_13);

  test('three sections, 391 records, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([70, 185, 136]);
    const all = issue.sections.flatMap((s) => s.articles).map((a) => a.load());
    expect(all.filter((a) => a.variant === 'txt').length).toBe(382);
    const gfx = all.filter((a) => a.variant === 'gfx');
    expect(gfx.length).toBe(9);
    for (const g of gfx) for (const p of g.pictures!) expect(p.picture.planes.length).toBe(p.picture.depth * 8000);
  });

  test('no clips, three lores screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(0);
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[320, 5], [320, 5], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['grapevine-xmas92.1', 'tubular bells.gv13', 'winter warmth']);
  });

  test('gv13 unpacks with the LZ decruncher (4 sized hunks + BSS)', () => {
    const v = loadViewer(issue.executable.bytes);
    expect(v.crunched).toBe(true);
    expect(v.hunks.slice(0, 4).map((h) => h.length)).toEqual([0x14c8 * 4, 0x6523 * 4, 0x3e4e * 4, 0x2eb7 * 4]);
  });
});
