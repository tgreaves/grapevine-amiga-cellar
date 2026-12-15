# Grapevine issues 1–4: the decrunched program

Scope: the program each issue's executable unpacks to (crunchers are in `gv14-crunchers.md`). All facts are [C], read from the disassembly of the decrunched images, unless marked [E] (estimate) or [?] (unverified). Every address is absolute: these are chip-RAM programs with fixed addresses and no relocation.

Images used: `emu/gv1.mem`, `emu/gv2.mem`, `emu/gv3.mem`, and for issue 4 `emu14/gv4.run.mem`. The issue 4 image is complete: the text ends in `xx`, the font follows directly, and the module's computed end ($1FA86) runs into the program's variables ($1FA8C). `gv14-crunchers.md` checks every image byte-for-byte against the emulator. Listings: `re/g14/gv1.lst`, `gv2.lst`, `gv3.lst`, `gv4raw.lst` (disassembler `re/g14/mdis.py`, copper dumper `re/g14/cop.py`). Prototype renderer: `re/gv14render.py`, which wrote the `re/gv14-<issue>-*.png` files.

## 0. Summary: two engines, four data sets

| | Issue 1 (Jun 91) | Issue 2 | Issue 3 | Issue 4 (Sep 91) |
|---|---|---|---|---|
| Entry | $28000 | $20000 | $16000 | $C0 |
| OS use | Forbid, graphics `LOFlist` swap, chains the level-3 vector; returns to CLI | same; also clears ExecBase `ChkBase` at start | as issue 1 (Forbid ×2); on exit **reboots** (`ChkBase`=0, `Supervisor($FC00D0)`) | **no OS**: builds its own ExecBase at $66B88 with an anti-rip ColdCapture at $66E, bangs COP1LC, own `rte` handlers; on exit **reboots** (`trap #0` → $FC00D0) |
| Background | 16-colour **plasma**, drawn on screen pixel by pixel, with colour cycling | same, extra post-multiplier parameter, 9 palettes | 1-bit **moiré**: two copies of a precomputed op-art ring pattern on Lissajous paths, dual playfield, colours flash with the music | same as 3 |
| Text | 1 plane, single colour (cycling whites), page **slides** down and out, new page slides up into place | same | 3-plane shaded font in front of the moiré; page cleared at once, then **typed** one glyph per 2 frames with an 8-step mask "grow" | same as 3 |
| Font | 60 glyphs $20–$5B, 16×16×1 | 63 glyphs $20–$5E, 16×16×1 | 59 glyphs $20–$5A, 16×16×3, blue | 60 glyphs $20–$5B, 16×16×3, grey |
| Line pitch | 17 | 16 | 16 | 17 |
| Pages | 43 | 50 | 83 | 101 |
| Module | "1960's", M.K., 215,784 B | "movies", M.K., 114,558 B | header-stripped MOD, 158,368 B | header-stripped MOD, 113,738 B |
| Replayer | NoiseTracker-style (E = filter only) | ProTracker 1.x | ProTracker 1.x + colour-flash hook | same as 3 |

Issue 2 is issue 1's code, refined: a 7th plasma parameter, more palettes, a full-width text clear, a 16-px pitch, a bigger font and an outro picture. Issue 4 is issue 3's code, reassembled to run without the OS, with a 17-px pitch, a 60-glyph font, other intro and outro pictures and a $555 background flash. A port needs two engines with per-issue tables, not four programs.

## 1. Display geometry (all issues, text screen)

Copper lists: issue 1 $294A0; issue 2 $23400–$234F3; issue 3 $19CA4 (inside the list at $19758); issue 4 $3D8C (inside the list at $3840).

