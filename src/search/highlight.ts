/**
 * Marks a search term in an article's raw text for display (SPEC 20): each
 * match (case- and accent-insensitive, within one line) is wrapped in the
 * codes the viewer generation uses to show it.
 */
import { fold } from './normalize.js';

export function markTerm(raw: Uint8Array, term: string, wrap: (at: number) => [string, string]): Uint8Array {
  const t = fold(term.trim());
  if (!t) return raw;
  let s = '';
  for (let i = 0; i < raw.length; i += 8192) s += String.fromCharCode(...raw.subarray(i, i + 8192));
  const f = fold(s);
  let out = '';
  let last = 0;
  for (let i = f.indexOf(t); i >= 0; i = f.indexOf(t, i + t.length)) {
    if (i > 0 && s[i - 1] === '{') continue; // a code selector, not text
    const [before, after] = wrap(i);
    out += s.slice(last, i) + before + s.slice(i, i + t.length) + after;
    last = i + t.length;
  }
  if (!last) return raw;
  out += s.slice(last);
  return Uint8Array.from(out, (c) => c.charCodeAt(0) & 0xff);
}
