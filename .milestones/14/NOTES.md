# Milestone 14: one upload, three tabs

## What changed

- **Overview.** After **Continue** you get one page with:
  - the shared **What's this for?** box;
  - the three outputs, each showing *Not started*, *Ready to download* or
    *Downloaded*;
  - **Make all three** and **Download everything**.
- **Tabs.** *Overview · Post · Story · Album* stays at the top of every module
  screen, with a status dot per tab. Switching tabs keeps each module's
  answers, options and edits; only **Start over** clears them.
- **Make all three** builds the post and album options straight away with
  sensible defaults. Modules you have already started are left as they are.
  The story needs its music first, so the Story tab opens with a note. Once
  you choose a song (or No music), carry on as usual.
- **Download everything** gives one ZIP with:
  - the chosen post (all slides, including any video slides);
  - the chosen album as a digital PDF;
  - the story video, if you have pressed **Make video**.

  Making the video is still a separate step because it is the heaviest job.
  Print PDFs and page images stay in the Album tab.
- If you fill in *What's this for?* on the overview, the module questions
  start at their own first question. **Back** still shows it.

## Album photo shapes

Classic pages now mix a few shapes and frames:
- rounded corners, the most common;
- a window arch for single portrait photos;
- dark photo-mount corners, as in an old album;
- a round inset for a small photo on pages with three or more photos.

The choice is varied from page to page but stays the same for the same
photos, so re-rendering doesn't reshuffle it. Shadows follow each shape.
Magazine pages keep crisp rectangles; full-bleed photos are never shaped;
scrapbook pages keep their polaroids and tape.

## Checked

- 141 web tests and 12 server tests pass; lint, typecheck and build are clean.
- In Chrome:
  - fill the overview box, then **Make all three**: the Story tab opens with
    the note, and the Album and Post tabs already have options;
  - **Download everything** gave a ZIP with 10 post slides and the album
    PDF, and the cards changed to *Downloaded*;
  - classic album pages show rounded, arched and mounted photos.

## Run

    bash .milestones/run.sh 14