- DIWSTRT $2272, DIWSTOP $39C6, DDFSTRT $28, DDFSTOP $D0 (issues 1/2: 22 words = 352 px) or $D8 (3/4: 23 words, to leave room for scrolling), BPLCON1 low nibble $C (12-px delay).
- The bitmap is 352 px wide (44 bytes). **Visible bitmap columns 5–344** (340 px). Bitmap row 0 shows on line 35; rows 0–276 are visible (277 lines). Line 34 has 0 planes, and line 312 switches back to 0 planes (`WAIT 56+256 / BPLCON0 $0200`).
- A copper `INTREQ $8010` after the line-255 wrap raises the level-3 COPER interrupt once per frame. Every handler checks INTREQR bit 4. The per-frame work all runs from this interrupt (50 Hz PAL).
- Each copper list holds blocks of `BPLCON0 $1200` moves and WAITs for lines 1–12 and for lines past 315 (issue 2 at $22F10–$233FF and from $234F4; issues 3/4 likewise). Nothing writes to them and they fall in vertical blank or past the end of the PAL frame, so they show nothing. They look like a leftover template. A port can ignore them.
- Sprites: issues 1/2 set SPR0PT=0 (no pointer is drawn). Issues 3/4 point SPR0–6 at a blank word ($7D58C / $66A08). No sprites are used and the mouse pointer is hidden.

## 2. Issues 1 and 2: the plasma engine

### 2.1 Program structure

| | Issue 1 | Issue 2 |
|---|---|---|
| Main / intro | $28000–$286A0 | $20000–$206DA |
| Next page / prev page / render page | $286B8 / $286DC / $2870E | $206DC / $20700 / $20732 |
| Glyph blit | $287F2 | $20814 |
| Palette fade | $2887A (d7 = colours−1, a0 target, a1 current) | $2089C |
| Wait d6+1 frames | $28924 | $20946 |
| Plasma value / plot | $28938 / $289AE | $2095A / $209D0 |
| Level-3 handler | $28A28 (chains the old vector via `jmp` at $28CD8) | $20A4A |
| mt_init / mt_music / mt_end | $28CDE / $28DC2 / $28D96 | $20D00 / $20D96 / $20D74 |
| Module | $295AC | $239D8 |

Main loop ($283C2 / $20380): for y = 0…277, for x = 0…351, compute v(x,y) and plot it into 4 bitplanes of the **displayed** buffer, so the plasma visibly builds top to bottom over the old one. After each row it checks the quit flag and the latched mouse button and calls prev/next. After a full frame:
- The palette table index decrements (issue 1: 5…0 over 6 tables; issue 2: 8…0 over 9) and the cycle position resets (§2.3).
- Every 3rd frame (counter $5E42A / $3FDD4, initially 3) the coefficient set index decrements (13 sets, 12→0, wrapping to 12). The new set is self-modified into the `mulu #imm` operands.

### 2.2 Plasma

```
S = 512-word table (issue 1 $5E436, values 219..1828; issue 2 $3FDE0, values 0..2048; copy verbatim)
k = coefficient set (issue 1 $5E38A + 12*n: 6 words; issue 2 $3FD1A + 14*n: 7 words)
sum = S[(x*k0)&511] + S[(x*k1)&511] + S[(x*k2)&511] + S[(y*k3)&511] + S[(y*k4)&511] + S[(y*k5)&511]
v   = ((sum * K) & 0xFFFF) >> 11 & 15        K = 16 (issue 1) or k6 (issue 2)
```

Bit p of v goes to plane p+1 (bset/bclr). Colour index = v. Row 278 is never drawn.

Coefficient sets (first used: index 12, then 11, 10, … 0, 12):

| n | Issue 1 (k0..k5) | Issue 2 (k0..k5, K) |
|---|---|---|
| 0 | 2 2 2 2 2 2 | 5 2 2 5 5 5, 48 |
| 1 | 5 2 2 5 5 2 | 7 4 2 9 5 3, 16 |
| 2 | 12 12 1 2 1 1 | 4 4 1 8 8 3, 32 |
| 3 | 7 4 2 9 5 3 | 5 1 1 7 1 1, 64 |
| 4 | 9 9 9 9 9 9 | 10 5 0 3 3 0, 48 |
| 5 | 4 4 1 8 8 3 | 3 2 1 15 8 2, 16 |
| 6 | 5 1 1 7 1 1 | 2 2 2 15 2 1, 32 |
| 7 | 10 5 0 3 3 0 | 15 2 2 15 2 2, 16 |
| 8 | 3 2 1 15 8 2 | 3 2 1 3 2 1, 96 |
| 9 | 2 2 2 15 2 1 | 9 9 9 9 9 9, 32 |
| 10 | 15 2 2 15 2 2 | 12 12 1 2 1 1, 32 |
| 11 | 3 2 1 3 2 1 | 4 3 2 6 4 2, 48 |
| 12 | 4 3 2 6 4 2 | 1 0 0 1 0 0, 128 |

