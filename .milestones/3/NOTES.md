# Milestone 3: wizard, context, change requests and Insta post

## What was built

**Flow:** Library → Continue → "What would you like to make?" → Insta post →
wizard → 3 variations → choose one → edit → download.

- **Context** (`features/context/context.ts`): the first wizard step is the
  optional "What's this for?" box, shared by every module. Keyword rules find
  the occasion (birthday, wedding, festival, trip and so on, including
  Diwali, Holi, Navratri, sangeet and mehendi), names ("Riya's"), a place
  ("in Goa") and a year. That gives a title ("Riya's 21st"), a subtitle
  ("Goa · 2026") and defaults: a birthday defaults to Bold & vibrant, a
  wedding to Soft pastel. The wizard shows what it understood.
- **Wizard** (`features/wizard/`): one question per step with progress dots,
  Back, Next and "Skip to results". Every question has a default.
- **Recipes and rendering** (`lib/render/`): each output is data (photos,
  positions, look, text). Rendering applies face-aware crops, the mood look
  (tone curve, saturation, warmth, fade, vignette, grain), frames, polaroids
  and text with a readability scrim. Fonts are bundled (Inter, Fraunces,
  Caveat), so canvas text is identical on every device.
- **Insta post** (`features/post/`):
  - Single: Full bleed / Framed / Another pick (or Black & white if there is
    only one photo).
  - Carousel (up to 10): Full bleed / Framed / Editorial (cover, then
    landscape pairs share a slide).
  - Collage (2 to 6): Grid / Mosaic (best photo in the hero cell) / Polaroids.
  - Photos: picked automatically (best first, no near-duplicates, blurry
    last), or chosen by the user in order.
- **Change requests** (`features/edit/`): the selected option has
  - direct controls: title, subtitle, font, size, text position, look,
    lighter or darker, warmer or cooler, and "Apply to" all slides or one;
  - "Describe a change", e.g. "handwritten font, bigger text and a bit
    warmer", "change the title to Goa 2026", "use photo 3 first",
    "replace photo 2", "black and white", "on slide 2 move the text to the
    top". Anything not understood is listed with example wordings;
  - Undo and Reset. History lives in memory only and is gone on refresh,
    close or Start over.
- **Download** (`features/output/`): full quality is rendered only on
  download. The size follows the photos: 2160×2700 (4K), 1440×1800 (2K) or
  1080×1350, with a notice before download when it's below 2K. Carousels
  download as a ZIP. On phones, "Save to gallery" opens the share sheet. The
  browser warns before you leave with something not downloaded.

## Try it

```bash
npm run dev
```

Add photos, continue to Insta post, type a context such as "Riya's 21st
birthday weekend in Goa, 2026", try each format, then change things in your
own words.

## Known limits

- The change box understands common requests through rules, not AI. Unknown
  wording is reported, never guessed.
- Videos aren't used in posts (photos only).
- Rendering runs on the main thread. A 4K carousel of 10 slides takes a few
  seconds on a laptop.
