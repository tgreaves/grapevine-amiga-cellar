# Issues 1–4: research notes (not yet part of the viewer)

Analysis of Grapevine issues 1–4, done on 2026-12-15 to plan the port (now built: `src/exe/demounpack.ts`, `src/app/moire.ts`, `src/app/plasma.ts`, SPEC section 19). Nothing here is used by the site itself.

- `crunchers.md`: the two crunchers (Double Action v1.0 in issues 1–3; "DEFJAM" LZ + run-length in issue 4), with formats, pseudo-code and the stub addresses they come from.
- `program.md`: the unpacked programs: two engines (plasma, issues 1–2; moiré, issues 3–4), text format, font, controls, intro and outro pictures, music, per-issue tables.
- `gv14unpack.py`: native reference decoder, `unpack(exe_bytes) -> (load_address, image, entry)`. Its output matched an emulator run byte for byte for all four issues (sha1 test vectors in `crunchers.md`).
- `gv14render.py`: prototype renderer for pages, fonts and pictures, working from `gv14unpack` output. Run it with `GV14_EXE_DIR` set to a folder holding `1.exe`–`4.exe` (extracted from the issue disk images, e.g. with `tools/adf.py`) and an output folder as the argument.

The emulator (Unicorn) was used only to check the decoders and to observe the programs; the site itself must decode natively. References in the two write-ups to `emu/`, `emu14/`, `re/g14/*.lst` and the verification scripts are to working files in the analysis scratchpad, which were not kept: the decoder and renderer reproduce what they showed.

Open points: the timings in `program.md` are cycle-count estimates; issue 4's music is described in `program.md` as one header-stripped module at $3E3C–$1FA85, while `crunchers.md` lists four `M.K.` signatures in the image (likely coincidental byte sequences in sample data or text) — to be settled before a port.
