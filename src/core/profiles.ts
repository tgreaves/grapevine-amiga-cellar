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
 * Issue 13 (SPEC 17.1): the older generation. Articles are TXT!/GFX! records,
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
  screenOrder: ['notice', 'presents', 'title'], // gv13 0x04D4–0x0538
  fonts: {
    kind: 'borrowed',
    fromProfile: 'grapevine-21',
    reason: 'gv13 is crunched; the viewer app reads its own fonts via src/exe/viewer.ts',
  },
};

/**
 * Issues 8–12 (SPEC 17.1): the same generation as 13. Issues 9 and 10 boot
 * each disk on its own (own viewer, Stuff file and articles: "to load disk two,
 * reset your machine and insert the disk"), so each disk has its own profile.
 */
const LORES = (index: number, role: ScreenRole, description: string): StuffBlobRole => ({ index, kind: 'screen', role, width: 320, height: 256, depth: 5, description });
const OLD_FONTS: FontSource = { kind: 'borrowed', fromProfile: 'grapevine-21', reason: 'the viewer is crunched; the viewer app reads its own fonts via src/exe/viewer.ts' };
const ONE_TUNE = (what: string): StuffBlobRole[] => [
  { index: 0, kind: 'module' },
  LORES(1, 'presents', `${what} opening picture`),
  LORES(2, 'title', `${what} title`),
  LORES(3, 'notice', `${what} PD notice`),
];

function oneDisk(id: string, issue: number, released: string, volume: string, exe: string, articles: string, stuff: string): IssueProfile {
  return {
    id, issue, released,
    volumes: [volume],
    executable: { disk: 0, name: exe, crunched: true },
    stuff: { disk: 0, name: stuff },
    sections: [{ section: 1, file: { disk: 0, name: articles } }],
    ignoredFiles: [],
    stuffBlobs: ONE_TUNE(`issue ${issue}`),
    screenOrder: ['notice', 'presents', 'title'], // gv8–gv12: blob 3, 1, 2
    fonts: OLD_FONTS,
  };
}

/** Issue 8 (early 1992; the notice carries no date): one disk. */
export const GRAPEVINE_8 = oneDisk('grapevine-8', 8, '1992', 'bet you cant comp this one!', 'gv.exe', 'GrapevineArticles', 'GrapevineStuff');
/** Issue 9 (04-04-92, released at the Anarchy party): two separately booted disks. */
export const GRAPEVINE_9A = oneDisk('grapevine-9a', 9, '1992-04-04', 'Grapevine 9', 'gv91', 'GrapevineArticles1', 'GrapevineStuff#1');
export const GRAPEVINE_9B = oneDisk('grapevine-9b', 9, '1992-04-04', 'Grapevine 9', 'gv92', 'GrapevineArticles2', 'GrapevineStuff#2');
/** Issue 10 (30-06-92): three separately booted disks. */
export const GRAPEVINE_10A = oneDisk('grapevine-10a', 10, '1992-06-30', 'GrapeVine10a', 'gv10a', 'GrapevineArticles#1', 'GrapevineStuff#1');
export const GRAPEVINE_10B = oneDisk('grapevine-10b', 10, '1992-06-30', 'GrapeVine10b', 'gv10b', 'GrapevineArticles#2', 'GrapevineStuff#2');
export const GRAPEVINE_10C = oneDisk('grapevine-10c', 10, '1992-06-30', 'Grapevine10_3', 'gv10c', 'GrapevineArticles#3', 'GrapevineStuff#3');

/** Issue 11 (08-08-92): two disks, one viewer; a hires title screen. */
export const GRAPEVINE_11: IssueProfile = {
  id: 'grapevine-11',
  issue: 11,
  released: '1992-08-08',
  volumes: ['Gv11a', 'Gv11b'],
  executable: { disk: 0, name: 'gv11', crunched: true },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    LORES(1, 'presents', '"An LSD Presentation"'),
    { index: 2, kind: 'screen', role: 'title', width: 640, height: 256, depth: 4, description: '"Grapevine 11" title' },
    LORES(3, 'notice', 'PD notice (released 8/8/92)'),
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['notice', 'presents', 'title'], // gv8–gv12: blob 3, 1, 2
  fonts: OLD_FONTS,
};

/** Issue 12 (05-10-92): three disks, one viewer. Its GrapevineHeaders is not read (OQ). */
export const GRAPEVINE_12: IssueProfile = {
  id: 'grapevine-12',
  issue: 12,
  released: '1992-10-05',
  volumes: ['Gv12a', 'Gv12b', 'Gv12c'],
  executable: { disk: 0, name: 'gv12', crunched: true },
  stuff: { disk: 0, name: 'GrapevineStuff' },
  sections: [
    { section: 1, file: { disk: 0, name: 'GrapevineArticles#1' } },
    { section: 2, file: { disk: 1, name: 'GrapevineArticles#2' } },
    { section: 3, file: { disk: 2, name: 'GrapevineArticles#3' } },
  ],
  ignoredFiles: [],
  stuffBlobs: [
    { index: 0, kind: 'module' },
    LORES(1, 'presents', 'opening picture'),
    LORES(2, 'title', 'title picture'),
    LORES(3, 'notice', 'notice (released 05/10/92)'),
    { index: 4, kind: 'module' },
    { index: 5, kind: 'module' },
  ],
  screenOrder: ['notice', 'presents', 'title'], // gv8–gv12: blob 3, 1, 2
  fonts: OLD_FONTS,
};

export const PROFILES: Readonly<Record<string, IssueProfile>> = {
  [GRAPEVINE_8.id]: GRAPEVINE_8,
  [GRAPEVINE_9A.id]: GRAPEVINE_9A,
  [GRAPEVINE_9B.id]: GRAPEVINE_9B,
  [GRAPEVINE_10A.id]: GRAPEVINE_10A,
  [GRAPEVINE_10B.id]: GRAPEVINE_10B,
  [GRAPEVINE_10C.id]: GRAPEVINE_10C,
  [GRAPEVINE_11.id]: GRAPEVINE_11,
  [GRAPEVINE_12.id]: GRAPEVINE_12,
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
