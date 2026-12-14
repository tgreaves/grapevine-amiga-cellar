import { describe, expect, test } from 'vitest';
import { issue20, issue21, hex16, sha256 } from './helpers.js';
import { parseGart, frameGart, GrapevineFormatError, type Issue, type IssueArticle, type GartArticle } from '../src/core/index.js';

function all(iss: Issue): { a: IssueArticle; g: GartArticle }[] {
  return iss.sections.flatMap((s) => s.articles.map((a) => ({ a, g: a.load() })));
}
const miscHex = (g: GartArticle) =>
  [...g.misc.raw]
    .map((b) => b.toString(16).toUpperCase().padStart(2, '0'))
    .join('')
    .replace(/(.{4})(?!$)/g, '$1 ');

describe('GART test vectors', () => {
  test('issue 21 disk 1 (SPEC 7.8)', () => {
    const rows: [number, string, number, number, number, number, number][] = [
      [0, 'Help!', 482, 3_570, 3_188, 6_919, 263],
      [1, 'Grapevine 21 Editorial', 4_052, 3_222, 2_828, 4_822, 175],
      [2, 'PD Libraries Read This!', 7_274, 2_166, 1_796, 2_978, 131],
      [3, 'How To Contact The GV Team', 9_440, 1_334, 960, 1_578, 88],
      [4, 'Grapevine UK Diskback Service', 10_774, 1_754, 1_388, 2_251, 87],
      [5, 'How To Draw Grapevine Clipart', 12_528, 1_662, 1_296, 2_080, 87],
      [6, 'How To Advertise in Grapevine', 14_190, 1_494, 1_128, 1_820, 87],
      [7, 'Important!', 15_684, 1_570, 1_204, 2_092, 87],
      [8, 'Plans for Grapevine', 17_254, 4_270, 3_872, 7_011, 263],
      // SPEC writes "Pazza – An Editor No More!"; the stored title uses an ASCII hyphen.
      [9, 'Pazza - An Editor No More!', 21_524, 2_186, 1_804, 3_055, 131],
    ];
    const s1 = issue21().sections[0]!;
    expect(s1.articles.length).toBe(rows.length);
    for (const [i, title, off, len, packed, unpacked, m0] of rows) {
      const a = s1.articles[i]!;
      const g = a.load();
      expect([a.title, a.offset, a.length, g.textPackedLength, g.text.length, g.misc.m0]).toEqual([title, off, len, packed, unpacked, m0]);
      expect(powerMagic(g)).toBe('PPAK');
    }
  });

  test('issue 21 disk 2 (SPEC 7.9)', () => {
    const rows: [number, string, number, number, number, number, string, string][] = [
      [0, 'Black Box Symposium Invitation', 9_794, 4_266, 3_860, 9_789, '020F 0000 0000', 'current'],
      [5, 'Advert Editor Adverts', 24_300, 12_130, 11_408, 29_850, '041F 0000 0000', 'current'],
      [6, 'Amiga Scene Musicians AKA List', 36_430, 2_496, 2_284, 4_133, '0084 0000', 'older'],
      [115, 'Songs Of The US Civil War', 441_840, 10_320, 10_108, 25_682, '04CF 0000', 'older'],
      [203, 'Vegetarianism', 825_134, 1_846, 1_480, 2_575, '0058 0000 0000', 'current'],
    ];
    const s2 = issue21().sections[1]!;
    for (const [i, title, off, len, packed, unpacked, misc, variant] of rows) {
      const a = s2.articles[i]!;
      const g = a.load();
      expect([a.title, a.offset, a.length, g.textPackedLength, g.text.length, miscHex(g), g.variant]).toEqual([
        title, off, len, packed, unpacked, misc, variant,
      ]);
    }
    const adverts = s2.articles[5]!.load();
    expect(adverts.locl!.pagePalettes.size).toBe(23);
  });

  test('issue 20 (SPEC 7.10)', () => {
    const i20 = issue20();
    const ed = i20.article(1, 0);
    expect([ed.title, ed.offset, ed.length]).toEqual(['Editorial', 5_378, 3_638]);
    expect(i20.sections[0]!.headersCopy!.entries[0]!.length).toBe(3_642);

    const adv = i20.article(1, 32);
    const g = adv.load();
    expect([adv.title, adv.offset, adv.length, g.textPackedLength, g.text.length, miscHex(g)]).toEqual([
      'Advert Aditor Adverts', 91_778, 24_306, 23_248, 57_586, '091B 0000 0000',
    ]);
    expect(g.locl!.pagePalettes.size).toBe(52);

    const cm = i20.article(2, 42);
    const c = cm.load();
    expect([cm.title, cm.offset, cm.length, c.textPackedLength, c.text.length, miscHex(c), c.variant]).toEqual([
      'Checkmate: part 1', 383_434, 22_582, 20, 44, '002B FFFF 0000', 'picture',
    ]);
    expect(c.pictures!.map((p) => [p.offset, p.picture.width, p.picture.height, p.picture.depth])).toEqual([
      [0, 320, 200, 2],
      [10_892, 320, 200, 2],
      [24_750, 320, 200, 2],
      [34_642, 320, 200, 2],
    ]);

    const ff = i20.article(2, 62);
    expect([ff.title, ff.offset, ff.length]).toEqual(['Foibles and Fallacies of Science', 521_216, 18_970]);
    const file = i20.disks[1]!.files;
    const articles2 = [...file.entries()].find(([k]) => k.includes('GrapevineArticles#2'))![1];
    const indexData = [...i20.disks[0]!.files.entries()].find(([k]) => k.includes('IndexData'))![1];
    expect(sha256(articles2.subarray(521_216, 521_216 + 18_970))).toBe(sha256(indexData));

    const r1 = i20.article(2, 128);
    const r2 = i20.article(2, 129);
    expect([r1.title, r1.offset, r1.length, r1.recovered]).toEqual(['Reply to "Vegetarians F*ck off"', 805_044, 1_562, true]);
    expect([r2.title, r2.offset, r2.length, r2.recovered]).toEqual(['Vegetarians - A Reply', 806_606, 2_934, true]);
    expect(r2.offset! + r2.length!).toBe(809_540);
    r1.load();
    r2.load();
  });
});

