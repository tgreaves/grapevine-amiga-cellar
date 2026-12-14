import { describe, expect, test } from 'vitest';
import { adf, sha256 } from './helpers.js';
import { readAdf, findFile, stripSoftHyphens, GrapevineFormatError } from '../src/core/index.js';

const SHY = '­­';

describe('ADF images (SPEC 3)', () => {
  test('evidence-base images are untouched (SPEC header SHA-256)', () => {
    expect(sha256(adf('20-1'))).toBe('ca4fd3d1ad86bfee9866fb84075793114a94cc8397a800b8d74cc56f4b5fbe85');
    expect(sha256(adf('20-2'))).toBe('2d27f85df28e3f162248bd7642bea572c3e54acd26e8f01f50f658ce03f70032');
    expect(sha256(adf('21-1'))).toBe('8be0177bca2259a7951c41df4b6e5894a7b97e3f81261ac7baf9c02c7a3d5c83');
    expect(sha256(adf('21-2'))).toBe('bcea6d390b5c0f7c16cd956ed7af7c581e3ef9e97cc493d83722a98ccbf72d11');
  });

  test('all four are 901,120-byte OFS disks with the expected volume names', () => {
    const names: string[] = [];
    for (const d of ['20-1', '20-2', '21-1', '21-2'] as const) {
      expect(adf(d).length).toBe(901_120);
      const img = readAdf(adf(d));
      expect(img.filesystem).toBe('OFS');
      expect(img.dosFlags).toBe(0);
      names.push(img.volumeName);
    }
    expect(names).toEqual(['GV20a', 'GV20b', 'GV21a', 'GV21b']);
  });

  test('issue 21 disk 2 has an empty boot block (block 0: DOS type then zeros)', () => {
    const b = adf('21-2');
    expect([...b.subarray(0, 4)]).toEqual([0x44, 0x4f, 0x53, 0]);
    expect(b.subarray(4, 512).every((x) => x === 0)).toBe(true);
    // Block 1 (second half of the 1,024-byte boot area) is not zero: it holds a
    // "DOS\x80", "DOS\x81", ... filler pattern. Reported as a SPEC 3 imprecision.
    expect([...b.subarray(512, 520)]).toEqual([0x44, 0x4f, 0x53, 0x80, 0x44, 0x4f, 0x53, 0x81]);
  });

  test('issue 21 disk 1 inventory (SPEC 3.1)', () => {
    const img = readAdf(adf('21-1'));
    const size = (p: string) => img.files.get(p)?.length;
    expect(size('GV21')).toBe(296_764);
    expect(size(`${SHY}GrapevineHeaders${SHY}`)).toBe(10_388);
    expect(size(`${SHY}GrapevineArticles#1${SHY}`)).toBe(23_710);
    expect(size(`${SHY}GrapevineStuff${SHY}`)).toBe(331_820);
    expect(size(`${SHY}ClipStore${SHY}`)).toBe(60_052);
    expect(size('s/Startup-Sequence')).toBe(5);
    expect(size('GVInstall')).toBe(3_428);
    expect(size('GVInstall.script')).toBe(853);
    expect(size('Aditor/Aditor')).toBe(26_304);
    expect(size('Aditor/AdItor.doc.pp')).toBe(2_808);
    expect(img.directories).toEqual(expect.arrayContaining(['l', 'devs', 'devs/printers', 's', 'libs', 'Aditor']));
    const startup = img.files.get('s/Startup-Sequence')!;
    expect(String.fromCharCode(...startup).trim().toLowerCase()).toBe('gv21');
  });

  test('issue 21 disk 2 holds only GrapevineArticles#2 (SPEC 3.2)', () => {
    const img = readAdf(adf('21-2'));
    expect([...img.files.keys()]).toEqual([`${SHY}GrapevineArticles#2${SHY}`]);
    expect(img.files.get(`${SHY}GrapevineArticles#2${SHY}`)!.length).toBe(826_980);
  });

  test('issue 20 files (SPEC 3.3)', () => {
    const d1 = readAdf(adf('20-1'));
    const d2 = readAdf(adf('20-2'));
    expect(findFile(d1, 'GV20')!.length).toBe(59_476);
    expect(findFile(d1, 'GrapevineArticles#1')!.length).toBe(376_166);
    expect(findFile(d2, 'GrapevineArticles#2')!.length).toBe(809_540);
    expect(findFile(d1, 'IndexData')!.length).toBe(18_970);
    expect(findFile(d1, 'Files/Frontier.Save.lha')).toBeDefined();
    expect(findFile(d1, 'Files/arexxexamps.lha')).toBeDefined();
    expect(findFile(d2, 'Files/Aditor')).toBeDefined();
    expect(findFile(d2, 'Files/AdItor.doc.pp')).toBeDefined();
  });

  test('data-file names are decorated with two 0xAD bytes each side', () => {
    const img = readAdf(adf('21-1'));
    const decorated = [...img.files.keys()].filter((k) => k.startsWith(SHY));
    expect(decorated.map(stripSoftHyphens).sort()).toEqual(['ClipStore', 'GrapevineArticles#1', 'GrapevineHeaders', 'GrapevineStuff']);
    for (const k of decorated) expect(k.endsWith(SHY)).toBe(true);
    expect(stripSoftHyphens(`${SHY}GrapevineArticles#1${SHY}`)).toBe('GrapevineArticles#1');
    expect(findFile(img, 'clipstore')).toBe(img.files.get(`${SHY}ClipStore${SHY}`));
    expect(findFile(img, `${SHY}ClipStore${SHY}`)).toBeDefined();
    expect(findFile(img, 'NoSuchFile')).toBeUndefined();
  });

  test('corrupt images are rejected with a clear error', () => {
    expect(() => readAdf(new Uint8Array(1000))).toThrow(/whole number of 512-byte blocks/);
    expect(() => readAdf(new Uint8Array(901_120))).toThrow(/DOS type/);
    const bad = adf('21-2').slice();
    bad[880 * 512 + 20]! ^= 0xff; // root block checksum
    expect(() => readAdf(bad)).toThrow(GrapevineFormatError);
    expect(() => readAdf(bad)).toThrow(/root block.*checksum/);
    // Damage an OFS data block of the articles file.
    const img = readAdf(adf('21-2'));
    const bytes = img.files.values().next().value!;
    const copy = adf('21-2').slice();
    // Find the first data block: first 24 bytes of a block whose payload equals the file start.
    let damaged = false;
    for (let n = 2; n < 1760 && !damaged; n++) {
      const blk = copy.subarray(n * 512, n * 512 + 512);
      if (blk[3] === 8 && blk.subarray(24, 40).every((v, i) => v === bytes[i])) {
        blk[100]! ^= 0x55;
        damaged = true;
      }
    }
    expect(damaged).toBe(true);
    expect(() => readAdf(copy)).toThrow(/data block \d+ has a bad checksum/);
  });
});

