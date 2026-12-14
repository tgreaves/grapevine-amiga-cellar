# Deviations from the original viewer

Every intentional difference between this recreation and the original GV20/GV21 viewer, and why. Keep this file in step with the code: add an entry in the same commit as the change.

| # | Area | Original | Here | Why |
|---|---|---|---|---|
| D-01 | Issue choice | One issue per set of disks | Issue buttons and ADF drop zone above the screen | A site serves several issues |
| D-02 | Keys | F1–F10, Del, Help | Same keys, plus letter alternatives (I, H, O, M, C, G, Q, S) and Tab for the other panel | Browsers reserve some function keys (F1, F5, F10) |
| D-03 | Touch | Mouse only | Tap = left button, long-press (0.5 s) = right button | Touch screens have no right button |
| D-04 | Requesters | Original requesters | *Resolved:* drawn from the original requester definitions and tile sheet (SPEC 12.6). The "Searching" progress requester is not shown, because the search is instant | n/a |
| D-05 | Output | Print page/article to the Amiga printer driver; save article in screen and single-column formats; form feeds; printer-ready check | Same requester and options. Printing goes to the browser's print dialog (black on white, 2 columns, clipart left out as in the original); saving downloads the screen-format and single-column text with the original banner. SEND FORMFEEDS and CHECK PRINTER READY have no effect | No Amiga printer driver in a browser |
| D-06 | Quit | Returns to the CLI or Workbench | After the original "OK to quit Grapevine?" requester, returns to the first intro screen | There is nothing to quit to |
| D-07 | Fades | Page background fades from the previous article's colour; status text fades up (SPEC 7.4, 12.5) | *Resolved:* same steps, one per 2 frames | n/a |
| D-08 | Music | Starts with the magazine; own replayer | Starts on the first click or key press; a ProTracker player written for this project | Browser autoplay rules; the original replayer is 68000 code |
| D-09 | Intro | Each screen waits for a left click or Return (0x1278) | Same; Space also works | Convenience |
| D-10 | Picture pages | 320 × 200 lores picture in the page band | Same, pixel-doubled in the 640-pixel page band | (Faithful in layout; listed because OQ-14 is open on paging details) |
| D-11 | Display size | Fixed PAL screen | Scaled by whole numbers (Fit, 1×–4×), lines doubled for the PAL pixel aspect | Modern displays |
