/**
 * The issue table: which engine and data each issue (or separately booted
 * disk) uses. Pure data, shared by the site (main.ts) and the build's search
 * corpus (src/search/corpus.ts).
 */
import { GRAPEVINE_8, GRAPEVINE_9A, GRAPEVINE_9B, GRAPEVINE_10A, GRAPEVINE_10B, GRAPEVINE_10C, GRAPEVINE_11, GRAPEVINE_12, GRAPEVINE_13, GRAPEVINE_14, GRAPEVINE_15, GRAPEVINE_16, GRAPEVINE_17, GRAPEVINE_18, GRAPEVINE_19, GRAPEVINE_20, GRAPEVINE_21, type IssueProfile } from '../core/index.js';
import { GLYPHS_GV14, GLYPHS_GV15, GLYPHS_GV16, type GlyphLayout } from '../render/page.js';
import { PAD_GV14, PAD_GV15, PAD_GV19, PAD_GV21, type PadLayout } from '../render/screen.js';
import { PLASMA_GV1, PLASMA_GV2, type PlasmaConfig } from './plasma.js';
import { MOIRE_GV3, MOIRE_GV4, type MoireConfig } from './moire.js';
import { EARLY_GV5, EARLY_GV6, EARLY_GV7, type EarlyConfig } from './earlyviewer.js';
import { OLD_GV8, OLD_GV9A, OLD_GV9B, OLD_GV10A, OLD_GV10B, OLD_GV10C, OLD_GV11, OLD_GV12, OLD_GV13, type OldIssueConfig } from './oldviewer.js';

export interface IssueEntry { profile?: IssueProfile; files: string[]; pad?: PadLayout; glyphs?: GlyphLayout; old?: OldIssueConfig; early?: EarlyConfig; demo?: MoireConfig; plasma?: PlasmaConfig; group?: string; disk?: number }

/** `old`: issues 8–13 run on the older viewer (src/app/oldviewer.ts, SPEC 17.4); `pad`/`glyphs` are for the GART viewer. */
/**
 * `group`/`disk`: issues 9 and 10 boot each disk on its own (own viewer and
 * index), so each disk is an entry; the issue button opens disk 1 and a disk
 * selector switches between them (DEVIATIONS D-12).
 */
/** `early`: issues 5–7 run on the earliest viewer (src/app/earlyviewer.ts, SPEC 18) and have no IssueProfile. */
/** `demo`: issues 3–4 are self-booting demo programs (src/app/moire.ts, SPEC 19). */
export const ISSUES: Record<string, IssueEntry> = {
  '1': { files: ['adf/grapevine1-1.adf'], plasma: PLASMA_GV1 },
  '2': { files: ['adf/grapevine2-1.adf'], plasma: PLASMA_GV2 },
  '3': { files: ['adf/grapevine3-1.adf'], demo: MOIRE_GV3 },
  '4': { files: ['adf/grapevine4-1.adf'], demo: MOIRE_GV4 },
  '5': { files: ['adf/grapevine5-1.adf'], early: EARLY_GV5 },
  '6': { files: ['adf/grapevine6-1.adf'], early: EARLY_GV6 },
  '7': { files: ['adf/grapevine7-1.adf'], early: EARLY_GV7 },
  '8': { profile: GRAPEVINE_8, files: ['adf/grapevine8-1.adf'], old: OLD_GV8 },
  '9a': { profile: GRAPEVINE_9A, files: ['adf/grapevine9-1.adf'], old: OLD_GV9A, group: '9', disk: 1 },
  '9b': { profile: GRAPEVINE_9B, files: ['adf/grapevine9-2.adf'], old: OLD_GV9B, group: '9', disk: 2 },
  '10a': { profile: GRAPEVINE_10A, files: ['adf/grapevine10-1.adf'], old: OLD_GV10A, group: '10', disk: 1 },
  '10b': { profile: GRAPEVINE_10B, files: ['adf/grapevine10-2.adf'], old: OLD_GV10B, group: '10', disk: 2 },
  '10c': { profile: GRAPEVINE_10C, files: ['adf/grapevine10-3.adf'], old: OLD_GV10C, group: '10', disk: 3 },
  '11': { profile: GRAPEVINE_11, files: ['adf/grapevine11-1.adf', 'adf/grapevine11-2.adf'], old: OLD_GV11 },
  '12': { profile: GRAPEVINE_12, files: ['adf/grapevine12-1.adf', 'adf/grapevine12-2.adf', 'adf/grapevine12-3.adf'], old: OLD_GV12 },
  '13': { profile: GRAPEVINE_13, files: ['adf/grapevine13-1.adf', 'adf/grapevine13-2.adf', 'adf/grapevine13-3.adf'], old: OLD_GV13 },
  '14': { profile: GRAPEVINE_14, files: ['adf/grapevine14-1.adf', 'adf/grapevine14-2.adf', 'adf/grapevine14-3.adf'], pad: PAD_GV14, glyphs: GLYPHS_GV14 },
  '15': { profile: GRAPEVINE_15, files: ['adf/grapevine15-1.adf', 'adf/grapevine15-2.adf', 'adf/grapevine15-3.adf'], pad: PAD_GV15, glyphs: GLYPHS_GV15 },
  '16': { profile: GRAPEVINE_16, files: ['adf/grapevine16-1.adf', 'adf/grapevine16-2.adf', 'adf/grapevine16-3.adf'], pad: PAD_GV19, glyphs: GLYPHS_GV16 },
  '17': { profile: GRAPEVINE_17, files: ['adf/grapevine17-1.adf', 'adf/grapevine17-2.adf', 'adf/grapevine17-3.adf'], pad: PAD_GV19 },
  '18': { profile: GRAPEVINE_18, files: ['adf/grapevine18-1.adf', 'adf/grapevine18-2.adf', 'adf/grapevine18-3.adf'], pad: PAD_GV19 },
  '19': { profile: GRAPEVINE_19, files: ['adf/grapevine19-1.adf', 'adf/grapevine19-2.adf', 'adf/grapevine19-3.adf'], pad: PAD_GV19 },
  '20': { profile: GRAPEVINE_20, files: ['adf/grapevine20-1.adf', 'adf/grapevine20-2.adf'], pad: PAD_GV21 },
  '21': { profile: GRAPEVINE_21, files: ['adf/grapevine21-1.adf', 'adf/grapevine21-2.adf'], pad: PAD_GV21 },
};