function powerMagic(g: GartArticle): string {
  const t = g.framing.chunks.find((c) => c.tag === 'TEXT')!.data;
  return String.fromCharCode(...t.subarray(0, 4));
}

describe('GART issue-wide facts (SPEC 7.1–7.7)', () => {
  test('variant counts (SPEC 7.1)', () => {
    const count = (iss: Issue) => {
      const c: Record<string, number> = { current: 0, older: 0, picture: 0 };
      for (const { g } of all(iss)) c[g.variant]!++;
      return c;
    };
    expect(count(issue20())).toEqual({ current: 240, older: 1, picture: 1 });
    expect(count(issue21())).toEqual({ current: 189, older: 25, picture: 0 });
  });

  test('MISC size follows the variant; m1 = 0xFFFF only for the picture article; m2 (SPEC 7.5)', () => {
    for (const iss of [issue20(), issue21()]) {
      for (const { a, g } of all(iss)) {
        expect(g.misc.raw.length).toBe(g.variant === 'older' ? 4 : 6);
        expect(g.misc.m1).toBe(g.variant === 'picture' ? 0xffff : 0);
        if (g.misc.m2 !== null && g.misc.m2 !== 0) expect([iss.profile.issue, a.title, g.misc.m2]).toEqual([21, 'Plans for Grapevine', 255]);
      }
    }
  });

  test('PALT length field is 0x390 everywhere; exactly 32 bytes consumed (SPEC 7.4)', () => {
    for (const iss of [issue20(), issue21()]) {
      for (const { g } of all(iss)) {
        expect(g.paltDeclaredLength).toBe(0x390);
        expect(g.framing.chunks.find((c) => c.tag === 'PALT')!.data.length).toBe(32);
      }
    }
  });

  test('PALT set B matches set A (colour 7 may be A7 or A0) in 450 of 454 table articles (SPEC 7.4)', () => {
    const exceptions: string[] = [];
    let n = 0;
    for (const iss of [issue20(), issue21()]) {
      for (const { a, g } of all(iss)) {
        if (a.recovered) continue;
        n++;
        const { a: A, b: B } = g.palette;
        const ok = A.slice(0, 7).every((c, i) => c === B[i]) && (B[7] === A[7] || B[7] === A[0]);
        if (!ok) exceptions.push(`${iss.profile.issue}/${a.section}/${a.index} ${a.title}`);
      }
    }
    expect(n).toBe(454);
    // SPEC 7.4 names 2 exceptions (Advert Aditor Adverts, the picture article) out of 4.
    expect(exceptions.length).toBe(4);
    // The 2 unnamed ones: set B colour 7 is 0x224, neither A7 (0xFFF) nor A0.
    expect(exceptions).toEqual(['20/1/32 Advert Aditor Adverts', '20/2/42 Checkmate: part 1', '21/2/196 My Dream', '21/2/197 Gaia by Troll']);
    for (const i of [196, 197]) expect(issue21().article(2, i).load().palette.b[7]).toBe(0x224);
  });

  test('LOCL usage (SPEC 7.6)', () => {
    const usage = (iss: Issue) => {
      let total = 0;
      let zero = 0;
      const used: string[] = [];
      for (const { a, g } of all(iss)) {
        if (!g.locl) continue;
        total++;
        if (g.locl.allZero) zero++;
        else used.push(a.title);
        expect(g.locl.raw.length).toBe(2304);
        // Bytes 16–31 of every used slot are zero.
        for (const v of g.locl.pageTable) if (v) expect(g.locl.raw.subarray(v - 1 + 16, v - 1 + 32).every((x) => x === 0)).toBe(true);
      }
      return { total, zero, used };
    };
    const u21 = usage(issue21());
    expect([u21.total, u21.zero]).toEqual([189, 187]);
    expect(u21.used.sort()).toEqual(['Advert Editor Adverts', 'Pazza - An Editor No More!']);
    const u20 = usage(issue20());
    expect([u20.total, u20.zero]).toEqual([241, 239]);
    expect(u20.used.sort()).toEqual(['Advert Aditor Adverts', 'The Fireball of 1972']);
  });

  test('LOCL page palettes (SPEC 7.6)', () => {
    // Issue 21 Advert Editor Adverts: pages 0–22 → slot p; page 23 uses PALT.
    const adv21 = issue21().article(2, 5).load().locl!;
    expect([...adv21.pagePalettes.keys()]).toEqual([...Array(23).keys()]);
    adv21.pageTable.slice(0, 23).forEach((v, p) => expect(v - 1).toBe(32 * p));
    expect(adv21.pageTable[23]).toBe(0);
    // Issue 20 Advert Aditor Adverts (section 1 entry 32): pages 0–51 → slot p.
    const adv20 = issue20().article(1, 32).load().locl!;
    expect([...adv20.pagePalettes.keys()]).toEqual([...Array(52).keys()]);
    adv20.pageTable.slice(0, 52).forEach((v, p) => expect(v - 1).toBe(32 * p));
    // The Fireball of 1972: page 0 only.
    const fire = issue20().sections.flatMap((s) => s.articles).find((a) => a.title === 'The Fireball of 1972')!.load();
    expect([...fire.locl!.pagePalettes.keys()]).toEqual([0]);
    // Pazza: page 0 = 223 C99 C99 C99 C99 C99 C99 FFF, background = PALT colour 0.
    const pazza = issue21().article(1, 9).load();
    expect(hex16(pazza.locl!.pagePalettes.get(0)!)).toBe('223 C99 C99 C99 C99 C99 C99 FFF');
    expect(pazza.locl!.pagePalettes.get(0)![0]).toBe(pazza.palette.a[0]);
    expect(pazza.locl!.pagePalettes.size).toBe(1);
  });

  test('LOCL stream prefix: 0–408 bytes, zero except in the 2 advert articles (discrepancy with SPEC 7.6)', () => {
    // SPEC 7.6 says the PPAK stream follows p zero bytes with p in {4, 8, 12, 20}.
    // In the data p takes 36 values in issue 20 and 27 in issue 21 (0 to 408,
    // always a multiple of 4), and the prefix is non-zero in both advert articles.
    const lengths = new Set<number>();
    const nonZero: string[] = [];
    for (const iss of [issue20(), issue21()]) {
      for (const { a, g } of all(iss)) {
        if (!g.locl) continue;
        lengths.add(g.locl.padding);
        expect(g.locl.padding % 4).toBe(0);
        if (!g.locl.prefixAllZero) nonZero.push(`${iss.profile.issue}/${a.section}/${a.index} ${a.title} (${g.locl.padding} bytes)`);
      }
    }
    expect(nonZero).toEqual(['20/1/32 Advert Aditor Adverts (208 bytes)', '21/2/5 Advert Editor Adverts (92 bytes)']);
    for (const p of [4, 8, 12, 20]) expect(lengths.has(p)).toBe(true);
    expect(Math.min(...lengths)).toBe(0);
    expect(Math.max(...lengths)).toBe(408);
  });

  test('CLIP blocks: 912 bytes, 24 well-formed slots, names resolve in the ClipStore (SPEC 7.3)', () => {
    for (const iss of [issue20(), issue21()]) {
      for (const { g } of all(iss)) {
        expect(g.clipBlock.length).toBe(912);
        expect(g.clipSlots.length).toBe(24);
        for (const s of g.clipSlots) if (s.name) expect(iss.clipStore.find(s.name), `${s.name}`).toBeDefined();
      }
    }
    // Case-insensitive match: fist2.gpk refers to FIST2.GPK.
    expect(issue21().clipStore.find('fist2.gpk')!.name).toBe('FIST2.GPK');
  });

  test('picture article: PINF, PICS, KLIP (SPEC 7.7)', () => {
    const g = issue20().article(2, 42).load();
    expect(g.framing.sequence).toEqual(['TEXT', 'CLIP', 'PALT', 'MISC', 'PINF', 'PICS', 'LOCL']);
    expect(g.text.length).toBe(44);
    expect(g.pictures!.map((p) => p.key)).toEqual([0, 2, 4, 6]);
    for (const p of g.pictures!) {
      expect(p.picture.mode).toBe(0x4c02);
      expect(p.picture.planes.length).toBe(16_000);
      expect(p.picture.f).toBe(4 + 68 + 16_000);
      expect(p.picture.palette).toEqual(g.pictures![0]!.picture.palette);
    }
    // Colours 0–7 of the shared picture palette equal PALT set B.
    expect(g.pictures![0]!.picture.palette.slice(0, 8)).toEqual(g.palette.b);
  });

  test('text is kept raw: newline-terminated bytes, no rewriting (SPEC 9.1, R4)', () => {
    for (const iss of [issue20(), issue21()]) {
      for (const { g } of all(iss)) {
        expect(g.text[g.text.length - 1]).toBe(0x0a);
      }
    }
  });

  test('decoded text matches the Python prototype byte for byte (tools/pp.py, gart.py)', () => {
    // SHA-256 of the concatenated unpacked TEXT of each file's own-table articles,
    // computed with tools/pp.py.
    const expected: Record<string, string> = {
      '21/1': '9794aa43250c9d7e23b4913dc95664fd09630c4b8e3b5a29914325cc797eee5a',
      '21/2': '7d9225a8c86e4637cbdd1f65c08f9717c77f5561ac0fcdaaa88a169d2a569631',
      '20/1': '39b3a865c8ab7b0743f84a31981331dabd14830ecf4edc947afc1cd1a0ba205d',
      '20/2': 'b54b5dfb5ba4bea3584a6eaf5b480f98d289f3e37bc714f7d1986ed4996d26a7',
    };
    for (const iss of [issue20(), issue21()]) {
      for (const s of iss.sections) {
        const texts = s.articles.filter((a) => !a.recovered).map((a) => a.load().text);
        expect(sha256(...texts)).toBe(expected[`${iss.profile.issue}/${s.section}`]);
      }
    }
  });
});

