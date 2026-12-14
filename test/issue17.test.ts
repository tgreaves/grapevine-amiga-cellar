import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_17 } from '../src/core/index.js';

// Issue 17 (09-10-93): three disks; same formats, no real headers file (survey 2026-12-14).
describe('issue 17', () => {
  const issue = loadIssue([adf('17-1'), adf('17-2'), adf('17-3')], GRAPEVINE_17);

  test('three sections, 356 articles, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([100, 169, 87]);
    const all = issue.sections.flatMap((s) => s.articles);
    let pictures = 0;
    for (const a of all) if (a.load().pictures) pictures++;
    expect(pictures).toBe(15);
  });

  test('47 clips, three lores screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(47);
    for (const c of issue.clipStore.clips) expect(issue.clip(c.name)).toBeDefined();
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[320, 5], [320, 5], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['spacey-synthesizer', 'gv17', 'lazer dance']);
  });
});
