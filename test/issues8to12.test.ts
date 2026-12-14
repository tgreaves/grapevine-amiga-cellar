import { describe, expect, test } from 'vitest';
import { adf } from './helpers.js';
import { loadIssue, GRAPEVINE_8, GRAPEVINE_9A, GRAPEVINE_9B, GRAPEVINE_10A, GRAPEVINE_10B, GRAPEVINE_10C, GRAPEVINE_11, GRAPEVINE_12, type IssueProfile } from '../src/core/index.js';

// Issues 8–12: TXT!/GFX! records like 13 (SPEC 3.10, 7.8). 9 and 10 boot each disk separately.
const cases: [IssueProfile, Parameters<typeof adf>[0][], number[], number, string[]][] = [
  [GRAPEVINE_8, ['8-1'], [112], 6, ['grapevine8']],
  [GRAPEVINE_9A, ['9-1'], [110], 3, ['grapevine9.2']],
  [GRAPEVINE_9B, ['9-2'], [60], 6, ['grapevine9.2']],
  [GRAPEVINE_10A, ['10-1'], [75], 4, ['grapevine10']],
  [GRAPEVINE_10B, ['10-2'], [126], 1, ['grapevine10']],
  [GRAPEVINE_10C, ['10-3'], [10], 7, ['grapevine10']],
  [GRAPEVINE_11, ['11-1', '11-2'], [95, 120], 9, ['grapevine11', 'mellow roll.g-vine', 'midnight magic']],
  [GRAPEVINE_12, ['12-1', '12-2', '12-3'], [41, 212, 102], 20, ['judgement day.gvine', 'awakenings', 'theoretical.gvine12']],
];

describe.each(cases)('%s', (profile, disks, counts, gfx, tunes) => {
  const issue = loadIssue(disks.map((d) => adf(d)), profile);
  test('records decode', () => {
    expect(issue.sections.map((s) => s.articles.length)).toEqual(counts);
    const all = issue.sections.flatMap((s) => s.articles).map((a) => a.load());
    expect(all.filter((a) => a.variant === 'gfx').length).toBe(gfx);
    expect(all.every((a) => a.variant === 'gfx' || a.text.length > 0)).toBe(true);
  });
  test('stuff', () => {
    expect(issue.screens.length).toBe(3);
    for (const s of issue.screens) s.decode();
    expect(issue.modules.map((m) => m.load().title)).toEqual(tunes);
  });
});
