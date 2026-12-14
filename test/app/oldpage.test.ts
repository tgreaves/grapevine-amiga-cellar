import { createHash } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { adf } from '../helpers.js';
import { loadIssue, GRAPEVINE_13 } from '../../src/core/index.js';
import { loadViewer } from '../../src/exe/viewer.js';
import { OLD_GLYPHS_GV13, OLD_PLANE, oldPaginate, renderOldPage } from '../../src/render/oldpage.js';

const hash = (b: Uint8Array) => createHash('sha256').update(b.subarray(0, 4 * OLD_PLANE)).digest('hex').slice(0, 16);

// Reference hashes from the instruction-level Python port of gv13 0x1E0E/0x2738 (SPEC 9.5).
describe('gv13 page renderer', () => {
  const issue = loadIssue([adf('13-1'), adf('13-2'), adf('13-3')], GRAPEVINE_13);
  const h2 = loadViewer(issue.executable.bytes).hunks[2]!;
  const g = OLD_GLYPHS_GV13;
  const articles = issue.sections.flatMap((s) => s.articles);

  test('index: 31 pages, page 1 links', () => {
    const text = h2.subarray(g.index, g.index + g.indexLength);
    const { starts, pages } = oldPaginate(text);
    expect(pages).toBe(31);
    const bm = renderOldPage(h2, g, text, starts, 0);
    expect(hash(bm.mem)).toBe('c67b84d548475081');
    expect(bm.links.slice(0, 12)).toEqual([0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5]);
  });

  test.each([
    [1, 0, 4, '3dc0ae479094e6ca'],
    [30, 0, 2, '93dcbdef0924ff14'], // lines spanning both columns
    [144, 0, 12, '5d389851423df811'], // bytes >= 0x80
    [385, 0, 1, '5e5e99a97cc7632f'], // flash
    [384, 31, 66, '82a70034f58f6ff7'], // right-column overflow
    [232, 0, 47, '39e944adb5527637'], // unknown code
  ])('article %i page %i', (link, page, pages, h) => {
    const text = articles[link - 1]!.load().text;
    const p = oldPaginate(text);
    expect(p.pages).toBe(pages);
    expect(hash(renderOldPage(h2, g, text, p.starts, page).mem)).toBe(h);
  });
});
