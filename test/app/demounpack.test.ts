import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { findFile, readAdf } from '../../src/core/index.js';
import { unpackDemo } from '../../src/exe/demounpack.js';

// SPEC 19.1: the four crunched programs, checked against the emulator-verified reference decoder.
describe('issue 1-4 decrunchers', () => {
  test.each([
    [1, 0x28000, 330036, 'be588bc0168e'],
    [2, 0x20000, 309752, 'cb18e5e156af'],
    [3, 0x16000, 423692, '5c504a7cf7a9'],
    [4, 0xc0, 515904, '5e8161831a59'],
  ])('issue %i', (n, load, length, sha1) => {
    const exe = findFile(readAdf(new Uint8Array(readFileSync(`adf/grapevine${n}-1.adf`))), `${n}.exe`)!;
    const d = unpackDemo(exe);
    expect([d.load, d.image.length, d.entry]).toEqual([load, length, load]);
    expect(createHash('sha1').update(d.image).digest('hex').slice(0, 12)).toBe(sha1);
  });
});
