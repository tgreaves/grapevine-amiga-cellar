import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_16 } from '../src/core/index.js';

// Issue 16 (27-07-93): three disks; same formats, no real headers file (survey 2026-12-14).
describe('issue 16', () => {
  const issue = loadIssue([adf('16-1'), adf('16-2'), adf('16-3')], GRAPEVINE_16);

  test('three sections, 377 articles, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([98, 185, 94]);
    const all = issue.sections.flatMap((s) => s.articles);
    let pictures = 0;
    for (const a of all) if (a.load().pictures) pictures++;
    expect(pictures).toBe(9);
  });

  test('47 clips, three lores screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(47);
    for (const c of issue.clipStore.clips) expect(issue.clip(c.name)).toBeDefined();
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[320, 5], [320, 5], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['lard (tripping)', 'over the moon', 'dance']);
  });
});
