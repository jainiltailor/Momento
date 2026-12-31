# Milestone 43: Phones

## Fixed: the page refreshing on "Make all six"

A phone's browser reloads a page that uses too much memory. Two things did:

- **A 115 MB model.** For cut-out story images, Momento loaded a large model that
  finds the subject of a photo. Phones no longer load it.
- **Opening full-size photos again and again.** Phones now open one photo at a
  time, and draw previews from a smaller copy. Stamps in 4K and print files still
  use your original photos.

With 30 photos of 12 megapixels, full-size openings during Make all six went from
397 to 0, and it finished in 16 seconds instead of 46 on the test computer.

**What changes for you:** on phones, "Story image" doesn't suggest the cut-out
designs any more. Computers still do.

## Better on phones: Stamps and Journal

- **Stamps** shows your stamps near the top. **Download all** and **Stamp book**
  are two buttons above them.
- **Stamp book and Journal** show the book first. The choices are folded into one
  line you can open.
- Covers are in one row you swipe through. "Landscape" no longer breaks in two.
- The tab bar fades at the sides, so you can see there are more tabs.

## Try it

1. On your phone, refresh once to get the new version. Add 30 photos and press
   **Make all six**.
2. Open Stamps and Journal.

If it still refreshes, tell me the phone model, the browser and how many photos.

## Checked here

Tests, lint, types and build pass. In Chromium at 320, 360, 390 and 412 px wide,
and turned sideways: nothing runs off the screen and no button text is cut. The
memory numbers were measured there too. A real phone couldn't be tested here.
