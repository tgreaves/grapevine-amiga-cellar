import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { EarlyViewer, EARLY_GV5, EARLY_GV6, EARLY_GV7, earlyModule } from '../../src/app/earlyviewer.js';
import { SCREEN_HEIGHT, SCREEN_WIDTH } from '../../src/render/screen.js';

const disk = (n: number) => [new Uint8Array(readFileSync(`adf/grapevine${n}-1.adf`))];
const press = (v: EarlyViewer, ...keys: string[]) => { for (const key of keys) v.key({ key, repeat: false, preventDefault() {} } as KeyboardEvent); };
const make = (n: 5 | 6 | 7) => new EarlyViewer(disk(n), { 5: EARLY_GV5, 6: EARLY_GV6, 7: EARLY_GV7 }[n], { redraw: () => {}, quit: () => {} });

// Issues 5–7 (SPEC 18).
describe('early viewer', () => {
  test.each([[5, 2], [6, 2], [7, 2]] as const)('issue %i: intro screens, module, help, index', (n, screens) => {
    const v = make(n);
    expect(v.screens.length).toBe(screens);
    expect(String.fromCharCode(...v.module.subarray(1080, 1084))).toBe('M.K.');
    v.start();
    expect(v.render().length).toBe(SCREEN_WIDTH * SCREEN_HEIGHT * 4);
    press(v, 'Shift'); // any key leaves the start-up help page for the index
    expect(v.current).toBe(0);
    v.render();
  });

  test('issue 5: articles, pages, figures and picture articles', () => {
    const v = make(5);
    v.start();
    press(v, 'Shift', '3', '6', 'Enter');
    expect(v.current).toBe(36);
    press(v, 'a'); // figure A exists only in article 36
    v.render();
    press(v, 'x'); // any key closes it
    press(v, '2', '0', 'Enter'); // Rogues Gallery: 10 pictures
    expect(v.current).toBe(20);
    press(v, 'ArrowRight', 'ArrowRight');
    expect(v.page).toBe(2);
    v.render();
  });

  test('issue 6: hidden text, and the password unlocks the private area', () => {
    const v = make(6);
    v.start();
    press(v, 'Shift', '2', '9', 'Enter', 'r');
    v.render();
    press(v, '6', '0', 'Enter');
    expect(v.current).toBe(29); // locked
    press(v, 'Escape', ...'COOL GUYS', 'Enter', '6', '0', 'Enter');
    expect(v.current).toBe(60);
    v.render();
  });

  test('issue 7: articles from both data files', () => {
    const v = make(7);
    v.start();
    press(v, 'Shift', '8', '5', 'Enter');
    expect(v.current).toBe(85);
    v.render();
    press(v, '0', '1', 'Enter');
    expect(v.current).toBe(1);
    v.render();
  });

  test('stripped module converts to the right size', () => {
    const m = new Uint8Array(0x17e + 1024);
    expect(earlyModule(m).length).toBe(1084 + 1024);
  });
});
