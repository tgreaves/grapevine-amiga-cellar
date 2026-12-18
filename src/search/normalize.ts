/**
 * Search text (SPEC 20): an article's bytes as plain searchable text, with a
 * map back to byte positions so a hit can be turned into a page.
 *
 * Control codes are removed per viewer generation, line ends become spaces,
 * words hyphenated across a line end are joined, padding collapses to one
 * space, and bytes ≥ 0x80 are read as Latin-1.
 */
export type Dialect = 'gart' | 'txt' | 'early';

/** Code selectors each generation consumes after `{` (other selectors are drawn as characters). */
const CODES: Record<Dialect, string> = {
  gart: '1234567' + '9AOPBbCDEFGHIJKLMN' + 'j0',
  txt: '123456789ABCDEFGHIb0',
  early: '1234567',
};

export interface Normalized {
  text: string;
  /** For each character of `text`, the byte offset it came from. */
  map: Int32Array;
}

export function normalize(raw: Uint8Array, dialect: Dialect): Normalized {
  const codes = CODES[dialect];
  const out: string[] = [];
  const map: number[] = [];
  let space = true; // collapse leading padding
  const push = (ch: string, at: number) => {
    if (ch === ' ') {
      if (space) return;
      space = true;
    } else space = false;
    out.push(ch);
    map.push(at);
  };
  for (let i = 0; i < raw.length; i++) {
    const b = raw[i]!;
    if (b < 0x20) {
      // A word hyphenated across the line end: drop the hyphen and the break.
      const n = out.length;
      if (n >= 2 && out[n - 1] === '-' && /\p{L}/u.test(out[n - 2]!)) {
        let j = i + 1;
        while (j < raw.length && (raw[j]! < 0x20 || raw[j] === 0x20)) j++;
        if (j < raw.length && /\p{Ll}/u.test(String.fromCharCode(raw[j]!))) { out.pop(); map.pop(); space = false; i = j - 1; continue; }
      }
      push(' ', i);
      continue;
    }
    if (b === 0x7b && i + 1 < raw.length) {
      const s = raw[i + 1]!;
      if (s === 0x7b) { push('{', i); i++; continue; }
      if (codes.includes(String.fromCharCode(s)) || (dialect === 'gart' && s >= 0x80)) { i++; continue; }
      continue; // an unknown selector is drawn as itself: keep it, drop the brace
    }
    push(String.fromCharCode(b), i);
  }
  while (out.length && out[out.length - 1] === ' ') { out.pop(); map.pop(); }
  return { text: out.join(''), map: Int32Array.from(map) };
}

/** Case- and accent-insensitive form used for matching (same length as the input). */
export function fold(s: string): string {
  let o = '';
  for (const ch of s) {
    const base = ch.normalize('NFD').replace(/\p{M}/gu, '');
    o += (base.length === 1 ? base : ch).toLowerCase().slice(0, 1) || ch;
  }
  return o;
}

/** A query: words that must all appear, and "quoted phrases" matched as written. */
export function parseQuery(q: string): string[] {
  const terms: string[] = [];
  for (const m of q.matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = fold((m[1] ?? m[2] ?? '').replace(/\s+/g, ' ').trim());
    if (t) terms.push(t);
  }
  return terms;
}
