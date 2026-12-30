# Milestone 38: Crop after upload, and photos added later

## What's new

- **Crop photos.** Press **Crop photos** above your photos to go through them
  all, or the crop button on one photo. Drag the corners, choose a shape
  (square, 4:5, 9:16 and more) or turn it. Stamps and Journal have a crop button
  too.
- **Every tab uses the cropped photo.** "Whole photo" brings the original back
  at any time.

## Fixed

- **Photos added later were left out.** If you made something and then went back
  to upload more, the post, story image, album and story video kept showing the
  old options. They're now made again with all your photos.
- If you changed an option by hand, Momento doesn't replace it. A note on the tab
  lets you choose.

## Try it

1. Upload some photos, press **Make all six**, go back and add more. Open each
   tab: the new photos are there.
2. Crop a photo, then look at its stamp and your album.

## Good to know

Cropping a Live Photo uses the still picture in the story video, as its clip
can't be cropped the same way.

## Checked here

Tests, lint, types and build pass. In Chromium: the missing-photos bug replayed
with 5 photos and 12 added later, with and without changes by hand; cropping by
drag, shape, arrow keys and turning; the crop showing up in a made post, stamps
and the library; going back to the whole photo; and phone size. Not tried: a
real phone.