**Draw speed** [E]: by 68000 cycle counting, about 1,000 cycles per pixel in issue 1. That is ≈14 s of pure CPU for the 352×278 frame, and about 15–17 s on a stock A500 with the replayer and 5-plane DMA. So the plasma is redrawn about every 15 s, and the coefficients change about every 45–50 s. Issue 2 is about the same. Measure in WinUAE if exact pacing matters.

### 2.3 Colour cycling and text colour (level-3 handler)

- A frame toggle ($5E42E / $3FDD8) flips every frame. Work runs on the frames where it becomes 0, i.e. every 2nd frame, and only while cycling is enabled (flag $5E42C / $3FDD6 = 0).
- **Plasma colours, every 2 frames**: COLOR*n* ← COLOR*n*+1 for n = 1…14, and COLOR15 ← T[i], where i counts down 15, 14, … 0, 15 and T is the current 16-entry palette. In steady state COLOR*n* = T[(15 − n − step) mod 16]: the bands flow towards lower plasma values with a period of 32 frames. COLOR00 is not cycled (black). A new palette therefore flows in through COLOR15 over 15 steps. Cycling starts from all-black colours.
- **Text colour, every 4 frames**: COLOR16–31 are all set to TC[j], j counting down from 14, where TC = $FFF $FFE $FFD $FFC $FFC $FED $FDE $FCF $FCF $EDF $DEF $CFF $CFF $DFF $EFF $FFF (issue 1 $5E21C, issue 2 $3FB40). Text is plane 5, so it always covers the plasma in a single near-white tint.

Palettes (16 words each, symmetric dark-bright-dark ramps):

| Issue | Table of pointers | Order used | Tables |
|---|---|---|---|
| 1 | $5E33C (6) | start $5E23C cyan, then idx 5,4,3,2,1,0: $5E2DC green, $5E2BC red, $5E29C blue, $5E27C yellow, $5E25C magenta, $5E23C cyan | $5E23C–$5E2FB |
| 2 | $3FCC0 (9) | start $3FC20, then idx 7…0, 8: $3FC00 green, $3FB80 magenta, $3FC40 dim green, $3FBC0 blue, $3FB60 cyan, $3FC60 dim blue, $3FBE0 red, $3FBA0 yellow, $3FC20 dim red | $3FB60–$3FC7F |

### 2.4 Text format and page layout

- The text runs from a leading `xx` to a trailing `xx`: issue 1 $5E886–$60B0B (8,838 B, 43 pages); issue 2 $40230–$42C10 (10,721 B, 50 pages). The text pointer ($5E880 / $4022A) starts on the second `x`.
- **Pages**: a page is the bytes between one `x` ($78) and the next. Rendering starts 2 bytes after the `x`, skipping the `x` and its LF. *Next* is a no-op when the byte after the current end `x` is also `x` (the last page). *Prev* scans back past the start `x`; if the byte before that is `x` (the leading `xx`), it is a no-op.
- **Lines**: any byte < $20 (LF, and NUL in issue 2) ends a line, so `\n\0\n` makes two blank lines. Lines are ≤ 20 characters in all four texts. No text line falls below the visible area.
- **Centring**: n = number of bytes ≥ $20 on the line (the `a` markers count). Character c (1-based) is drawn at x = 8 + 16c + 8(20 − n), y = 8 + pitch × line. Odd 20 − n uses blitter shift 8. Example: a 20-character line covers bitmap x 24–343, so text is centred about 8 px right of the screen centre.
- **Characters**: `a` ($61) is drawn as a space. In the original authoring it was probably a highlight marker; here it only pads, symmetrically (`a>>NAME<<a`). Every other byte ≥ $20 is glyph c − $20. There is no colour, font or centring code. `@` is a glyph: a filled circle in issue 1, a smiley in issue 2. Issue 2's font has extra glyphs: `[` fist, `\` horizontal chain, `]` chain corner, `^` vertical chain (the "LSD" boxes). In issue 1 `&` is a star and `*` an asterisk.
- **Font**: 1 plane, 16 rows, glyph g at bytes 2g…2g+1 of each row. Issue 1: $60B18, row stride 120 (60 glyphs). Issue 2: $42C18, stride 126 (63 glyphs). Glyphs are ORed into the plane (minterm A|B, ALWM 0). Renders: `gv14-1-font.png`, `gv14-2-font.png`.
- **Render** (`$2870E`): blitter-clear the back buffer, then one 2-word-wide, 16-row blit per character. Issue 1 clears only bytes 2–41 of each row (DMOD 4, 20 words). The right half of the 20th character of a 20-character line (x 336–343) is never cleared, so fragments of earlier pages' `*`/`&` rules can build up at the right edge (a faithful-port quirk). Issue 2 clears all 44 bytes.
- **Buffers**: two text planes ping-pong. Issue 1 uses $72A28 and $75940, which overlap by 220 bytes (rows 274–278 of the first; harmless). Issue 2 uses $65A10 and $68A04. The plasma planes are $66A58/$69A4C/$6CA40/$6FA34 (issue 1) and $59A40/$5CA34/$5FA28/$62A1C (issue 2), each 12,276 B = 279 rows.

