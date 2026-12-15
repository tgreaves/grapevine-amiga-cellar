# Grapevine issues 1–4: executable crunchers

Covers `grapevine{1,2,3,4}-1/{1,2,3,4}.exe`. Reference implementation: `gv14unpack.py` (same directory), `unpack(exe_bytes) -> (load_address, image_bytes, entry_address)`. Verification: `gv14verify.py`, against Unicorn 68000 runs that stop exactly at the hand-over (`emu14.py` with `UNTIL=<entry>` for 1–3; `emu4b.py` for 4, which stops at the stub's `rte`). Dumps are in `../emu14/`.

| issue | cruncher | image | length | entry | sha1 (image) | vs emulator |
|---|---|---|---|---|---|---|
| 1 | Double Action v1.0, 3 offset classes | $28000–$78934 | 330036 | $28000 | be588bc0168e… | identical |
| 2 | Double Action v1.0, 2 offset classes | $20000–$6B9F8 | 309752 | $20000 | cb18e5e156af… | identical |
| 3 | Double Action v1.0, 2 offset classes (+512K check) | $16000–$7D70C | 423692 | $16000 | 5c504a7cf7a9… | identical |
| 4 | DEFJAM LZ + $89 RLE | $C0–$7E000 | 515904 | $C0 | 5e8161831a59… | identical |

Every byte of each image range matches the emulator's memory at the moment control passes to the entry point.

All four images are absolute-addressed chip-RAM programs, so no relocation is needed. They hit the hardware directly and assume a 512K chip machine whose memory they may overwrite freely.

Addresses below: "hunk +x" is an offset in the CODE hunk's data, which is file offset x+0x24. "$7Fxxx" is the run-time address after the decruncher has been copied to $7F000.

---

## 1. Double Action v1.0 (issues 1–3)

Signature `» Double Action v1.0 « By VINCE of TRISTAR «` (the » « are bytes $BB/$AB, © is $A9) sits inside the copied decruncher, at stub +0x5E. The format is not ByteKiller, PowerPacker or Imploder. It is a two-pass scheme, which is presumably where the "double" comes from: a backwards LZ pass with an MSB-first bit stream and a small fixed prefix code, then a backwards byte-RLE pass. The decoder is written in continuation-passing style: `a6` holds the return address and `jmp (a4)` reads bits. Issue 1's decoder has different offset classes and leaves from issues 2 and 3, so the cruncher evidently emits a decoder matched to the file or to a setting. The stub code of issues 2 and 3 is byte-identical apart from the DMACON value at stub +0x0E.

### File layout

```
HUNK_HEADER 3F3, 0, 2 hunks
HUNK_CODE   stub + parameter block + packed data      (0x327E8 / 0x1E8F4 / 0x24E2C bytes)
[HUNK_RELOC32, issue 3 only: 7 offsets, all < 0x4C, i.e. inside the preamble]
HUNK_END
HUNK_DATA   0x4C bytes "FLIDLSD present Grapevine issue #N.  AGA users must degrade their system.\n"  (never referenced by the stub)
HUNK_END
```

Issue 3 only: hunk +0x000..+0x111 is a preamble. `tst.l $4E(ExecBase)` (MaxExtMem) followed by `bne.w +0x112`. When MaxExtMem is 0 (no $C00000 "slow" RAM; note this also rejects a 512K chip + Fast RAM machine), it opens dos.library, writes the "MEG UPGRADES ONLY COST ABOUT 20 QUID…" text to `*` (Open mode 1005), polls LMB at $BFE001 bit 6, and exits with `clr.l d0; rts`. Hunk +0xF2..+0x111 holds the 0x20-byte HUNK_HEADER/HUNK_CODE header of the original crunched file (`3F3 0 1 0 0 9345 3E9 9345`), so the preamble was glued onto an ordinary Double Action executable. The stub proper therefore starts at **base = 0x112**; for issues 1 and 2 base = 0.

### Stub (offsets relative to base)

```
+00 lea $DFF000,a3
+06 move.w #$4000,$9A(a3)        INTENA: master off
+0C move.w #$0200 / #$0000,$96(a3)   DMACON: issue 1 clears DMAEN; issues 2/3 write 0 (no-op)
+12 $BFD100 <- $FD,$87,$FD       all drive motors off (MTR=1 latched with all SELx low)
+24 bset #1,$BFE001              power LED dim / audio filter off (cosmetic)
+2E lea +48(pc),a0               decruncher source
+32 movea.l P+$16(pc),a1         = $7F000
+38 move.w #$215 (#$205 in 2/3),d0 ; copy d0+1 bytes to $7F000
+42 lea P+$22(pc),a0             a0 = packed data (absolute address in the loaded hunk)
+46 jmp (a2)                     -> $7F000 (= base+0x48)
```

### Parameter block P (immediately after the decruncher; the packed data follows at P+$22)

| field | P+ | issue 1 | issue 2 | issue 3 |
|---|---|---|---|---|
| hunk offset of P | | 0x23C | 0x22C | 0x33E |
| `lz_end` (end of LZ output after the shift; end of RLE input) | 0 | $65067 | $4E108 | $45CB0 |
| `packed_end` | 4 | $5A388 | $3E624 | $3AA44 |
| `esc_run` byte | 8 | $65 | $6D | $8B |
| `esc_zero` byte | 9 | $7A | $A9 | $95 |
| `packed_dest` (packed data moved here; LZ/RLE input start) | 10 | $27E00 | $1FF80 | $15F80 |
| `final_end` (RLE output end) | 14 | $78934 | $6B9F8 | $7D70C |
| `entry` | 18 | $28000 | $20000 | $16000 |
| decruncher address | 22 | $7F000 | $7F000 | $7F000 |
| `margin` | 26 | $200 | $80 | $80 |
| (unused) | 30 | 0 | 0 | 0 |

Invariants (all asserted in the reference): `entry == packed_dest + margin`; `packed_end - packed_dest` is a multiple of 4 (0x32588 / 0x1E6A4 / 0x24AC4); the packed data at P+$22 ends 2, 2 and 8 bytes before the end of the hunk. The load address is `entry`. To find P from the code: base+0x32 is `227A d16`, so P = base + 0x34 + d16 − 0x16. The packed data is at base+0x44+d16 of the `lea` at base+0x42, which equals P+$22.

### Run-time phases (issue 1 offsets; issues 2/3 are the same up to hunk +0x16E, then 0x10 bytes shorter)

1. **Move** (hunk +0x48 / $7F000): copy `packed_end - packed_dest` bytes, as longs, from the hunk to `packed_dest`. The copy runs backwards when the source is below the destination (a safe memmove).
2. **LZ** (hunk +0xCE / $7F086): input is `[packed_dest, packed_end)`, read backwards. Output is written backwards starting at `lz_end + margin` and stops at `packed_dest + margin` (the regions overlap in place; the margin keeps writes clear of unread input). LZ output length = `lz_end - packed_dest` (0x3D267 / 0x2E188 / 0x2FD30).
3. **Shift** (hunk +0x1D4 / $7F18C): byte copy upwards, `[packed_dest+margin ..]` → `[packed_dest ..]`, while `dst <= lz_end`. This copies one byte past the LZ output, which is harmless.
4. **RLE** (hunk +0x1EA / $7F1A2): input `[packed_dest, lz_end)`, read backwards. Output is written backwards from `final_end` down to exactly `entry`.
5. **Go** (hunk +0x214 / $7F1CC): `a2 = entry`, DMACON=$8200 (DMAEN on), INTENA=$C000 (INTEN on), `jmp (a2)`.

### Bit reader (hunk +0x1B6 / $7F16E)

```
getbits(n):              # n = d4, 1..16; result in d6 (only the low word is ever used)
  v = 0
  repeat n:
    C = bit31(buf); buf <<= 1                     # lsl.l #1,d5
    if buf == 0:                                  # the sentinel bit has just been shifted out
      if src == packed_dest: GOTO phase 3         # end of stream: abandon the decode, wherever it is
      src -= 4; w = long[src]                     # (COLOR00 <- low word of w in issue 1, <- d4 in 2/3)
      C = bit31(w); buf = (w << 1) | 1            # roxl.l #1,d5 with X=1
    v = (v << 1) | C                              # roxl.w #1,d6
```

The first `buf` is the last longword of the packed data, used as is, so it contains its own sentinel. The stream ends only when a refill is needed with the source pointer at `packed_dest`. In all three files that happens when the next 3-bit token code is read, with the output exactly at `packed_dest + margin`. The reference checks both of these.

### LZ token tree

Let `p` be the output pointer, decremented before each byte is written. `lit(n)` writes `n` × getbits(8) bytes. `copy(len, off)` does `len` times: `p--; out[p] = out[p + off]`. The source is above the destination and already written, so `off ≥ len` is not required; overlapping copies replicate.

Offset classes (bits, base):

| | class A | class B | class C |
|---|---|---|---|
| issue 1 | 8, +2 | 9, +$102 | 10, +$302 |
| issues 2/3 | 7, +2 | 8, +$82 | — |

`off(X) = getbits(bits_X) + base_X`. `sel` = 1 bit: 0→A; 1→B (2/3), or 1→(1 bit: 0→B, 1→C) in issue 1.

```
top:     c = getbits(3)
         c in 0..5 : lit(c+1); then G = getbits(1) ? G7 : G6        ("after-literal bit")
         c == 6    : G6
         c == 7    : G7
G6:      g = getbits(2)
         0: copy(2, off(A))            1: copy(2, off(B))
         2: issue 1: copy(4, off(sel))   issues 2/3: copy(4, off(A))
         3: if getbits(1)==0: lit(getbits(3)+7)                  (7..14)
            else: n = getbits(1) ? getbits(16) : getbits(10); lit(n or 65536)
            then the after-literal bit -> G6/G7 (never back to top)
G7:      g = getbits(2)
         0..2: issue 1: copy(3, off(A/B/C by g))
               issues 2/3: g=0 copy(3,off(A)); g=1 copy(3,off(B)); g=2 copy(4,off(B))
         3: h = getbits(2); h<3: copy(5+h, off(sel))
            else h = getbits(2); h<3: copy(8+h, off(sel))
            else copy(11+getbits(8), off(sel))                    (11..266)
after any copy: goto top
```

The order of reads matters. For a copy, length bits come first, then the class bits (`sel`), then the offset bits. Evidence for issue 1, by hunk offset: top +0xEC; literal loop +0x98..+0xA6; after-literal bit +0xA8; G6 +0x104/+0x10A; long literal runs +0xB4/+0xC2/+0xCA (the 10/16-bit forms enter at +0x96, `subq.w #1,d6`, so a count of 0 runs 65536 times); G7 +0xFE/+0x13A; `sel` +0x164/+0x16A/+0x182; class leaves +0x174/+0x17A/+0x186; copy loop +0x192. The issue 2/3 leaves are at +0x16E (A) and +0x174 (B), with `moveq #3,d3; bra +0x174` at +0x1A2 for G7/2.

Observed use (from the reference's counters): long literal runs with a 10-bit count occur (1605 / 964 / 1405 times). The 16-bit form and the count-0 = 65536 case never occur. Issue 1 never uses class C, and issue 3 never uses class B: the cruncher searched a smaller window than the decoder supports. A port should still implement them.

### RLE pass (hunk +0x1EA / $7F1A2)

Processed backwards. In forward byte order the codes are:

```
v n ESC_RUN    -> n copies of v      (n = 0 means 256)
n ESC_ZERO     -> n zero bytes       (n = 0 means 256)
x              -> x                  (any other byte)
```

Exact loop: `d0 = byte[--i]`. If `i == start`, write d0 literally and stop: the lowest input byte is never an escape. If an escape is found, its 1–2 argument bytes are read; when that leaves `i == start`, the next iteration stops without writing (`bcs` at +0x204). The run value is written with `move.b d1,-(a2)` in a `subq.b #1,d2; bne` loop, which gives n = 0 → 256. All three files use n = 0. Output must end exactly at `entry`, and the reference checks this. Cosmetic: issue 1 writes the run value to COLOR00 after each run, issues 2/3 write the count on every byte.

### State at the jump to `entry`

The CPU is still in the mode DOS ran the program in, i.e. user mode; the stub contains no privileged instruction. A7 is untouched: the DOS process stack, with the return-to-DOS address on top. a2 = entry, a0 = a1 = `packed_dest`, a4 = $DFF000, d0 = $2C (emulator). INTENA master and DMAEN are back on. The OS is still nominally running underneath, but its memory from `packed_dest` to `final_end` and the $7F000 decruncher block have been overwritten. A port does not need any of this: it starts the image at `entry`.

---

## 2. DEFJAM (issue 4)

The ASCII ` DEFJAM ` sits at hunk +0x6A, between stage 0 and the copied block. The bit reader is the classic ByteKiller one (`lsr.l #1,d0; bne; move.l -(a0),d0; move.w #$10,ccr; roxr.l #1,d0`). The token format is its own: a 3-bit literal count, literals coded as indices into a 256-byte frequency-sorted byte table, 6-bit match offsets, and a separate forward $89 RLE pass. I have not matched it to a published DefJam cruncher spec; the description below comes from the code alone.

### File layout

HUNK_CODE 0x285A0 bytes, HUNK_DATA 0x4C bytes (same FLIDLSD text, unused), no relocs.

```
hunk +0x000  stage 0 (runs in place, from the loaded hunk)
hunk +0x06A  " DEFJAM "
hunk +0x072  block copied to $7F000 (0x286 bytes):
               $7F000 RLE pass          $7F040 LZ entry          $7F124 bit refill
               $7F13E getbits(n)        $7F186 256-byte literal table (hunk +0x1F8)
hunk +0x2F8  crunched data, 0x282A8 bytes (to the end of the hunk)
```

### Stage 0 (hunk +0x000)

DMACON, INTENA, INTREQ and ADKCON are all written with $7FFF (everything off). CIA-B PRB ($BFD100) = $87 (motors off). Then the privilege-violation vector ($20) is set to hunk +0x2C and `move.w #$2700,sr` runs at +0x2C. In user mode this traps; the handler is the same instruction, now running in supervisor mode. This is the usual trick for getting supervisor mode without Exec. SSP = $7FFFE. The 0x286-byte block is copied to $7F000. An rte frame is pushed (PC=$C0, SR=$2000). Then a1 = hunk +0x2F8 (crunched data), a4 = a0 = $C0, and the code does `jmp $7F040`.

### LZ pass ($7F040 = hunk +0xB2)

1. Copy the 0x282A8 crunched bytes from the hunk to $C0..$28368, forwards, when the hunk lies above $C0, which it always does. Otherwise it decodes in place.
2. Read from the end of the copy: `n_out = long[end-4]` (= $378C8), then `buf = long[end-8]` ($221CD00D, contains its sentinel). Output is written backwards from `$46338 + n_out` (= $7DC00) down to **$46338**.
3. Bit reader, LSB first:

```
bit():  C = buf & 1; buf >>= 1
        if buf == 0: src -= 4; w = long[src]; C = w & 1; buf = (w >> 1) | $80000000
        (COLOR00 <- $FF00 | low byte of w, cosmetic)
getbits(n): v = 0; repeat n: v = (v << 1) | bit()          # first bit read = MSB
```

4. Token loop ($7F068 = hunk +0xDA):

```
loop:
  n = getbits(3)
  if n == 7:
     if bit()==0: n = 7 + getbits(2)                         (7..10)
     else: n = getbits(8); if n: n += 10                      (11..265)
           else: n = getbits(12); n = n ? n + $109 : getbits(15) + $110B
  repeat n:                                                   (n may be 0)
     if   bit()==0: i = 8    + getbits(6)                     (8..71)
     elif bit()==0: i =        getbits(3)                     (0..7)
     elif bit()==0: i = $48  + getbits(6)                     (72..135)
     else:          i = $88  + getbits(7)                     (136..263; >255 never occurs)
     out[--p] = table[i]
  if p <= $46338: goto RLE                                    ($7F0FA, cmpa.l a2,a1 / bge)
  if bit()==0: len = bit()==0 ? 3 : 2
  else: k = getbits(2)
        k=0: len 4;  k=1: len 5+getbits(1);  k=2: len 7+getbits(3);  k=3: len 15+getbits(8)   (..270)
  off = getbits(6)                                            (moveq #6,d1 at $7F10C/$7F13A/$7F15A/$7F168/$7F16E)
  repeat len: p--; out[p] = out[p + off]                      (move.b -1(a2,d2.w),-(a2))
  if p > $46338: goto loop  else goto RLE
```

Offset 0 would copy a byte that has not been written yet. It never occurs, and the reference rejects it. Zero-length literal runs are common (7018 tokens). The longest copy is 270 and the longest literal run 617.

### RLE pass ($7F000 = hunk +0x72), forwards

```
src = $46338; dst = $C0
do:
  c = byte[src++]
  if c == $89:
     n = byte[src++]
     if n != 0: c = byte[src++]; write c (n+2) times        # dbra on n+1
     # n == 0: c stays $89 -> a literal $89
  write c                                                   # so a run is n+3 bytes (4..258)
while src < $7E000                                          # cmpa.l a2,a1 with a2 = $7E000
DMACON/INTENA/ADKCON <- $7FFF; rte                          # -> PC $C0, SR $2000
```

Cosmetic: every output byte is also written to COLOR00 (`move.w d0,(a5)`, a5 = $DFF180).

**Edge case, a cruncher bug.** The loop compares the *input* pointer with $7E000, but the LZ output ends at $7DC00. Real data runs out with the output pointer at exactly $7E000, so $7E000 was evidently meant as the output limit. The stub then reads another $400 bytes of undefined memory and keeps writing above $7E000. Near the end the output pointer overtakes the input pointer (first at in=$7DBF4, out=$7DCF2), but only above $7DC00, so no real data is overwritten. In the emulator, with zeroed RAM or RAM filled with $55, $C0..$7E000 is identical and only the memory above it differs. On real hardware, $89 bytes in that garbage could in principle smash the $7F000 block or the rte frame at $7FFF8. **A port should take the image as $C0..$7E000, i.e. `rle(lz_output)` exactly, and ignore the over-read.** The reference asserts `$C0 + len(image) == $7E000`.

### What runs at $C0

It is the program itself, not another decrunch stage. It builds a fake ExecBase at $66B88 (writes $4, ChkBase, ColdCapture=$66E and the checksum), calls a module-player init at $E0C (sample pointer table, pattern scan), saves INTENA/DMACON, takes over the level-3 vector ($6C = $9CA), sets COP1LC = $31F8 and patches copper lists. It then waits for a VBL counter at $20996 (`cmp.w $20996,d7; beq` at $928), which never changes in the emulator because no interrupts are delivered. The earlier 60M-instruction run (`../emu/gv4.mem`) changed only small areas: variables and copper words. The image contains no decrunch idioms (no `lsr.l #1,d0; bne`, no bit-refill loops, no PP20/CrM/IMP!/RNC signatures) and no disk access. All article text is plain ASCII in the image, about 19 KB at $2267D (credits, news, member lists, "THIS IS THE END OF GRAPEVINE #4"). There are four `M.K.` modules: $17EF7, $18B1A, $2194F, $24764.

Entry state: supervisor mode, SR=$2000, SSP=$7FFFE, all DMA and interrupts off, a6=$DFF000, a5=$DFF180, d7=$FFFFFF89. Vector $20 still points into the freed hunk. The $7F000 block is still resident.

---

## Notes for a TypeScript port

- Identify by content, not by issue number. Double Action: `' Double Action v1.0 '` in the code hunk, plus the prologue `47F9 00DFF000 377C 4000 009A 377C` at base. Base is 0, or follows the `2C78 0004 … 6600 d16` preamble, where base = 10 + d16. DEFJAM: hunk +0 = `4DF9 00DFF000 7E00 303C 7FFF 3D40 0096…` and `' DEFJAM '` before +0x80.
- Read every parameter from the stub, as `unpack_double_action` / `unpack_defjam` do, and assert the invariants. For Double Action, choose the 3-class tree when `343C 0302` (move.w #$302,d2) appears in the decruncher. Otherwise use the 2-class tree. Those are the only two variants seen.
- Both bit readers work on big-endian longwords read *backwards* from the end, with a sentinel bit. Implement them exactly. Double Action reads MSB first with `lsl` and sentinel 1 at bit 0. DEFJAM reads LSB first with `lsr` and sentinel 1 at bit 31. In both, the first longword is used without inserting a sentinel. Use `>>> 0` / `Math.imul`-free shifts and keep `buf` as an unsigned 32-bit value. `(w << 1) | 1` needs `>>> 0` in JS.
- Decode the LZ passes into a fresh `Uint8Array` of the known output length, writing backwards. The in-place margins only matter on the Amiga. Overlapping copies have to be byte-by-byte, so `copyWithin` cannot be used for them.
- Double Action termination is "refill needed at the start of the data". Implement it as a flag or exception in `getbits` and then check `p === 0`. Do not loop on `p > 0`, because the stub doesn't. DEFJAM terminates on `p <= 0` after the literals and after each copy.
- Treat RLE run counts of 0 as 256 in Double Action. DEFJAM runs are n+3 bytes. A DEFJAM `$89 00` is a literal $89. The lowest Double Action RLE byte is always literal.
- Colour flashing ($DFF180), LED/filter ($BFE001 bit 1), drive-motor writes ($BFD100), DMACON/INTENA writes and the privilege-violation trick are all cosmetic or system takeover, and can be ignored. Issue 3's 512K check could be shown as a message, or skipped.
- Cost: the Python reference decodes all four files in 0.7 s in total, so a bit-at-a-time TS port needs no optimisation.
- Test vectors: the four sha1 values in the table above, which are the full image sha1s printed by `gv14unpack.py`.
