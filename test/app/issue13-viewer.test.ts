import { describe, expect, test } from 'vitest';
import { adf } from '../helpers.js';
import { loadIssue, GRAPEVINE_13 } from '../../src/core/index.js';
import { loadViewer } from '../../src/exe/viewer.js';

describe('issue 13 viewer', () => {
  const issue = loadIssue([adf('13-1'), adf('13-2'), adf('13-3')], GRAPEVINE_13);

  test('gv13 unpacks with the LZ decruncher (4 sized hunks + BSS)', () => {
    const v = loadViewer(issue.executable.bytes);
    expect(v.crunched).toBe(true);
    expect(v.hunks.slice(0, 4).map((h) => h.length)).toEqual([0x14c8 * 4, 0x6523 * 4, 0x3e4e * 4, 0x2eb7 * 4]);
  });
});
