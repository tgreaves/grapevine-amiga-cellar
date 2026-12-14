import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_15 } from '../src/core/index.js';

// Issue 15 (09-05-93): three disks; same formats, no real headers file (survey 2026-12-14).
describe('issue 15', () => {
  const issue = loadIssue([adf('15-1'), adf('15-2'), adf('15-3')], GRAPEVINE_15);

  test('three sections, 375 articles, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([83, 194, 98]);
    const all = issue.sections.flatMap((s) => s.articles);
    let pictures = 0;
    for (const a of all) if (a.load().pictures) pictures++;
    expect(pictures).toBe(6);
  });

  test('51 clips, three lores screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(51);
    for (const c of issue.clipStore.clips) expect(issue.clip(c.name)).toBeDefined();
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[320, 5], [320, 5], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['just add lsd', 'midnight magic 2', 'lazertrack heaven 3']);
  });
});
