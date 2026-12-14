/**
 * Amiga Disk File (ADF) reader: OFS and FFS (SPEC 3).
 *
 * Reads the whole directory tree into a map of path → file bytes. Paths use
 * "/" separators with no leading slash, and keep the on-disk names exactly
 * (decoded as ISO-8859-1, so 0xAD becomes U+00AD). Use `stripSoftHyphens` or
 * `findFile` to match the decorated Grapevine data-file names (SPEC 3).
 */
import { u32, i32, latin1 } from './bytes.js';
import { GrapevineFormatError } from './errors.js';

const BLOCK = 512;
const LONGS = BLOCK / 4;

const T_HEADER = 2;
const T_DATA = 8;
const T_LIST = 16;
const ST_ROOT = 1;
const ST_USERDIR = 2;
const ST_FILE = -3;
const ST_SOFTLINK = 3;
const ST_LINKDIR = 4;
const ST_LINKFILE = -4;

export type AdfFilesystem = 'OFS' | 'FFS';

export interface AdfImage {
  /** Volume name from the root block, e.g. "GV21a". */
  volumeName: string;
  filesystem: AdfFilesystem;
  /** Raw DOS type flags byte (byte 3 of the boot block). */
  dosFlags: number;
  /** Files by path ("GV21", "s/Startup-Sequence", "­­ClipStore­­"). */
  files: Map<string, Uint8Array>;
  /** Directory paths, in traversal order. */
  directories: string[];
}

/** Remove leading and trailing 0xAD (soft hyphen) characters from a name (SPEC 3). */
export function stripSoftHyphens(name: string): string {
  return name.replace(/^­+/, '').replace(/­+$/, '');
}

/**
 * Find a file by path, comparing each path component case-insensitively (as
 * AmigaDOS does) after stripping 0xAD decoration from both sides.
 */
export function findFile(image: AdfImage, path: string): Uint8Array | undefined {
  const want = normalisePath(path);
  for (const [p, bytes] of image.files) if (normalisePath(p) === want) return bytes;
  return undefined;
}

function normalisePath(path: string): string {
  return path
    .split('/')
    .filter((c) => c.length > 0)
    .map((c) => stripSoftHyphens(c).toLowerCase())
    .join('/');
}

function checksumOk(block: Uint8Array): boolean {
  let sum = 0;
  for (let i = 0; i < LONGS; i++) sum = (sum + u32(block, i * 4)) >>> 0;
  return sum === 0;
}

