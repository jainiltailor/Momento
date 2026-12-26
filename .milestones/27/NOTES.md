# Milestone 27: new look, light theme and every screen size

## What's new

- **A new look.** Deep indigo background, silver text, electric-blue
  buttons and links, and a little gold for highlights such as the
  Trending badge. Headings use an elegant serif (Fraunces).
- **Dark and light themes.** Dark is the main one. The round sun/moon
  button at the top right switches to light (white page, light-silver
  cards). Momento stores nothing, so after a refresh it opens in dark
  again.
- **A new logo.** A silver M drawn as a strip of film, with gold
  perforations. It is used in the header, the browser tab and the
  home-screen icon on Android and iPhone.
- **Phones.**
  - Changes open in a panel that slides up from the bottom, with Text,
    Look, Pace and Ending tabs and a Download (or Make video) button.
  - **View larger** opens an option full screen; swipe between options.
  - Under the options: "2 of 9 · swipe for more".
  - Main buttons stay at the bottom of the screen; every button is at
    least 44 px tall.
  - Editing by hand: tap a photo, then another, to swap them; pinch and
    twist text and stickers; pinch to zoom a crop.
- **Tablets, computers and TVs.** Nothing scrolls sideways from a small
  phone (320 px) to a 4K TV. On big screens and TVs the whole app is
  drawn larger, so it is readable from a sofa.

## Try it

1. Open the app: it starts dark. Press the sun button: it turns light.
2. On your phone, add photos and open **Story image**. Swipe the
   options, press **View larger**, then **Make changes** at the bottom.
3. On a TV or a big monitor, open the app full screen.

## After updating

If Momento is on your home screen, remove it and add it again to get the
new icon (some phones keep the old one).

## Checked here

Tests (302), lint, types and build pass. Every screen was checked at
320, 390, 430 px, sideways phone, 768 and 1024 tablets both ways, 1440,
1920 and 3840 px, in both themes: no sideways scrolling, no errors.
axe-core finds no accessibility issues in either theme. Real phones,
tablets and TVs still need a check by you (list in the chat).
