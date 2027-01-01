# Milestone 45: Keep people's work safe

## What changed

- **Back button.** It goes to the screen before, instead of leaving the site. If a
  window is open (crop, a stamp in 4K), Back closes that. Leaving Momento asks first
  whenever photos are loaded.
- **New releases.** Someone with Momento open while you release can still open every
  tab. This starts with the release after this one, because their browser needs this
  version first.
- **Offline.** It works from the first visit. It fetches about 1.7 MB in the
  background for this.
- **If a page doesn't load**, it says the photos are safe and offers "Try again".
- **Cut-outs.** The 115 MB model that ran out of memory is gone. People are still cut
  out properly. For temples, food or pets, story effects use the simple finder, and
  "Story image" suggests cut-outs only for photos of people.
- **Tab bar.** It stays in view while you scroll. On phones the top bar scrolls away to
  make room.
- **Plain messages** instead of "Run npm run setup:models". Also fixed: "The others keep
  their city" when there are no others, "every beat of no song", and "This phone" on
  computers.

## Try it

1. Add photos, open two or three tabs, then press Back a few times.
2. Turn the internet off and refresh.
3. Scroll down in Stamps on your phone and on your computer.

iPhones may not show the "leave this page?" question; Safari decides that. Back between
screens doesn't depend on it.

## Checked here

Tests, lint, types and build pass. In Chromium: every download; offline from a first
visit, including Make all six and saving stamps; a release while a tab was open; moving
from milestone 44; Back, Forward and leaving; and the tab bar from 320 to 2560 px wide.
Not checked: a real phone, and how fast Make all six is with photos of people.
