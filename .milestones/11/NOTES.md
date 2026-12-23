# Milestone 11: Instagram format fixes

These are the format fixes from the improvement audit.

## What changed

- **Post shapes.** A new "What shape?" question offers four shapes:
  - Tall 3:4 (1080 × 1440), the default;
  - Portrait 4:5 (1080 × 1350);
  - Square;
  - Landscape (1.91:1).

  All slides of a carousel share the shape, since Instagram crops odd slides
  to match the first. At 4K, 3:4 posts are 2160 × 2880.
- **Carousels up to 20 slides.** "Pick the best for me" still picks 10;
  choose your own photos to go up to 20.
- **Profile-grid preview.** Posts and the story cover show how they sit on a
  profile grid, which Instagram shows at 3:4. Only your new post is shown.
  Nothing from your profile is loaded.
- **Safe zones.** The story title now sits higher (around 56% of the
  height) and date labels sit just below the account row. Both stay clear
  of Instagram's buttons and caption. On the large preview, **Show app
  buttons** draws a rough outline of those buttons with the safe area dashed.
- **Lengths.** Choose 15, 30, 60 or 90 seconds at the top of the music step.
  The best part of the song is worked out for each length, so switching
  moves the suggestion. "Fill the whole length?" in the questions replaces
  the old "How long?".
- **Cover image.** Under "Make the video", **Make cover** creates a
  1080 × 1920 JPEG of the title frame. In Instagram you can choose it as the
  reel's cover.
- **Long videos.** Videos over 30 seconds are made at up to 2K, because 4K
  for 60–90 s makes very large files and can run out of memory.

## Checked

- 118 web tests and 12 server tests pass; lint, typecheck and build are clean.
- In Chrome:
  - a 60-second story with suggestions for that length, the app-buttons
    overlay, and the cover download with its grid preview;
  - a 3:4 carousel (2160 × 2880) and a landscape collage (2160 × 1131),
    each with its grid preview.

## Run

    bash .milestones/run.sh 11
