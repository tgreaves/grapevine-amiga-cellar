import { describe, expect, test } from 'vitest';
import { adf, issue20, issue21 } from './helpers.js';
import { loadIssue, getProfile, GRAPEVINE_20, GRAPEVINE_21, PROFILES, GrapevineIssueError, GrapevineFormatError, type Issue } from '../src/core/index.js';

describe('loadIssue', () => {
  test('profiles are registered by id', () => {
    expect(Object.keys(PROFILES).sort()).toEqual([
      'grapevine-10a', 'grapevine-10b', 'grapevine-10c', 'grapevine-11', 'grapevine-12', 'grapevine-13', 'grapevine-14', 'grapevine-15',
      'grapevine-16', 'grapevine-17', 'grapevine-18', 'grapevine-19', 'grapevine-20', 'grapevine-21', 'grapevine-8', 'grapevine-9a', 'grapevine-9b',
    ]);
    expect(getProfile('grapevine-21')).toBe(GRAPEVINE_21);
    expect(() => getProfile('grapevine-22')).toThrow(/no issue profile/);
  });

  test('disk order does not matter', () => {
    const a = loadIssue([adf('21-2'), adf('21-1')], GRAPEVINE_21);
    expect(a.disks.map((d) => d?.volumeName)).toEqual(['GV21a', 'GV21b']);
    expect(a.sections[1]!.available).toBe(true);
  });

  test('disk 1 alone: full index from GrapevineHeaders, section 2 marked unavailable (SPEC R5)', () => {
    for (const [p, d1, counts] of [
      [GRAPEVINE_21, adf('21-1'), [10, 204]],
      [GRAPEVINE_20, adf('20-1'), [112, 130]],
    ] as const) {
      const iss = loadIssue([d1], p);
      expect(iss.sections.map((s) => [s.available, s.articles.length])).toEqual([
        [true, counts[0]],
        [false, counts[1]],
      ]);
      const a = iss.sections[1]!.articles[0]!;
      expect(a.available).toBe(false);
      expect(a.offset).toBeNull();
      expect(a.title.length).toBeGreaterThan(0);
      expect(() => a.load()).toThrow(GrapevineIssueError);
      expect(() => a.load()).toThrow(/disk 2 \(GV\d\db\), which was not supplied/);
      iss.sections[0]!.articles[0]!.load();
    }
    // Titles match the full load.
    const partial = loadIssue([adf('21-1')], GRAPEVINE_21);
    expect(partial.sections[1]!.articles.map((a) => a.title)).toEqual(issue21().sections[1]!.articles.map((a) => a.title));
  });

  test('disk 2 alone is rejected: the index lives on disk 1', () => {
    expect(() => loadIssue([adf('21-2')], GRAPEVINE_21)).toThrow(/GV21a:GrapevineHeaders is needed, but disk 1 \(GV21a\) was not supplied/);
  });

  test('wrong issue, duplicate disk and corrupt image give specific errors (SPEC R2)', () => {
    expect(() => loadIssue([adf('21-1')], GRAPEVINE_20)).toThrow(/volume "GV21a", which is not part of issue 20/);
    expect(() => loadIssue([adf('21-1'), adf('21-1')], GRAPEVINE_21)).toThrow(/supplied twice/);
    const bad = adf('21-1').slice(0, 1000);
    expect(() => loadIssue([bad], GRAPEVINE_21)).toThrow(/disk image 1: ADF/);
  });

  test('a damaged articles file fails the load rather than giving partial data', () => {
    // Corrupt the GART magic of an article in the disk image itself (and fix up
    // the OFS block checksum so the ADF layer accepts it).
    const img = adf('21-1').slice();
    const iss = issue21();
    const file = [...iss.disks[0]!.files.entries()].find(([k]) => k.includes('GrapevineArticles#1'))![1];
    const target = file.subarray(4052, 4052 + 16); // "Grapevine 21 Editorial" container start
    let patched = false;
    for (let n = 2; n < 1760 && !patched; n++) {
      const blk = img.subarray(n * 512, n * 512 + 512);
      if (blk[3] !== 8) continue;
      for (let o = 24; o + 16 <= 512; o++) {
        if (blk.subarray(o, o + 16).every((v, i) => v === target[i])) {
          blk[o] = 0x58; // "GART" → "XART"
          const dv = new DataView(blk.buffer, blk.byteOffset, 512);
          dv.setUint32(20, 0);
          let s = 0;
          for (let i = 0; i < 128; i++) s = (s + dv.getUint32(i * 4)) >>> 0;
          dv.setUint32(20, -s >>> 0);
          patched = true;
          break;
        }
      }
    }
    expect(patched).toBe(true);
    expect(() => loadIssue([img], GRAPEVINE_21)).toThrow(GrapevineFormatError);
    expect(() => loadIssue([img], GRAPEVINE_21)).toThrow(/entry 1 "Grapevine 21 Editorial" does not start with GART, TXT! or GFX! magic/);
  });

  test('notes record stale copies, recovery and deviations', () => {
    expect(issue21().notes).toEqual([]);
    const n = issue20().notes.join('\n');
    expect(n).toMatch(/section 1: headers copy is stale/);
    expect(n).toMatch(/section 2: recovered 2 article/);
    expect(n).toMatch(/ignored GV20a:IndexData/);
    expect(n).toMatch(/fonts borrowed from grapevine-21/);
  });

  test('article lookup', () => {
    expect(issue21().article(1, 0).title).toBe('Help!');
    expect(() => issue21().article(3, 0)).toThrow(/no section 3/);
    expect(() => issue21().article(1, 10)).toThrow(/has no article 10/);
    // Decoding is cached.
    expect(issue21().article(1, 0).load()).toBe(issue21().article(1, 0).load());
  });
});