/** Build a tiny FFS image with one file, to exercise the FFS path (no FFS dump is in the evidence base). */
function buildFfs(name: string, content: Uint8Array, volume: string): Uint8Array {
  const img = new Uint8Array(901_120);
  const dv = new DataView(img.buffer);
  img.set([0x44, 0x4f, 0x53, 0x01]);
  const putL = (blk: number, i: number, v: number) => dv.setUint32(blk * 512 + i * 4, v >>> 0);
  const putName = (blk: number, s: string) => {
    img[blk * 512 + 432] = s.length;
    for (let i = 0; i < s.length; i++) img[blk * 512 + 433 + i] = s.charCodeAt(i);
  };
  const sum = (blk: number, at: number) => {
    putL(blk, at, 0);
    let s = 0;
    for (let i = 0; i < 128; i++) s = (s + dv.getUint32(blk * 512 + i * 4)) >>> 0;
    putL(blk, at, -s);
  };
  const hash = (s: string) => {
    let h = s.length;
    for (const c of s.toUpperCase()) h = ((h * 13 + c.charCodeAt(0)) & 0x7ff) >>> 0;
    return h % 72;
  };
  const root = 880;
  const hdr = 882;
  putL(root, 0, 2);
  putL(root, 3, 72);
  putL(root, 127, 1);
  putName(root, volume);
  putL(root, 6 + hash(name), hdr);
  sum(root, 5);
  const blocks = Math.ceil(content.length / 512);
  putL(hdr, 0, 2);
  putL(hdr, 1, hdr);
  putL(hdr, 2, blocks);
  for (let i = 0; i < blocks; i++) {
    putL(hdr, 6 + 71 - i, 900 + i);
    img.set(content.subarray(i * 512, (i + 1) * 512), (900 + i) * 512);
  }
  putL(hdr, 81, content.length);
  putName(hdr, name);
  putL(hdr, 125, root);
  putL(hdr, 127, -3);
  sum(hdr, 5);
  return img;
}

describe('FFS support (SPEC 3)', () => {
  test('reads a synthetic FFS image', () => {
    const content = new Uint8Array(1300).map((_, i) => (i * 7) & 0xff);
    const img = readAdf(buildFfs('­­Test­­', content, 'FFSVOL'));
    expect(img.filesystem).toBe('FFS');
    expect(img.volumeName).toBe('FFSVOL');
    expect([...findFile(img, 'Test')!]).toEqual([...content]);
  });
});
