# 1.0.1 (unreleased)

* Frame:
	* New: A search box above the screen finds articles across issues 5–21 at
	  once.  Results are grouped by issue, in date order, and each shows the
	  article, its page and a snippet with the match marked.  Every word must
	  occur in an article, case and accents are ignored, and "quoted phrases"
	  must occur as written.  Issues 1–4 are demos with no articles, so they
	  are not searched.
	* New: Opening a result goes straight to that article and page, past the
	  intro screens, and the issue rail returns when the results are closed.
	* New: A search can be shared as a link (`?q=`), and so can a page
	  (`?issue=N&article=n&page=p`).
	* New: The About dialog explains the search.
* Viewers:
	* New: The searched word is highlighted on the page in the way that
	  issue's own viewer would show it: in its own search colour, flashing,
	  in issues 14–21; flashing in issues 8–13; in red in issues 5–7
	  (another ink where the text is already red).
* Build:
	* New: `npm run build` prepares the search text from the same disk images
	  the viewers read, one file per issue under `dist/search/`, which the
	  browser fetches only while a search runs.
* Documentation:
	* New: SPEC section 20 sets out the search: what is indexed, how the text
	  is normalised, how matching works and how results open.  DEVIATIONS
	  records it as D-20, and the README describes `src/search/`.
	* New: This changelog.

# 1.0.0 (2026-12-18)

First release.  All 21 issues of Grapevine readable in the browser from the
original disk images, each in its own original interface: the plasma demo
(1–2), the moiré demo (3–4), the earliest viewer (5–7), the older viewer
(8–13) and the later viewer (14–21), with their music.  Issue rail, About
dialog, Workbench 1.3 and Workbench 2 styles, bundled Topaz fonts and a touch
keypad for phones.
