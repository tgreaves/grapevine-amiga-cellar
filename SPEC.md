# Grapevine Diskmag Format and Viewer Specification

| | |
|---|---|
| **Document** | SPEC.md, Grapevine reverse-engineering project |
| **Version** | 0.4 (draft) |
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
- In issue 21, disk 2 is OFS with an empty bootblock (DOS type followed by zeros), so it is not bootable [V]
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
| Font table | Not yet located (OQ-17) | 11.2 |

Other files on issue 20 [V]:
- `Files/` holds reader extras: `Frontier.Save.lha` and `arexxexamps.lha` on disk 1, and AdItor and its doc on disk 2
- `\xAD\xADIndexData\xAD\xAD` (18,970 bytes, disk 1) is a byte-identical copy of section 2, entry 62 (*Foibles and Fallacies of Science*). It is presumably a leftover working file [I]. A reader MUST ignore it

## 4. PowerPacker compression

Most data is compressed with PowerPacker [V]. A reader MUST implement the decompressor below.

### 4.1 Stream layout

| Offset | Type | Field |
|---|---|---|
| 0 | 4 bytes | Magic: `PP20` or `PPAK`. Both decode the same way [V] |
| 4 | 4 × `u8` | Offset-width table `W[0..3]`, in bits. Observed `09 0A 0C 0D` in every stream [V] |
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

Entries are contiguous: each entry's offset equals the previous offset plus the previous length. The first offset equals 2 + 48(*C* − 1) [V].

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
  - issue 20's *Advert Aditor Adverts*, where B differs slightly in colours 0 and 2, presumably a stale copy
  - the picture article (7.7), where B holds colours 0–7 of the picture palette
- Colour 7 flashes between A7 and B7 [I]. This follows AdItor's documentation: "The last colour is flashing between the background colour (first colour) and this one"
- Colour 0 is the page background. Colours 1–7 are text and clipart colours [I]

### 7.5 `MISC`

Data is 6 bytes (`u16 m0, u16 m1, u16 m2`) in current-variant articles, and 4 bytes (`u16 m0, u16 m1`) in older-variant articles [V].

| Field | Status | Observed values / meaning |
|---|---|---|
| `m0` | [I] | Line count − 1. Issue 21 (214 articles): equals the text's newline count − 1 in 178; is larger in 12 (e.g. *PD Libraries Read This!*: `m0` = 131, 118 newlines); is smaller in 24. *m0* + 1 is a multiple of 44 in 184. Issue 20 (240 table articles): equal in 207; a multiple of 44 in 213 |
| `m1` | [I] | 0xFFFF marks a picture article (7.7), the only non-zero value in either issue [V] |
| `m2` | [U] | Current variant only. 0, except 255 in issue 21's *Plans for Grapevine* |

### 7.6 `LOCL`: per-page ("local") palettes

The chunk is optional (7.1).

**Framing [V]**

- The length field covers the whole chunk
- Data is *p* zero bytes followed by a PowerPacker stream (magic `PPAK`) that unpacks to 2,304 bytes. Observed *p*: 4, 8, 12 or 20. *p* does not follow from alignment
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
| 2 | `u16` | Mode, 0x4C02 in all 4 pictures. Low byte = number of bitplanes *D* | [I]: renders correctly with *D* = 2. High byte [U] (OQ-15) |
| 4 | 32 × `u16` | Palette, `0x0RGB` | [V] |
| 68 | … | *D* bitplanes, plane after plane, 40 bytes (320 pixels) per row | [V]: rendered |

