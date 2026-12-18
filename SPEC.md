# Grapevine Diskmag Format and Viewer Specification

| | |
|---|---|
| **Document** | SPEC.md, grapevine-amiga-cellar project |
| **Version** | 0.14 (draft) |
| **Date** | 2026-12-14 |
| **Subject** | *Grapevine* (LSD, Commodore Amiga) issues 20 (released 10 October 1994) and 21 (released 22 April 1995), 2 disks each |
| **Evidence base** | Both issues complete. Issue 20: `adf/grapevine20-1.adf`, SHA-256 `ca4fd3d1ad86bfee9866fb84075793114a94cc8397a800b8d74cc56f4b5fbe85`; `adf/grapevine20-2.adf`, SHA-256 `2d27f85df28e3f162248bd7642bea572c3e54acd26e8f01f50f658ce03f70032`. Issue 21, disk 1: `adf/grapevine21-1.adf`, SHA-256 `8be0177bca2259a7951c41df4b6e5894a7b97e3f81261ac7baf9c02c7a3d5c83`. Disk 2: `adf/grapevine21-2.adf`, SHA-256 `bcea6d390b5c0f7c16cd956ed7af7c581e3ef9e97cc493d83722a98ccbf72d11` |

### Revision history

| Version | Date | Changes |
|---|---|---|
| 0.1 | 2026-12-14 | First draft, from disk 1 |
| 0.2 | 2026-12-14 | Issue 21 disk 2 added: all 214 articles checked. Older-format articles (4-byte `MISC`, no `LOCL`) specified. `LOCL` identified as a per-page palette table. Codes `{7`, `{O`, `{P` added, plus stray-brace behaviour. Font location corrected (fonts are not evenly spaced). OQ-2 and OQ-9 closed; OQ-12 and OQ-13 added |
| 0.3 | 2026-12-14 | Issue 20 added (2 disks, 240 indexed articles). Issue profiles introduced (3.3); screen sizes and the executable differ between issues. The `GrapevineHeaders` copy can be stale (5.5) and articles can exist outside the file's table (6). Picture articles specified (`PINF`/`PICS`/`KLIP`, 7.7). Clip selector rule confirmed with slots 2–5. Code `{M` added. OQ-14 to OQ-17 added |
| 0.4 | 2026-12-14 | Original interface required per issue (13.6, R20–R23); R11 tightened to original control semantics; OQ-1 and OQ-17 marked blocking |
| 0.5 | 2026-12-14 | `GV21` disassembled (hunk 0, with relocations). Section 9 rewritten from the code, with new tag [C]: font codes are `C`–`N` (not `A`–`L`); `9` = double height and `A` = double width; title fonts located; bytes ≥ 0x80 use Latin-1/CP437 symbol sets; stray braces drop only the `{`; clip orientation bits; column-reset rule; occupancy map. Screen layout from the copper list (12.3). OQ-4, -5, -6, -11, -12, -13 closed; OQ-1 largely answered; OQ-18 added |
| 0.6 | 2026-12-14 | From the code: the index is a pre-built `GART` article embedded in `GV21` (12.4); `{0` is the index link code; control panels, hit areas, status strip and its colours (12.3, 12.5); colour 7 flashes against colour 0 every 41 frames, not against `PALT` set B (7.4); `KLIP` mode byte `L` = lores (7.7). OQ-7, -15, -18 closed |
| 0.7 | 2026-12-14 | `GV20` decrunched (11.4): same program as `GV21`; per-issue viewer offsets tabulated; issue 20 panels and index confirmed different. OQ-17 closed |
| 0.8 | 2026-12-14 | Corrections found while building the TypeScript core: uncounted table slots (5.3, 5.5), other PowerPacker offset-width tables (4.1), `LOCL` prefix (7.6), set B exceptions (7.4), RLE overrun (8.3), font offset wording (11.2), missing `HUNK_END` (11.4), and minor wording |
| 0.9 | 2026-12-14 | Requesters (12.6), index hover highlight (12.4), article-open fades (12.5), intro wait (12.3). OQ-1 closed |
| 0.10 | 2026-12-14 | `MISC` m1 and m2 meanings from the code (7.5); OQ-8 closed |
| 0.11 | 2026-12-14 | Section 17: the older generation (issues 8–13): media, `TXT!`/`GFX!` records, the `gv13` page renderer, screen and interface, and the differences of the `gv8`–`gv12` viewers (17.6) |
| 0.12 | 2026-12-15 | Section 18: the earliest viewer (issues 5–7) |
| 0.13 | 2026-12-15 | Section 19: the demo programs (issues 1–4): crunchers, text, the moiré engine of issues 3 and 4, the plasma engine of issues 1 and 2, music |
| 0.14 | 2026-12-18 | Section 20: search across issues 5–21 (corpus, normalising, matching, opening results) |

## 1. Scope

This document specifies:

1. the on-disk data formats used by *Grapevine* issues 20 and 21 (sections 3–11), with per-issue differences held in profiles (3.3). Other issues are expected to share most of the format, but differ in details: *Plans for Grapevine* announces AGA screens for issue 22 and new compression for issue 23
2. the text and page model the original viewer implements (section 9)
3. the user-facing behaviour of the original viewer (section 12)
4. requirements for a web-based recreation that renders the original data (section 13)

It doesn't specify the 68000 code of the original viewer beyond where its embedded data lives.

## 2. Conventions

### 2.1 Requirement language

**MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** follow RFC 2119. They apply to readers (parsers, extractors, viewers) of the formats. Writers are out of scope.

### 2.2 Evidence status

Every factual statement about the original format carries one of these tags:

| Tag | Meaning |
|---|---|
| **[V]** | Verified: checked programmatically against every applicable instance in the evidence base (issue 20: 242 articles; issue 21: 214 articles). A statement verified for one issue only says so |
| **[I]** | Inferred: consistent with all observed data and with the AdItor documentation, but not proven, e.g. by disassembly or emulator observation |
| **[C]** | From the original code: read directly from the 68000 code of the `GV21` viewer, with hunk-0 addresses cited (e.g. 0x20E4). As firm as [V], but checked against the program rather than the data |
| **[U]** | Unknown: the field or behaviour exists but its meaning is not established |

Statements tagged [I] or [U] are tracked in section 14. A reader that depends on an [I] statement SHOULD isolate that dependency so it can be corrected.

### 2.3 Data conventions

- All multi-byte integers are **big-endian** (Motorola 68000 order) [V]
- `u8`, `u16`, `u32` are unsigned 8, 16 and 32-bit integers
- Offsets are in bytes, from the start of the containing file or block unless stated otherwise
- "Fixed text *n*" is an *n*-byte field of ISO-8859-1 text padded with spaces (0x20) [V]
- "C string in *n*" is an *n*-byte field holding text that ends at the first NUL (0x00). Bytes after the NUL are leftover data and MUST be ignored [V]
- Colours are 12-bit Amiga values held in a `u16` as `0x0RGB`, 4 bits per gun. A reader converts a gun value *g* to 8 bits as *g* × 17 [V]

## 3. Distribution and media

- Each issue ships on 2 double-density 3.5" floppy disks, imaged as ADF files of 901,120 bytes (1,760 blocks of 512 bytes) [V]
- In issue 21, disk 2 is OFS and not bootable: block 0 is the DOS type followed by zeros; block 1 holds a filler pattern (`DOS\x80`, `DOS\x81`, …) [V]
- Stored titles use ASCII `-` where this document writes – (e.g. "Pazza - An Editor No More!") [V]
- Volume names are `GV<nn>a` (disk 1) and `GV<nn>b` (disk 2), e.g. `GV21a` and `GV21b`. The viewer refers to them by volume name (`GV21a:`, `GV21b:`). The hard-disk installer assigns both names to one directory [V, from `GVInstall.script` and viewer strings]
- Disk 1 is a standard OFS AmigaDOS disk (DOS type `DOS\0`) with a standard bootblock [V]. A reader MUST support OFS: 24-byte data-block header, data size at longword 3. A reader SHOULD also support FFS (DOS type `DOS\1`) in case other dumps use it
- The data files' names begin and end with two bytes of 0xAD (soft hyphen), e.g. `\xAD\xADGrapevineArticles#1\xAD\xAD` [V]. A reader MUST match these names byte-exactly, or MUST strip leading and trailing 0xAD before comparing

### 3.1 Issue 21, disk 1 file inventory [V]

| Path | Size (bytes) | Role | Section |
|---|---|---|---|
| `GV21` | 296,764 | Viewer executable | 11 |
| `\xAD\xADGrapevineHeaders\xAD\xAD` | 10,388 | Article index, all sections | 5 |
| `\xAD\xADGrapevineArticles#1\xAD\xAD` | 23,710 | Section 1 articles | 6 |
| `\xAD\xADGrapevineStuff\xAD\xAD` | 331,820 | Music modules and screens | 10 |
| `\xAD\xADClipStore\xAD\xAD` | 60,052 | Clipart library | 8 |
| `s/Startup-Sequence` | 5 | Contains `gv21` | n/a |
| `GVInstall`, `GVInstall.script` | 3,428 / 853 | Hard-disk installer | n/a |
| `Aditor/Aditor`, `Aditor/AdItor.doc.pp` | 26,304 / 2,808 | Advert editor and its PowerPacked documentation | 9.5 |
| `libs/reqtools.library`, `devs/…`, `l/Port-Handler` | various | AmigaOS support files | n/a |

### 3.2 Issue 21, disk 2 file inventory [V]

| Path | Size (bytes) | Role | Section |
|---|---|---|---|
| `\xAD\xADGrapevineArticles#2\xAD\xAD` | 826,980 | Section 2 articles | 6 |

Disk 2 holds nothing else. Its size is exactly what the index predicts (section 5.4).

### 3.3 Issue profiles

The file formats are shared by issues 20 and 21 [V]. Layout facts the data doesn't encode MUST come from a per-issue profile:

| Profile field | Issue 20 | Issue 21 |
|---|---|---|
| Volumes | `GV20a`, `GV20b` | `GV21a`, `GV21b` |
| Viewer executable | `GV20`, 59,476 bytes, **crunched** (11.4) | `GV21`, 296,764 bytes, plain |
| `GrapevineStuff` blob roles and screen sizes | 10.4 | 10.2 |
| Articles files (size) | `#1` 376,166 (disk 1); `#2` 809,540 (disk 2) | `#1` 23,710; `#2` 826,980 |
| Clips in ClipStore | 45 (59,256 bytes unpacked) | 77 (112,690 bytes unpacked) |
| Font table | 11.2 (same offsets, after decrunching, 11.4) | 11.2 |

Other files on issue 20 [V]:
- `Files/` holds reader extras: `Frontier.Save.lha` and `arexxexamps.lha` on disk 1, and AdItor and its doc on disk 2
- `\xAD\xADIndexData\xAD\xAD` (18,970 bytes, disk 1) is a byte-identical copy of section 2, entry 62 (*Foibles and Fallacies of Science*). It is presumably a leftover working file [I]. A reader MUST ignore it

### 3.4 Issue 19 [V, C]