### 2.5 Page transition (vertical slide)

Copper: line 35 `BPLCON0 $4200` (plane 5 off), then `WAIT d` → `BPLCON0 $5200`. The bitplane-5 pointer only advances on lines where plane 5 is fetched, so the text plane's row 0 appears **at line d**. Moving d therefore slides the whole text page; it is not a wipe. The table is at $5E836 / $401E0: 35, 45, …, 305 (28 words) followed by a 0 sentinel. The handler steps through it once per frame. For d ≥ 255 the code waits for line 255 and then line d − 255, which puts the text one line lower than the < 255 path.

1. Phase 1, 28 frames: d = 35 → 305. The current page slides down and off the bottom at 10 lines per frame.
2. On the sentinel frame: swap the buffers. The newly rendered back buffer becomes BPL5PT, while d stays at 305.
3. Phase 2, 28 frames: d = 305 → 35. The new page slides up into place.

That is ≈57 frames (1.14 s). The new page is rendered into the hidden buffer when the button is acted on, before the slide starts. During a transition the busy flag ($5E388 / $3FD18) blocks new button latches. The first page after the intro slides in the same way (the old buffer is empty).

### 2.6 Controls

- The handler reads LMB (CIAA PRA bit 6) and RMB (POTGOR bit 10) every frame: value 1 = LMB, 2 = RMB, 3 = both. 3 sets the quit flag at once, even mid-transition. Otherwise the value is latched only when not busy and no latch is pending. The main loop acts on the latch at the next plasma row (≈50 ms): LMB = previous page, RMB = next.
- There is no keyboard handling. Holding a button repeats, one page per transition (≈1.15 s). LMB on page 1 and RMB on the last page do nothing.

### 2.7 Intro and outro

The fade routine runs 15 iterations × (R pass, G pass, B pass). Each pass moves every colour's component 1 step toward the target, waits 1 frame and copies to the copper, so **every fade is 45 frames** whatever the distance. "Wait n" means n+1 frames.

**Issue 1** (the screen starts at $66A58, 5 planes row-interleaved, BPL1MOD $B0):
1. Fade 32 → white ($5E1BA), then fade 32 → intro picture 1 palette $5E098, wait 301, fade 32 → white.
2. Clear, blit intro picture 2 to bitmap (64, 31), 4 planes interleaved (mod $84). Then, for each palette $5E0D8 (wait 151), $5E0F8, $5E118, $5E138, $5E198, $5E178, $5E158 (wait 51 each): fade 16 → palette, wait, fade 16 → $5E1B8 (black + white). Then fade 16 → $5E0D8, wait 101, fade 16 → white, fade 16 → black ($5E1FC).
3. Switch to non-interleaved planes and the text phase. The intro lasts ≈1,760 frames, about 35 s.
- **Quit**: wait 76, slide the page out (phase 2 aborted), plane 5 off, cycle to the black table ($5E1FC) and wait 81, cycling off, clear, fade to white. Then intro picture 2 with palette $5E0D8 fades in from white, holds 151 frames and fades to white. Restore the copper and vector, return 0.