- Height = remaining bytes / (40 × *D*). All 4 pictures are 320 × 200 pixels in 2 bitplanes (16,000 bytes) [V]
- The 4 pictures share one palette. Colours 0–7 equal the article's `PALT` set B [V]
- Each picture is assumed to be shown as one page, in `PINF` order [I]. How the original displays a 320-pixel low-resolution picture in its high-resolution page is [U] (OQ-14)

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
- About half the records have bytes left over after the image is complete. A reader MUST stop at the computed size and ignore the rest [V]. A reader MUST bound output to protect against malformed headers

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
- Other control bytes are rare: TAB (0x09) 11 times and CR (0x0D) twice in the whole issue [V]. How they render is [U] (OQ-6)
- Bytes 0x20–0x7E are printable [V]
- Bytes ≥ 0x80 outside control codes occur 229 times in issue 21 [V]. The text is ISO-8859-1 as used by AmigaOS. Most common: 0xAF ¯ (100, used as a line-drawing rule), 0xA3 £ (73), 0xA6 ¦ (26). Also seen once to 5 times each: 0x9C, 0xA0, 0xA9, 0xB0, 0xB5, 0xC0, 0xC5, 0xD8, 0xEE, 0xF3, 0xF4, 0xF7, 0xF8, 0xFC
- The viewer's fonts cover only codes 32–126/127 (11.2), so how bytes ≥ 0x80 are drawn is [U] (OQ-6)

### 9.2 Lines and pages

- The text is a sequence of lines. Line index *k* starts at 0
- A **page** shows 44 consecutive lines as **2 columns of 22 lines**. Lines 44*p* … 44*p* + 21 form the left column of page *p*; lines 44*p* + 22 … 44*p* + 43 form the right column [I]. Supporting evidence:
  - AdItor imports at most 22 lines per advert
  - The Help article says print-outs match the screen in "2 columns"
  - Lines 22–27 are blank in 205 of issue 21's 214 articles and 234 of issue 20's 240 (see below)
  - *m0* + 1 is a multiple of 44 in 184 of 214 (issue 21) and 213 of 240 (issue 20)
- Each column is 40 character cells wide, 8 pixels per cell. The page is a 640-pixel hires bitmap, 80 cells across, with the right column starting at cell 40 [I]. Body text wraps at about 38 characters [V]
- A line that is longer than its column's 40 cells keeps going into the next column's cells on the same screen row. Titles use this on line 0 [V for content; I for rendering]. That is why articles leave lines 22–27 blank: the right column's first 6 rows sit beside the full-width title rows 0–5 [V]
- No line is wider than 80 cells once codes are removed, except 5 lines in *Advert Editor Adverts* (81–116 cells, all ASCII art that is heavy with codes) [V]
- Page count *P* = ⌈max(*m0* + 1, line count) / 44⌉ [I] (OQ-3)
- Cells are 8 × 8 pixels, so a column is 176 pixels tall [I]

### 9.3 Control codes

A control code is `{` (0x7B) followed by exactly one selector byte, whatever that byte is. Codes take up no cells [I]. A literal `{` cannot be represented [I].

Writers who used braces as ordinary punctuation produced unintended codes [V]:
- `{thats on less that 10 nodes be real!}` (*Skid Row – The Truth*)
- `{RAH}` (*Ski Laptop*)
- `}} Local BBS Events {{` (*Welcome to the FidoNet Olympics*)
- issue 20: `{also known as Superman}`, `[{-------`, `{{15485863, 1}`, `[]{}#@`

Whether the original viewer dropped those characters is [U] (OQ-13). The table below covers the intended selectors.

| Selector | Effect | Scope | Status |
|---|---|---|---|
| `1`–`6` | Set ink to palette colour 1–6 | Until the next colour code; carries across lines | [I] (AdItor F1–F6; usage) |
| `7` | Set ink to colour 7, which flashes (7.4) | As above | [I] (AdItor; used for arrows such as `--->` in *Black Box Symposium Invitation*) |
| `8` | Double height | Until end of line | [I] (AdItor F9). Never used in issue 21 |
| `9` | Double width | Until end of line | [I] (AdItor F10) |
| `A`–`L` | Select 8 × 8 font 0–11 (A = standard, B = italic) | Until the next font code; carries across lines | [I] (AdItor Shift-F1) |
| `O` | 4 × 4-cell title font | Until the next font code | [I]: each letter is followed by 3 spaces (`{OS   {PE…`) |
| `P` | 8 × 7-cell title font | Until the next font code | [I]: each letter is followed by 7 spaces (`{P{1M       U       S       I       C`) |
| `M`, `N`, `b` | Unknown, possibly further fonts | | [U] (OQ-12). `M` appears 16 times in issue 20 (e.g. before section headings); `N` 14 times in issue 21 ASCII-art logos and 21 in issue 20; `b` 2 and 9 times |
| `j` | Place a clip: the next 2 bytes are `{` and a slot selector *s* ≥ 0x80 | At this cell | [I] (9.4) |

