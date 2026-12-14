import { describe, expect, test } from 'vitest';
import { adf } from '../helpers.js';
import { loadIssue, GRAPEVINE_13 } from '../../src/core/index.js';
import { OldViewer, OLD_GV13 } from '../../src/app/oldviewer.js';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../src/render/screen.js';

describe('old viewer (issue 13)', () => {
  const issue = loadIssue([adf('13-1'), adf('13-2'), adf('13-3')], GRAPEVINE_13);
  let redraws = 0;
  const v = new OldViewer(issue, OLD_GV13, { redraw: () => redraws++, quit: () => {} });

  test('index, articles and pictures render', () => {
    v.load(-1);
    expect(v.pageCount()).toBe(31);
    expect(v.render().length).toBe(SCREEN_WIDTH * SCREEN_HEIGHT * 4);
    v.load(1);
    expect(v.pageCount()).toBe(3);
    v.render();
    v.load(28); // 029 Rogues Gallery: 8 pictures
    expect(v.pageCount()).toBe(8);
    v.render();
    expect(redraws).toBeGreaterThan(0);
  });

  test('index click opens the linked article and remembers the index page', () => {
    v.load(-1);
    v.click({ x: 310, y: 280 }, false); // pad right: next page
    expect(v.page).toBe(1);
    v.click({ x: 10, y: 280 }, false); // panel 0 button 1: Help
    expect(v.current).toBe(0);
  });

  test('every older viewer builds and renders its index and first article', async () => {
    const { loadIssue: li, GRAPEVINE_8, GRAPEVINE_9A, GRAPEVINE_9B, GRAPEVINE_10A, GRAPEVINE_10B, GRAPEVINE_10C, GRAPEVINE_11, GRAPEVINE_12 } = await import('../../src/core/index.js');
    const m = await import('../../src/app/oldviewer.js');
    const cases = [
      [GRAPEVINE_8, ['8-1'], m.OLD_GV8, 4], [GRAPEVINE_9A, ['9-1'], m.OLD_GV9A, 4], [GRAPEVINE_9B, ['9-2'], m.OLD_GV9B, 2],
      [GRAPEVINE_10A, ['10-1'], m.OLD_GV10A, 7], [GRAPEVINE_10B, ['10-2'], m.OLD_GV10B, 10], [GRAPEVINE_10C, ['10-3'], m.OLD_GV10C, 1],
      [GRAPEVINE_11, ['11-1', '11-2'], m.OLD_GV11, 17], [GRAPEVINE_12, ['12-1', '12-2', '12-3'], m.OLD_GV12, 28],
    ] as const;
    for (const [profile, disks, cfg, indexPages] of cases) {
      const iss = li(disks.map((d) => adf(d)), profile);
      const ov = new m.OldViewer(iss, cfg, { redraw: () => {}, quit: () => {} });
      ov.load(-1);
      expect(ov.pageCount(), profile.id).toBe(indexPages);
      ov.render();
      ov.load(cfg.helpArticle);
      expect(ov.current, profile.id).toBe(cfg.helpArticle);
      ov.render();
    }
  });
});
