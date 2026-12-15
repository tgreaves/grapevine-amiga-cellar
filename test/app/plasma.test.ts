import { describe, expect, test } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { PlasmaViewer, PLASMA_GV1, PLASMA_GV2 } from '../../src/app/plasma.js';
import { DEMO_HEIGHT, DEMO_WIDTH } from '../../src/app/moire.js';

// SPEC 19.4: issues 1 and 2 on the plasma engine.
describe.each([[1, PLASMA_GV1, 43, 1800], [2, PLASMA_GV2, 50, 800]] as const)('issue %i', (n, cfg, pages, intro) => {
  test('intro, plasma, sliding pages and the outro', () => {
    let quits = 0;
    const v = new PlasmaViewer([new Uint8Array(readFileSync(`adf/grapevine${n}-1.adf`))], cfg, { quit: () => quits++ });
    expect(v.pageCount).toBe(pages);
    expect(String.fromCharCode(...v.module.bytes.subarray(1080, 1084))).toBe('M.K.');
    const out = new Uint8ClampedArray(DEMO_WIDTH * DEMO_HEIGHT * 4);
    v.start();
    for (let i = 0; i < intro; i++) v.frame();
    for (let i = 0; i < 400; i++) v.frame(); // first page slid in, plasma partly drawn
    v.buttons = 2; v.frame(); v.buttons = 0;
    for (let i = 0; i < 100; i++) v.frame();
    v.draw(out);
    if (process.env['DUMP']) writeFileSync(`${process.env['DUMP']}/plasma${n}.rgba`, out);
    expect(out.some((x, i) => i % 4 !== 3 && x > 0)).toBe(true);
    v.buttons = 3; v.frame(); v.buttons = 0;
    for (let i = 0; i < 900; i++) v.frame();
    expect(quits).toBe(1);
  });
});