Counts across issue 21 [V] (issue 20 counts follow the table):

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

Enlarged glyphs (`8`, `9` and the AdItor title fonts) are drawn starting at their own cell and spill into the following cells, rightwards and/or downwards. Those cells MUST contain spaces in the source text:
- double width: 1 space after each letter
- 4 × 4-cell title font: 3 spaces
- 8 × 7-cell title font: 7 spaces

[I] (AdItor documentation; titles such as `G R A P E V I N E` fit 80 cells only under this rule). Where the title-font glyphs are stored is [U] (OQ-5).

### 9.4 Clip placement [I]

- `{j{s}` with 0x80 ≤ *s* ≤ 0x97 places the clip named in `CLIP` slot *s* − 0x80
- Evidence: issue 21 has 35 clip codes: 0x80 (29), 0x81 (4) and 0xA0 (2). Issue 20 has 83: 0x80 (73), 0x81 (4), 0x82 to 0x84 (1 each), 0x85 (2) and 0xA0 (1). In both issues every one points at a non-empty slot whose file exists in the ClipStore [V]. Slots 2–5 confirm the *s* − 0x80 rule
- Selector 0xA0 occurs twice, both times with `FIST3.GPK` in slot 0:
  - *Grapevine 21 Editorial*: at the right end of the title line, with 0x80 at the left end
  - *LSD – Too Good For Vowels*: at column 27, the line after a 0x80 at column 2
- Bit 0x20 is assumed to mean *mirror horizontally* [U] (OQ-4)
- The clip's top-left corner is at the top-left of the code's cell. Ink pixels are drawn in the current colour; clear pixels are transparent [I]
- Authors leave blank lines and spaces under and beside a clip (e.g. 11 blank lines after the 98-pixel `FIST2.GPK`) [V]. The renderer MUST NOT reflow text around clips
- When colour is switched off (12.2), clips are not drawn [V, Help text]

### 9.5 Reference: AdItor key assignments [V, from AdItor.doc]

| Key | Function |
|---|---|
| F1–F7 | Colour 1–7 |
| F9 / F10 | Double height / double width |
| Shift-F1 | Font menu, fonts A–L, all 8 × 8 |
| Shift-F2 / F3 / F4 | Amiga alt-symbol codes / PC alt-symbol codes / insert alt symbol |
| Shift-F9 / Shift-F10 | 4 × 4-cell / 8 × 7-cell title fonts |

## 10. GrapevineStuff

### 10.1 Structure [V]

```
(u32 offset, u32 length) × N     # N = first offset / 8
blobs …                          # each a PowerPacker PP20 stream
```

### 10.2 Issue 21 contents [V]

| # | Packed | Unpacked | Content |
|---|---|---|---|
| 0 | 79,408 | 130,976 | Protracker module "drifting land" by Aquafresh |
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

The row byte for font *f*, character *c* (32 ≤ *c* < 32 + *S_{f+1}* − *S_f*), row *y* (0–7) is at:

```
file offset = 143,645 + 16 × (S_f + c − 32) + 2 y
```

- Fonts 0–6 have 95 glyphs (codes 32–126). Fonts 7–10 have 96 (codes 32–127). Font 11 runs to glyph 1176, also 96 [V, from the blank glyphs at the listed starts]
- Glyphs 1–31, and from 1183 onwards, are not text fonts: they look like large title-font fragments and other graphics [U] (OQ-5)

- Font 0 is a Topaz-style sans-serif and font 1 is italic, matching AdItor's "A standard, B italic" [V by inspection]
- That selector `A` + *f* maps to font *f* is [I]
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

### 11.4 Issue 20 executable [V for structure; U for contents]

- `GV20` is a crunched executable: a 72-byte decruncher stub in hunk 0 (identical to the stub on `AdItor`) followed by packed data. No plain strings are visible
- Its header declares 7 hunks: the stub, then hunks of nearly the same sizes as `GV21`'s, then 0x1262E longwords that presumably hold the packed data. Code is 0x1FC3 longwords (identical to `GV21`); chip data 0x65E1 (`GV21`: 0x65DE); data 0x4CBF and 0x4AE0 (`GV21`: 0x4BC8 and 0x498D); BSS 0x9C86 (identical). The unpacked viewer is therefore essentially the same program [I]
- Font and panel offsets for issue 20 are not known until it is decrunched (OQ-17). Until then a recreation MAY use issue 21's fonts for issue 20, logged as a deviation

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

