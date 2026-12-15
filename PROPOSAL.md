# Build proposal: Grapevine web viewer

| | |
|---|---|
| **Date** | 2026-12-14 |
| **Status** | Decisions made (section 7); ready to start phase 0 |
| **Basis** | SPEC.md v0.2 (format fully decoded for issue 21, both disks) |

## 1. Goal

A browser viewer that reads the original Grapevine data and shows it the way the Amiga did:
- two-column pages in the original 8×8 fonts, palettes, flashing colour and clipart
- intro screens and music
- each issue's own control panel, index screen and controls, as the original viewer had them (D2)
- modern alternatives only where the browser or touch screens leave no choice

The data stays byte-exact and is interpreted at display time (SPEC R4), so a later correction to the spec needs no re-extraction.

## 2. Recommended architecture

### 2.1 One TypeScript core, used in two places

The format code (ADF reader, PowerPacker, index, GART, ClipStore, screens, fonts) becomes a TypeScript library with no runtime dependencies. It runs:

- **in Node, at build time:** turns ADFs into static assets, for a deployment that ships issue 21
- **in the browser:** the reader drops their own ADFs onto the page, which are parsed locally and never uploaded

The second mode means a public site can work without hosting any magazine content (section 6).

The Python prototypes in `tools/` stay as an independent reference. Tests check that the TypeScript output matches them byte for byte, with no shared assumptions between the two.

### 2.2 Rendering

- One `<canvas>` holding the **whole original screen** at its native 640 × 256 resolution, scaled by whole numbers with nearest-neighbour sampling (R6): page area, control panel, status line and index screen. Pixel-exact, with no font substitution
- Each issue's interface is drawn from that issue's own assets: panel graphics, fonts, screens and modules extracted from its own executable and `GrapevineStuff` (decision D2)
- A layout engine that turns text into a grid of cells per page, then draws glyphs, clips and the flashing colour. It is pure, so tests can compare its output for a given page against a reference image
- A hidden DOM layer mirroring each page's text, for search, copy and screen readers. The canvas can't provide those

### 2.3 Music

An existing open-source Protracker player rather than a new one; libopenmpt's WebAssembly build (BSD licence) is the main candidate. Playback only starts after a user gesture (R13).

### 2.4 Tooling

- Vite, Vitest and Playwright. Vitest runs from inside the project directory, never `--root /`
- Playwright checks run visibly on the Mac, as for GoldBox
- A `DEVIATIONS.md` logs every intentional departure from the original (key remaps, accessibility layer, touch controls), in the same commit as the change, like GoldBox's `IMPROVEMENTS.md`

### 2.5 Issue profiles

Issue 21's specifics live in a profile and not in code:
- blob order in `GrapevineStuff`
- screen sizes
- volume names
- font start table

Other issues will differ: *Plans for Grapevine* announces AGA screens for issue 22 and new compression for issue 23. A new issue then means a new profile plus whatever format branches its disks require.

Issue 20 (added 2026-12-14) confirms the approach: same formats; different screen sizes, music and executable packing; a stale index copy; one picture article. SPEC v0.3 records the profile fields.

## 3. Phases

| Phase | Work | Output | Size |
|---|---|---|---|
| **0. Ground truth from the program** | No emulator or real Amiga is available (D3). Derive the screen layout from the viewer itself instead: the copper list (display window, bitplane setup, colours, where the panel and page sit vertically), the code that draws the page, panels, status line and index, and the requester layouts. Optionally try an emulator with the free AROS replacement ROM (no Kickstart needed); compatibility with GV21 is uncertain. Every layout fact is recorded in the spec as [I] with its evidence | Layout section in spec v0.5 | Medium |
| **1. Core library** | TypeScript port of the spec's sections 3–11, strict errors (R2), conformance tests for every test vector (R15), cross-checked against the Python prototypes. Decrunch `GV20` (OQ-17) so both issues' interface assets can be extracted | `core/` package, green test suite | Medium |
| **2. Page renderer** | Cell layout, colours and both palette sources, flashing colour 7, clips, double width/height, the 4×4 and 8×7 title fonts (once OQ-5 is cracked), "colour off" | Renders any article page; image tests | Medium |
| **3. Original interface** | Decode each issue's control-panel graphics (both panels and their button states) and the index screen. Recreate the screen layout from the phase 0 references. Implement the original controls (12.1): left/right-button semantics, page-edge clicks, hold-to-scroll article arrows, number entry, the requesters (go to page, music, output, search, quit), status line | The original viewer, per issue | Large |
| **4. Polish and deploy** | Intro sequence timing, touch mapping (tap = left button, long-press = right button), keyboard alternatives where browsers reserve keys, accessibility layer, issue selector, deployment | A deployed site | Medium |