describe('GART error handling (SPEC R2)', () => {
  const container = () => {
    const iss = issue21();
    const a = iss.article(1, 0);
    const file = [...iss.disks[0]!.files.entries()].find(([k]) => k.includes('GrapevineArticles#1'))![1];
    return file.slice(a.offset!, a.offset! + a.length!);
  };

  test('valid container parses', () => {
    expect(parseGart(container()).variant).toBe('current');
  });

  test('bad magic, truncation and overruns throw', () => {
    const c = container();
    const bad = c.slice();
    bad[0] = 0x58;
    expect(() => parseGart(bad)).toThrow(/GART magic/);
    expect(() => parseGart(c.subarray(0, c.length - 10))).toThrow(GrapevineFormatError);
    const long = new Uint8Array(c.length + 3);
    long.set(c);
    expect(() => frameGart(long)).toThrow(/truncated chunk header/);
    const over = c.slice();
    over[4 + 4 + 3] = 0xff; // TEXT length low byte → overruns
    expect(() => parseGart(over)).toThrow(GrapevineFormatError);
  });

  test('damaged TEXT stream throws rather than yielding partial text', () => {
    const c = container();
    const bad = c.slice();
    // Zero the middle of the TEXT stream.
    bad.fill(0, 400, 2000);
    expect(() => parseGart(bad)).toThrow(GrapevineFormatError);
  });
});
