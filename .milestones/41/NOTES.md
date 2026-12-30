# Milestone 41: Exact places by themselves

## What's new

- **No button to press.** Open Stamps or Journal and each photo gets its exact
  place, such as London Eye or Tower Bridge. Captions use it too.
- **Use city names only** switches back in one tap.
- **No internet?** City names are shown, with a **Try again** button.

"Find exact place" is still under the Place box, for choosing a different
landmark or searching by name.

## Good to know

- Only photos that carry a location can be named by themselves. Photos picked in
  an Android browser, and most sent through chat apps, arrive without one.
- A photo keeps its city when no well-known landmark is within 300 m.
- **Privacy:** Wikipedia now gets the location of these photos when either tab
  opens, without asking first. It never gets the photo. The tabs, home page,
  footer and README say so.

## Checked here

Tests, lint, types and build pass. In Chromium with sample answers: places
filling in without a click, switching to city names and back, a place typed by
hand being kept, and no connection. The test browser has no internet, so please
check the first run with your own photos.
