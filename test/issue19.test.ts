import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_19 } from '../src/core/index.js';

// Issue 19 (12-04-94): three disks, same formats as 20 and 21 (survey 2026-12-14).
describe('issue 19', () => {
  const issue = loadIssue([adf('19-1'), adf('19-2'), adf('19-3')], GRAPEVINE_19);

  test('three sections, 380 articles, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([82, 171, 127]);
    const all = issue.sections.flatMap((s) => s.articles);
    expect(all.every((a) => a.available)).toBe(true);
    let pictures = 0;
    for (const a of all) if (a.load().pictures) pictures++;
    expect(pictures).toBe(10);
  });

  test('52 clips, three screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(52);
    for (const c of issue.clipStore.clips) expect(issue.clip(c.name)).toBeDefined();
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[640, 4], [640, 4], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['super-sonic', 'expressions', 'the time of love']);
  });
});