- **R6** Pages MUST be drawn on a 640 × 176-pixel (or larger) cell grid per 9.2, using the extracted fonts at their native 8 × 8 size. They MUST be scaled by whole-number factors only, with nearest-neighbour sampling
- **R7** Each page's palette MUST be its `LOCL` page palette if it has one (7.6), and otherwise the article's `PALT` set A. Only colour 7 flashes; the other colours MUST stay fixed even where set B differs (7.4). Colour 7 MUST flash:
  - with `PALT`: between A7 and B7
  - with a page palette: between that palette's colours 7 and 0, until OQ-2 is resolved

  The flash period SHOULD be about 0.5 s until OQ-7 is resolved
- **R8** Control codes MUST be handled per 9.3. Unrecognised selectors MUST be zero-width and logged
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
| OQ-1 | Exact screen layout: text area position, title banner, control panels and their states, status line, index screen, requesters. **Blocking for R20** | No emulator or hardware available (decided 2026-12-14). Derive it from the viewer's copper list and drawing code; AROS-ROM emulation as an optional cross-check |
| OQ-2 | *Partly resolved in 0.2: `LOCL` is a per-page palette table (7.6).* Still open: the role of bytes 16–31 of each palette slot (a flash set?), and how colour 7 flashes on such pages | Disassembly; emulator, *Advert Editor Adverts* |
| OQ-3 | Page count when `m0` and the text's line count disagree; whether trailing blank pages are shown | Emulator ("Page *x* of *y*") |
| OQ-4 | Clip selector bits above the slot number (0xA0) | Emulator, Editorial page 1 |
| OQ-5 | Glyph layout of the 4 × 4 and 8 × 7 title fonts (codes `O` and `P`, 9.3) in hunk 2; the meaning of glyphs 1–31 and 1183 onwards | Disassembly; AdItor experiments |
| OQ-6 | Rendering of bytes ≥ 0x80 (229 in issue 21: ¯ £ ¦ …), TAB and CR, and the alt-symbol modes | Disassembly; emulator |
| OQ-7 | Flash rate of colour 7 | Emulator |
| OQ-8 | `MISC` fields `m1` (always 0) and `m2` (0, or 255 once) | Disassembly |
| OQ-9 | *Resolved in 0.2/0.3:* every article is a GART container. Adverts are text pages with per-page palettes; pictures use `PINF`/`PICS` (7.7). Why the viewer has IFF ILBM parsing (the screens are raw, pictures are `KLIP`) is still unexplained; possibly for the print/save-graphics function | Disassembly |
| OQ-10 | Index numbering base (0 or 1) and how the 2 sections are presented | Emulator |
| OQ-11 | Whether codes `A`–`L` map in order onto the 12 fonts in 11.2 | Emulator; compare rendered glyphs |
| OQ-12 | Meaning of selectors `M`, `N` and `b` (possibly fonts beyond L) | Emulator: issue 21 *Advert Editor Adverts*; issue 20 *Noahs Ark Found* |
| OQ-13 | Whether the viewer drops stray `{x` pairs from ordinary braces in text (9.3), and whether `{{` has a special meaning | Emulator, *Welcome to the FidoNet Olympics* |
| OQ-14 | How picture pages are shown: the meaning of `PINF` keys 0, 2, 4, 6; low resolution in a high-resolution page; page count | Emulator, issue 20 *Checkmate: part 1* |
| OQ-15 | High byte of the `KLIP` mode word (0x4C) | More picture samples; disassembly |
| OQ-16 | Whether the issue 20 viewer listed or loaded the 2 articles that are missing from the file's own table (5.5) | Emulator, issue 20 index, end of section 2 |
| OQ-17 | Cruncher used for `GV20`, and font/panel locations once it is decrunched. **Blocking for R21 on issue 20** | Identify the stub; decrunch; or run it in an emulator and dump memory |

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
