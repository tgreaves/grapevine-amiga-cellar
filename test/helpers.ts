import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

const cache = new Map<string, Uint8Array>();

/** Read one of the real disk images from adf/ (never modified). */
export function adf(name: '8-1' | '9-1' | '9-2' | '10-1' | '10-2' | '10-3' | '11-1' | '11-2' | '12-1' | '12-2' | '12-3' | '13-1' | '13-2' | '13-3' | '14-1' | '14-2' | '14-3' | '15-1' | '15-2' | '15-3' | '16-1' | '16-2' | '16-3' | '17-1' | '17-2' | '17-3' | '18-1' | '18-2' | '18-3' | '19-1' | '19-2' | '19-3' | '20-1' | '20-2' | '21-1' | '21-2'): Uint8Array {
  let b = cache.get(name);
  if (!b) {
    b = new Uint8Array(readFileSync(join(root, 'adf', `grapevine${name}.adf`)));
    cache.set(name, b);
  }
  return b;
}

import { createHash } from 'node:crypto';
import { loadIssue, GRAPEVINE_20, GRAPEVINE_21, type Issue } from '../src/core/index.js';

let i20: Issue | undefined;
let i21: Issue | undefined;

export function issue21(): Issue {
  return (i21 ??= loadIssue([adf('21-1'), adf('21-2')], GRAPEVINE_21));
}

export function issue20(): Issue {
  return (i20 ??= loadIssue([adf('20-1'), adf('20-2')], GRAPEVINE_20, { fontSourceDisks: [adf('21-1')] }));
}

export function sha256(...parts: Uint8Array[]): string {
  const h = createHash('sha256');
  for (const p of parts) h.update(p);
  return h.digest('hex');
}

export function hex16(values: number[]): string {
  return values.map((v) => v.toString(16).toUpperCase().padStart(3, '0')).join(' ');
}
