/**
 * Issue profiles (SPEC 3.3, 10.2, 10.4, 11.2, 11.4).
 *
 * Every layout fact the data doesn't encode lives here, so that a new issue
 * needs a new profile rather than code changes (SPEC R19).
 */
import type { FontTableLayout } from './fonts.js';

/** A file on one of the issue's disks. `disk` is 0-based (0 = disk 1). */
export interface FileRef {
  disk: number;
  /** Path without the 0xAD decoration; matched case-insensitively after stripping it (SPEC 3). */
  name: string;
}

export type ScreenRole = 'presents' | 'title' | 'notice';

export type StuffBlobRole =
  | { index: number; kind: 'module' }
  | { index: number; kind: 'screen'; role: ScreenRole; width: number; height: number; depth: number; description: string };

export type FontSource =
  /** Fonts are read from this issue's own executable. */
  | { kind: 'executable'; file: FileRef; layout: FontTableLayout }
  /**
   * Fonts are taken from another issue's profile, because this issue's
   * executable can't yet be read. Using them is a logged deviation.
   */
  | { kind: 'borrowed'; fromProfile: string; reason: string };

export interface IssueProfile {
  id: string;
  issue: number;
  /** Release date, ISO 8601. */
  released: string;
  /** Volume name of each disk, in disk order. */
  volumes: string[];
  executable: FileRef & { crunched: boolean };
  /** The article index file; absent in issue 19, whose titles come from each articles file's own table. */
  headers?: FileRef;
  /** Absent in issues 8–13, which have no clip art. */
  clipStore?: FileRef;
  stuff: FileRef;
  /** Articles file per section; section s (1-based) uses headers section s − 1. */
  sections: { section: number; file: FileRef }[];
  /** Files known to be leftovers that readers must ignore (SPEC 3.3). */
  ignoredFiles: FileRef[];
  /** Roles of the GrapevineStuff blobs, by index. */
  stuffBlobs: StuffBlobRole[];
  /** Order in which the intro screens are shown (SPEC R14). */
  screenOrder: ScreenRole[];
  fonts: FontSource;
}

/**
 * GV21's glyph table (SPEC 11.2), in hunk 2 (data at file offset 143,364).
 * SPEC's 143,645 + 16g + 2y addresses the pattern (low) byte itself, so the
 * row words of glyph g start at file offset 143,644 + 16g = hunk offset 280 + 16g.
 */
export const GV21_FONT_LAYOUT: FontTableLayout = {
  hunk: 2,
  glyph0Offset: 143_644 - 143_364,
  glyphStride: 16,
  rowStride: 2,
  rowByte: 'low',
  starts: [32, 127, 222, 317, 412, 507, 602, 697, 793, 889, 985, 1081],
  end: 1177,
};

export const GRAPEVINE_21: IssueProfile = {
  id: 'grapevine-21',
  issue: 21,
  released: '1995-04-22',
  volumes: ['GV21a', 'GV21b'],
  executable: { disk: 0, name: 'GV21', crunched: false },
  headers: { disk: 0, name: 'GrapevineHeaders' },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 640, height: 256, depth: 4, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 640, height: 256, depth: 4, description: '"Grapevine 21" title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: { kind: 'executable', file: { disk: 0, name: 'GV21' }, layout: GV21_FONT_LAYOUT },
};

export const GRAPEVINE_20: IssueProfile = {
  id: 'grapevine-20',
  issue: 20,
  released: '1994-10-10',
  volumes: ['GV20a', 'GV20b'],
  executable: { disk: 0, name: 'GV20', crunched: true },
  headers: { disk: 0, name: 'GrapevineHeaders' },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
  ],
  ignoredFiles: [{ disk: 0, name: 'IndexData' }],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: '"Grapevine Issue 20" title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "GV20 is crunched and the core library does not unpack executables. The viewer app reads GV20's own fonts via src/exe/viewer.ts (SPEC 11.4); core consumers of Issue.fonts get issue 21's identical glyph data",
  },
};

export const GRAPEVINE_14: IssueProfile = {
  id: 'grapevine-14',
  issue: 14,
  released: '1993-02-25',
  volumes: ['GV14a', 'GV14b', 'GV14c'],
  executable: { disk: 0, name: 'gv14', crunched: true },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: '"Grapevine 14" title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 25-02-93)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "gv14 is crunched and the core library does not unpack executables. The viewer app reads gv14's own fonts via src/exe/viewer.ts; its glyph tables sit 0x28 or more before GV21's",
  },
};

export const GRAPEVINE_15: IssueProfile = {
  id: 'grapevine-15',
  issue: 15,
  released: '1993-05-09',
  volumes: ['GV15a', 'GV15b', 'GV15c'],
  executable: { disk: 0, name: 'GV15', crunched: true },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: '"Grapevine 15" title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 09-05-93)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "GV15 is crunched and the core library does not unpack executables. The viewer app reads GV15's own fonts via src/exe/viewer.ts; its text fonts are at GV21's offsets",
  },
};

