import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_18 } from '../src/core/index.js';

// Issue 18 (12-12-93): three disks; same formats, no real headers file (survey 2026-12-14).
describe('issue 18', () => {
  const issue = loadIssue([adf('18-1'), adf('18-2'), adf('18-3')], GRAPEVINE_18);

  test('three sections, 321 articles, all decodable', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual([86, 125, 110]);
    const all = issue.sections.flatMap((s) => s.articles);
    let pictures = 0;
    for (const a of all) if (a.load().pictures) pictures++;
    expect(pictures).toBe(10);
  });

  test('52 clips, three lores screens, three modules', () => {
    expect(issue.clipStore.clips.length).toBe(52);
    for (const c of issue.clipStore.clips) expect(issue.clip(c.name)).toBeDefined();
    expect(issue.screens.map((s) => [s.width, s.depth])).toEqual([[320, 5], [320, 5], [320, 5]]);
    expect(issue.modules.map((m) => m.load().title)).toEqual(['the christmas music', 'radical fun scout', 'chaotic dawn']);
  });
});
