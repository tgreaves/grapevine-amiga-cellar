# Grapevine Amiga Cellar

A browser recreation of *Grapevine*, the Amiga scene diskmag published by LSD from 1991 to 1995. The site loads the original, untouched disk images (ADFs), decodes them in the browser, and shows each issue through a faithful rebuild of that issue's own viewer: its panels, fonts, palettes, music, controls and quirks.

Live at **https://grapevine.extricate.org/**. Every push to `main` deploys (Cloudflare Workers static assets, `wrangler.jsonc`).

## Principles

- **Untouched originals.** `adf/` holds the disk images exactly as distributed; the site serves them as-is and parses them client-side.
- **Native decoding, no emulation.** Every format and cruncher is reimplemented in TypeScript. A 68000 emulator was used only as a lab tool during research, to check decoders and observe the programs; nothing in the site emulates.
- **Each issue keeps its own interface.** Panel artwork, music and look and feel differ between issues, so each runs on a rebuild of its own viewer rather than a shared modern shell.
- **Built from the code.** With no real Amiga or emulator screenshots to compare against, layouts, timings and behaviour come from disassembling each viewer (copper lists, renderers, input handlers). `SPEC.md` records the facts with their evidence; anything the recreation does differently is listed in `DEVIATIONS.md`.

## Issues and engines

Grapevine went through five distinct programs, and the site has an engine for each.

| Issues | Years | Engine (source) | Disks | Articles stored as | Executable packing | SPEC |
|---|---|---|---|---|---|---|
| 1–2 | 1991 | Demo program, plasma (`src/app/plasma.ts`) | 1 | one text inside the program | Double Action v1.0 | 19 |
| 3–4 | 1991 | Demo program, moiré (`src/app/moire.ts`) | 1 | one text inside the program | Double Action v1.0 (3), DEFJAM (4) | 19 |
| 5–7 | 1991 | Earliest viewer (`src/app/earlyviewer.ts`) | 1 | `GRAPEDATA*.BIN`: PowerPacked records | none (5), PowerPacker executable (6–7) | 18 |
| 8–13 | 1992 | Older viewer (`src/app/oldviewer.ts`) | 1–3 (9 and 10: each disk boots on its own) | `GrapevineArticles`: `TXT!` / `GFX!` records | LZ cruncher | 17 |
| 14–21 | 1993–95 | Later viewer (`src/app/main.ts`) | 2–3 | `GrapevineArticles`: `GART` containers, `ClipStore` clip art | Huffman/LZ or LZ cruncher | 3–16 |

### How the engines differ

| | Demo (1–4) | Earliest (5–7) | Older (8–13) | Later (14–21) |
|---|---|---|---|---|
| What it is | A demo: one long text paged over an animated background | Keyboard-driven reader | Reader with a control panel, mouse and keyboard | Reader with a control panel and tiled requesters, mouse and keyboard |
| Navigation | Next/previous page only | Two-digit article numbers, index page, goto page | Index with clickable links, article pad, panel buttons | As 8–13, plus search |
| Page | Centred 20-column text, 16 × 16 font | 2 × 22 lines of 40, 8 × 8 font, 3 planes | 2 × 22 lines of 40, 9-row lines, 4 planes (plane 3 = flash) | 2 × 22 lines of 40, 3 planes, clip art, title fonts |
| Text codes | none (`x` = page break, `a` = padding) | `{1`–`{7` colours; ink 7 is hidden | colours, flash, double height/width, fonts, symbol sets, index links | as 8–13 plus clips, title fonts, per-page palettes |
| Effects | 1–2: plasma with colour cycling, pages slide; 3–4: op-art moiré flashing with the music, text typed glyph by glyph | cycling inks, R reveals hidden text | flashing colours | flashing colour, fades between articles |
| Pictures | intro and outro pictures | figures A–D, picture articles | `GFX!` picture articles | picture pages inside articles |
| Extras | — | password prompt and private article (6–7) | secret article behind a typed phrase, tune choice or sound on/off, print/save | tune choice, print/save, search |
| Screen | overscan, 340 × 277 lores | top bar, page, status bar, grey panel | status strip, page, control panel | status strip, page, control panel |

