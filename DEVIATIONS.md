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
| D-12 | Issues 9 and 10 | Each disk is a separate magazine: reset the Amiga and boot the other disk | The issue button opens disk 1; a Disk selector "reboots" into another disk (its own intro, index and music) | No reset button in a browser |
| D-13 | Older viewer (issues 8–13): intro | Notice, presents and title screens on CPU-timed waits with white fades; no way to skip; right button pauses | Each screen waits for a click, Return or Space, as in D-09; no fades | Consistency with the later issues; the original timings depend on the CPU and floppy |
| D-14 | Older viewer: keys | No letter shortcuts; Tab prints the page | Letter alternatives as D-02 (I, H, P print, S save, M, C, G, Q); Tab still prints the page | Browsers reserve some function keys |
| D-15 | Older viewer: disk activity | "LOADING ARTICLE" box while reading, "PLEASE INSERT … DISK #n" when a disk is missing, page band blank while a mouse button is held | Not shown: all disks are loaded up front and pages appear at once | Nothing to wait for |
| D-16 | Older viewer: output | Print to `prt:`; save through a reqtools file requester as `GrapevineArticleNN.txt` | Print opens the browser's print dialog with the same text; save downloads the same text file (the name counter doesn't reproduce the original's bug past 09) | No Amiga printer or file requester |
| D-17 | Older viewer: quirks | Cancelling the music box with a click above/below the list also toggles colour or opens Quit; Goto's Esc leaves colour on | Not reproduced | Stale-register accidents in the original dispatch |
| D-18 | Earliest viewer (issues 5–7) | Keypad digits only; Help key; Goto can't be cancelled; `LET ME IN`/`LSDACCESS` reboots the Amiga; "DECRUNCHING DATA"/"LOADING DATA FILE" while reading; missing files abuse the user and flicker until LMB; fade-in/-out and timed intro | Main-row digits work too; H and F1 also open help, I the index; Esc cancels Goto; the reboot returns to the first intro screen (as D-06); no loading messages; intro screens advance on a click or key (D-13) | PC keyboards often lack a keypad and have no Help key; nothing to reboot or wait for |
