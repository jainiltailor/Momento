# Milestone 15: album designs and print

## What's new

- **Pick a design** is the album's first question. *From my style* works as
  before; the rest bring their own look:

| Design | Look |
| --- | --- |
| Wedding | Ivory linen, a fine gold double frame, serif titles, arches and ovals |
| Travel journal | Kraft paper, a postmark stamp with your place and year, bordered photos with mount corners, handwritten captions |
| Baby's first year | Soft lilac, pastel confetti, round photos, gentle script |
| Birthday | Warm white, bright confetti, bold titles, white borders |
| Graduation | Navy ink and a gold frame |
| Minimal white | Plain white, a thin rule, small sans type, crisp photos |
| Film | Dark pages, film-strip sprockets down both sides, light grain, warm tones |

  The default design follows your "What's this for?" answer: a wedding gets
  Wedding, a trip gets Travel journal, and so on. You can always change it.
- **Photo-book sizes:** 20 × 20 cm, 8 × 8 in, 8.5 × 11 in and 12 × 12 in, as
  well as A3, A4, A5 and the squares.
- **Chapter pages** (a new question, off by default): for albums over
  several days, a "Day 2" page with the date and a round photo of that day.
- **Two-page spreads:** now and then a strong landscape photo runs across
  two facing pages, at most two per album. A spread always starts on a left
  page (an even page number), so it lines up when printed and bound.
- **Flipbook video** in the album's Download panel: the pages turning like a
  book, as a 9:16 MP4 of about 1.8 s per page. If you chose a song in the
  Story tab, it plays over the video and pages turn near the start of a bar.

## Checked

- 145 web tests and 12 server tests pass; lint, typecheck and build are clean.
- In Chrome:
  - a Travel journal album with chapters had 18 pages, with stamps, mount
    corners, "Day 2"–"Day 6" dividers and a two-page spread;
  - a Film / Magazine album showed sprockets and grain;
  - the flipbook was a 21.6 s MP4 for 12 pages, with the page turn.

## Not in this milestone

Dragging photos between pages by hand. For now, type a request in the edit
panel, such as "replace photo 2".

## Run

    bash .milestones/run.sh 15