/** Scan raw text for "{" + selector pairs as SPEC 9.3 counts them (test-only; the library doesn't interpret codes). */
function codeCounts(iss: Issue, includeRecovered = true): { sel: Map<string, number>; clipSelectors: Map<number, number>; clipRefsOk: boolean } {
  const sel = new Map<string, number>();
  const clipSelectors = new Map<number, number>();
  let clipRefsOk = true;
  for (const s of iss.sections) {
    for (const a of s.articles) {
      if (a.recovered && !includeRecovered) continue;
      const g = a.load();
      const t = g.text;
      for (let i = 0; i < t.length - 1; i++) {
        if (t[i] !== 0x7b) continue;
        const c = String.fromCharCode(t[i + 1]!);
        sel.set(c, (sel.get(c) ?? 0) + 1);
        if (c === 'j' && t[i + 2] === 0x7b) {
          const slot = t[i + 3]!;
          clipSelectors.set(slot, (clipSelectors.get(slot) ?? 0) + 1);
          const name = g.clipSlots[(slot - 0x80) & 0x1f]?.name;
          if (!name || !iss.clipStore.find(name)) clipRefsOk = false;
          i += 3;
        } else {
          i += 1;
        }
      }
    }
  }
  return { sel, clipSelectors, clipRefsOk };
}

describe('Issue-wide text facts (SPEC 9.3, 9.4; counted in tests only)', () => {
  test('clip codes: selectors and references (SPEC 9.4)', () => {
    const c21 = codeCounts(issue21());
    expect(Object.fromEntries(c21.clipSelectors)).toEqual({ 0x80: 29, 0x81: 4, 0xa0: 2 });
    expect(c21.clipRefsOk).toBe(true);
    // SPEC's issue 20 counts cover the 240 table articles, not the 2 recovered ones.
    const c20 = codeCounts(issue20(), false);
    expect(codeCounts(issue20(), true).clipSelectors.get(0x80)).toBe(74);
    expect(Object.fromEntries(c20.clipSelectors)).toEqual({ 0x80: 73, 0x81: 4, 0x82: 1, 0x83: 1, 0x84: 1, 0x85: 2, 0xa0: 1 });
    expect(c20.clipRefsOk).toBe(true);
  });

  test('issue 21 code counts (SPEC 9.3)', () => {
    const { sel } = codeCounts(issue21());
    const want: Record<string, number> = {
      '1': 3951, '2': 1608, '4': 1524, '3': 951, '5': 802, '6': 729, A: 447, '9': 380, C: 284, E: 112, D: 103,
      F: 47, G: 47, '7': 41, j: 35, H: 28, O: 15, N: 14, P: 11, I: 9, K: 7, L: 6, J: 4, B: 3, '{': 3, b: 2, R: 1, t: 1,
    };
    // Exactly these selectors occur, with these counts.
    expect(Object.fromEntries(sel)).toEqual(want);
  });

  test('issue 20 code counts over the 240 table articles (SPEC 9.3)', () => {
    const { sel } = codeCounts(issue20(), false);
    const want: Record<string, number> = {
      '1': 3069, '3': 2941, '2': 2243, '4': 1615, '5': 1138, '9': 673, A: 614, '6': 496, C: 235, D: 109, E: 86, j: 83,
      H: 68, J: 52, '7': 47, F: 43, K: 31, O: 30, N: 21, P: 19, L: 18, I: 17, M: 16, G: 11, B: 9, b: 9,
      ' ': 1, '-': 1, a: 1, '{': 1, '}': 1,
    };
    // Exactly these selectors occur, with these counts.
    expect(Object.fromEntries(sel)).toEqual(want);
  });
});
