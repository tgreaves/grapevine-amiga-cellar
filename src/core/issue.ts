/**
 * Assemble an issue from its disk images and profile.
 *
 * Structure (index, tables, blob tables, ClipStore directory) is parsed and
 * validated eagerly; article bodies, clips, screens, modules and fonts are
 * decoded on first use and cached. Any violation throws a specific error
 * (SPEC R2): nothing is silently dropped or truncated.
 */
import { readAdf, findFile, type AdfImage } from './adf.js';
import { parseHeaders, parseArticlesFile, type ArticleTable, type ArticlesFile } from './articles.js';
import { parseClipStore, decodeClipEntry, type ClipStore, type ClipImage } from './clips.js';
import { GrapevineIssueError, GrapevineFormatError } from './errors.js';
import { extractFontsFromExecutable, type Font } from './fonts.js';
import { parseGart, type GartArticle } from './gart.js';
import { isOldRecord, parseOldRecord } from './txt.js';
import { PROFILES, type FileRef, type IssueProfile, type ScreenRole } from './profiles.js';
import { parseStuff, unpackStuffBlob, decodeScreen, describeModule, rawScreenSize, type RawScreen, type ProtrackerModule, type StuffBlob } from './stuff.js';
import { isLoadFile } from './hunks.js';

export interface LoadIssueOptions {
  /**
   * Disk images of the issue a borrowed font source refers to (e.g. issue 21's
   * disk 1 when loading issue 20). Without them, borrowed fonts are unavailable.
   */
  fontSourceDisks?: Uint8Array[];
  /** Profile registry for resolving borrowed sources. Defaults to PROFILES. */
  profiles?: Readonly<Record<string, IssueProfile>>;
}

export interface IssueArticle {
  section: number;
  /** 0-based entry number within the section. */
  index: number;
  title: string;
  /** False when the section's disk wasn't supplied (SPEC R5). */
  available: boolean;
  /** Found after the file's own table and recovered per SPEC 6 (R17). */
  recovered: boolean;
  /** Container offset/length in the articles file; null when unavailable (headers-copy offsets aren't trusted, SPEC 5.5). */
  offset: number | null;
  length: number | null;
  /** Decode the article (cached). Throws GrapevineIssueError if unavailable. */
  load(): GartArticle;
}

export interface IssueSection {
  section: number;
  /** 0-based disk index holding the articles file. */
  disk: number;
  volume: string;
  available: boolean;
  articles: IssueArticle[];
  /** The GrapevineHeaders copy of this section's table. */
  /** The GrapevineHeaders copy of this section's table; null for issues without that file (issue 19). */
  headersCopy: ArticleTable | null;
  /** The articles file's own table and recovery result, when available. */
  file: ArticlesFile | null;
}

export interface IssueScreen {
  index: number;
  role: ScreenRole;
  description: string;
  width: number;
  height: number;
  depth: number;
  /** Unpack and decode (cached). */
  decode(): RawScreen;
}

export interface IssueModule {
  index: number;
  packedLength: number;
  unpackedLength: number;
  /** Unpack (cached). */
  load(): ProtrackerModule;
}

export interface IssueFonts {
  source: 'executable' | 'borrowed';
  /** Profile the fonts come from. */
  fromProfile: string;
  /** Deviation note when the fonts are borrowed from another issue, else null. */
  deviation: string | null;
  available: boolean;
  unavailableReason: string | null;
  /** Fonts 0–11 (cached). Throws GrapevineIssueError if unavailable. */
  get(): Font[];
}

export interface Issue {
  profile: IssueProfile;
  /** Parsed disk images by disk index; null where not supplied. */
  disks: (AdfImage | null)[];
  sections: IssueSection[];
  clipStore: ClipStore;
  /** Decode a clip by name, case-insensitive (cached). Undefined if the ClipStore has no such clip. */
  clip(name: string): ClipImage | undefined;
  stuff: StuffBlob[];
  /** Intro screens in the profile's display order (SPEC R14). */
  screens: IssueScreen[];
  modules: IssueModule[];
  fonts: IssueFonts;
  executable: { name: string; bytes: Uint8Array; crunched: boolean };
  /** Notes on stale index copies, recovery, ignored files, deviations. */
  notes: string[];
  article(section: number, index: number): IssueArticle;
}

function cached<T>(fn: () => T): () => T {
  let done = false;
  let value: T;
  return () => {
    if (!done) {
      value = fn();
      done = true;
    }
    return value;
  };
}

function describeRef(profile: IssueProfile, ref: FileRef): string {
  return `${profile.volumes[ref.disk] ?? `disk ${ref.disk + 1}`}:${ref.name}`;
}

