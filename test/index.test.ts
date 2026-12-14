import { describe, expect, test } from 'vitest';
import { adf, issue20, issue21 } from './helpers.js';
import { readAdf, findFile, parseHeaders, parseArticlesFile, parseTable, GrapevineFormatError } from '../src/core/index.js';

const d21a = () => readAdf(adf('21-1'));
const d21b = () => readAdf(adf('21-2'));
const d20a = () => readAdf(adf('20-1'));
const d20b = () => readAdf(adf('20-2'));

describe('GrapevineHeaders (SPEC 5)', () => {
  test('issue 21: 2 sections at offsets 12 and 544 (SPEC 5.1)', () => {
    const h = parseHeaders(findFile(d21a(), 'GrapevineHeaders')!);
    expect(h.sectionOffsets).toEqual([12, 544]);
    expect(h.sections.map((s) => s.entries.length)).toEqual([10, 204]);
  });

  test('issue 21 values (SPEC 5.4): entries and data ranges', () => {
    const a1 = parseArticlesFile(findFile(d21a(), 'GrapevineArticles#1')!, null);
    const a2 = parseArticlesFile(findFile(d21b(), 'GrapevineArticles#2')!, null);
    expect([a1.table.entries.length, a1.table.firstOffset, a1.table.dataEnd]).toEqual([10, 482, 23_710]);
    expect([a2.table.entries.length, a2.table.firstOffset, a2.table.dataEnd]).toEqual([204, 9_794, 826_980]);
    expect(a1.unrecoveredTrailing).toBeNull();
    expect(a2.unrecoveredTrailing).toBeNull();
  });

  test('issue 21: each section block is byte-identical to the start of its articles file, trailer = first 50 data bytes (SPEC 5.2)', () => {
    const hf = findFile(d21a(), 'GrapevineHeaders')!;
    const h = parseHeaders(hf);
    const files = [findFile(d21a(), 'GrapevineArticles#1')!, findFile(d21b(), 'GrapevineArticles#2')!];
    h.sections.forEach((s, i) => {
      const off = h.sectionOffsets[i]!;
      const f = files[i]!;
      expect([...hf.subarray(off, off + s.tableEnd)]).toEqual([...f.subarray(0, s.tableEnd)]);
      expect([...hf.subarray(off + s.tableEnd, off + s.tableEnd + 50)]).toEqual([...f.subarray(s.tableEnd, s.tableEnd + 50)]);
    });
  });

  test('issue 20 entry counts (SPEC 5.4)', () => {
    const h = parseHeaders(findFile(d20a(), 'GrapevineHeaders')!);
    expect(h.sections.map((s) => s.entries.length)).toEqual([112, 130]);
    const a1 = parseArticlesFile(findFile(d20a(), 'GrapevineArticles#1')!, null);
    const a2 = parseArticlesFile(findFile(d20b(), 'GrapevineArticles#2')!, null);
    expect(a1.table.entries.length).toBe(112);
    expect(a2.table.entries.length).toBe(128);
  });

  test('issue 20 section 1 headers copy is stale (SPEC 5.5)', () => {
    const h = parseHeaders(findFile(d20a(), 'GrapevineHeaders')!).sections[0]!;
    const file = findFile(d20a(), 'GrapevineArticles#1')!;
    const own = parseArticlesFile(file, h);
    expect(h.entries.map((e) => e.title)).toEqual(own.table.entries.map((e) => e.title));
    expect(h.entries[0]!.title).toBe('Editorial');
    expect([h.entries[0]!.offset, h.entries[0]!.length]).toEqual([5_378, 3_642]);
    expect([own.table.entries[0]!.offset, own.table.entries[0]!.length]).toEqual([5_378, 3_638]);
    for (let i = 1; i < 112; i++) expect(h.entries[i]!.offset - own.table.entries[i]!.offset).toBe(4);
    const isGart = (o: number) => file[o] === 0x47 && file[o + 1] === 0x41 && file[o + 2] === 0x52 && file[o + 3] === 0x54;
    expect(h.entries.filter((e) => !isGart(e.offset)).length).toBe(111);
    expect(own.notes.join('\n')).toMatch(/111 offsets, 1 lengths and 0 titles differ/);
  });

  test('issue 20 section 2: 2 extra headers entries are recovered as articles (SPEC 5.5, 6, R17)', () => {
    const h = parseHeaders(findFile(d20a(), 'GrapevineHeaders')!).sections[1]!;
    const file = findFile(d20b(), 'GrapevineArticles#2')!;
    const own = parseArticlesFile(file, h);
    for (let i = 0; i < 128; i++) {
      expect([h.entries[i]!.title, h.entries[i]!.offset, h.entries[i]!.length]).toEqual([
        own.table.entries[i]!.title,
        own.table.entries[i]!.offset,
        own.table.entries[i]!.length,
      ]);
    }
    expect(own.articles.length).toBe(130);
    const rec = own.articles.filter((a) => a.source === 'recovered');
    expect(rec.map((r) => [r.index, r.title, r.offset, r.length])).toEqual([
      [128, 'Reply to "Vegetarians F*ck off"', 805_044, 1_562],
      [129, 'Vegetarians - A Reply', 806_606, 2_934],
    ]);
    expect(806_606 + 2_934).toBe(file.length);
    expect(own.unrecoveredTrailing).toBeNull();
  });

  test('issue 20 section 2: the file table area has room for 130 entries but counts 128 (discrepancy with SPEC 5.3)', () => {
    const file = findFile(d20b(), 'GrapevineArticles#2')!;
    const t = parseTable(file, 0, 'GV20b articles');
    expect(t.storedCount).toBe(129);
    expect(t.tableEnd).toBe(2 + 48 * 128);
    expect(t.firstOffset).toBe(2 + 48 * 130);
    expect(t.slack).toBe(96);
    // The 2 uncounted slots hold the same 2 entries (title, offset, length) as the headers copy.
    const hf = findFile(d20a(), 'GrapevineHeaders')!;
    const hs = parseHeaders(hf);
    const at = hs.sectionOffsets[1]! + 2 + 48 * 128;
    expect([...file.subarray(t.tableEnd, t.firstOffset)]).toEqual([...hf.subarray(at, at + 96)]);
  });

  test('without a headers copy, trailing data is reported, not dropped silently', () => {
    const file = findFile(d20b(), 'GrapevineArticles#2')!;
    const own = parseArticlesFile(file, null);
    expect(own.articles.length).toBe(128);
    expect(own.unrecoveredTrailing).toEqual({ offset: 805_044, length: 809_540 - 805_044 });
    expect(own.notes.join('\n')).toMatch(/were not recovered/);
  });

  test('malformed tables throw', () => {
    const file = findFile(d21a(), 'GrapevineArticles#1')!.slice();
    file[2 + 48 + 43]! ^= 1; // entry 1 offset
    expect(() => parseArticlesFile(file, null)).toThrow(/breaks contiguity/);
    const short = findFile(d21a(), 'GrapevineArticles#1')!.subarray(0, 20_000);
    expect(() => parseArticlesFile(short, null)).toThrow(GrapevineFormatError);
    const notGart = findFile(d21a(), 'GrapevineArticles#1')!.slice();
    notGart[482] = 0;
    expect(() => parseArticlesFile(notGart, null)).toThrow(/does not start with GART, TXT! or GFX! magic/);
  });

  test('issue index: sections and availability (SPEC R5, R17)', () => {
    const i21 = issue21();
    expect(i21.sections.map((s) => [s.section, s.volume, s.available, s.articles.length])).toEqual([
      [1, 'GV21a', true, 10],
      [2, 'GV21b', true, 204],
    ]);
    const i20 = issue20();
    expect(i20.sections.map((s) => [s.section, s.volume, s.available, s.articles.length])).toEqual([
      [1, 'GV20a', true, 112],
      [2, 'GV20b', true, 130],
    ]);
    expect(i20.sections[1]!.articles.filter((a) => a.recovered).map((a) => a.index)).toEqual([128, 129]);
    expect(i20.sections.flatMap((s) => s.articles).filter((a) => a.recovered).length).toBe(2);
    expect(i21.sections.flatMap((s) => s.articles).some((a) => a.recovered)).toBe(false);
  });
});
