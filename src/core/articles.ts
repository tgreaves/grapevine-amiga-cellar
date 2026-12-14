/**
 * GrapevineHeaders (article index, SPEC 5) and GrapevineArticles#N (SPEC 6).
 */
import { u16, u32, slice, fixedText, hasMagic } from './bytes.js';
import { GrapevineFormatError } from './errors.js';
import { frameGart } from './gart.js';

export const ENTRY_SIZE = 48;
export const TITLE_SIZE = 40;
export const HEADERS_TRAILER_SIZE = 50;

export interface TableEntry {
  /** Position within the table. */
  index: number;
  title: string;
  /** The raw 40-byte title field. */
  titleBytes: Uint8Array;
  offset: number;
  length: number;
}

export interface ArticleTable {
  /** The stored count C (= entries + 1). */
  storedCount: number;
  entries: TableEntry[];
  /** First byte after the counted entries, = 2 + 48(C − 1). */
  tableEnd: number;
  /** Offset of the first entry's data (normally = tableEnd; see `slack`). */
  firstOffset: number;
  /**
   * Bytes between the counted entries and the first article's data. 0 except in
   * issue 20 section 2, whose table area holds 2 uncounted entries.
   */
  slack: number;
  /** End of the last entry's data (offset + length of the last entry). */
  dataEnd: number;
}

/** Parse a table (u16 C + (C−1) entries) at `base` in `b`, checking contiguity (SPEC 5.2–5.3). */
export function parseTable(b: Uint8Array, base: number, where: string): ArticleTable {
  const storedCount = u16(b, base, where);
  if (storedCount < 1) throw new GrapevineFormatError(where, `entry count field C = ${storedCount}, minimum is 1`, base);
  const n = storedCount - 1;
  const tableEnd = 2 + ENTRY_SIZE * n;
  slice(b, base + 2, ENTRY_SIZE * n, where);
  const entries: TableEntry[] = [];
  let expect = tableEnd;
  let firstOffset = tableEnd;
  for (let i = 0; i < n; i++) {
    const e = base + 2 + ENTRY_SIZE * i;
    const titleBytes = b.slice(e, e + TITLE_SIZE);
    const offset = u32(b, e + TITLE_SIZE, where);
    const length = u32(b, e + TITLE_SIZE + 4, where);
    if (i === 0) {
      // SPEC 5.3 says the first offset equals 2 + 48(C − 1). Issue 20's
      // GrapevineArticles#2 has room for 2 more entries than it counts, so the
      // first offset may lie beyond the counted table, but never inside it.
      if (offset < tableEnd) throw new GrapevineFormatError(where, `entry 0 offset ${offset} lies inside the table (which ends at ${tableEnd})`, e + TITLE_SIZE);
      if (offset % 2 !== 0 || offset - tableEnd > 64 * ENTRY_SIZE) throw new GrapevineFormatError(where, `entry 0 offset ${offset} is implausibly far from the table end ${tableEnd}`, e + TITLE_SIZE);
      expect = firstOffset = offset;
    }
    if (offset !== expect) {
      throw new GrapevineFormatError(where, `entry ${i} offset ${offset} breaks contiguity (expected ${expect})`, e + TITLE_SIZE);
    }
    if (length < 4) throw new GrapevineFormatError(where, `entry ${i} length ${length} is too short for a GART container`, e + TITLE_SIZE + 4);
    entries.push({ index: i, title: fixedText(titleBytes), titleBytes, offset, length });
    expect = offset + length;
  }
  return { storedCount, entries, tableEnd, firstOffset, slack: firstOffset - tableEnd, dataEnd: expect };
}

/** GrapevineHeaders: one table per section (SPEC 5.1). */
export interface HeadersFile {
  /** Section block offsets within the file. */
  sectionOffsets: number[];
  /** Section s (0-based) is the headers copy of GrapevineArticles#(s+1)'s table. */
  sections: ArticleTable[];
}

export function parseHeaders(file: Uint8Array, where = 'GrapevineHeaders'): HeadersFile {
  const sectionOffsets: number[] = [];
  for (let p = 0; ; p += 4) {
    const off = u32(file, p, `${where} section offset list`);
    if (off === 0) break;
    sectionOffsets.push(off);
    if (sectionOffsets.length > 64) throw new GrapevineFormatError(where, 'section offset list has no terminating 0 within 64 entries');
  }
  const listEnd = 4 * (sectionOffsets.length + 1);
  const sections: ArticleTable[] = [];
  sectionOffsets.forEach((off, s) => {
    const w = `${where} section ${s + 1}`;
    if (off < listEnd || off >= file.length) throw new GrapevineFormatError(w, `block offset ${off} out of range`, 4 * s);
    const t = parseTable(file, off, w);
    const blockEnd = off + t.tableEnd + HEADERS_TRAILER_SIZE;
    const next = sectionOffsets[s + 1] ?? file.length;
    if (blockEnd > file.length) throw new GrapevineFormatError(w, `block (with 50-byte trailer) ends at ${blockEnd}, beyond the file (${file.length})`, off);
    if (blockEnd !== next) throw new GrapevineFormatError(w, `block ends at ${blockEnd} but the next block starts at ${next}`, off);
    sections.push(t);
  });
  return { sectionOffsets, sections };
}

