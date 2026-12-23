# Milestone 12: reel templates

## What's new

- **Pick a format.** It's the first story question after "What's this for?".
  With a format chosen, the three options are three takes on it: Punchy,
  Smooth and Mixed. **Auto** works as before.

| Format | What it does |
| --- | --- |
| Photo dump | Quick plain cuts and flashes, polaroids landing every few shots, a sticker-style title. "photo dump" is the title if you gave none. |
| Wrapped | Your best photos under the title, then a chapter card for each month, day or part of the day, its photos, and a closing card with totals |
| Slow-motion moment | Longer shots; videos play slowed and ramp down into the big moments; soft dissolves; music only, since slowed sound would be odd |
| Glitch & hype | Glitches and flashes in the first two seconds, then big words from your title on the beat |
| Minimal | One photo per phrase, each shown whole, fades and cuts only, a small clean title |
| Then & now | Oldest photos first, then a wipe to the newest at the chorus or drop, with THEN and NOW labels. It ends on both side by side, labelled with their years when those differ. |

- **Title styles.** In the edit panel: words pop in, typewriter, slide up,
  sticker boxes, or clean and small. Each format starts with its own.
- **Video start points.** The edit panel has a slider per video. Drag it to
  choose where the clip starts; it applies when you let go, and Undo works.

## Checked

- 127 web tests and 12 server tests pass; lint, typecheck and build are clean.
- Rendered all six formats in Chrome at 720p and checked stills: chapter
  and closing cards, the THEN/NOW labels and wipe, the end split, words on
  the beat, stacks, the sticker, typewriter and clean titles.

## Worth knowing

- Wrapped and Then & now work best with photos spread over time. With
  everything from one day, Wrapped uses morning, afternoon and evening, and
  Then & now still splits oldest from newest.
- The slow-motion format leans on videos. With only a couple of videos,
  the same clip can come back several times.

## Run

    bash .milestones/run.sh 12
