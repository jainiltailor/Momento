# Milestone 33: Places, dates and the 4K download

## What's new

- **City names fill in by themselves** when a photo says where it was taken.
  The city list is part of Momento, so no location leaves your device.
- **Add or change a place or date.** Tap one stamp or several; the fields are
  at the top of the panel. Start typing a city to get suggestions, or type
  anything you like ("Grandma's house").
- **Use it for the whole day.** With one stamp selected, one tap gives its
  place to every photo from that day.
- **Select them** picks all stamps without a place.
- **Download all stamps** makes a ZIP of every stamp in 4K.
  - **JPG** is about 3 to 5 MB a stamp, with white between the teeth.
  - **PNG** keeps the edges see-through but is about 24 MB a stamp.
  - Very large sets come as several ZIPs. On phones, you save each one with a
    tap.

## Try it

1. Use photos straight from a phone or camera, copied to your computer.
   Photos picked in a phone's browser on Android arrive without a location.
2. Check the cities. The name is the biggest city that covers the spot, so
   change it if you'd rather have the village.
3. Download the ZIP, open it, and look at a stamp at full size.

## Checked here

Tests, lint, types and build pass. In Chromium: cities for seven photos,
suggestions with the keyboard, moving a stamp by changing its date, and both
ZIP types. All 16 files opened at 3840 × 3072 or 3072 × 3840. Eight stamps took
18 seconds as JPG and 26 as PNG. Splitting into parts is covered by tests.
Not tried: a real phone.

City data: [GeoNames](https://www.geonames.org), CC BY 4.0.
