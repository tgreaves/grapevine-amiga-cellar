# grapevine-amiga-cellar

Reverse-engineering and browser recreation of *Grapevine*, the LSD Amiga scene diskmag.

Issues 3–21 are supported, each with its own original interface: 14–21 on the later viewer (GART articles), 8–13 on the older one (`TXT!`/`GFX!` records, SPEC section 17), 5–7 on the earliest one (`GRAPEDATA` files, SPEC section 18), and 3–4 as the self-booting demo programs they were (SPEC section 19). Issues 9 and 10 boot each disk separately, so the site offers a disk selector for them. Issues 1–2 (the plasma variant of the demo program) are analysed in `research/issues1-4/` but not built yet.

- `SPEC.md`: normative format and viewer specification
- `DEVIATIONS.md`: every intentional difference from the original viewers
- `PROPOSAL.md`: build proposal and decisions
- `adf/`: original disk images, kept untouched (they are served as-is; see PROPOSAL section 6)
- `tools/`: prototype Python extractors (reference implementation, not production code)