**Issue 2**:
1. Fade 32 → white ($3FABE). Intro picture 1 (4 planes interleaved): fade 16 → $3F99C, wait 201, fade 32 → white.
2. 5 planes interleaved (mod $B0): clear, blit two 256 × 121 halves to (48, 13) and (48, 134), fade 32 → $3F95C, wait 301, fade → white.
3. Fade 32 → $3FC20 (dim red and green ramps), then the text phase. About 770 frames.
- **Quit**: as issue 1 up to cycling off. Then clear the copper colours, blit the outro picture (2 blits, at (16, 0)), fade 32 → $3F9BC, wait 301, fade → white, fade → black, exit. It wipes $433F8 for 91,720 bytes after closing.

### 2.8 Assets (issues 1/2)

| Asset | Address | Format | Palette | Shown at |
|---|---|---|---|---|
| 1: intro picture 1 ("Grapevine Issue I", by Spirit) | $66A58 | 352 × 279 × 5, row-interleaved, 44 B per plane row (61,380 B) | $5E098 (32) | 0, 0 |
| 1: intro picture 2 (LSD fist) | $61298 | 208 × 216 × 4, row-interleaved, 26 B per plane row (22,464 B) | 7 × 16: $5E0D8 grey, $5E0F8 red, $5E118 green, $5E138 blue, $5E198 yellow, $5E178 magenta, $5E158 cyan | 64, 31 |
| 2: intro picture 1 ("LSD Presents") | $59A40 | 352 × 277 × 4, row-interleaved, 44 B | $3F99C (16) | 0, 0 |
| 2: intro picture 2 (Grapevine II, two halves) | $50300, $54EA0 | 2 × 256 × 121 × 5, row-interleaved, 32 B (19,360 B each) | $3F95C (32) | 48, 13 / 48, 134 |
| 2: outro ("Issue 3 released end of July") | $433F8 | 320 × 265 × 5, row-interleaved, 40 B (53,000 B) | $3F9BC (32) | 16, 0 |

Fixed tables: issue 1 $5E1B8 (black + 15 white), $5E1BA (32 white), $5E1FC (32 black), $5E2FC (current). Issue 2 $3FABC/$3FABE (white), $3FB00 (black), $3FC80 (current). Issue 2's $3F9FC–$3FABB repeats issue 1's picture-2 tint palettes but is not used. Renders: `gv14-1-intro1.png`, `gv14-1-intro2-palettes.png`, `gv14-1-intro2-screen.png`, `gv14-2-intro1.png`, `gv14-2-intro2-screen.png`, `gv14-2-end-screen.png`, pages `gv14-1-page00/02/08.png` (08 is the empty "colour cycling" page), `gv14-2-page00/01/02.png`.

## 3. Issues 3 and 4: the moiré engine

### 3.1 Program structure

| | Issue 3 | Issue 4 |
|---|---|---|
| Main / intro | $16000 | $C0 |
| Intro handler (music only) / text handler | $168B8 / $168F4 | $9CA / $9F6 |
| Copper lists: intro / text | $19108 / $19758 | $31F8 / $3840 |
| Pattern value / plot | $16824 / $1687A | $936 / $98C |
| Next / prev / render (queue builder) | $165B4 / $165D8 / $1660A | $6CA / $6EE / $720 |
| Glyph blit (in handler) | $16CB6 | $DA8 |
| Module / mt_init / mt_music | $19D54 / $16D1A / $16DCC | $3E3C / $E0C / $EBE |
| Variables | $416F2–$41745, $40816–$40887 | $2097A–$209CD, $1FA8C–$1FB0F |

### 3.2 Moiré background

Pattern P (352 × 347 × 1 bit, 44-byte rows, two buffers: issue 3 $63074/$6E4EC, issue 4 $4C4F0/$57968):

```
(m1, m2, K, table) = set n   (issue 3 $41698 + 10n, issue 4 $20920 + 10n; u16, u16, u16, u32 pointer to a 512-word table)
v = S[((x+80)*m1)&511] + S[((y+109)*m2)&511]
P(x,y) = ((v*K) & 0xFFFF) >> 11 & 1
```

| n | m1 m2 K | table (3 / 4) |
|---|---|---|
| 0 | 1 1 50 | $41F46 / $211CE |
| 1 | 2 2 70 | $42746 / $219CE |
| 2 | 1 1 50 | $41746 / $209CE |
| 3 | 1 1 50 | $41B46 / $20DCE |
| 4 | 1 1 100 | $42B46 / $21DCE |
| 5 | 2 2 30 | $41746 / $209CE |
| 6 | 2 2 70 | $42346 / $215CE |
| 7 | 1 1 100 | $42346 / $215CE |
| 8 | 1 1 250 | $42746 / $219CE |