/** Parse an ADF image. Throws GrapevineFormatError on any structural violation. */
export function readAdf(image: Uint8Array): AdfImage {
  const where = 'ADF';
  if (image.length === 0 || image.length % BLOCK !== 0) {
    throw new GrapevineFormatError(where, `image size ${image.length} is not a whole number of 512-byte blocks`);
  }
  const blockCount = image.length / BLOCK;
  if (image[0] !== 0x44 || image[1] !== 0x4f || image[2] !== 0x53) {
    throw new GrapevineFormatError(where, 'boot block does not start with DOS type "DOS"', 0);
  }
  const dosFlags = image[3]!;
  if (dosFlags > 7) throw new GrapevineFormatError(where, `unsupported DOS type flags ${dosFlags}`, 3);
  const ffs = (dosFlags & 1) === 1;

  const block = (n: number, what: string): Uint8Array => {
    if (n < 2 || n >= blockCount) throw new GrapevineFormatError(where, `${what}: block number ${n} out of range 2..${blockCount - 1}`);
    return image.subarray(n * BLOCK, (n + 1) * BLOCK);
  };
  const L = (b: Uint8Array, i: number) => u32(b, i * 4, where);
  const S = (b: Uint8Array, i: number) => i32(b, i * 4, where);
  const nameOf = (b: Uint8Array, n: number): string => {
    const len = b[432]!;
    if (len > 30) throw new GrapevineFormatError(where, `block ${n}: name length ${len} exceeds 30`);
    return latin1(b.subarray(433, 433 + len));
  };
  const headerBlock = (n: number, what: string, secType?: number): Uint8Array => {
    const b = block(n, what);
    if (L(b, 0) !== T_HEADER) throw new GrapevineFormatError(where, `${what}: block ${n} is not a header block (type ${L(b, 0)})`);
    if (!checksumOk(b)) throw new GrapevineFormatError(where, `${what}: block ${n} has a bad checksum`);
    if (secType !== undefined && S(b, LONGS - 1) !== secType) {
      throw new GrapevineFormatError(where, `${what}: block ${n} has secondary type ${S(b, LONGS - 1)}, expected ${secType}`);
    }
    return b;
  };

  const rootNum = Math.floor((blockCount - 1 + 2) / 2); // 880 on a DD disk
  const root = headerBlock(rootNum, 'root block', ST_ROOT);
  const volumeName = nameOf(root, rootNum);
  const hashSize = L(root, 3);
  if (hashSize !== LONGS - 56) throw new GrapevineFormatError(where, `root block hash table size ${hashSize}, expected ${LONGS - 56}`);

  const files = new Map<string, Uint8Array>();
  const directories: string[] = [];
  const visited = new Set<number>();

  const readFile = (hdrNum: number, hdr: Uint8Array, path: string): Uint8Array => {
    const size = L(hdr, 81);
    if (size > blockCount * BLOCK) throw new GrapevineFormatError(where, `file "${path}": size ${size} larger than the disk`);
    const out = new Uint8Array(size);
    let written = 0;
    const blocks: number[] = [];
    let cur = hdr;
    let curNum = hdrNum;
    const seenExt = new Set<number>();
    for (;;) {
      const cnt = L(cur, 2);
      if (cnt > 72) throw new GrapevineFormatError(where, `file "${path}": block ${curNum} lists ${cnt} data blocks (max 72)`);
      for (let i = 0; i < cnt; i++) blocks.push(L(cur, 6 + 71 - i));
      const ext = L(cur, LONGS - 2);
      if (ext === 0) break;
      if (seenExt.has(ext)) throw new GrapevineFormatError(where, `file "${path}": extension block loop at ${ext}`);
      seenExt.add(ext);
      cur = block(ext, `file "${path}" extension`);
      curNum = ext;
      if (L(cur, 0) !== T_LIST) throw new GrapevineFormatError(where, `file "${path}": extension block ${ext} has type ${L(cur, 0)}, expected ${T_LIST}`);
      if (!checksumOk(cur)) throw new GrapevineFormatError(where, `file "${path}": extension block ${ext} has a bad checksum`);
    }
    let seq = 1;
    for (const dn of blocks) {
      if (written >= size) break;
      const db = block(dn, `file "${path}" data`);
      if (ffs) {
        const n = Math.min(BLOCK, size - written);
        out.set(db.subarray(0, n), written);
        written += n;
      } else {
        if (L(db, 0) !== T_DATA) throw new GrapevineFormatError(where, `file "${path}": OFS data block ${dn} has type ${L(db, 0)}`);
        if (!checksumOk(db)) throw new GrapevineFormatError(where, `file "${path}": OFS data block ${dn} has a bad checksum`);
        if (L(db, 1) !== hdrNum) throw new GrapevineFormatError(where, `file "${path}": OFS data block ${dn} belongs to header ${L(db, 1)}`);
        if (L(db, 2) !== seq) throw new GrapevineFormatError(where, `file "${path}": OFS data block ${dn} has sequence ${L(db, 2)}, expected ${seq}`);
        const n = L(db, 3);
        if (n > BLOCK - 24 || written + n > size) {
          throw new GrapevineFormatError(where, `file "${path}": OFS data block ${dn} declares ${n} bytes, overrunning the file`);
        }
        out.set(db.subarray(24, 24 + n), written);
        written += n;
      }
      seq++;
    }
    if (written !== size) throw new GrapevineFormatError(where, `file "${path}": read ${written} of ${size} bytes`);
    return out;
  };

  const walk = (dir: Uint8Array, prefix: string): void => {
    for (let i = 0; i < 72; i++) {
      let h = L(dir, 6 + i);
      while (h !== 0) {
        if (visited.has(h)) throw new GrapevineFormatError(where, `directory "${prefix || '/'}": block ${h} reached twice`);
        visited.add(h);
        const hb = headerBlock(h, `entry in "${prefix || '/'}"`);
        const name = nameOf(hb, h);
        const path = prefix ? `${prefix}/${name}` : name;
        const sec = S(hb, LONGS - 1);
        if (sec === ST_USERDIR) {
          directories.push(path);
          walk(hb, path);
        } else if (sec === ST_FILE) {
          if (files.has(path)) throw new GrapevineFormatError(where, `duplicate path "${path}"`);
          files.set(path, readFile(h, hb, path));
        } else if (sec === ST_SOFTLINK || sec === ST_LINKDIR || sec === ST_LINKFILE) {
          // Links carry no data of their own; not used on Grapevine disks.
        } else {
          throw new GrapevineFormatError(where, `"${path}": unknown secondary type ${sec} in block ${h}`);
        }
        h = L(hb, LONGS - 4);
      }
    }
  };
  walk(root, '');

  return { volumeName, filesystem: ffs ? 'FFS' : 'OFS', dosFlags, files, directories };
}