/** Match disk images to the profile's volumes by volume name. */
function identifyDisks(images: Uint8Array[], profile: IssueProfile): (AdfImage | null)[] {
  const disks: (AdfImage | null)[] = profile.volumes.map(() => null);
  images.forEach((img, i) => {
    let adf: AdfImage;
    try {
      adf = readAdf(img);
    } catch (e) {
      throw new GrapevineIssueError(`disk image ${i + 1}: ${(e as Error).message}`);
    }
    const slot = profile.volumes.findIndex((v) => v.toLowerCase() === adf.volumeName.toLowerCase());
    if (slot < 0) {
      throw new GrapevineIssueError(
        `disk image ${i + 1} is volume "${adf.volumeName}", which is not part of issue ${profile.issue} (expected ${profile.volumes.join(' or ')})`,
      );
    }
    if (disks[slot]) throw new GrapevineIssueError(`disk ${profile.volumes[slot]} was supplied twice`);
    disks[slot] = adf;
  });
  return disks;
}

function requireFile(disks: (AdfImage | null)[], profile: IssueProfile, ref: FileRef): Uint8Array {
  const disk = disks[ref.disk];
  if (!disk) throw new GrapevineIssueError(`${describeRef(profile, ref)} is needed, but disk ${ref.disk + 1} (${profile.volumes[ref.disk]}) was not supplied`);
  const f = findFile(disk, ref.name);
  if (!f) throw new GrapevineIssueError(`${describeRef(profile, ref)} not found on the disk`);
  return f;
}

function wrap<T>(where: string, fn: () => T): T {
  try {
    return fn();
  } catch (e) {
    if (e instanceof GrapevineFormatError || e instanceof GrapevineIssueError) throw e;
    throw new GrapevineIssueError(`${where}: ${(e as Error).message}`);
  }
}

/**
 * Load an issue from its disk images (any order; disk 2 may be absent, SPEC R5).
 */
export function loadIssue(diskImages: Uint8Array[], profile: IssueProfile, options: LoadIssueOptions = {}): Issue {
  const registry = options.profiles ?? PROFILES;
  const disks = identifyDisks(diskImages, profile);
  const notes: string[] = [];

  // Index.
  const headersRef = profile.headers;
  const headers = headersRef ? parseHeaders(requireFile(disks, profile, headersRef), describeRef(profile, headersRef)) : null;
  if (headers && headersRef && headers.sections.length !== profile.sections.length) {
    throw new GrapevineIssueError(`${describeRef(profile, headersRef)} has ${headers.sections.length} sections; the profile expects ${profile.sections.length}`);
  }

  const sections: IssueSection[] = profile.sections.map(({ section, file: ref }) => {
    const headersCopy = headers ? headers.sections[section - 1] ?? null : null;
    if (headers && !headersCopy) throw new GrapevineIssueError(`headers have no section ${section}`);
    const volume = profile.volumes[ref.disk] ?? `disk ${ref.disk + 1}`;
    const disk = disks[ref.disk];
    if (!disk) {
      // SPEC R5: show the index from the headers copy, marked unavailable.
      const articles: IssueArticle[] = (headersCopy?.entries ?? []).map((e) => ({
        section,
        index: e.index,
        title: e.title,
        available: false,
        recovered: false,
        offset: null,
        length: null,
        load: () => {
          throw new GrapevineIssueError(`section ${section} article ${e.index} "${e.title}" is on disk ${ref.disk + 1} (${volume}), which was not supplied`);
        },
      }));
      return { section, disk: ref.disk, volume, available: false, articles, headersCopy, file: null };
    }
    const bytes = requireFile(disks, profile, ref);
    const where = describeRef(profile, ref);
    const file = parseArticlesFile(bytes, headersCopy, where);
    for (const n of file.notes) notes.push(`section ${section}: ${n}`);
    const articles: IssueArticle[] = file.articles.map((loc) => {
      const w = `${where} entry ${loc.index} "${loc.title}"`;
      return {
        section,
        index: loc.index,
        title: loc.title,
        available: true,
        recovered: loc.source === 'recovered',
        offset: loc.offset,
        length: loc.length,
        load: cached(() => {
          const rec = bytes.subarray(loc.offset, loc.offset + loc.length);
          return isOldRecord(rec) ? parseOldRecord(rec, w) : parseGart(rec, w);
        }),
      };
    });
    return { section, disk: ref.disk, volume, available: true, articles, headersCopy, file };
  });

  for (const ref of profile.ignoredFiles) {
    const d = disks[ref.disk];
    if (d && findFile(d, ref.name)) notes.push(`ignored ${describeRef(profile, ref)} (SPEC 3.3)`);
  }

  // ClipStore.
  // Issues 8–13 have no ClipStore (SPEC 3.10).
  const clipStore = profile.clipStore
    ? parseClipStore(requireFile(disks, profile, profile.clipStore), describeRef(profile, profile.clipStore))
    : { unpackedLength: 0, clips: [], find: () => undefined };
  const clipCache = new Map<string, ClipImage>();
  const clip = (name: string): ClipImage | undefined => {
    const entry = clipStore.find(name);
    if (!entry) return undefined;
    let img = clipCache.get(entry.name);
    if (!img) {
      img = decodeClipEntry(entry);
      clipCache.set(entry.name, img);
    }
    return img;
  };

  // GrapevineStuff.
  const stuffWhere = describeRef(profile, profile.stuff);
  const stuff = parseStuff(requireFile(disks, profile, profile.stuff), stuffWhere);
  if (stuff.length !== profile.stuffBlobs.length) {
    throw new GrapevineIssueError(`${stuffWhere} has ${stuff.length} blobs; the profile describes ${profile.stuffBlobs.length}`);
  }
  const screens: IssueScreen[] = [];
  const modules: IssueModule[] = [];
  for (const role of profile.stuffBlobs) {
    const blob = stuff[role.index];
    if (!blob) throw new GrapevineIssueError(`${stuffWhere}: profile refers to missing blob ${role.index}`);
    const w = `${stuffWhere} blob ${role.index}`;
    const unpack = cached(() => unpackStuffBlob(blob, w));
    if (role.kind === 'screen') {
      const want = rawScreenSize(role);
      if (blob.unpackedLength !== want) {
        throw new GrapevineIssueError(`${w}: unpacks to ${blob.unpackedLength} bytes, but a ${role.width} × ${role.height} × ${role.depth} screen needs ${want}`);
      }
      screens.push({
        index: role.index,
        role: role.role,
        description: role.description,
        width: role.width,
        height: role.height,
        depth: role.depth,
        decode: cached(() => decodeScreen(unpack(), role, w)),
      });
    } else {
      modules.push({ index: role.index, packedLength: blob.length, unpackedLength: blob.unpackedLength, load: cached(() => describeModule(unpack(), w)) });
    }
  }
  screens.sort((a, b) => profile.screenOrder.indexOf(a.role) - profile.screenOrder.indexOf(b.role));

  // Executable.
  const exeBytes = requireFile(disks, profile, profile.executable);
  if (!isLoadFile(exeBytes)) throw new GrapevineIssueError(`${describeRef(profile, profile.executable)} is not an AmigaDOS load file`);
  const executable = { name: profile.executable.name, bytes: exeBytes, crunched: profile.executable.crunched };

  // Fonts.
  const fonts = resolveFonts(profile, disks, options, registry, notes);

  const article = (section: number, index: number): IssueArticle => {
    const s = sections.find((x) => x.section === section);
    if (!s) throw new GrapevineIssueError(`issue ${profile.issue} has no section ${section}`);
    const a = s.articles[index];
    if (!a) throw new GrapevineIssueError(`section ${section} has no article ${index} (it has ${s.articles.length})`);
    return a;
  };

  return { profile, disks, sections, clipStore, clip, stuff, screens, modules, fonts, executable, notes, article };
}