export type ArticleSource = 'table' | 'recovered';

export interface ArticleLocation {
  /** 0-based entry number within the section (recovered ones follow the table's). */
  index: number;
  title: string;
  titleBytes: Uint8Array;
  offset: number;
  length: number;
  /** "recovered": found after the file's own table per SPEC 6 (R17). */
  source: ArticleSource;
}

export interface ArticlesFile {
  table: ArticleTable;
  /** Articles from the file's own table, then any recovered articles (SPEC 6). */
  articles: ArticleLocation[];
  /** Bytes after the last article that could not be recovered (0 normally). */
  unrecoveredTrailing: { offset: number; length: number } | null;
  /** Human-readable notes about stale headers copies, recovery, etc. */
  notes: string[];
}

/**
 * Parse GrapevineArticles#N. Offsets come from the file's own table (SPEC 6).
 * `headersCopy` is the matching section of GrapevineHeaders; it is used only to
 * recover articles after the table, under the three conditions of SPEC 6.
 */
export function parseArticlesFile(file: Uint8Array, headersCopy: ArticleTable | null, where = 'GrapevineArticles'): ArticlesFile {
  const table = parseTable(file, 0, `${where} table`);
  if (table.dataEnd > file.length) {
    throw new GrapevineFormatError(where, `table describes data to ${table.dataEnd}, but the file is ${file.length} bytes`);
  }
  const articles: ArticleLocation[] = table.entries.map((e) => {
    // Issues 8–13 hold TXT!/GFX! records instead (SPEC 17.2).
    if (!hasMagic(file, e.offset, 'GART') && !hasMagic(file, e.offset, 'TXT!') && !hasMagic(file, e.offset, 'GFX!')) {
      throw new GrapevineFormatError(where, `entry ${e.index} "${e.title}" does not start with GART, TXT! or GFX! magic`, e.offset);
    }
    return { index: e.index, title: e.title, titleBytes: e.titleBytes, offset: e.offset, length: e.length, source: 'table' as const };
  });
  const notes: string[] = [];
  if (table.slack > 0) {
    notes.push(`${table.slack} bytes (${table.slack / ENTRY_SIZE} entry slots) lie between the counted table and the first article`);
  }

  if (headersCopy) {
    const pairs = headersCopy.entries.flatMap((h, i) => (table.entries[i] ? [[h, table.entries[i]!] as const] : []));
    const offsetDiffs = pairs.filter(([h, f]) => h.offset !== f.offset).length;
    const lengthDiffs = pairs.filter(([h, f]) => h.length !== f.length).length;
    const titleDiffs = pairs.filter(([h, f]) => h.title !== f.title).length;
    if (offsetDiffs > 0 || lengthDiffs > 0 || titleDiffs > 0) {
      notes.push(
        `headers copy is stale (SPEC 5.5): of ${pairs.length} shared entries, ${offsetDiffs} offsets, ${lengthDiffs} lengths and ${titleDiffs} titles differ from the file's own table`,
      );
    }
  }

  // Recovery of articles beyond the table (SPEC 6).
  let unrecoveredTrailing: ArticlesFile['unrecoveredTrailing'] = null;
  if (table.dataEnd < file.length) {
    const recovered: ArticleLocation[] = [];
    let p = table.dataEnd;
    let ok = headersCopy !== null;
    const failWhy: string[] = [];
    if (!headersCopy) failWhy.push('no headers copy to confirm it');
    while (ok && p < file.length) {
      const h = headersCopy!.entries.find((e) => e.offset === p);
      if (!h) {
        ok = false;
        failWhy.push(`no headers-copy entry at offset ${p}`);
        break;
      }
      if (p + h.length > file.length) {
        ok = false;
        failWhy.push(`headers-copy entry "${h.title}" at ${p} runs past the end of the file`);
        break;
      }
      try {
        frameGart(file.subarray(p, p + h.length), `${where} recovered entry at ${p}`);
      } catch (e) {
        ok = false;
        failWhy.push(`data at ${p} is not a valid GART container: ${(e as Error).message}`);
        break;
      }
      recovered.push({
        index: articles.length + recovered.length,
        title: h.title,
        titleBytes: h.titleBytes,
        offset: p,
        length: h.length,
        source: 'recovered',
      });
      p += h.length;
    }
    if (ok && p === file.length) {
      articles.push(...recovered);
      notes.push(`recovered ${recovered.length} article(s) after the file's own table, at offsets ${recovered.map((r) => r.offset).join(', ')} (SPEC 6)`);
    } else {
      unrecoveredTrailing = { offset: table.dataEnd, length: file.length - table.dataEnd };
      notes.push(`${file.length - table.dataEnd} bytes after the last article at ${table.dataEnd} were not recovered: ${failWhy.join('; ')}`);
    }
  }
  return { table, articles, unrecoveredTrailing, notes };
}