The six 1-KB tables (sine-like waveforms, 0–2048) lie at $41746–$42F45 (issue 3) and $209CE–$221CD (issue 4); copy them verbatim. Results are concentric-ring op-art patterns (`gv14-3-patterns.png`).

- **Schedule**: the intro draws set 8 into the back buffer (read index, then decrement). The text phase starts with a 50-frame countdown, then swaps, so set 8 becomes visible. It then draws set 7 three times, which is only a delay since the back buffer is invisible. Then a 50-frame countdown and a swap at its end, and the next set. Sets after the first: 7, 5, 4, 3, 2, 1, 0, 8, 7, 6, 5, …: the code decrements again before reading, so 6 is skipped on the first pass only. [E] About 650 cycles per pixel, so one 347-row draw takes ≈11 s of CPU and ≈14–15 s with the per-frame blits. The visible pattern changes about every 45 s.
- **Display**: dual playfield (`BPLCON0 $5600`). PF2 = planes 2 and 4 = two layers of the front pattern; PF1 = planes 1, 3, 5 = text, in front (BPLCON2 $000A). Every frame the handler advances the Lissajous phases (x1 += 5, y1 += 7, x2 += 8, y2 += 6, all mod 512; initially 0, $80, $32, $B2), and each offset = L[phase] >> 2 from a 512-word table of values 0–64 (issue 3 $42F46, issue 4 $221CE), giving 0–16. Plane 2 shows the pattern directly. Plane 4 shows a blitter copy shifted by the sub-word difference (`BLTSIZE $5516`, 340 rows × 22 words, double-buffered: issue 3 $66C9C/$6A8C4, issue 4 $50118/$53D40). The PF2 scroll is set to 15 − (x1 & 15). Reading the pattern as a linear bit stream (row-major, 352 bits per row), the net effect on screen pixel (X, Y) (X = 0 at the window's left edge) is:
  - layer 1 = Pbits[(Y + y1)·352 + X + 2 + x1]
  - layer 2 = Pbits[(Y + y2)·352 + X + 17 − x2]

  The layers move in opposite horizontal directions. PF2 colour = layer1 + 2·layer2 → COLOR09 / 10 / 11; 0 = transparent (COLOR00).
- **Music-driven colours** (replayer hook, issue 3 $16EBC, issue 4 $FAE): when a note with an instrument number starts on channel 0/1/2/3, it sets COLOR00 = $222 (issue 4: $555) / COLOR09 = $800 / COLOR10 = $080 / COLOR11 = $008. Every 2 frames the handler fades them: COLOR00 −$111, COLOR09 −$100, COLOR10 −$010, COLOR11 −$001, clamped at 0. Red, green and blue layers therefore flash per channel and the background pulses grey. No flashes during the 50-frame swap countdown (flag $41738 / $209C0), so the pattern is dark when it is swapped. Initial values are $444/$800/$080/$008.

### 3.3 Text

- Text: issue 3 $4334C–$47A17 (18,124 B, 83 pages); issue 4 $225D4–$270E9 (19,222 B, 101 pages). Pointer $43346 / $225CE. Same page, line, centring and `a` rules as §2.4. Text base = row 8. Pitch: issue 3 16 ($840 = 16 × 132), issue 4 17 ($8C4).
- **Text planes**: 3 planes row-interleaved at 44 B (stride 132), 279 rows: issue 3 $72114 (36,828 B), issue 4 $5B590. Single-buffered, and cleared by the CPU at once when a page is rendered.
- **Font**: 16×16, 3 planes, row-interleaved (row r, plane p at base + (3r+p) × stride + 2g). Issue 3: $47A1C, stride 118, 59 glyphs ($20–$5A), PF1 colours 1–7 = $ADF $000 $5BF $08D $05A $036 $023. Issue 4: $270F0, stride 120, 60 glyphs ($20–$5B; issue 1's font design shaded), colours $EEE $CCC $AAA $888 $666 $444 $222. Colour 0 is transparent and shows the moiré. Renders: `gv14-3-font.png`, `gv14-4-font.png`.
- **Typing**: the renderer builds a queue of 12-byte entries (glyph source, destination, BLTCON0/1): 8 null entries (preset at $40828 / $1FAB0), one entry per character including spaces and `a`, 8 null entries, then a zero terminator. On every 2nd frame (step t) the handler blits entries t…t+7, entry t+k with mask frame 7 − k, then t += 1. Each character therefore appears at step j+1 and grows through mask frames 0…7 over 8 steps (16 frames); typing runs at 25 characters/s. The page is done at step n+8, so a page takes 2(n+9) frames.
  - Blit (`$16CB6`): A = mask, B = glyph, C = D = destination, minterm $CA (cookie cut: mask ? glyph : destination), 48 rows × 2 words, ALWM 0. In pixel terms: for glyph row r and plane p, destination = (glyph & M) | (destination & ~M), with M = mask row 3r+p of the frame.
  - **Masks**: 4 sets of 16 B × 48 rows. Issue 3: $4903C, $4933C, $4963C, $4993C. Issue 4: $28770, $28A70, $28D70, $29070. Frame f is bytes 2f…2f+1 of each row; frame 0 is thinnest and frame 7 full. The patterns are a widening vertical bar, a diagonal wipe, a wedge and a set of horizontal lines (`gv14-3-masks.png`). The set rotates per page: indices 2, 1, 0, 3, 2, … (variable $41704 / $2098C, decremented before use).
- **Controls**: the same button sampling and latching as §2.6. Busy ($40822 / $1FAAA) is set from render until the queue empties, so a page change is possible only after typing finishes. Holding a button repeats at typing speed. The main loop acts on a latch at the next pattern row, but not during the 50-frame swap waits (up to 1 s of latency). Both buttons: wait for typing to finish, clear the text, then run the outro.

### 3.4 Intro and outro

Intro screen (both issues): lines 45–299 show rows 0–254 of a 320-px, row-interleaved picture (40 B per plane row, modulo $78 or $A0).
- **Issue 3**: DIW $2C81–$2CC1, DDFSTRT $30, BPLCON1 0. Bitmap columns 16–319 appear at screen x 0–303 and the last 16 px show COLOR00.
- **Issue 4**: DIW $2150–$40F0 (open border), BPLCON1 $CC. The whole 320 px are visible, 4 px left of the standard position; the border shows COLOR00.

| Step | Issue 3 | Issue 4 |
|---|---|---|
| Start | fade 32 → black ($62F34), fade 32 → picture A palette $63034 | fade 32 → black ($4C370), fade 16 → picture A palette $4C4B0 |
| Picture A, 4 planes | $58F34, "LSD images of perfection" | $42370, "LSD present" cartoon (colour 0 = white) |
| While pattern rows 0–219 are computed | picture A shows | picture A shows |
| At row 220 | fade 32 → black, picture B, fade 32 → $62FF4 | fade 32 → black, picture B, fade 32 → $4C470 |
| Picture B, 5 planes | $4C734, "Grapevine Issue 3" | $35B70, Spider-Man "Grapevine four" |
| Rows 220–346, then | fade 32 → black, switch to the text copper and handler, render page 1 | same |
| Outro | intro copper again; blit the 320 × 55 × 5 strip $49C3C ("GRAPEVINE#4 OUT END OF AUGUST") over picture B rows 201–255; fade 32 → $62FF4, wait 201 | outro picture $29370 (320 × 256 × 5, "Grapevine issue five out end September"); fade 32 → $4C430, wait 301 |
| Then | fade → black, fade → white ($62F74), mt_end, wipe $47A1C for 111,896 bytes, reboot | fade → black, fade → white ($4C3B0), wipe $270F0 for 152,196 bytes, reboot. On reset, ColdCapture $66E also wipes memory and flashes the screen. |

Intro length [E]: about 15 s, set by the pattern computation (≈11 s plus 5 fades), not by fixed waits. Picture A shows for about 63 % of the computation time. Renders: `gv14-3-introA.png`, `gv14-3-introB.png`, `gv14-3-end-screen.png`, `gv14-4-introA.png`, `gv14-4-introB.png`, `gv14-4-end.png`, pages `gv14-3-page00/02.png`, `gv14-3-moire-set8.png`, `gv14-4-page00/01/02.png`.

The outro blit in issue 3 is `BLTCON0 $09FA` (A and D, minterm A|C) with C disabled, so D = A | BLTCDAT. BLTCDAT is assumed 0, making it a plain copy [?].

## 4. Music

| Issue | Module | Layout | Patterns / song length | Samples | Replayer |
|---|---|---|---|---|---|
| 1 | $295AC–$5E093, "1960's" (5 cover versions, per the text) | standard 31-sample M.K. | 55 / 80 | 18 named | NoiseTracker-style: 0–4, A–D, F = speed, **E**xy = filter (bit 0 of xy) only. The module's 98 `E9x` retriggers become filter toggles. |
| 2 | $239D8–$3F955, "movies" | standard M.K. | 59 / 73 | 13 | ProTracker 1.x (E commands, 9, 6/5, 7 …). The second `M.K.` at $34F6B is inside sample data and is not a module. |
| 3 | $19D54–$407F3 | header-stripped (§18.2 of SPEC: 31 × 8-byte sample records, song length +$F8, positions +$FA, 4 zero bytes, patterns +$17E) | 64 / 69 | 15 | ProTracker 1.x + the colour hook (§3.2) |
| 4 | $3E3C–$1FA85 | header-stripped | 37 / 85 | 18 | same as 3 |

All replayers run from the level-3 copper interrupt at 50 Hz from the first frame, through intro, text and outro. There is no CIA timing; Fxx is speed. The filter/LED is toggled (issues 1/2) or forced off (3/4) at start. The port's `earlyModule` (header-stripped → M.K.) and `music.ts` cover 3/4. Issue 1 needs NoiseTracker semantics if it is to sound as it did: E = filter, no E9 retrigger.

## 5. Port assessment

What a native port needs:
1. **Asset extraction**: per-issue address tables (above), read from the unpacked images (`gv14unpack.py`). Assets are the text, fonts, palettes, the coefficient and sine tables, masks, row-interleaved pictures, and the module (converted to M.K. for 3/4). Everything is data except the two engine algorithms.
2. **Engine A (issues 1/2)**: a 352 × 279, 5-plane indexed framebuffer (visible window x 5–344, rows 0–276), and an incremental plasma writer at a configurable pixels-per-frame rate (≈1/750 of a frame per 20 ms, [E]). On top of that: the colour-cycling and text-colour tables at 2/4-frame cadence, the text plane with OR glyphs, and the two-buffer **slide** transition (text plane row 0 at line d, 28 + 1 + 28 frames). Optionally issue 1's uncleared x 336–343 strip.
3. **Engine B (issues 3/4)**: precompute the 9 moiré patterns. Composite two layers with the linear-bitstream offsets and the Lissajous tables, apply the music-triggered colour flashes (needs note-on events per channel from the player), add the 3-plane text layer with the 8-frame mask-grow typing queue, and swap patterns on a timer (≈45 s [E]) with the 50-frame no-flash darkening.
4. **Intro and outro sequencers**: fade (45 frames, R/G/B passes), waits, picture placement. For 3/4 the intro length should be modelled on the original computation time (≈7 s on picture A, ≈4 s on picture B [E]).
5. **Controls**: mouse buttons only. LMB previous, RMB next, both quit. Inputs are ignored while busy. Holding a button repeats per transition or typing. Quit plays the outro and then returns to the menu, where the original returned to the CLI (1/2) or rebooted (3/4). Keyboard equivalents would be a port addition.

Risky or unknown:
- Pacing: the plasma redraw speed (visible in 1/2) and the moiré swap interval (3/4) come from 68000 cycle estimates, not measurements. The bitplane/blitter DMA share is approximate. Check against WinUAE (stock A500, OCS, 512K chip).
- Copper subtleties: the d ≥ 255 off-by-one in the slide, the first-frame states (the empty front buffer and the 50-frame dark start in 3/4), and BLTCDAT in issue 3's outro blit.
- Issue 1's stale right-edge pixels, a faithful quirk or a bug, are a deviation to decide (DEVIATIONS.md).
- Issue 1's E9 handling (filter vs retrigger) in the module player.
- The inert copper blocks are assumed invisible (vertical blank or past PAL line 312). That is consistent with OCS behaviour but not checked in an emulator.
