# Deviations from the original viewer

Every intentional difference between this recreation and the original GV20/GV21 viewer, and why. Keep this file in step with the code: add an entry in the same commit as the change.

| # | Area | Original | Here | Why |
|---|---|---|---|---|
| D-01 | Issue choice | One issue per set of disks | Issue buttons and ADF drop zone above the screen | A site serves several issues |
| D-02 | Keys | F1–F10, Del, Help | Same keys, plus letter alternatives (I, H, O, M, C, G, Q, S) and Tab for the other panel | Browsers reserve some function keys (F1, F5, F10) |
| D-03 | Touch | Mouse only | Tap = left button, long-press (0.5 s) = right button | Touch screens have no right button |
| D-04 | Requesters | Go-to-page, search, music and output requesters | Prompts drawn in the status strip | Requester layouts are not yet recovered from the code (SPEC OQ-1) |
| D-05 | Output | Print page/article, save article in screen and single-column formats, form feeds, printer check | Downloads the article as single-column text with the original's save banner | No printer access from a browser |
| D-06 | Quit | Returns to the CLI or Workbench | Returns to the first intro screen | There is nothing to quit to |
| D-07 | Fades | Page background and status text fade in when an article opens (SPEC 7.4, 12.5) | Shown at full colour immediately | Not yet implemented |
| D-08 | Music | Starts with the magazine; own replayer | Starts on the first click or key press; a ProTracker player written for this project | Browser autoplay rules; the original replayer is 68000 code |
| D-09 | Intro | Timed/disk-driven sequence | Click or key advances each screen | Sequence timing not yet recovered |
| D-10 | Picture pages | 320 × 200 lores picture in the page band | Same, pixel-doubled in the 640-pixel page band | (Faithful in layout; listed because OQ-14 is open on paging details) |