Added 2026-12-14 from the Internet Archive item `grapevine-19` (MD5s verified against the item's metadata). Release date 12-04-94 (PD notice).

- 3 disks (`GV19a`–`GV19c`), 3 sections (82, 171 and 127 articles), all `GART` containers; 33 older-variant and 10 picture articles. 52 clips; modules "super-sonic", "expressions", "the time of love"; screens as issue 21 (two 640 × 256 × 4, one 320 × 256 × 5)
- **No `GrapevineHeaders` file.** Titles come from each articles file's own table; the index screen is the viewer's embedded index. A reader MUST treat the headers file as optional
- The viewer `Gv19` is crunched with the same decruncher as `GV20` (11.4), but is an earlier build: its code hunk is 0x1F7F longwords (0x1FC3 in 20/21) and hunks 2–3 are larger. Glyph tables in hunk 2 are at the same offsets; the embedded index is at hunk 2 + 0x1056A (0x33AE bytes); requesters and the tile sheet are elsewhere in hunk 3
- **Article pad differs (0x3AA4):** the side arrows are drawn one panel row lower (0x253, 0x256; bottom at 0x3E5), and the top square moves to the **next** article, the bottom one to the previous (issues 20–21: the reverse). Hit rectangles are unchanged
- To cope with build differences, a reader SHOULD locate the index (the only `GARTTEXT` in hunk 2), the requesters (by their title text) and the tile sheet (the `lea <hunk 3>,a1` / `cmp.w #$10,d0` pair) by content rather than by fixed offsets

### 3.5 Issue 18 [V, C]

Added 2026-12-14 (Internet Archive `grapevine-18`, MD5s verified). Release date 12-12-93 (PD notice); a Christmas issue with Christmas-themed control panels.

- 3 disks (volumes `GV18a`, `Gv18b`, `Gv18c`: capitalisation varies, so volume names MUST be compared case-insensitively), 3 sections (86, 125, 110 articles), all `GART`; 10 picture articles. 52 clips. All three intro screens are 320 × 256 × 5. Modules "the christmas music", "radical fun scout", "chaotic dawn"
- Each disk has a `GrapevineHeaders#N` file, but they are **not indexes**: they hold unrelated data (a library's function list; random bytes, at round sizes of 28,000 and 110,000 bytes). A reader MUST ignore them
- The viewer `Gv18` uses a **second cruncher**, a plain LZ scheme (no Huffman tables) with the same stub layout. Both crunchers begin `lea hdr(pc),a2`; the header (`u32` unpacked size, `u32` packed size, data) is at that target and the hunk-size table 0x14 bytes before it. The LZ stub is recognised by `moveq #0,d4` (0x7800) at stub offset 0x22. In it, a set flag bit is a literal byte; otherwise a length prefix (1, 2, 4 or 8 extra bits, bases 1, 3, 7, 0x17) gives *n*, where *n* = 0x16 means a literal run of 15 + (5 or 14 bits) bytes, and *n* > 0x16 is reduced by one; a distance prefix selects 9 bits + 0x20, 5 bits + 0, or 14 bits + 0x220; the copy is *n* + 1 bytes. Reference: `src/exe/unpack.ts`
- Unpacked, `Gv18` is the same build family as `Gv19` (same relocation counts; same pad layout and hit areas; glyph tables at `GV21`'s offsets)

### 3.6 Issue 17 [V, C]

Added 2026-12-14 (Internet Archive `grapevine-17`, MD5s verified). Release date 09-10-93.

- 3 disks (`GV17a`–`GV17c`), 3 sections (100, 169, 87 articles), all `GART`; 15 picture articles. 47 clips. Three 320 × 256 × 5 screens. Modules "spacey-synthesizer", "gv17", "lazer dance"
- `--GrapevineHeaders#2--` and `--GrapevineHeaders#3--` (plain hyphens, not soft hyphens) are filler (an Amiga executable; random bytes), not indexes
- Viewer `Gv17`: same family as `Gv18`/`Gv19` (pad layout, hit areas, glyph offsets). Its music requester is titled **CHOOSE MUSIC**, so requester recognition MUST accept both CHOOSE MUSIC and SELECT MUSIC

### 3.7 Issue 16 [V, C]

Added 2026-12-14 (Internet Archive `grapevine-16`, files `LSD-GV16A`–`C`, MD5s verified). Release date 27-07-93 (PD notice; the Archive gives 1993-07-29).

- 3 disks (`GV16a`–`GV16c`), 3 sections (98, 185, 94 articles), all `GART`; 9 picture articles. 47 clips. Three 320 × 256 × 5 screens. Modules "lard (tripping)", "over the moon", "dance". No headers files
- `GrapevineStuff` blob 2 (the title screen) is **stored uncompressed** (no PowerPacker magic; packed length = unpacked length). A reader MUST accept uncompressed blobs
- Viewer `Gv16`: Huffman-crunched; same family as 17–19 (pad layout, hit areas). **Hunk 2 glyph tables differ** from 0x8468 on: the 4 × 4 title font's first strip is 35 rows instead of 36, so everything after it sits 0xC0 earlier (second strip 0x83A8, 8 × 7 letters 0xA028, digits 0xDB38, symbol sets 0xEFCE and 0xF8CE, bit-reversal table 0x101E2). The `{O` code is unchanged, so in issue 16 the 4 × 4 font's upper strip is indexed correctly; the one-row offset seen in issue 21 (9.3) arose when the strip grew. A reader MUST take glyph offsets from per-issue data (`GlyphLayout` in `src/render/page.ts`)

### 3.8 Issue 15 [V, C]

Added 2026-12-14 (Internet Archive `grapevine-15`, MD5s verified). Release date 09-05-93 (PD notice; the Archive gives 1993-05-08).

- 3 disks (`GV15a`–`GV15c`), 3 sections (83, 194, 98 articles). Mostly the older chunk variant (346 of 375), 23 with `LOCL`, and 6 picture articles **without** `LOCL` (sequence `TEXT, CLIP, PALT, MISC, PINF, PICS`), which a reader MUST accept
- Some `MISC` chunks are **2 bytes** (*m0* only). A reader MUST accept 2-, 4- and 6-byte `MISC`, treating missing fields as 0
- 51 clips. Three 320 × 256 × 5 screens. Modules "just add lsd", "midnight magic 2", "lazertrack heaven 3". Silver panels with red lettering
- Viewer `GV15`: Huffman-crunched; control-code dispatcher identical to `GV21`'s (so the `{8`, `{#` and `{>` in its text are drawn as characters). Glyph tables as `GV21` except the 4 × 4 title font's first strip, which starts a row later (0x6A28). All four pad arrows are drawn a row lower than `GV21`'s (0x253, 0x256, 0xED, 0x3E5); the top square moves to the next article

### 3.9 Issue 14 [V, C]

Added 2026-12-14 (Internet Archive `grapevine-14`, MD5s verified). Release date 25-02-93.

- 3 disks (`GV14a`–`GV14c`), 3 sections (54, 175, 109 articles), all older variants: 326 `TEXT, CLIP, PALT, MISC` and 12 picture articles without `LOCL`. Pictures also appear inside text articles (7.7). 63 clips. Three 320 × 256 × 5 screens. Modules "grapevine15", "enigmatic feelings", "happiness island". A different panel design (blue buttons labelled "!", "Page ?", "first Page", "last Page", a MENU swap)
- Viewer `gv14` (lower case): Huffman-crunched, an older build. **All hunk 2 glyph tables move**: the side pad-arrow images at its start are 8 rows (0x50 bytes) instead of 9, so the fonts start at 0x2F0 (12 fonts 0x5F0/0x600 apart as before) and the later tables shift too (`GLYPHS_GV14`). The status strip and requesters MUST use the issue's own font offsets. Pad arrows at 0x27B, 0x27E (8 rows, `move.w #7,d1`), 0xED, 0x3E5 (9 rows, `move.w #8,d1`) [C]; the arrow images are 0x50 or 0x5A bytes apart accordingly; the top square moves to the next article

## 4. PowerPacker compression

Most data is compressed with PowerPacker [V]. A reader MUST implement the decompressor below.

### 4.1 Stream layout

| Offset | Type | Field |
|---|---|---|
| 0 | 4 bytes | Magic: `PP20` or `PPAK`. Both decode the same way [V] |
| 4 | 4 × `u8` | Offset-width table `W[0..3]`, in bits. Observed `09 0A 0C 0D` in every stream except issue 20's `GrapevineStuff` blobs 1 and 4, which use `09 0A 0B 0B` [V]. A reader MUST take the table from the stream |
| 8 | *n* bytes | Packed bitstream |
| 8 + *n* | `u24` | Unpacked length *L* |
| 11 + *n* | `u8` | Skip count *S*: bits to discard before decoding |

The total stream length MUST be known from the container. PowerPacker streams carry no length of their own.

### 4.2 Bit reader

The bitstream is read **backwards**, from its last byte towards its first. The reader keeps an accumulator *B* and a count *k* of bits held. `read(m)` returns an *m*-bit value:

```
read(m):
  while k < m:
    pos ← pos − 1                     # pos starts at n (one past the last stream byte)
    B ← B | (stream[pos] << k)
    k ← k + 8
  v ← 0
  repeat m times:
    v ← (v << 1) | (B & 1)
    B ← B >> 1
  k ← k − m
  return v
```

### 4.3 Decoding

Output is written backwards from index *L* − 1 down to 0.

```
read(S)                                   # discard
o ← L
while o > 0:
  if read(1) = 0:                         # literal run
    t ← 1
    do: x ← read(2); t ← t + x  while x = 3
    repeat t times: o ← o − 1; out[o] ← read(8)
    if o = 0: stop
  x ← read(2)                             # match
  width ← W[x]; t ← x + 2
  if x = 3:
    if read(1) = 0: width ← 7
    d ← read(width)
    do: y ← read(3); t ← t + y  while y = 7
  else:
    d ← read(width)
  repeat t times: o ← o − 1; out[o] ← out[o + 1 + d]
```

A reader MUST treat running out of input bits before *o* reaches 0 as a corrupt stream.

## 5. GrapevineHeaders (article index)

### 5.1 Structure [V]

```
u32 section_offset[]      # terminated by a u32 of 0
section blocks …          # at the listed offsets
```

Section *s* (counting from 0) is the article table of `GrapevineArticles#(s+1)`. Issue 21 has 2 sections, at offsets 12 and 544.

### 5.2 Section block [V]

| Offset | Type | Field |
|---|---|---|
| 0 | `u16` | *C* = entry count + 1 |
| 2 | (*C* − 1) × entry | Entries (5.3) |
| 2 + 48(*C* − 1) | 50 bytes | Trailer: a copy of the first 50 bytes of the articles file's data area. Readers MUST ignore it |

The section block is byte-identical to the first 2 + 48(*C* − 1) bytes of the matching articles file [V for both sections].

### 5.3 Index entry (48 bytes) [V]

| Offset | Type | Field |
|---|---|---|
| 0 | Fixed text 40 | Article title |
| 40 | `u32` | Offset of the article container in the articles file |
| 44 | `u32` | Length of the article container |

Entries are contiguous: each entry's offset equals the previous offset plus the previous length. The first offset equals 2 + 48(*C* − 1) [V], with one exception: issue 20's `GrapevineArticles#2` has *C* = 129 but its first article is at 6,242 = 2 + 48 × 130. The 96 bytes between are 2 uncounted entry slots, byte-identical to headers-copy entries 128 and 129, the articles recovered under section 6 [V]. A reader MUST accept such slack between the counted table and the first article.

### 5.4 Issue 21 values [V]

| Section | File | Entries | Data range |
|---|---|---|---|
| 1 | `GrapevineArticles#1` (disk 1) | 10 | 482 … 23,710 |
| 2 | `GrapevineArticles#2` (disk 2) | 204 | 9,794 … 826,980 |

The issue 21 viewer also has a copy of the index compiled in (section 11) [V].

Issue 20 [V]:

| Section | File | Entries in `GrapevineHeaders` | Entries in the articles file's own table |
|---|---|---|---|
| 1 | `GrapevineArticles#1` (disk 1) | 112 | 112 |
| 2 | `GrapevineArticles#2` (disk 2) | 130 | 128 |

### 5.5 Stale index copies [V for issue 20]

The `GrapevineHeaders` copy of a table can disagree with the articles file:

- **Issue 20, section 1:** the titles match, but the copy has an Editorial 4 bytes longer (3,642 against 3,638). Every later offset is therefore 4 bytes out, and 111 of its 112 offsets miss the start of an article
- **Issue 20, section 2:** the copy's first 128 entries match the file. It also has 2 more entries (*Reply to "Vegetarians F\*ck off"* at 805,044 and *Vegetarians – A Reply* at 806,606) that are absent from the file's own table. Both point at valid `GART` containers that fill the file exactly to its end

Rules:

- A reader MUST take offsets from the articles file's own table (section 6)
- A reader MAY use the headers copy for titles while a disk is absent. It MUST NOT trust headers-copy offsets unless the offset lands on `GART` magic
- How the original viewer listed and loaded the two extra section-2 articles is [U] (OQ-16)

## 6. GrapevineArticles#*N*

```
u16          C                    # as 5.2
entry[C − 1]                       # as 5.3; offsets are relative to this file
article containers …               # section 7
```

A reader MUST take article offsets and lengths from this file's own table. The header file's copy MAY be used to show the index without disk 2 (subject to 5.5).

Data can follow the last listed article [V for issue 20]. A reader SHOULD recover such data as additional articles if:
- each one is a valid `GART` container (section 7)
- the containers follow each other exactly to the end of the file
- each one is listed in the `GrapevineHeaders` copy at the same offset (5.5)

The recreation marks recovered articles as such (R17).

## 7. Article container (GART)

### 7.1 Framing [V]

```
"GART"                         # 4-byte magic, no length field
chunk*                         # until the end of the container
chunk = tag (4 bytes ASCII) + u32 length + data
```

Three chunk sequences occur [V]:

| Variant | Sequence | `MISC` size | Issue 20 | Issue 21 |
|---|---|---|---|---|
| Current | `TEXT`, `CLIP`, `PALT`, `MISC`, `LOCL` | 6 bytes | 240 | 189 |
| Older | `TEXT`, `CLIP`, `PALT`, `MISC` | 4 bytes | 1 | 25 |
| Picture | `TEXT`, `CLIP`, `PALT`, `MISC`, `PINF`, `PICS`, `LOCL` | 6 bytes | 1 | 0 |

Issue 20 counts include the 2 recovered articles (section 6). The older variant presumably comes from an earlier article-editor version [I].

- The chunks fill the container exactly once `PALT` is handled per 7.4 [V]
- A reader MUST NOT assume `LOCL` is present, and MUST accept a 4-byte `MISC`
- A reader SHOULD skip unknown tags using their length field
- Every article is a GART container [V]. Adverts are text pages with their own palettes (7.6). Pictures are carried inside GART as `PINF`/`PICS` (7.7), not as IFF files

### 7.2 `TEXT` [V]

- Data is one PowerPacker stream (magic `PPAK`). The length field is the stream length
- The unpacked text is described in section 9

### 7.3 `CLIP` [V]

- Data is a PowerPacker stream that unpacks to 912 bytes: 24 slots of 38 bytes
- Slot *i*: C string in 38 of the form `"NN - FILENAME"`, where `NN` is *i* as 2 decimal digits. An empty slot reads `"NN - "`
- `FILENAME` names a clip in the ClipStore (section 8). Matching MUST ignore case (`fist2.gpk` refers to `FIST2.GPK`) [V]

### 7.4 `PALT`

- Data is 32 bytes: 2 sets of 8 colours as `u16 0x0RGB` [V]
- The length field does not describe the data. It holds 0x390 (912) in every article of both issues [V]. A reader **MUST ignore it and consume exactly 32 bytes**
- Set A (colours 0–7) is the normal palette
- In 450 of the 454 articles, set B matches set A except possibly colour 7, which is either colour 7 or colour 0 of set A [V]. The exceptions:
  - issue 21 section 2 entries 196 (*My Dream*) and 197 (*Gaia by Troll*), where B7 = 0x224, neither A7 nor A0
  - issue 20's *Advert Aditor Adverts*, where B differs slightly in colours 0 and 2, presumably a stale copy
  - the picture article (7.7), where B holds colours 0–7 of the picture palette
- Colour 7 flashes by XOR-ing copper `COLOR07` with (colour 0 XOR colour 7) every 41 vertical blanks, about 0.82 s per state at 50 Hz (0x559A–0x55BE). It therefore alternates between colour 7 and colour 0 of the palette in use; **set B is not used by the viewer** [C]. Set B presumably reflects AdItor's palette editor, which shows the flash state [I]
- The page background fades in, and is capped at 0xCCC (0x4032–0x4064) [C]
- Colour 0 is the page background. Colours 1–7 are text and clipart colours [I]

### 7.5 `MISC`

Data is 6 bytes (`u16 m0, u16 m1, u16 m2`) in current-variant articles, and 4 bytes (`u16 m0, u16 m1`) in older-variant articles [V].

| Field | Status | Observed values / meaning |
|---|---|---|
| `m0` | [I] | Line count − 1. Issue 21 (214 articles): equals the text's newline count − 1 in 178; is larger in 12 (e.g. *PD Libraries Read This!*: `m0` = 131, 118 newlines); is smaller in 24. *m0* + 1 is a multiple of 44 in 184. Issue 20 (240 table articles): equal in 207; a multiple of 44 in 213 |
| `m1` | [C] | Loaded into hunk 3 + 0x1D52 (0x5D2A). Non-zero (0xFFFF marks a picture article, 7.7) makes the viewer skip page 0 and show page numbers without the +1 (0x3936, 0x3D38) |
| `m2` | [C] | Loaded into hunk 3 + 0x1D54 (0x5D36). **Non-zero switches the colour-7 flash off** (0x558E). Set (0x00FF) on the issue 21 index and on *Plans for Grapevine* |

### 7.6 `LOCL`: per-page ("local") palettes

The chunk is optional (7.1).

**Framing [V]**

- The length field covers the whole chunk
- Data is a prefix of *p* bytes followed by a PowerPacker stream (magic `PPAK`) that unpacks to 2,304 bytes. *p* is a multiple of 4 from 0 to 408 bytes (36 distinct values in issue 20, 27 in issue 21; 17 chunks have none) and does not follow from alignment [V]
- The prefix is usually zero, but not always: the advert compilations of both issues have non-zero prefixes (208 and 92 bytes); issue 21's looks like a stale copy of a page table [V]. A reader MUST NOT require the prefix to be zero
- A reader MUST find the stream by searching the chunk data for `PPAK`

**Unpacked layout [V for structure, I for meaning]**

| Offset | Size | Content |
|---|---|---|
| 0 | 64 × 32 bytes | Palette slots. Bytes 0–15 of a slot are 8 colours (`u16 0x0RGB`). Bytes 16–31 are zero in every used slot (OQ-2) |
| 2048 | 64 × `u32` | Page table. Entry *p* applies to page *p*. 0 = use the article's `PALT`. Otherwise the value − 1 is the byte offset of a palette slot in this block |

- Usage, issue 21: 187 of the 189 `LOCL` chunks are all zero [V]
- Usage, issue 20: 239 of 241 are all zero [V]
  - *Advert Aditor Adverts* (section 1, entry 32) gives pages 0–51 each their own palette, page *p* → slot *p*
  - *The Fireball of 1972* gives page 0 a palette
- Bytes 16–31 of every used slot are zero in both issues [V]
- Issue 21's *Advert Editor Adverts* (section 2, entry 5; 24 pages) gives each of pages 0–22 its own palette: page *p* → slot *p* (byte offset 32*p*). Page 23 uses `PALT`. This matches AdItor's "each GV advert can have a different palette of 8 colours" [V for the data; I that the viewer applies it per page]
- *Pazza – An Editor No More!* gives page 0 the palette `223 C99 C99 C99 C99 C99 C99 FFF`. That makes every text colour on page 0 the same, and its background matches `PALT` colour 0 [V]
- How colour 7 flashes on a page with a local palette is [U] (OQ-2)

### 7.7 Picture articles [V for issue 20; one instance]

An article with `MISC.m1` = 0xFFFF carries pictures instead of text. Its `TEXT` unpacks to an empty page (44 bytes). The one instance is issue 20's *Checkmate: part 1*: a 4-page comic, section 2, entry 42.

**`PINF`.** One PowerPacker stream (`PPAK`) that unpacks to 300 bytes. It is a list of 6-byte entries, terminated by an entry whose key is 0xFFFF; the rest of the block is zero:

| Offset | Type | Field |
|---|---|---|
| 0 | `u16` | Key. Observed 0, 2, 4, 6 [U]: page × 2, or a column index (OQ-14) |
| 2 | `u32` | Offset of the picture's record in the unpacked `PICS` data |

**`PICS`.** One PowerPacker stream that unpacks to the picture records back to back. Each record is framed like clipart (8.2, 8.3), but with tag `KLIP` instead of `CLIP`:

```
"GPAK"  u32 record length  "KLIP"  RLE stream (8.3)
```

The expanded stream:

| Offset | Type | Field | Status |
|---|---|---|---|
| 0 | `u16` | *F* = 4 + expanded length (as in 8.2) | [V] |
| 2 | `u16` | Mode: high byte `L` (0x4C) = low resolution, 40 bytes per row; otherwise high resolution, 80 bytes per row. Low byte = number of bitplanes *D* (0x3EBA–0x3ED8) | [C] |
| 4 | 32 × `u16` | Palette, `0x0RGB` | [V] |
| 68 | … | *D* bitplanes, plane after plane, 40 bytes (320 pixels) per row | [V]: rendered |

- The viewer shows pictures 200 rows tall (`mulu #$C8`, 0x3EDE) [C]. All 4 pictures are 320 × 200 pixels in 2 bitplanes (16,000 bytes) [V]
- A picture replaces the page band: the copper's page bitplane pointers and data-fetch registers are switched to the picture (0x3E74–0x3F46) [C]
- The 4 pictures share one palette. Colours 0–7 equal the article's `PALT` set B [V]
- **Picture pages are inserted among the text pages** (0x56F0–0x578A) [C]. The page table holds two column pointers per text page (44 lines per page; last page index = *m0* / 44). Walking the columns with a counter, whenever the counter equals the next `PINF` key, a picture page is inserted after the page holding that column, and the walk continues through the grown table. Keys are therefore column numbers; a key with the high bit set (0xFFFF in issues 19–21, 0x8000 in issue 14) never matches and ends the list
- With *m1* ≠ 0, page 0 is hidden and numbering starts at 1 (7.5). So issue 20's *Checkmate* (keys 0, 2, 4, 6; an empty text page) shows its four pictures as pages 1–4 of 4, and issue 14's *Phantom Shift* (key 26) shows its map as page 15 of 16, between text pages
- A picture replaces the page band for its page and is shown 200 rows tall; rows below 200 are not displayed

### 7.8 Issue 21, disk 1 test vectors [V]

| # | Title | Container offset / length | `TEXT` packed → unpacked | `m0` |
|---|---|---|---|---|
| 0 | Help! | 482 / 3,570 | 3,188 → 6,919 | 263 |
| 1 | Grapevine 21 Editorial | 4,052 / 3,222 | 2,828 → 4,822 | 175 |
| 2 | PD Libraries Read This! | 7,274 / 2,166 | 1,796 → 2,978 | 131 |
| 3 | How To Contact The GV Team | 9,440 / 1,334 | 960 → 1,578 | 88 |
| 4 | Grapevine UK Diskback Service | 10,774 / 1,754 | 1,388 → 2,251 | 87 |
| 5 | How To Draw Grapevine Clipart | 12,528 / 1,662 | 1,296 → 2,080 | 87 |
| 6 | How To Advertise in Grapevine | 14,190 / 1,494 | 1,128 → 1,820 | 87 |
| 7 | Important! | 15,684 / 1,570 | 1,204 → 2,092 | 87 |
| 8 | Plans for Grapevine | 17,254 / 4,270 | 3,872 → 7,011 | 263 |
| 9 | Pazza – An Editor No More! | 21,524 / 2,186 | 1,804 → 3,055 | 131 |

### 7.9 Issue 21, disk 2 test vectors [V]

(The issue 20 vectors are in 7.10.)

`#` is the entry number within section 2.

| # | Title | Container offset / length | `TEXT` packed → unpacked | `MISC` (hex) | Variant |
|---|---|---|---|---|---|
| 0 | Black Box Symposium Invitation | 9,794 / 4,266 | 3,860 → 9,789 | `020F 0000 0000` | Current |
| 5 | Advert Editor Adverts | 24,300 / 12,130 | 11,408 → 29,850 | `041F 0000 0000` | Current, local palettes |
| 6 | Amiga Scene Musicians AKA List | 36,430 / 2,496 | 2,284 → 4,133 | `0084 0000` | Older |
| 115 | Songs Of The US Civil War | 441,840 / 10,320 | 10,108 → 25,682 | `04CF 0000` | Older |
| 203 | Vegetarianism | 825,134 / 1,846 | 1,480 → 2,575 | `0058 0000 0000` | Current |

### 7.10 Issue 20 test vectors [V]

| Section / # | Title | Container offset / length | `TEXT` packed → unpacked | `MISC` (hex) | Notes |
|---|---|---|---|---|---|
| 1 / 0 | Editorial | 5,378 / 3,638 | n/a | n/a | Headers copy says 5,378 / 3,642 (5.5) |
| 1 / 32 | Advert Aditor Adverts | 91,778 / 24,306 | 23,248 → 57,586 | `091B 0000 0000` | 52 page palettes |
| 2 / 42 | Checkmate: part 1 | 383,434 / 22,582 | 20 → 44 | `002B FFFF 0000` | Picture article: 4 × `KLIP` 320 × 200 × 2 at `PICS` offsets 0, 10,892, 24,750, 34,642 |
| 2 / 62 | Foibles and Fallacies of Science | 521,216 / 18,970 | n/a | n/a | Identical to `IndexData` |
| 2 / (128) | Reply to "Vegetarians F\*ck off" | 805,044 / 1,562 | n/a | n/a | Recovered (section 6) |
| 2 / (129) | Vegetarians – A Reply | 806,606 / 2,934 | n/a | n/a | Recovered; ends at 809,540 = file size |

## 8. ClipStore and GPK clipart

### 8.1 ClipStore file [V]

The file is one PowerPacker stream (magic `PP20`). Issue 21 unpacks to 112,690 bytes (77 clips), issue 20 to 59,256 bytes (45 clips). Every clip in both issues decodes [V]:

| Offset | Type | Field |
|---|---|---|
| 0 | `u16` | *N* = clip count |
| 2 | *N* × 40 bytes | Directory: `u32 offset`, `u32 length`, fixed text 32 name, padded with spaces or NULs |
| … | | GPK records at the given offsets (relative to the start of the unpacked data) |

### 8.2 GPK record

| Offset | Type | Field | Status |
|---|---|---|---|
| 0 | 4 bytes | `GPAK` | [V] |
| 4 | `u32` | Record length, equal to the directory length | [V] |
| 8 | 4 bytes | `CLIP` | [V] |
| 12 | … | RLE stream (8.3), to the end of the record | [V] |

The expanded RLE stream is:

| Offset | Type | Field | Status |
|---|---|---|---|
| 0 | `u16` | *F* = 10 + *Wb* × *H*: the image size plus the 10 header bytes counted from `CLIP` | [V] |
| 2 | `u16` | *Wb* − 1, where *Wb* is the width in bytes | [V] |
| 4 | `u16` | *H* − 1, where *H* is the height in pixel rows | [V] |
| 6 | *Wb* × *H* bytes | 1 bit per pixel, rows top to bottom, MSB = leftmost pixel. Set bits are ink | [V] |

Width in pixels = 8 × *Wb*. The header words are inside the RLE stream and may themselves be run-encoded (e.g. `CURRY.GPK`, `SHREIK.GPK`) [V]. A reader MUST expand before parsing the header.

### 8.3 RLE scheme [V]

```
while output length < 6 + Wb × H:      # bound recomputed once the header is expanded
  b ← next byte
  if b = 0x55: n ← next byte; v ← next byte; emit v (n + 1) times
  else:        emit b
```

- A literal 0x55 is encoded as `55 00 55`
- No record has unread RLE input, but in 43 of issue 21's 77 clips and 25 of issue 20's 45 the final run extends past the image size [V]. A reader MUST stop at the computed size and ignore the overrun [V]. A reader MUST bound output to protect against malformed headers

### 8.4 Issue 21 test vectors [V]

| Clip | Pixels (W × H) |
|---|---|
| `FIST3.GPK` | 72 × 48 |
| `FIST2.GPK` | 144 × 98 |
| `1200.GPK` | 152 × 39 |
| `PISS.GPK` | 208 × 79 |
| `HUMP.GPK` | 320 × 168 |

All 77 records decode to recognisable images.

## 9. Article text and page model

### 9.1 Encoding

- Bytes are 8-bit, with lines ending in LF (0x0A). The text ends with LF [V]
- The line renderer ends a line at LF **or at any byte below 0x20** (`GV21` 0x2130–0x2140) [C]. TAB (0x09, 11 times in issue 21) and CR (0x0D, twice) therefore cut the rest of their line short [C]
- Bytes 0x20–0x7E are drawn from the current text font (9.3) [C]
- Bytes ≥ 0x80 outside control codes are drawn from an **alternative symbol set** of 9-row glyphs (0x254A) [C]:
  - default set, and after `{B`: ISO-8859-1 for 0xA0–0xFF (0x80–0x9F are placeholder glyphs). Table at hunk 2 + 0xF08E, 128 glyphs × 18 bytes, row *y* in the low byte of word *y*
  - after `{b`: IBM PC code page 437. Table at hunk 2 + 0xF98E, same layout
  - unlike text glyphs, symbol glyphs use all 9 rows of the cell
- Issue 21 has 229 such bytes [V]: mostly 0xAF ¯ (100, used as a line-drawing rule), 0xA3 £ (73) and 0xA6 ¦ (26)

### 9.2 Lines, columns and pages

Page geometry [C]:

- The page bitmap is 640 × 205 pixels, 3 bitplanes (80 bytes per row; planes 0x4010 apart; hunk 1 + 0xA90). Its palette is the article's 8 colours (7.4, 7.6)
- A page shows 44 consecutive lines as 2 columns of 22. The text pointer runs straight on from the left column into the right column (0x3DAA–0x3DC6): lines 44*p* … 44*p* + 21 form the left column, lines 44*p* + 22 … 44*p* + 43 the right [C]
- Text line *r* (0–21) of a column starts at bitmap row **3 + 9*r***. Normal glyphs occupy rows 0–7 of the 9-row cell and row 8 is cleared (0x23DA–0x2548) [C]
- The left column starts at x = 0 (cell 0), the right column at x = 320 (cell 40). Cells are 8 pixels wide and byte-aligned [C]
- Each column is drawn by a separate call of the line renderer (0x20E4). That call resets the state at the start of **each column**: colour 1, font `C`, symbol set `B`, and the clip list (0x20E4–0x2126) [C]
- An **occupancy map** of 22 lines × 80 cells (hunk 3 + 0xFE), shared by both columns, records cells already drawn. The left column uses cells 0–39 of each line and the right column cells 40–79. Before drawing, a glyph checks its cell(s); if any is taken, nothing is drawn [C]
- Consequences [C]:
  - a left-column line longer than 40 cells continues into the right column's cells on the same row; the right column's own text in those cells is then suppressed. This is how full-width titles work, and why articles leave lines 22–27 blank (blank in 205 of issue 21's 214 articles, 234 of issue 20's 240) [V]
  - enlarged glyphs (9.3) reserve every cell they cover, so text typed into those cells is hidden
- Page count *P* = ⌈max(*m0* + 1, line count) / 44⌉ [I] (OQ-3)

### 9.3 Control codes [C]

A control code is `{` (0x7B) followed by one selector byte (dispatcher at 0x2144–0x22FE). The codes follow AdItor's function keys: F1–F7 → `1`–`7`, F9 → `9`, F10 → `A` (hex 10).

| Selector | Effect | Scope |
|---|---|---|
| `1`–`7` | Ink colour 1–7. Each bit of the colour number decides whether the glyph is written into plane 0, 1 or 2; unset planes are cleared in that cell, so the cell background is always colour 0 | Until changed; resets to 1 at the start of each column |
| `9` | Toggle **double height** (AdItor F9): glyphs 8 × 18 from a strip font at hunk 2 + 0x4AA8 (96 bytes per row, 18 rows; byte offset *c* − 0x20). Reserves the cell and the cell below. Spaces are not drawn | Toggle; cleared at the start of each line |
| `A` | Toggle **double width** (AdItor F10): glyphs 16 pixels wide from a strip font at hunk 2 + 0x5168 (192 bytes per row; 2 bytes per glyph); with `9` also set, from hunk 2 + 0x5D68 (double width and height). Reserves 2 cells (4 with `9`) | Toggle; cleared at the start of each line |
| `O` | Toggle the **4 × 4-cell title font**: glyphs 32 × 36, 4 bytes per glyph per row, strips at hunk 2 + 0x6968 (codes below `P`) and 0x8468 (`P` and above). Reserves 4 × 4 cells | Toggle; cleared at line start, with a 3-bit carry so the following lines know the glyph is still extending |
| `P` | Toggle the **8 × 7-cell title font**: glyphs 64 × 63. Digits from hunk 2 + 0xDBF8 (row stride 80), capitals A–Z from 0xA0E8 (row stride 240); other characters are not drawn. Reserves 8 × 7 cells | Toggle; cleared at line start, with a 6-bit carry |
| `B` / `b` | Select the symbol set for bytes ≥ 0x80: `B` ISO-8859-1 (default), `b` code page 437 (9.1) | Until changed; resets to `B` per column |
| `C`–`N` | Select text font 0–11 (11.2): `C` = 0 (standard, hunk 2 + 0x318), `D` = 1 (italic), … `N` = 11 | Until changed; resets to `C` per column |
| `j` | Clip marker. A following `{` + byte ≥ 0x80 places a clip (9.4) | n/a |
| `0` | **Index link** (0x38D6): reads ahead to the next `}` (skipping repeats), parses the 3 digits after it, and stores the number as the line's link target (table at hunk 2 + 0x12E86, one word per line). Used only in the index article (12.4). The text is drawn normally, so the `}NNN` stays visible | n/a |
| anything else | The `{` is dropped and the selector byte is drawn as an ordinary character | n/a |

Further rules [C]:
- `}` is drawn as `:` while the index is shown (current article number at hunk 3 + 0x1E2C = −1); otherwise as `}`
- `{A`, `{9`, `{O` and `{P` call a look-ahead (0x1D3C) that skips spaces and codes to the next printable character on the line
- Stray braces written as punctuation therefore lose only the `{`: `{thats … }` displays as `thats … }`, `{RAH}` as `RAH}`, and `{{` as `{` (OQ-13 resolved)

Observed counts are in 9.6.

### 9.4 Clips [C]

- `{j{s` with *s* ≥ 0x80 places the clip named in `CLIP` slot (*s* − 0x80) mod 32 (0x1DC8–0x1DDA)
- Bits 5–6 of *s* choose the orientation (0x1E30–0x1E5A):

| *s* | Orientation |
|---|---|
| 0x80–0x9F | as stored |
| 0xA0–0xBF | mirrored left–right (bytes reversed through the bit-reversal table at hunk 2 + 0x102A2) |
| 0xC0–0xDF | upside down |
| 0xE0–0xFF | rotated 180° (both) |

- Clips are drawn after both columns' text (0x3DCA) and ORed into the bitplanes selected by the colour in effect at the clip code, so clear pixels are transparent and ink pixels combine with text underneath
- The clip's top-left is the cell of the code, at the top row of that text line
- Clips are cut off so they don't extend below text row 197 of the page (0x1EB0)
- Usage in the data: issue 21 has 0x80 (29), 0x81 (4), 0xA0 (2); issue 20 has 0x80 (73), 0x81 (4), 0x82–0x84 (1 each), 0x85 (2), 0xA0 (1). Every one names a non-empty slot whose file exists in the ClipStore [V]. Authors leave blank lines and spaces under clips; the renderer MUST NOT reflow text around them
- When colour is switched off (12.2), clips are not drawn [V, Help text]

### 9.5 Reference: AdItor key assignments [V, from AdItor.doc]

| Key | Function |
|---|---|
| F1–F7 | Colour 1–7 |
| F9 / F10 | Double height / double width |
| Shift-F1 | Font menu, fonts A–L, all 8 × 8 |
| Shift-F2 / F3 / F4 | Amiga alt-symbol codes / PC alt-symbol codes / insert alt symbol |
| Shift-F9 / Shift-F10 | 4 × 4-cell / 8 × 7-cell title fonts |

### 9.6 Control-code counts [V]

Issue 21:

| Selector | Count | Selector | Count | Selector | Count |
|---|---|---|---|---|---|
| `1` | 3,951 | `9` | 380 | `I` | 9 |
| `2` | 1,608 | `C` | 284 | `K` | 7 |
| `4` | 1,524 | `E` | 112 | `L` | 6 |
| `3` | 951 | `D` | 103 | `J` | 4 |
| `5` | 802 | `F`, `G` | 47 each | `B`, `{` | 3 each |
| `6` | 729 | `7` | 41 | `b` | 2 |
| `A` | 447 | `j` | 35 | `R`, `t` | 1 each |
| | | `H` | 28 | | |
| | | `O`, `N`, `P` | 15, 14, 11 | | |

Issue 20 [V]: `1` 3,069; `3` 2,941; `2` 2,243; `4` 1,615; `5` 1,138; `9` 673; `A` 614; `6` 496; `C` 235; `D` 109; `E` 86; `j` 83; `H` 68; `J` 52; `7` 47; `F` 43; `K` 31; `O` 30; `N` 21; `P` 19; `L` 18; `I` 17; `M` 16; `G` 11; `B` and `b` 9 each. Stray selectors (space, `-`, `a`, `{`, `}`) occur once each.

## 10. GrapevineStuff

### 10.1 Structure [V]

```
(u32 offset, u32 length) × N     # N = first offset / 8
blobs …                          # each a PowerPacker PP20 stream
```

### 10.2 Issue 21 contents [V]

| # | Packed | Unpacked | Content |
|---|---|---|---|
| 0 | 79,408 | 130,976 | Protracker module "drifting landscape" by Aquafresh |
| 1 | 16,000 | 81,952 | Screen: "LSD Presents", 640 × 256, 16 colours |
| 2 | 28,256 | 81,952 | Screen: "Grapevine 21" title, 640 × 256, 16 colours |
| 3 | 18,244 | 51,264 | Screen: PD notice, 320 × 256, 32 colours |
| 4 | 120,464 | 183,792 | Protracker module "nemoralis" |
| 5 | 69,400 | 114,866 | Protracker module "junki" by Aquafresh |

### 10.3 Raw screen format [V]

```
u16 palette[2^D]                     # 0x0RGB
bitplane 0 … bitplane D−1            # each (W / 8) × H bytes, rows top to bottom, MSB leftmost
```

- Pixel colour index = Σ bit(plane *d*) × 2^*d*
- Dimensions and depth are not stored. They differ between issues (10.2, 10.4) and MUST come from the issue profile (3.3)
- Modules are standard 31-instrument Protracker files (`M.K.`) [I]

### 10.4 Issue 20 contents [V]

Same 6-slot layout and role order as issue 21. All 3 screens are low resolution:

| # | Packed | Unpacked | Content |
|---|---|---|---|
| 0 | 72,732 | 96,842 | Protracker module "zeus" |
| 1 | 13,532 | 51,264 | Screen: "LSD Presents", 320 × 256, 32 colours |
| 2 | 14,184 | 51,264 | Screen: "Grapevine Issue 20" title (signed Dark/TRSI), 320 × 256, 32 colours |
| 3 | 19,092 | 51,264 | Screen: PD notice (release date 10.10.94), 320 × 256, 32 colours |
| 4 | 45,828 | 78,280 | Protracker module "c_1" |
| 5 | 56,492 | 107,534 | Protracker module "mag3" |

## 11. Viewer executable

### 11.1 Hunk structure, issue 21 [V]

`GV21` is an AmigaDOS load file (`HUNK_HEADER` 0x3F3) with 5 hunks:

| Hunk | Type | Memory | Size (bytes) | File offset of data |
|---|---|---|---|---|
| 0 | CODE | any | 32,524 | 48 |
| 1 | DATA | chip | 104,312 | 39,016 |
| 2 | DATA | any | 77,600 | 143,364 |
| 3 | DATA | any | 75,316 | 221,128 |
| 4 | BSS | any | 160,280 | n/a |

### 11.2 Text fonts [V]

The glyphs form a table in hunk 2. Each glyph is 8 rows; each row is a `u16` with the pattern in the **low** byte, and the high byte is unrelated data. Glyph *g* starts at file offset 143,645 + 16*g*.

12 fonts sit in the table **unevenly spaced** (the fonts are not all the same length). Each font starts with a blank space glyph for character 32:

| Font *f* | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Start glyph *S_f* | 32 | 127 | 222 | 317 | 412 | 507 | 602 | 697 | 793 | 889 | 985 | 1081 |

Each glyph row is a 16-bit word; glyph *g* starts at hunk 2 offset 280 + 16*g* (file offset 143,644 + 16*g*). The pattern (low) byte of row *y* of font *f*, character *c* (32 ≤ *c* < 32 + *S_{f+1}* − *S_f*), is at:

```
file offset = 143,645 + 16 × (S_f + c − 32) + 2 y
```

- Fonts 0–6 have 95 glyphs (codes 32–126). Fonts 7–10 have 96 (codes 32–127). Font 11 runs to glyph 1176, also 96 [V, from the blank glyphs at the listed starts]
- Glyphs 1–31, and from 1183 onwards, are not text fonts: they look like large title-font fragments and other graphics [U] (OQ-5)

- Font 0 is a Topaz-style sans-serif and font 1 is italic, matching AdItor's "A standard, B italic" [V by inspection]
- Selector `C` + *f* selects font *f* (`C` = font 0 … `N` = font 11): the font pointers loaded by the dispatcher (0x21C8–0x22A8) are exactly the start glyphs in the table above [C]
- Some fonts replace codes 0x5B–0x60 with symbols such as £ and arrows [V by inspection]

### 11.3 Other embedded data (issue 21)

| Item | Location | Status |
|---|---|---|
| Copper list (display set-up) | Start of hunk 1 | [V] |
| Control-panel button graphics (2 panels, multiple bitplanes) | End of hunk 1 | [V] present; layout [U] |
| 4 × 4 and 8 × 7-cell title font glyphs ("GRAPE…", digits) | Hunk 2 | [V] present; layout [U] |
| Copy of `GrapevineHeaders` | Data hunks | [V] |
| Protracker replayer ("Protracker MusicInt") | Hunk 0 | [V] |
| IFF ILBM parser (`FORM ILBM BMHD CMAP BODY`) | Hunk 0/data | [V] strings present |
| UI strings ("Page 00 of 00", "000 - ", "00:00.00", disk-swap prompts, save-article banner) | Data hunks | [V] |

### 11.4 Issue 20 executable [C]

`GV20` is crunched. Its load file has no `HUNK_END` between its empty hunks; a reader MUST let a new CODE, DATA or BSS block close the previous hunk, as `LoadSeg` does [V]. It declares 7 hunks: a 72-byte stub (identical to AdItor's), four **empty** CODE/DATA hunks whose header sizes reserve the real hunks' memory (0x1FC3, chip 0x65E1, 0x4CBF, 0x4AE0 longwords), the BSS hunk (0x9C86) and a final CODE hunk of 59,296 bytes holding the decruncher and the packed data.

**Decruncher** (final hunk, offsets within it):
- Header at 0x1F0: `u32` unpacked size (295,566), `u32` packed size (58,792). Packed data follows at 0x1F8 and is unpacked **backwards and in place**, starting from the end of both regions
- The bit stream is read backwards in 16-bit words (0xE8). Each block starts with two Huffman code tables (0x120: up to 16 code-length counts, then symbols of 9 and 4 bits) and their decoding limits (0x158), followed by a 16-bit symbol count (0x6A)
- A symbol with bit 8 set is a literal byte. Otherwise it is a match length *n* (copy *n* + 3 bytes); a second symbol *k* from the distance table gives the distance (1 << *k*) | (*k* bits), with *k* = 0 meaning a 1-bit distance (0x7C–0xAC)
- After each block, one bit says whether another block follows (0xB0)
- The unpacked stream holds each hunk's data in turn (longword counts in a table at 0x1DC), then the relocations: per hunk, `u16` hunk number (negative = end), then groups of `u16` count + `u16` target hunk + count × `u16` deltas (0 = a `u32` follows), each delta ×2 added to a running offset (0x18C–0x1D6)
- Reference implementation: `tools/gv20unpack.py`, `tools/gv20build.py` (rebuilds a normal load file)

**Result:** the code hunk is byte-identical to `GV21`'s except for the 1,043 bytes of relocated addresses; relocation counts are identical. Per-issue viewer offsets:

| Item | `GV21` | `GV20` |
|---|---|---|
| Hunk 2 glyph data (fonts, symbol sets, enlarged fonts, bit-reversal table) | as 9.1–9.4, 11.2 | identical offsets |
| Embedded index `GART` (12.4) | hunk 2 + 0x1052E, 0x208A bytes | hunk 2 + 0x1052E, 0x2466 bytes |
| Status string buffer | hunk 2 + 0x12E04 | hunk 2 + 0x131E0 |
| Panel pointer table (12.5) | hunk 1 + 0x15C10 | hunk 1 + 0x15C1C |
| Panels | hunk 1 + 0x15C18, 0x179C8 | hunk 1 + 0x15C24, 0x179D4 |
| Main copper list | hunk 1 + 0x0 | hunk 1 + 0x0 (12 bytes longer) |
| Page bitmap / status strip | hunk 1 + 0xA90 / 0x688 | hunk 1 + 0xA9C / 0x694 |

Issue 20's panel artwork, panel palette and index differ from issue 21's [V]. A reader MUST take them from the issue's own executable.

## 12. Original viewer behaviour

This section comes from the in-magazine *Help!* article [V as documentation; I as implementation].

### 12.1 Navigation

| Action | Mouse | Keyboard |
|---|---|---|
| Index | Panel button | Del, F1 |
| Help | Panel button | Help, F2 |
| Previous / next page | Panel arrows; click the far left / right edge of the page | Cursor left / right (hold to repeat) |
| First page | Right button on left arrow, or on the left page edge | F7 |
| Last page | Right button on right arrow, or on the right page edge | F8 |
| Go to page | Panel button, then type a number | F9, number, Return. An empty or invalid number cancels |
| Previous / next article | Left button on panel up / down arrows; hold the right button to scroll, then click the centre square to load | Cursor up / down to scroll the article number, Return to load |
| Load article by number | Click a title in the index | Type the number (main or keypad), Return |
| Switch control panel | Panel button | n/a |

### 12.2 Functions

- **Output** (F4): print page, print article, or save article (on-screen 2-column layout, then a 1-column copy, with a fixed banner). Options: form feeds, printer-ready check, include or exclude graphics. Printouts leave blank space where clipart goes
- **Music** (F5): choose one of the 3 modules or none
- **Colour on/off** (F6): turns coloured text off; clipart is hidden while off. Pictures stay in colour
- **Search**: one article or all; matches show as flashing capitals, and the search can be continued
- **Quit** (F10)
- **Errors**: a read/write error returns to the index. Missing disks bring up "PLEASE INSERT GRAPEVINE ISSUE 21 DISK #n IN ANY DRIVE"

### 12.3 Screen layout [C]

The viewer drives the display with its own copper lists (`GV21` hunk 1). Display window: DIWSTRT 0x2C79, DIWSTOP 0x2DD7, i.e. PAL lines 44–300.

**Main viewer screen** (copper list at hunk 1 + 0x0000, set up at 0x021C–0x0396):

| PAL lines | Band | Mode | Bitmap source |
|---|---|---|---|
| 40–41 | Separator bars | Colour changes only | n/a |
| 44–55 | Status strip | Hires 640 px, 1 bitplane | hunk 1 + 0x688 (80 bytes per row) |
| 56 | Gap | Bitplanes off | n/a |
| 57–261 | Page | Hires 640 px, 3 bitplanes (8 colours, the article palette) | hunk 1 + 0xA90, planes 0x4010 apart (640 × 205) |
| 262 | Gap | Bitplanes off | n/a |
| 263–300 | Control panel | Lores 320 px, 5 bitplanes (32 colours) | Selected by panel number (hunk 3 + 0x1E4C) from the pointer table at hunk 1 + 0x15C10; planes 0x5F0 apart (320 × 38) |

- The panel band has its own 32-colour palette, set by the copper on line 262 (colours 1–15 and 20–31 are constants in the copper list; the remaining entries are set by code)
- The mouse pointer is sprite 0, from the pointer at hunk 2 + 0x103A2
- The article-pad arrows are not in the panel artwork: 0x3B88–0x3C4E copies a 16 × 9, 5-plane image for each into the shown panel (0x3B5A), at panel offsets 0x22B (left), 0x22E (right), 0xC5 (up), 0x3BD (down). Each has a lit image (hunk 2 + 0x48, 0xA2, 0x1B0, 0x20A) and a blank "dim" one (0xFC, 0x156, 0x264, 0x2BE), so an arrow only appears when its move is possible: left when the page isn't the first, right when a later page exists, up when an article (not the index) is selected, down when a later article exists
- Index screen: the linked line under the mouse is highlighted by inverting bitplane 0 over 9 full-width rows at page row 3 + 9*r* − 1, and un-highlighted when the mouse moves on (0x39AE–0x3AE2). The mouse-to-line mapping is (*y* − 3 − 0x38) / 9
- Intro screens each wait for a left click or Return (0x1278)
- When an article opens, the page background steps from the previous article's colour to the new one, then the status text steps from black to 0xFFF in +0x111 steps, one step per two frames (0x4032, 0x4098, 0x5C12–0x5C48)

**Intro screens** (copper list at hunk 1 + 0x0238, installed at 0x01FC): lores 320 × 256, 5 bitplanes, from hunk 1 + 0xAD0 with planes 0x2800 apart. This matches issue 20's screens directly; issue 21's two hires screens (10.2) imply a variant setup [I].

### 12.4 Index screen [C]

- In index mode the viewer copies a **pre-built `GART` article embedded in `GV21`** (hunk 2 + 0x1052E, 0x208A bytes) and displays it like any article (0x5B70–0x5BB6). Its `TEXT` is 705 lines, with its own palette and clip (`gv.gpk`)
- Entries are full-width lines of the form `{0 NNN: Title … Author }NNN`. NNN is the displayed number, 0-based across all sections (`000: Index`, `001: Help`, … section 2 starts at 011). Clicking line *r* of the left column opens article (link − 1); a link of 0 is inert (0x0936–0x098A)
- Clicking an index line saves the index page (hunk 3 + 0x1E54, at 0x0956); returning to the index restores it (0x5BBE), so the Index button goes back to the page the reader left from
- The index is therefore issue-specific content inside the executable. For issue 20 it must be recovered from the decrunched `GV20` (OQ-17)

### 12.5 Control panels and hit areas [C]

Two 320 × 38 lores panels, 5 bitplanes each, at hunk 1 + 0x15C18 and 0x179C8 (pointer table at hunk 1 + 0x15C10). Panel palette: copper colours 1–31 set after the WAIT for line 262 (hunk 1 + 0x190–0x1F8), including 16–19 (in issues 19–21 these equal the sprite colours 0x00F, 0x000, 0x77F, 0xAAF, but each viewer sets its own: GV14 0x000, 0x020, 0xFFF, 0xAAA) [C]; colour 0 black.

| Panel | Button 1 | 2 | 3 | 4 | 5 | 6 |
|---|---|---|---|---|---|---|
| 1 | Help | Goto | Page back | Page forward | Index | Other panel |
| 2 | Search | Output | Music | Colour on/off | Quit | Other panel |

Mouse hit rectangles (mouse x in lores pixels 0–319; y in the viewer's line units, where the page band is 56–260), from the dispatcher at 0x098E–0x1148:

| Area | x | y |
|---|---|---|
| Buttons 1–6 | 4–46, 50–91, 95–136, 140–180, 186–226, 230–272 | 267–293 |
| Article pad up / down | 295–304 | 267–274 / 286–293 |
| Article pad left / centre / right | 284–293 / 295–303 / 305–314 | 276–284 |
| Page edges back / forward | ≤ 20 / 294–317 | 56–260 |

The page edges and page buttons step one page; with the right mouse button held (POTINP bit 2) they jump to the first or last page.

**Status strip** (12 lines, 1 bitplane, hires, hunk 1 + 0x688): text in font 2 (`E`), drawn at strip row 0. Left: `NNN - <title>` (hunk 2 + 0x12E04); at byte 0x42 (x = 528): `Page NN of NN` (0x392A). Colours (0x40A0–0x40E6, 0x5C2A): strip background = page colour 0 stepped twice towards black; the 1-pixel rules on lines 40 and 55 = page colour 0 stepped four times towards white; strip text fades up to 0xFFF. A step moves each RGB nibble one unit towards the target (0x40EE)

### 12.6 Requesters [C]

Requesters are data: each definition (hunk 3) holds a `u32` pointer to a **box**, a `u32` (unused here), a `u32` pointer to a **text list** and, at +12, a `u16` maximum input length. They are drawn by 0x74E4–0x7D8E:

- The page band becomes a cleared 640 × 200, 3-bitplane screen (planes 0x3E80 apart) with palette `444 FFF 222 888 000 FFF 888 000`; the strip and rules take the matching greys
- **Box:** `u16` *W*, `u16` *H*, then rows of *W* tile codes; a 0xFF after a row starts the next row half a tile (8 rows) higher; a 0 ends the box. Tiles are 16 × 16, 2 bitplanes, from a 35-tile sheet in hunk 3 (row stride 0x46, plane 1 at +0x460). The box is centred: x byte = ((80 − 2(*W* − 1)) / 2) & ~1, y row = ((0xB9 − 16(*H* − 1)) & ~1) / 2
- **Tile codes with behaviour:** 0x10/0x11 radio button off/on; 0x15/0x16 checkbox off/ticked; 0x12–0x14 text field (typed text drawn from the field tile + 4 rows + 2 bytes); 0x0A–0x0C button left/middle/right
- **Text list:** zero-terminated strings, ended by an empty one. Each is centred in the box and drawn into bitplane 2 starting 4 rows below the box top: in font C, 8 rows per line; or, if it starts with 0xBA, in the double-size font (hunk 2 + 0x5D68), 16 rows per line

| Requester | Definition (`GV21` / `GV20`, hunk 3) | Contents |
|---|---|---|
| Quit | 0x1181A / 0x11D5A | OK TO QUIT GRAPEVINE? — OK, CANCEL |
| Music | 0x118E0 / 0x11E20 | SELECT MUSIC — 4 radio buttons (3 tunes; "I have to go now. My giraffe is on fire." = off) — OK |
| Search | 0x11BC8 / 0x12114 | ENTER TEXT TO FIND — checkbox SEARCH ALL ARTICLES — 24-character field — OK, CANCEL |
| Go to page | 0x11CB6 / 0x12202 | ENTER PAGE NUMBER — 2-digit field — OK, CANCEL |
| Message | 0x11D74 / 0x122C0 | ERROR — message line (copied in by 0x7416) — OK |
| Not found | 0x11EA2 / 0x123EE | Search string not found — OK |
| Printing / Saving | 0x11FAA, 0x11FBC / 0x124F6, 0x12508 | PRINTING / SAVING ARTICLE — progress bar — CANCEL |
| Output | 0x120A2 / 0x125EE | OUTPUT ARTICLE — checkboxes CURRENT PAGE ONLY, WRITE TO DISK, SEND FORMFEEDS, CHECK PRINTER READY, PRINT TEXT, PRINT GRAPHICS — CONTINUE, CANCEL |
| Continue search | 0x1227C / 0x127C8 | OK TO CONTINUE GLOBAL SEARCH? — OK, CANCEL |
| Searching | 0x12342 / 0x1288E | SEARCHING — progress bar — CANCEL |

The code hunk is identical in both viewers, so a reader finds each definition through the address operand of the instruction that uses it (operands at hunk 0 + 0x0E4A music, 0x10A6 go to page, 0x116E quit, 0x41B4 output, 0x43A2 saving, 0x43B8 printing, 0x50E6 continue, 0x50F8 searching, 0x510E search, 0x517A not found, 0x747A message; tile sheet 0x7A5E).

## 13. Web recreation requirements

### 13.1 Architecture

- **R1** The recreation MUST work in 2 stages:
  1. an offline **extractor** that reads ADF images and writes static assets
  2. a static browser **viewer** that reads only those assets
- **R2** The extractor MUST implement sections 3–10 and MUST fail with a clear message on any magic, length or bounds violation. It MUST NOT emit partial assets silently
- **R3** The extractor MUST be driven by an issue profile (3.3) and MUST write, per issue:
  - `index.json`: sections, titles, disk numbers, availability
  - per article: `text` (unpacked bytes, as a byte-exact array or base64), `palette` (both sets), `clips` (slot → clip id), `misc` (4 or 6 bytes, raw), `pagePalettes` (page number → 8 colours, decoded from `LOCL` per 7.6; empty if `LOCL` is missing or all zero) and `locl` (raw, kept for re-analysis)
  - per picture article: each `KLIP` picture as a PNG, in `PINF` order, with its key
  - clipart: 1-bit PNG, or JSON bitmaps
  - fonts: the 12 fonts per 11.2, each with its actual glyph count, or the fallback from 11.4 where the issue's executable isn't decoded
  - screens: PNG
  - modules: the original files
- **R4** Article text MUST be carried byte-exact to the viewer. Control codes MUST be interpreted in the viewer, not rewritten by the extractor, so that corrections to [I] rules need no re-extraction
- **R5** If an issue is extracted from disk 1 alone, the viewer MUST still show the full index from `GrapevineHeaders`, with section-2 entries marked unavailable

### 13.2 Rendering

- **R6** Pages MUST be drawn on the 640 × 205 page bitmap of 9.2 (3 bitplanes, lines 9 pixels apart, starting at row 3), using the extracted glyphs at native size. The whole screen (12.3) MUST be scaled by whole numbers with nearest-neighbour sampling
- **R7** Each page's palette MUST be its `LOCL` page palette if it has one (7.6), and otherwise the article's `PALT` set A. Only colour 7 flashes; the other colours MUST stay fixed even where set B differs (7.4). Colour 7 MUST flash:
  - with `PALT`: between A7 and B7
  - with a page palette: between that palette's colours 7 and 0, until OQ-2 is resolved

  The flash period SHOULD be about 0.5 s until OQ-7 is resolved
- **R8** Control codes MUST be handled exactly as 9.3 describes, including the per-column reset, per-line toggles, the occupancy map, and drawing an unrecognised selector as an ordinary character
- **R9** Clips MUST be drawn per 9.4 and MUST NOT affect text layout
- **R10** "Colour off" MUST draw all text in colour 1 and hide clips

### 13.3 Behaviour

- **R11** The viewer MUST provide the navigation of 12.1 with the original semantics: left- and right-button actions, page-edge clicks, hold-to-repeat, and article number entry. Browser-reserved keys (F1, F5, F10) MAY be remapped, and alternatives MUST be documented on screen. On touch screens, tap MUST act as the left button and long-press as the right button
- **R12** The viewer SHOULD provide search (12.2). It MAY provide plain-text export. It need not support printing
- **R13** Music SHOULD play through a JavaScript Protracker player and MUST NOT start without a user gesture
- **R14** The viewer SHOULD show the 3 screens from 10.2 in the original order: LSD, title, PD notice, then the index [I]

### 13.4 Conformance

- **R15** The extractor MUST reproduce every [V] test vector in 7.8, 7.9, 7.10, 8.4, 10.2 and 10.4, plus the issue-wide totals in 7.1 (variant counts), 7.6 (`LOCL` usage) and 9.3 (code counts)
- **R16** Rendering accuracy SHOULD be validated against screenshots of the original viewer when any become available (OQ-1). Until then, layout facts MUST cite the program evidence they come from

### 13.5 Multi-issue and damaged data

- **R17** Articles recovered from outside an articles file's own table (section 6) MUST be shown, and MUST be marked in the index as recovered
- **R18** Picture articles (7.7) MUST show each picture as a page, scaled to the page area without distortion, until OQ-14 settles the original's presentation
- **R19** Supporting a new issue MUST NOT need code changes beyond a new profile, unless that issue's disks use a format feature not in this specification

### 13.6 Original interface (decision of 2026-12-14)

- **R20** The viewer MUST recreate the original screen of each issue, pixel for pixel: page area, control panels (both, with their button states), status line and index screen. It MUST NOT substitute a common modern interface
- **R21** Interface graphics MUST come from the issue's own data (its executable, or `GrapevineStuff`) via the issue profile, because they differ between issues. Where an asset can't yet be decoded, it MAY be taken from a reference capture of the original (OQ-1) and logged as a deviation
- **R22** Requesters (go to page, music, output, search, quit, disk prompts) MUST follow the original layout and wording. Functions that can't work in a browser (printing, the printer-ready check, form feeds) MUST be shown as in the original and MAY be disabled with an explanation, logged as deviations
- **R23** Music choice MUST be per issue, from that issue's own modules

## 14. Open questions

| ID | Question | Resolve by |
|---|---|---|
| OQ-1 | *Resolved in 0.9:* screen layout, status strip, index and requesters all recovered from the code (12.3–12.6) | n/a |
| OQ-2 | *Partly resolved in 0.2: `LOCL` is a per-page palette table (7.6).* Still open: the role of bytes 16–31 of each palette slot (a flash set?), and how colour 7 flashes on such pages | Disassembly; emulator, *Advert Editor Adverts* |
| OQ-3 | Page count when `m0` and the text's line count disagree; whether trailing blank pages are shown | Emulator ("Page *x* of *y*") |
| OQ-4 | *Resolved in 0.5 (9.4):* bits 5–6 of the clip selector give mirror / flip / both | n/a |
| OQ-5 | *Largely resolved in 0.5 (9.3):* title-font strips located. Still open: exact row strides of the double-width and `O` strips, to be confirmed by rendering | Render the strips |
| OQ-6 | *Resolved in 0.5 (9.1):* bytes ≥ 0x80 use the Latin-1 or CP437 symbol sets; control bytes below 0x20 end the line | n/a |
| OQ-7 | *Resolved in 0.6:* 41 frames per state (7.4) | n/a |
| OQ-8 | *Resolved in 0.10:* `m1` = skip page 0 (pictures); `m2` = no flashing (7.5) | n/a |
| OQ-9 | *Resolved in 0.2/0.3:* every article is a GART container. Adverts are text pages with per-page palettes; pictures use `PINF`/`PICS` (7.7). Why the viewer has IFF ILBM parsing (the screens are raw, pictures are `KLIP`) is still unexplained; possibly for the print/save-graphics function | Disassembly |
| OQ-10 | Index numbering base (0 or 1) and how the 2 sections are presented | Emulator |
| OQ-11 | *Resolved in 0.5:* fonts are selected by `C`–`N`, not `A`–`L` | n/a |
| OQ-12 | *Resolved in 0.5:* `M` and `N` are fonts 10 and 11; `b` selects the CP437 symbol set | n/a |
| OQ-13 | *Resolved in 0.5:* only the `{` is dropped; the selector is drawn as an ordinary character | n/a |
| OQ-14 | How picture pages are shown: the meaning of `PINF` keys 0, 2, 4, 6; low resolution in a high-resolution page; page count | Emulator, issue 20 *Checkmate: part 1* |
| OQ-15 | *Resolved in 0.6:* `L` = lores (7.7) | n/a |
| OQ-16 | Whether the issue 20 viewer listed or loaded the 2 articles that are missing from the file's own table (5.5) | Emulator, issue 20 index, end of section 2 |
| OQ-17 | *Resolved in 0.7 (11.4):* `GV20` decrunched; offsets tabulated | n/a |
| OQ-18 | *Resolved in 0.6:* `{0` is the index link code; the `}`→`:` mode is index mode | n/a |

## 15. Reference implementation (non-normative)

The prototype Python modules in `tools/` implement sections 3–8 and 10:

- `adf.py`: OFS/FFS extraction
- `pp.py`: PowerPacker decoding
- `gart.py`: index and GART parsing
- `gpk.py`: ClipStore and GPK decoding
- `png.py`: minimal PNG writer

They are prototypes and do not yet meet R2's error-handling requirements.

## 16. Sources

- `adf/grapevine20-1.adf`, `adf/grapevine20-2.adf`, `adf/grapevine21-1.adf`, `adf/grapevine21-2.adf`: primary evidence
- *Help!* article, Grapevine 21 (articles file 1, entry 0): viewer behaviour
- *How To Draw Grapevine Clipart* and *Plans for Grapevine* (same file): clipart and future-format notes
- `Aditor/AdItor.doc.pp` (AdItor 1.0b documentation, Shagratt of LSD): editor codes, palette flashing, fonts

## 17. The older generation: issues 8–13

Issues 8–13 (1992) use an earlier version of the same viewer program and different data files. Everything in this section is [C] from the disassembled `gv13` (and, where stated, `gv8`–`gv12`) unless marked otherwise. Issues 1–7 are different programs and are out of scope.

### 17.1 Media and profiles

| Issue | Disks | Viewer | Articles files | Stuff | Notes |
|---|---|---|---|---|---|
| 8 | 1 | `gv.exe` | `GrapevineArticles` | `GrapevineStuff` (1 tune) | |
| 9 | 2, booted separately | `gv91`, `gv92` | `GrapevineArticles1`, `…2` | `GrapevineStuff#1`, `#2` (1 tune each) | Both volumes are named `Grapevine 9` |
| 10 | 3, booted separately | `gv10a`–`c` | `GrapevineArticles#1`–`#3` | `GrapevineStuff#1`–`#3` (1 tune each) | |
| 11 | 2 | `gv11` | `#1`, `#2` | `GrapevineStuff` (3 tunes; title screen 640 × 256 × 4) | |
| 12 | 3 | `gv12` | `#1`–`#3` | `GrapevineStuff` (3 tunes) | Has a `GrapevineHeaders` of unknown, apparently encrypted, form; not read |
| 13 | 3 | `gv13` | `#1`–`#3` | `GrapevineStuff` (3 tunes) | |

- There is no `ClipStore`. Issues 9 and 10 put a separate magazine on each disk, with its own viewer, Stuff file, articles and index ("to load disk two, reset your machine and insert the disk"); a reader MUST treat each such disk as its own profile.
- Stuff blobs have the layout of 10.1. Their streams begin with `PP20`, or (issues 8–10) with the four bytes `19 CC E7 A2` or `????` in place of the magic; the stream after the magic is unchanged (4.1).
- The viewers are crunched with the plain-LZ cruncher of 11.4. The hunk-size table is the *n* longwords immediately before the decruncher header, where *n* is the number of hunks the load file declares besides the stub and the packer (4 in `gv8`–`gv12`, 5 in `gv13`, whose fifth is a BSS hunk with a zero entry).

### 17.2 Article records

The articles file is a table as in section 6 (u16 *C*, then 48-byte entries), but each record is one of:

- **`TXT!`**: the four bytes `TXT!` followed by a PowerPacker stream body (efficiency table, data, trailer), i.e. a PowerPacker stream with `TXT!` in place of `PP20`. It unpacks to the article text (9.1 byte conventions; issue 13 texts use only LF).
- **`GFX!`**: u16 *n* (pictures), then *n* × (u32 offset, u32 length) relative to the record start. Each picture is a `PP20` stream that unpacks to: u16 planes *D*, u16 hires flag (0/1), 32 colour words, then *D* planes of 200 rows, 40 bytes per row (lores, 320 px) or 80 (hires, 640 px).

In `gv13` the table holds one entry past the *C* − 1 counted ones, "Secret Article", opened only by the key sequence in 17.5.

### 17.3 Page renderer (`gv13` 0x1E0E, glyphs 0x2738)

- The page bitmap is 4 planes of 80 × 256 bytes, 0x5000 apart and contiguous; 200 rows are shown. Planes 0–2 hold the colour bits, plane 3 marks flashing pixels.
- A page is 2 columns of 22 lines at a 9-row pitch, the first line at row 3; the left column starts at byte 0, the right at byte 40. Page *p* draws the left column from the column-start table entry 2*p*, then the right column continuing from where the left one stopped.
- **Pagination**: *L* = number of bytes below 0x20 in the text. A column-start pointer is recorded every 22 terminators; pages = ⌊(*L* − 1) / 44⌋ + 1.
- **Lines**: a byte below 0x20 ends a line; a NUL straight after a line end ends the column. There is no clipping: a line longer than its column runs on to the right (and past byte 80 wraps to x = 0 one pixel row lower). Authors rely on this for full-width lines.
- **Glyphs** are written with byte stores into the planes whose colour bit is set, and into plane 3 if flashing; other planes are left as they are (no occupancy map). Normal glyphs: 16 bytes each, 8 rows, pattern in the odd bytes. Bytes ≥ 0x80 use the 18-byte, 9-row symbol glyphs of the current symbol set.
- **Codes** (`{` + selector):

| Code | Effect | Scope |
|---|---|---|
| `1`–`6` | Ink colour | Reset to 1 at each column start |
| `7` | Flash on/off | Reset at each line start |
| `8` | Toggle default font ↔ second font | Line |
| `9` | Double height: the current font with each row doubled (16 rows) | Line |
| `A` | Double width (strip of 2-byte glyphs, 16 rows, row stride 0xC0; `{9{A` uses a second strip). Each glyph takes 2 cells and consumes the next byte; a space followed by a printable byte takes 1 cell and draws nothing (signed byte compares) | Line |
| `B`, `b` | Symbol set Latin-1 / CP437. The letter is then drawn as well (the text pointer isn't advanced) | Column |
| `C`–`I` | Fonts 0–6 | Line |
| `0` | Index link: scan up to 79 bytes for `}`, skip repeated `}`, read 3 digits into the line's link slot. Without a `}` the `0` is drawn | — |
| `{` | A literal `{` | — |
| other | The `{` is drawn, then the selector as an ordinary character | — |

  `}` is always drawn as `:` (except in double width).
- **Palette**: fixed per viewer, 20 words for colour 0–19 (colour on), with a mono set for "colour off". Colours 8 + *c* equal *c* (flashing ink), except 8 and 15 = 0. Every 41 frames colours 9–14 are XORed with a 6-word table, so flashing pixels alternate between their ink and black.

### 17.4 Screen and interface (`gv13`)

- **Layout**: lines 40–43 black; 44–54 status strip (background 0x008; text 0xFFF from a 1-plane bitmap, rows 0–7 on lines 46–53); 55 page colour 0; 56–255 page (hires, 4 planes) or picture; 256–262 black; 263–299 control panel (lores, 5 planes; COLOR00 = 0x000; panel palette from the copper, last write wins); 300 black.
- **Status strip**: left, `NNN - ` and the 40-character title of the selection (`000 - Index`; `NNN - No such page` past the end); right at byte 66, `Page NN of NN` (two digits each, mod 100). Drawn with the page renderer in the default font.
- **Index**: plain text embedded in hunk 2 (`gv13`: 0x599E, 0x94B4 bytes, 31 pages), drawn by the page renderer. The line under the pointer is highlighted by inverting plane 0 across the full width for 9 rows from row 3 + 9*L* − 1 (*L* = (*y* − 56) / 9), when its link slot is non-zero. Clicking it saves the index page and opens global article NNN − 1. Global numbers run across the disks in order.
- **Panels**: two, switched by "Other". Hit rectangles as in 12.5. Panel 0: Help, Goto page, First page, Last page, Index. Panel 1: Print (left button article, right button page), Save, Music, Colour on/off, Quit. Print and Save act on text articles only.
- **Pad**: left/right turn pages (right button: first/last); the page edges do the same. Top square: left button loads the next article, right button steps the selection +1 without loading; bottom square: left button loads selection − 1 (article 0 → index), right button steps −1 (minimum: index). Centre loads the selection. Arrows (`gv13` 0x23AA) copy 4 of each image's 5 planes: left/right 11 rows, top/bottom 9 rows. Left lit when page > 0, right when page < last, bottom when selection ≥ 0, top unless the selection is the last article of its disk (disk 1 always lit).
- **Keys**: F1/Del index, F2/Help help, F3 print article, Tab print page, F4 save, F5 music, F6 colour, F7/F8 first/last page, F9 goto page, F10 quit, Up selection +1, Down selection −1, Left/Right page, Return load the selection. Digits roll a 3-digit article number into the strip (selection = NNN − 1).
- **Requester boxes** (0x24D0) are drawn over the page in the colour palette: white interior (plane 0 set, planes 1–3 clear), a black-gapped white outline, and the text drawn by the page renderer with plane 0 inverted (black on white; `{2` red, `{4` blue). Geometry (x byte, y row, width − 1, height − 8): music (20, 80, 40, 80), quit (27, 80, 27, 50), goto (28, 100, 24, 50). Return acts as a click at the pointer.
  - *Music*: rows of 9 lines from line 161, x 85–235: one per tune, then "kill the noise" (music off). Choosing restarts the tune and shows the index.
  - *Quit*: OK only at x 152–173, y 161–166; anything else cancels.
  - *Goto page*: keyboard only, pointer hidden; up to 2 digits, Backspace clears, Esc cancels; an empty or out-of-range number cancels.
- **Save / print**: plain text: a banner, then each page as 22 rows of the left column (codes removed, `}` → space) padded to 40 plus the right column, each page followed by 80 `-`; save appends a one-column copy.
- **Intro** (`gv13`): notice, presents, title screens (Stuff blobs 3, 1, 2), each fading in from and out to white; tune 0 starts with the presents screen. There are no fades between articles.

### 17.5 Hidden article

In `gv13`, Esc followed by `ho ho ho` and Return opens the table's uncounted last entry ("Secret Article", 17.2). The strip then reads `071 - No such page`.

### 17.6 Viewer generations (issues 8–12)

The `gv8`–`gv12` viewers are earlier builds of `gv13` and differ as follows. `gv92` is `gv91`'s code and `gv10b`/`gv10c` are `gv10a`'s, at other hunk-2 offsets. The per-viewer offsets are tabulated in the code (`src/render/oldpage.ts`, `oldscreen.ts`, `src/app/oldviewer.ts`).

| | gv8 | gv9 | gv10 | gv11, gv12 | gv13 |
|---|---|---|---|---|---|
| Codes | 1–9 | 1–9 | 1–9, `A` | as gv13 (`B`/`b` consume the letter) | 17.3 |
| Fonts | one 224-glyph font (0x20–0xFF); bytes ≥ 0x80 drawn from it; `{8` toggles a second | same | same | 7 fonts + symbol sets | 7 fonts + symbol sets |
| `}` draws as | space | space | space | `:` | `:` |
| Panel planes | 4 (BPLCON0 0x4200) | 4 | 5 | 5 | 5 |
| Pad arrows (at, rows) | 0x203/0x206 × 13, 0x9D/0x3E5 × 11 | same | same | same | 17.4 |
| Next-article square | **bottom** | top | top | top | top |
| Top arrow lit | selection < max | same | same | selection < 100 (gv11) / 41 (gv12), or not last on its disk | < 70, or not last on its disk |
| Panel 0 | Index, Help, First, Last, Goto | Help, Goto, First, Last, Index | same | same | same |
| Panel 1 button 3 / F5 | Sound on/off (pauses and resumes the one tune) | same | same | tune requester | tune requester |
| Print page (right button, Tab) | no | no | no | yes | yes |
| Help article | 1 | 1 | 0 | 0 | 0 |
| Index hover | per column (x ≥ 160 = right), 40-byte bar | per column, 36-byte bar | full width | full width | full width |
| Index page remembered | no | yes | yes | yes | yes |
| Goto cursor mark | 0xAF | 0xAF | 0xAF | `-` | `-` |
| Banner bytes | 0x199 | 0x197 | 0x199 | 0x199 | 0x199 |
| Secret phrase | `recoded` | `party` | `bust` | `quartz` / `bastard` | `ho ho ho` |

- In 8–10 the navigation is bounded by *max*, the last counted article: next loads current + 1 while current < max, previous loads current − 1, and Up/Down step the selection within −1…max. Their secret phrase raises *max* by one, so the secret becomes an ordinary last article with its own title.
- `gv11` numbers disk 2 from global 99 (globals 95–98 are a gap; the index has no links 096–099), and its stepping skips the gap (94 ↔ 99).
- The intro order in all of 8–13 is notice (blob 3), presents (blob 1), title (blob 2). `gv11`'s title screen is 640 × 256 × 4.
- Each disk of issues 9 and 10 indexes only its own articles; link NNN opens that disk's article NNN − 1.

## 18. The earliest viewer: issues 5–7

Issues 5, 6 and 7 (1991–92) use the earliest version of the viewer: one disk, a folder holding the viewer and `GRAPEDATA*.BIN` data files. [C] from the disassembled `GRAPEVINE5.EXE` and the unpacked issue 6/7 `grapevine.exe`, unless marked otherwise. gv6 is gv5 plus a password prompt and music loaded from a data file; gv7 differs from gv6 only in the data-file selection and the status-bar colour.

### 18.1 Media

| Issue | Folder | Viewer | Articles | Intro and music | Volume |
|---|---|---|---|---|---|
| 5 | `grapevine5` | `GRAPEVINE5.EXE`, plain load file | `GRAPEDATA1.BIN` (1–50) | `GRAPEDATA2.BIN` (2 screens); module in the viewer | `GRAPEVINE (THE BEST UK MAG)` |
| 6 | `GRAPEVINE6` | `grapevine.exe`, PowerPacker executable | `GRAPEDATA1.bin` (1–59) | `GRAPEDATA2.bin` (2 screens + module) | `GRAPEVINE6-THE-MAGAZINE` |
| 7 | `GRAPEVINE7` | `grapevine.exe`, PowerPacker executable | `GRAPEDATA0.bin` (1–83), `GRAPEDATA1.bin` (84–88) | `GRAPEDATA2.bin` | `GRAPECUCUMBER7` |

- **PowerPacker executable**: hunk 0 is a 0x224-byte stub ending in `NF` + 2 bytes; its offset-width table is at +0x21C and the crunched length *C* at +0x20 (the immediate of `adda.l #C,a0`). Hunk 1 holds the PP20 stream body (4.1 without the magic and table). It unpacks to an ordinary load file (memory flags in bits 30–31 of the hunk types and sizes).
- Issue 7's `GRAPEDATA3.bin` (a copy of article 81's record), the Coders Corner assets and `GV7INTRO.EXE` (run by the startup-sequence) are not read by the viewer.
- Hunk roles: gv5 code H0, copper/panel/module H1, strings and tables H2, font H3; gv6/7 code H0, password tables H1, copper/panel H2, strings H3, font H4.

### 18.2 Records

Every blob is a u32 length *L* followed by an *L*-byte PP20 stream.

- **Text record** (u16 type 0): four u32 offsets of figures A–D relative to the record (0 = none), then the text blob at +0x12.
- **List record** (type ≠ 0): zero-terminated u32 blob offsets. Picture articles use it (one picture per page), and so does the intro file (+2 screen 1, +6 screen 2, +0xA module in 6/7).
- **Picture** (figure or picture page): u16 planes, u16 hires flag, 32 colours, then 200 rows **row-interleaved** (each row: plane 0, plane 1, …; 40 or 80 bytes per plane row).
- **Intro screen**: 320 × 256 lores, row-interleaved: 32 colours + 5 planes (51,264 bytes), or 16 colours + 4 planes (40,992; issue 5 screen 2).
- **Article table** in the strings hunk, u32 per article *n* = 0…max (gv5 0x122C, gv6 0x1424, gv7 0x1868; max as u16 at 0x12FC / 0x1518 / 0x19D0 = 50 / 60 / 89). Entry 0 (the index) and, in 6/7, entry max (the private area) point into the strings hunk; the others are offsets into the article's data file. Titles: 38-byte records, 37 characters shown (gv5 0x9DA, gv6 0xA18, gv7 0x9F2).
- **Music**: a ProTracker module with the header stripped: 31 × 8-byte sample records (length, finetune, volume, repeat, replen), song length at +0xF8, 128 positions at +0xFA, 4 zero bytes, patterns from +0x17E, then samples. The replayer zeroes finetune and treats Fxx as speed.

### 18.3 Page renderer and screen

- Pages are 44 line feeds: 2 columns of 22 lines, 8 × 8 cells, 80 cells across, into 3 hires planes of 16,000 bytes; no wrapping. The last page index is ⌊LF count / 44⌋.
- `{1`–`{7` set the colour; `{{` draws `{`; any other `{x` drops the `{` and draws x.
- The font is a 159-cell strip (row stride 0x13E), glyph *c* − 0x20, glyph in the high byte of each word; bytes past the strip read into the next row.
- Fixed palette 0 0x000, 1 0xCCC, 2 0xF31, 3 0x5F2, 4 0x25F, 5 0xFF0, 6 0x0FF, 7 0x000 (hidden text: 0xFFF while R is held). Inks 5 and 6 fall in 15 steps every third frame (0xFF0 − 0x110·k, 0x0FF − 0x011·k).
- Screen: lines 42–49 top bar (title, `PAGE NUMBER pp/ll`, both 0-based; black on 0x888); a bevel (52–54 0x666/0x444/0x222); page on 60–235; bevel 242–244; 247–254 status bar; 256–299 a 320 × 44 lores 3-plane panel (row-interleaved, grey palette 0x888 0xAAA 0x999 0x777 0x666 0x555 0x444 0x333), placed 7 lores pixels left of the page. Figures and picture pages replace lines 42–241 (no top bar).

### 18.4 Interface

- Keyboard: Left/Right pages; Up/Down step the selection (0…max) without loading; keypad digits enter a two-digit number into the status bar (`NN` + title, or `ARTICLE NUMBER INVALID`); Return loads it (not when half typed, too high, current, or the locked private area); Del the index (page 0); A–D figures (any key closes, consumed); G goto page (two digits, Return; 0-based; too high shows `PAGE NUMBER INVALID`); R hold to reveal; F audio filter; Help the help page (the next key closes it and also acts). Mouse: left button previous page, right next, repeating while held; no pointer.
- Start-up: intro screens 1 and 2, the help page with blank bars, then the index.
- gv7 bottom-bar ink: 0x811 for an article in `GRAPEDATA0` while `GRAPEDATA1` is resident, 0x060 for the reverse; black otherwise. Loading from the other file replaces the buffer.
- Password (6/7, Esc): letters and Space, up to 12, Return. Stored as raw keyboard bytes. `COOL GUYS` / `CHRISTMAS` toggles the private area (article max) and flashes the background; `LET ME IN` / `LSDACCESS` shows a reply and reboots; 16 scene handles get personal replies (any key closes).

## 19. The demo programs: issues 1–4

Issues 1–4 (1991) are each one self-booting program, `N.exe` on a single disk, coded by "Monty Python": one long text shown page by page over an animated background, with intro and outro pictures and one module. They are not magazine viewers. The full analysis is in `research/issues1-4/` (`crunchers.md`, `program.md`); this section is the part the port relies on. All four are implemented.

### 19.1 Crunchers

- **Double Action v1.0** (issues 1–3, signature ` Double Action v1.0 `): a parameter block after the decruncher gives the packed range, two escape bytes, destination, final end, entry and a margin. Pass 1 is LZ, read backwards with an MSB-first, sentinel-terminated longword bit reader (3-bit codes: literal runs of 1–6, two groups of match lengths 2–266, longer literal runs up to 65,536; offset classes 7/8 bits + 2/$82, or in issue 1 8/9/10 bits + 2/$102/$302, chosen by the stub's `343C 0302`). Pass 2 is a backwards run-length pass (`v n ESC_RUN`, `n ESC_ZERO`, n = 0 meaning 256). Issue 3's stub sits behind a "1 MB needed" check. Load address = entry: $28000, $20000, $16000.
- **DEFJAM** (issue 4, ` DEFJAM `): LZ read backwards with an LSB-first bit reader, literals coded as indices into a 256-byte frequency table (3/6/6/7 bits), matches of length 2–270 with a 6-bit offset; then a forward run-length pass (`$89 00` = $89, `$89 n v` = n + 3 × v) into $C0. The stub stops on its input pointer and so reads $400 bytes past the LZ output; the real image ends exactly at output $7E000 and is clipped there.
- Test vectors (sha1 of the image, first 12 digits): issue 1 `be588bc0168e`, 2 `cb18e5e156af`, 3 `5c504a7cf7a9`, 4 `5e8161831a59`.

### 19.2 Text

A text runs from a leading `xx` to a trailing `xx`; a page is the bytes between one `x` and the next (rendering starts two bytes after the `x`). Any byte below $20 ends a line. Lines are centred: with *n* = bytes ≥ $20 on the line, character *c* (1-based) is at x = 8 + 16*c* + 8(20 − *n*), y = 8 + pitch × line. `a` is drawn as a space; everything else is glyph *c* − $20 of a 16 × 16 font. There are no other codes.

### 19.3 Issues 3 and 4: the moiré engine

| | Issue 3 | Issue 4 |
|---|---|---|
| Text, font (16 × 16 × 3, row-interleaved), stride, pitch | $4334C, $47A1C, 118, 16 | $225D4, $270F0, 120, 17 |
| Pattern sets (m1, m2, K, table ×9), Lissajous table | $41698, $42F46 | $20920, $221CE |
| Typing masks (4 × 16 B × 48 rows) | $4903C, $4933C, $4963C, $4993C | $28770, $28A70, $28D70, $29070 |
| Text colours 1–7 | $ADF $000 $5BF $08D $05A $036 $023 | $EEE $CCC $AAA $888 $666 $444 $222 |
| Module (header-stripped, 18.2) | $19D54–$407F3 | $3E3C–$1FA85 |
| Intro A / B, outro | $58F34 (4 planes), $4C734 (5), B with the strip $49C3C on rows 201–255 | $42370 (4), $35B70 (5), $29370 (5) |

- **Screen**: 340 lores pixels × lines 35–311 (bitmap columns 5–344 of a 352-px bitmap). Text (PF1, 3 planes) is in front of two pattern layers (PF2).
- **Pattern** *n*: P(x, y) = ((S[((x + 80)·m1) & 511] + S[((y + 109)·m2) & 511])·K & $FFFF) >> 11 & 1, 352 × 347. Layer 1 = P[(Y + y1)·352 + X + 2 + x1], layer 2 = P[(Y + y2)·352 + X + 17 − x2] (linear index), where x1, y1, x2, y2 = L[phase] >> 2 and the phases advance by 5, 7, 8, 6 per frame (start 0, $80, $32, $B2). Layer colours: 1 → COLOR09, 2 → COLOR10, both → COLOR11, none → COLOR00.
- **Colours**: a note with an instrument on channel 0/1/2/3 sets COLOR00 = $222 (issue 4 $555) / COLOR09 = $800 / COLOR10 = $080 / COLOR11 = $008; every 2 frames they fade by $111 / $100 / $010 / $001. No flashes during the 50-frame countdown before a pattern swap.
- **Pattern schedule**: set 8 first, then 7, 5, 4, 3, 2, 1, 0, then 8…0 repeating; each shows for about 45 s [E] (the original's time to draw three patterns), with a 50-frame dark countdown before each swap.
- **Typing**: a page change clears the text at once and queues one entry per character; every 2nd frame entries t…t + 7 are blitted, entry t + k through mask frame 7 − k (dest = mask ? glyph : dest), so each glyph grows over 8 steps. The mask set rotates per page: 2, 1, 0, 3, …
- **Controls**: mouse buttons sampled every frame; left = previous page, right = next (acted on only when typing has finished), both = quit (after typing: clear, outro).
- **Intro**: picture A fades in (45 frames: 15 rounds of R, G and B steps), holds, fades out; picture B likewise; then the text. The holds stand in for the original's pattern computation time [E]. **Outro**: the outro picture fades in, holds 201 (issue 3) / 301 (issue 4) frames, fades to black and to white; the original then reboots.

### 19.4 Issues 1 and 2: the plasma engine

| | Issue 1 | Issue 2 |
|---|---|---|
| Text, font (16 × 16 × 1), stride, pitch | $5E886, $60B18, 120, 17 | $40230, $42C18, 126, 16 |
| Sine table (512 words), coefficient sets (13) | $5E436, $5E38A + 12*n* (6 words, K = 16) | $3FDE0, $3FD1A + 14*n* (7 words, K = 7th) |
| Palette pointers, first palette, text tints | $5E33C (6), $5E23C, $5E21C | $3FCC0 (9), $3FC20, $3FB40 |
| Module | $295AC–$5E093, M.K., NoiseTracker-style replayer | $239D8–$3F955, M.K., ProTracker 1.x |

- **Plasma**: v(x, y) = ((S[x·k0] + S[x·k1] + S[x·k2] + S[y·k3] + S[y·k4] + S[y·k5]) · K & $FFFF) >> 11 & 15 (indices & 511), plotted pixel by pixel into the displayed 4-plane bitmap, 352 × 278, so it builds visibly from the top over the previous one; a full plasma takes about 15 s [E]. After each: the palette index steps down (issue 1 from 0, wrapping to 5; issue 2 from 8: 7…0, 8), and every third plasma the coefficient set steps down (12 first, wrapping 0 → 12).
- **Colours** (every 2 frames): COLOR*n* ← COLOR*n* + 1 for *n* = 1…14, COLOR15 ← the current palette's entry *i* (*i* = 15, 14, … 0, reset to 15 after each plasma), so the bands flow and a new palette flows in. Every 4 frames COLOR16–31 (the text plane) all take the next tint (from entry 14 down).
- **Text**: plane 5, glyphs ORed in after clearing the hidden buffer (issue 1 clears only bitmap bytes 2–41 of each row, so stray pixels can collect at x 336–343).
- **Slide**: the text plane's row 0 appears at line *d* (one line lower for *d* ≥ 255). A page change renders the new page into the hidden buffer, then *d* runs 35, 45, … 305 (the old page slides down and off), the buffers swap, and *d* runs back 305 … 35 (the new page slides up): 57 frames. The first page after the intro slides in the same way.
- **Controls**: as 19.3; a page change waits for the slide to finish; both buttons quit at once.
- **Intro** (fades are 45 frames, waits *n* + 1 frames): issue 1: fade to white, picture 1 ($66A58, 352 × 279 × 5) fades in, 302 frames, white; picture 2 (the LSD fist, $61298, 208 × 216 × 4 at 64, 31) in seven tints, each fading in, holding and fading out; then grey, white, black, text. Issue 2: white; "LSD Presents" ($59A40, 352 × 277 × 4) for 202 frames; white; the two halves of "Grapevine II" ($50300, $54EA0, 256 × 121 × 5 at 48, 13 and 48, 134) for 302 frames; white; the first plasma palette; text.
- **Outro**: wait 77 frames, slide the page out, let the colours cycle to black for 82 frames; issue 1 then fades to white and shows the fist in grey for 152 frames; issue 2 shows "Issue 3 released end of July" ($433F8, 320 × 265 × 5 at 16, 0) for 302 frames, then white and black.

### 19.5 Music

All four replayers run at 50 Hz from the copper interrupt with no BPM tempo: Fxx sets the speed for any value. Issue 1's replayer treats every Exx command as the audio filter (bit 0), so the module's E9x retriggers toggle the filter instead. Issues 3 and 4 use the header-stripped format of 18.2.

## 20. Search across issues (recreation feature)

Not part of any original viewer: the frame's search covers every article of issues 5–21 at once (issues 1–4 have no articles). It is recorded here because its rules must match the viewers'.

- **Corpus**: built with the site (`src/search/build.ts`, run by `vite.config.ts`) from the same disk images and decoders the viewers use, one `search/<key>.json` per issue or separately booted disk, plus `search/index.json`. Each article has its number as its viewer counts it (the flat index in 14–21, `bases` + local index in 8–13, the table index 1…max in 5–7, without the index page or the private area), its title, its text normalised, and the start of each displayed page in that text (−1 for a picture page). Pages follow each viewer's own rules: `gartPages` (44-line pages, pictures inserted by PINF key, page 0 hidden by MISC m1) for 14–21, every second column start of 17.3 for 8–13, 44 line feeds for 5–7.
- **Normalising**: the generation's codes are removed (14–21: `{` + `1–7 9 A O P B b C–N j 0` or a selector ≥ $80; 8–13: `1–9 A–I b 0`; 5–7: `1–7`); `{{` is a brace; any other selector is kept as a character. Line ends become spaces, a word hyphenated across a line end is rejoined, runs of spaces collapse, and bytes ≥ $80 are read as Latin-1.
- **Matching**: case- and accent-insensitive; every word must occur in the title or the text, and a quoted phrase must occur as written. Results are grouped by issue in date order, ranked within an issue by title match and number of occurrences, at most 1,000.
- **Opening a result** goes straight to the article and page, past the intro, and shows the first word: 14–21 with their own search highlight (capitals in flashing colour 7), 8–13 between `{7` flash toggles, 5–7 in ink 2 (ink 3 on red text) and then the ink it interrupted.
- **Addresses**: `?q=` reopens a search; `?issue=N&article=n&page=p` (p counted from 1) opens a page directly.
