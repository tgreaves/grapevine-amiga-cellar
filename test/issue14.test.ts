import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_14 } from '../src/core/index.js';

// Issue 14 (25-02-93): three disks; same formats, no real headers file (survey 2026-12-14).
describe('issue 14', () => {
  const issue = loadIssue([adf('14-1'), adf('14-2'), adf('14-3')], GRAPEVINE_14);

  test('three sections, 338 articles, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([54, 175, 109]);
    const all = issue.sections.flatMap((s) => s.articles);
    let pictures = 0;
    for (const a of all) if (a.load().pictures) pictures++;
    expect(pictures).toBe(12);
  });

  test('63 clips, three lores screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(63);
    for (const c of issue.clipStore.clips) expect(issue.clip(c.name)).toBeDefined();
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[320, 5], [320, 5], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['grapevine15', 'enigmatic feelings', 'happiness island']);
  });
});