function resolveFonts(
  profile: IssueProfile,
  disks: (AdfImage | null)[],
  options: LoadIssueOptions,
  registry: Readonly<Record<string, IssueProfile>>,
  notes: string[],
): IssueFonts {
  const src = profile.fonts;
  if (src.kind === 'executable') {
    if (profile.executable.crunched && src.file.name.toLowerCase() === profile.executable.name.toLowerCase()) {
      throw new GrapevineIssueError(`profile ${profile.id}: fonts can't come from the crunched executable ${src.file.name}`);
    }
    const bytes = requireFile(disks, profile, src.file);
    const where = describeRef(profile, src.file);
    return {
      source: 'executable',
      fromProfile: profile.id,
      deviation: null,
      available: true,
      unavailableReason: null,
      get: cached(() => extractFontsFromExecutable(bytes, src.layout, where)),
    };
  }
  const other = registry[src.fromProfile];
  if (!other) throw new GrapevineIssueError(`profile ${profile.id}: font source profile "${src.fromProfile}" is not known`);
  const otherSrc = other.fonts;
  if (otherSrc.kind !== 'executable') {
    throw new GrapevineIssueError(`profile ${profile.id}: font source ${other.id} itself borrows its fonts; chains are not supported`);
  }
  const deviation = `fonts borrowed from ${other.id}: ${src.reason}`;
  notes.push(deviation);
  const unavailable = (reason: string): IssueFonts => ({
    source: 'borrowed',
    fromProfile: other.id,
    deviation,
    available: false,
    unavailableReason: reason,
    get: () => {
      throw new GrapevineIssueError(`issue ${profile.issue} fonts unavailable: ${reason}`);
    },
  });
  if (!options.fontSourceDisks || options.fontSourceDisks.length === 0) {
    return unavailable(`they come from ${describeRef(other, otherSrc.file)}; pass that issue's disk images as fontSourceDisks`);
  }
  const otherDisks = wrap('font source disks', () => identifyDisks(options.fontSourceDisks!, other));
  if (!otherDisks[otherSrc.file.disk]) {
    return unavailable(`fontSourceDisks do not include ${other.volumes[otherSrc.file.disk]}`);
  }
  const bytes = requireFile(otherDisks, other, otherSrc.file);
  const where = describeRef(other, otherSrc.file);
  return {
    source: 'borrowed',
    fromProfile: other.id,
    deviation,
    available: true,
    unavailableReason: null,
    get: cached(() => extractFontsFromExecutable(bytes, otherSrc.layout, where)),
  };
}
