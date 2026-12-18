# Milestone 9: album captions and book preview

## What was built

- **Captions from the photos.** Each photo is analysed on the device:
  - an image classifier (`features/analysis/classifier.ts`) names what's in
    it (beach, dog, pizza, mountain…);
  - colour cues (`analysis/scene.ts`) look for sky, greenery, sand, water
    and sunset light;
  - face count and the time the photo was taken add context.

  `captions/themes.ts` turns this into a theme per page. `captions/captions.ts`
  then writes a short title ("Salt in the air", "Golden hour") and a quiet
  second line: the date where a new day starts, otherwise "Day 2 · Evening".
  Titles don't repeat within an album. Scrapbook polaroids get 1–3 word
  captions. The "What's this for?" answer steers the wording (a birthday
  reads differently from a road trip).
- **Caption choice** in the album questions: Smart (default), Dates only, None.
- **Clean pages.** Space is kept for the caption so it never covers a photo.
  On classic pages the caption sits just under the photos, and photos and
  caption are centred together. Pages are numbered.
- **Book-style preview.** Each option shows its cover and first pages. The
  chosen option shows every page in a grid. Click a page for a sharper
  full view; use Previous/Next or the arrow keys, and Esc to close.
- **Limits.** The library takes up to 500 items or 1 GB in total, whichever
  comes first. Videos are still up to 10 minutes each.

## Before you run it

`npm ci` (run by `run.sh`) now also downloads the classifier model, about
18 MB, into `public/models/`. If it can't download, captions still work
from colours and time of day; run `npm run setup:models` later.

## Checked

- 102 web tests and 12 server tests pass; lint, typecheck and build are clean.
- In Chrome: Classic, Magazine and Scrapbook albums preview with no page
  errors. The page grid, full-page view, arrow keys and Esc all work. The
  Digital PDF downloads (11 pages, A4) and matches the preview.

## Not checked here

The classifier model can't be downloaded in my environment, so captions
from photo content were only checked with colour cues and test labels.
On your machine, check that a page of beach, food or pet photos gets a
fitting caption. If captions look off, tell me which photos and what they
said.

## Run

    bash .milestones/run.sh 9