A slice through phases 1–2, rendering one article page correctly, is the first milestone to aim for. It proves the spec before the viewer gets any attention.

## 4. Testing

- **Format:** every [V] test vector in the spec, plus issue-wide totals (variant counts, `LOCL` usage, code counts)
- **Rendering:** reference images for a fixed set of pages. Once phase 0 exists, these are compared against the emulator captures
  - Help page 1
  - Editorial page 1: title, fists, mirrored clip
  - an *Advert Editor Adverts* page with a local palette
  - *Black Box Symposium*: flashing arrows
  - a page with the 8×7 title font
- **Viewer:** Playwright flows (index → article → page turn → search → back)

## 5. Risks

| Risk | Mitigation |
|---|---|
| No emulator ground truth (D3): layout and behaviour rest on reading the program | Take layout from the copper list and drawing code, not guesswork; tag each fact [I] with its evidence; isolate each so a later screenshot (from anyone) can correct it locally |
| Title-font glyphs (OQ-5) prove hard to decode | Draw an upscaled standard glyph in the right footprint until decoded, and log it in `DEVIATIONS.md` |
| Characters above 0x80 (OQ-6) | Fallback glyphs from a Topaz-style Latin-1 set, logged as a deviation |
| Browser-reserved keys (F1, F5, F10) | Remap, and show the alternatives on screen (R11) |
| Panel graphics or index screen won't decode cleanly from an executable | Recover them from emulator screen captures (phase 0) instead; log as a deviation |
| `GV20` cruncher can't be identified (OQ-17) | Dump the unpacked program from emulator memory |
| Right-button controls on touch screens | Long-press as right button; logged in `DEVIATIONS.md` |

## 6. Rights and hosting

- The PD notice sets two conditions on distributing the disk set: no more than £3.00 (issue 20) or £3.50 (issue 21) charged, and the disks "NOT modified in any way whatsoever… removal and inclusion of any data". They are addressed to PD libraries copying the disks. A website displaying the unaltered content isn't distributing disks, so the notice neither permits nor forbids it (corrected 2026-12-14; an earlier draft said extracted content "arguably goes beyond" the notice)
- The closest fit to the notice is to host the **original ADF files unmodified and free**, with the viewer parsing them in the browser (the same code path as reader-supplied ADFs)
- The articles include 1995 home addresses and phone numbers of the editors. They are already in ADFs on public archive sites, but whether to republish them is a judgement call
- Hosting is a static site, either on Cloudflare (Pages/Workers static assets) or on the existing VPS. Cloudflare fits better: no server and nothing to harden

Options, in order of closeness to the notice:
1. Bring-your-own ADF
2. Host the untouched ADFs, parsed in the browser
3. Host extracted assets

Options 2 and 3 show readers the same thing; option 2 is simpler to defend.

## 7. Decisions needed

| # | Decision | Options | Recommendation |
|---|---|---|---|
| D1 | Visibility | **Decided 2026-12-14: public, hosting the untouched ADFs**, parsed in the browser. Closest fit to the PD notice | n/a |
| D2 | UI fidelity | **Decided 2026-12-14: full original interface (B).** Each issue's own panel graphics, index screen, status line and controls, pixel for pixel. Reason: panel graphics and music vary between issues, so the look and feel is part of each issue's identity. Modern alternatives only where the browser or touch screens leave no choice | n/a |
| D3 | Ground truth | **Decided 2026-12-14: no emulator or real Amiga available; build without one.** Layout comes from analysing the viewer program (phase 0) | n/a |
| D4 | Repository | Project name **grapevine-amiga-cellar** (each issue is a "vintage" in the cellar). First decided 2026-12-14 as a local repository only; later the same day moved to a private GitHub repository, deployed by Cloudflare's Git integration to grapevine.extricate.org. Licence (2026-12-15): MIT for the code and documentation, excluding the disk images and the fonts | n/a |
| D5 | Scope | **Settled by events:** issues 20 and 21 both in hand, so the profile structure is built from the start | n/a |