export const GRAPEVINE_16: IssueProfile = {
  id: 'grapevine-16',
  issue: 16,
  released: '1993-07-27',
  volumes: ['GV16a', 'GV16b', 'GV16c'],
  executable: { disk: 0, name: 'Gv16', crunched: true },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: '"Grapevine 16" title (stored uncompressed)' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 27-07-93)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "Gv16 is crunched and the core library does not unpack executables. The viewer app reads Gv16's own fonts via src/exe/viewer.ts; its text fonts are at GV21's offsets",
  },
};

export const GRAPEVINE_17: IssueProfile = {
  id: 'grapevine-17',
  issue: 17,
  released: '1993-10-09',
  volumes: ['GV17a', 'GV17b', 'GV17c'],
  executable: { disk: 0, name: 'Gv17', crunched: true },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  // Not article indexes: an Amiga executable and random bytes under index-like names.
  ignoredFiles: [
    { disk: 1, name: '--GrapevineHeaders#2--' },
    { disk: 2, name: '--GrapevineHeaders#3--' },
  ],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Present"' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: '"Grapevine 17" tiger title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 09-10-93)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "Gv17 is crunched and the core library does not unpack executables. The viewer app reads Gv17's own fonts via src/exe/viewer.ts; its glyph tables are at the same offsets as GV21's",
  },
};

export const GRAPEVINE_18: IssueProfile = {
  id: 'grapevine-18',
  issue: 18,
  released: '1993-12-12',
  volumes: ['GV18a', 'Gv18b', 'Gv18c'],
  executable: { disk: 0, name: 'Gv18', crunched: true },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  // Not article indexes: filler data (a library's function list, random bytes) under index-like names.
  ignoredFiles: [
    { disk: 0, name: 'GrapevineHeaders#1' },
    { disk: 1, name: 'GrapevineHeaders#2' },
    { disk: 2, name: 'GrapevineHeaders#3' },
  ],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: 'Christmas title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 12-12-93)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "Gv18 is crunched and the core library does not unpack executables. The viewer app reads Gv18's own fonts via src/exe/viewer.ts; its glyph tables are at the same offsets as GV21's",
  },
};

export const GRAPEVINE_19: IssueProfile = {
  id: 'grapevine-19',
  issue: 19,
  released: '1994-04-12',
  volumes: ['GV19a', 'GV19b', 'GV19c'],
  executable: { disk: 0, name: 'Gv19', crunched: true },
  clipStore: { disk: 0, name: 'ClipStore' },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 640, height: 256, depth: 4, description: '"LSD Presents"' },
    { index: 2, kind: 'screen', role: 'title', width: 640, height: 256, depth: 4, description: '"Grapevine 19" title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 12-04-94)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: "Gv19 is crunched and the core library does not unpack executables. The viewer app reads Gv19's own fonts via src/exe/viewer.ts; its glyph tables are at the same offsets as GV21's",
  },
};

/**
 * Issue 13 (SPEC 3.10): the older generation. Articles are TXT!/GFX! records,
 * there is no ClipStore and no GrapevineHeaders; the viewer reads its index
 * from its own data.
 */
export const GRAPEVINE_13: IssueProfile = {
  id: 'grapevine-13',
  issue: 13,
  released: '1992-12-05',
  volumes: ['GV13a', 'GV13b', 'GV13c'],
  executable: { disk: 0, name: 'gv13', crunched: true },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    { index: 1, kind: 'screen', role: 'presents', width: 320, height: 256, depth: 5, description: '"LSD Presents" (Christmas)' },
    { index: 2, kind: 'screen', role: 'title', width: 320, height: 256, depth: 5, description: '"Grapevine 13" title' },
    { index: 3, kind: 'screen', role: 'notice', width: 320, height: 256, depth: 5, description: 'PD notice (release date 05-12-92)' },
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['presents', 'title', 'notice'],
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: 'gv13 is crunched; the viewer app reads its own fonts via src/exe/viewer.ts',
  },
};

export const PROFILES: Readonly<Record<string, IssueProfile>> = {
  [GRAPEVINE_13.id]: GRAPEVINE_13,
  [GRAPEVINE_14.id]: GRAPEVINE_14,
  [GRAPEVINE_15.id]: GRAPEVINE_15,
  [GRAPEVINE_16.id]: GRAPEVINE_16,
  [GRAPEVINE_17.id]: GRAPEVINE_17,
  [GRAPEVINE_18.id]: GRAPEVINE_18,
  [GRAPEVINE_19.id]: GRAPEVINE_19,
  [GRAPEVINE_20.id]: GRAPEVINE_20,
  [GRAPEVINE_21.id]: GRAPEVINE_21,
};

export function getProfile(id: string): IssueProfile {
  const p = PROFILES[id];
  if (!p) throw new Error(`no issue profile "${id}" (known: ${Object.keys(PROFILES).join(', ')})`);
  return p;
}
