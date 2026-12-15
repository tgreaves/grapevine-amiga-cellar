import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { DEMO_HEIGHT, DEMO_WIDTH, MoireViewer, MOIRE_GV3, MOIRE_GV4 } from '../../src/app/moire.js';

// SPEC 19.3: issues 3 and 4 on the moiré engine.
describe.each([[3, MOIRE_GV3, 83], [4, MOIRE_GV4, 101]] as const)('issue %i', (n, cfg, pages) => {
  test('intro, typing, page turns and the outro', () => {
    let quits = 0;
    const v = new MoireViewer([new Uint8Array(readFileSync(`adf/grapevine${n}-1.adf`))], cfg, { quit: () => quits++, notes: () => [1, 2, 3] });
    expect(v.pageCount).toBe(pages);
    expect(String.fromCharCode(...v.module.subarray(1080, 1084))).toBe('M.K.');
    const out = new Uint8ClampedArray(DEMO_WIDTH * DEMO_HEIGHT * 4);
    v.start();
    for (let i = 0; i < 800; i++) v.frame(); // the intro is 730 frames
    v.draw(out);
    for (let i = 0; i < 600; i++) v.frame(); // page 1 typed
    v.buttons = 2; v.frame(); v.buttons = 0;
    for (let i = 0; i < 600; i++) v.frame();
    v.draw(out);
    expect(out.some((x, i) => i % 4 !== 3 && x > 0)).toBe(true);
    v.buttons = 3; v.frame(); v.buttons = 0;
    for (let i = 0; i < 700; i++) v.frame();
    expect(quits).toBe(1);
  });
});