Within each generation the viewer also changes from issue to issue: font and table offsets, pad positions, panel depth, numbering gaps, which panel button does what. These are per-issue tables rather than separate engines; `SPEC.md` sections 3, 17.6 and 18 list them.

## Repository layout

| Path | What |
|---|---|
| `src/core/` | Format layer, no DOM: ADF (OFS/FFS) reader, PowerPacker, AmigaDOS hunks, article tables, `GART`, `TXT!`/`GFX!`, ClipStore/GPK clip art, `GrapevineStuff`, fonts, per-issue profiles |
| `src/exe/` | Executable unpacking (LZ and Huffman/LZ crunchers, PowerPacker executables, Double Action, DEFJAM) and locating each viewer's assets |
| `src/render/` | Page renderers and screen compositors per generation: `page.ts`, `screen.ts`, `requester.ts` (14–21); `oldpage.ts`, `oldscreen.ts` (8–13); `earlypage.ts` (5–7) |
| `src/app/` | The site: `main.ts` (shell, issue selector, sizing, intro, input, and the 14–21 viewer), the other engines, and `music.ts` (a ProTracker player) |
| `src/fonts/` | The Topaz fonts for the frame (amigafonts by dMG/t!s^dS!, GPL with font exception; see the README there) |
| `src/search/` | Search across issues 5–21: the corpus built from the disks at build time, text normalising, the search worker and result highlighting (SPEC section 20) |
| `test/` | Vitest suites run against the real disk images; `test/app/` covers the engines |
| `adf/` | The original disk images, issues 1–21 |
| `tools/` | Prototype Python extractors (reference only) |
| `research/` | Write-ups and reference decoders from the reverse-engineering of issues 1–4 |
| `SPEC.md` | The format and viewer specification, with evidence tags |
| `CHANGELOG.md` | What changed in each release |
| `DEVIATIONS.md` | Every intentional difference from the originals, and why |
| `PROPOSAL.md` | The original build proposal and decisions |

## Running it

```sh
npm install
npm run typecheck
npm test          # Vitest; run from this directory
npm run build     # static site in dist/, ADFs copied to dist/adf/
npm run preview   # serve dist/ locally
```

`?issue=N` opens an issue directly (the address updates as you switch, and the last issue read is remembered); issues 9 and 10 also take `&disk=2` (and `&disk=3`). You can also drop your own Grapevine ADFs onto the page.

A search box above the screen finds articles across issues 5–21 and opens a result at its page, with the match highlighted in that viewer's own way; `npm run build` also writes the search text (`dist/search/`, made from the disks). `?q=` reopens a search.

The frame around the screen (`index.html`, `src/app/frame.ts`) has an issue rail grouped by era, an issue line with date, disks and viewer generation, the controls of the current viewer, About, mute and full screen, and two styles: Workbench 1.3 (blue and orange, Kickstart 1.3 Topaz) and Workbench 2 (grey, Kickstart 2 Topaz).

## Controls

The original controls work in every issue. Where an original key is missing or reserved on PC keyboards, an alternative is added: letter shortcuts for the function keys, H or F1 for Help, the number row as well as the keypad, and arrow keys and Esc in the demo issues. On touch screens a long press acts as the right mouse button, and in issues 1–4 the left and right halves of the screen act as the two mouse buttons. `DEVIATIONS.md` has the full list.

## Status

All 21 issues are complete. The main known approximations are timings the originals took from CPU speed, such as the demo issues' plasma drawing speed, intro holds and pattern changes; all are listed in `DEVIATIONS.md`.

*Grapevine* was distributed through public-domain libraries; the disk images are served unmodified, distribution notices included.

## Licence

- **The recreation** (source code, tests, tools, research scripts, build files and documentation): MIT, see `LICENSE`.
- **The disk images** in `adf/`: not covered. They remain the copyright of LSD and the magazine's contributors and are included unmodified under their original distribution notices (`adf/README.md`).
- **The Topaz fonts** in `src/fonts/`: GNU GPL with font exception, by dMG/t!s^dS! (`src/fonts/README.md`, `src/fonts/COPYING`).
