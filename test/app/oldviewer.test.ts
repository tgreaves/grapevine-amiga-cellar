import { describe, expect, test } from 'vitest';
import { adf } from '../helpers.js';
import { loadIssue, GRAPEVINE_13 } from '../../src/core/index.js';
import { OldViewer } from '../../src/app/oldviewer.js';
import { OLD_GLYPHS_GV13 } from '../../src/render/oldpage.js';
import { OLD_PAD_GV13 } from '../../src/render/oldscreen.js';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../src/render/screen.js';

describe('old viewer (issue 13)', () => {
  const issue = loadIssue([adf('13-1'), adf('13-2'), adf('13-3')], GRAPEVINE_13);
  let redraws = 0;
  const v = new OldViewer(issue, { glyphs: OLD_GLYPHS_GV13, pad: OLD_PAD_GV13, secret: 'ho ho ho' }, { redraw: () => redraws++, quit: () => {} });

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
});
