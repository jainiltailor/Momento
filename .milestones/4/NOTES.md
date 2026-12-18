# Milestone 4: e-album

## What was built

**Flow:** "What would you like to make?" → E-album → wizard → 3 variations →
choose → edit any page → Print PDF / Digital PDF / Page images.

- **Wizard** (`album/questions.ts`): style, page size (A3, A4, A5, 21 cm
  square, 30 cm square), orientation (portrait or landscape; squares ignore
  it), number of pages (Auto, about 12, 20 or 30), captions (dates or none), page colour, and which
  photos. Defaults come from the context: a wedding defaults to Classic on
  cream, a trip to Magazine, a birthday to Collage.
- **Layout engine** (`album/layouts.ts`):
  1. Photos are grouped into moments (same day, within 3 hours of each
     other).
  2. Pages follow a density pattern but cut at moment boundaries, so a page
     doesn't mix two days, and never leave one photo stranded.
  3. For each page, the template that best fits the photos' orientations is
     chosen, never the same as the page before. The best photo gets the
     largest spot.
  4. Cover (title, subtitle, best photo or three polaroids) and an end page.
- **Variations**: Balanced, Airy (fewer per page, more pages) and Rich (more
  per page, fewer pages), all in the chosen style.
- **Styles**: Classic (shadowed photos on plain pages, a date line where each
  day starts), Collage/scrapbook (paper texture, polaroids, washi tape,
  handwritten dates), Magazine (full-bleed photos, bold type).
- **Export** (`album/pdf.ts`):
  - **Print PDF**: 300 DPI with 3 mm bleed on every side. Margins grow by the
    bleed so content stays inside the trim, and full-bleed photos run into
    the bleed. TrimBox and BleedBox are set for print shops. An A4 page is
    2551×3579 px.
  - **Digital PDF**: 150 DPI, no bleed, smaller file.
  - **Page images**: a ZIP of JPEGs.
  - Pages are rendered one at a time to keep memory low.
- **Soft-print warning**: lists pages where a photo has under ~55% of the
  pixels its spot needs.
- **Edits**: same panel as posts, with "Apply to: all pages / page N".
  You can type "on page 3 make it black and white" or "on page 1 change the
  title to Highlands 2024 and handwritten font".

Also improved for posts: long titles shrink to fit on two lines, and a
title change followed by other requests in one sentence is now split
correctly.

## Try it

```bash
npm run dev
```

Add photos from a few different days, then make an e-album in each style
and open the Print PDF.

## Known limits

- Single pages, not two-page spreads.
- A 30-page print PDF takes some time to render (pages are rendered one by
  one on the main thread, with progress shown).
