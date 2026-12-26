# Milestone 19: Cut-outs, stickers and album designs

This milestone brings together 3 earlier steps. Each part is below.

## Cut-outs and resizing

### Before you run it

`npm ci` now also downloads **MODNet** (Apache 2.0, about 7 MB) into
`public/models/modnet/`. It finds the person in a photo, on your computer,
and is free.

**Fix in this milestone:** speech captions (Milestone 19) didn't start with
`npm run dev`, only with the built app, because the dev server refused to
serve the ONNX runtime. Now both work.

### What's new

Under **Edit by hand**, pick a photo. The panel has new tools:

- **Background behind the person:** keep it, blur it, put a colour behind
  them, or remove it so the page shows through. The first time, it takes a
  moment to find the person.
- **Put the title behind the person:** the title is drawn behind their
  head and shoulders, like a magazine cover. Drag the title so it sits
  behind them.
- **Make a sticker of them:** a cut-out with a white outline and a soft
  shadow, which you can drag, size and tilt.
- **Remove something:** paint over a bin, a sign or a stranger, then press
  **Remove**. It's filled in from what's around it. This works best on
  small things against plain backgrounds. **Bring it all back** undoes it.
- **Show the whole photo:** no crop, with a soft blur, the photo mirrored,
  its edges stretched, or the page colour around it.

Cut-outs work best on people. If a photo has no clear person (a cup of
coffee, a landscape), it says so instead of cutting out the wrong thing.

**Video backgrounds (story).** The story's edit panel has a **Video
backgrounds** section. For each video, blur what's behind people or put a
colour behind them (green is there for a green-screen look). It's applied
when you press Make video, which then takes longer. Frames without anyone
in them are left as they are. The live preview shows the original.

**Every shape (post).** **Every shape (ZIP)** downloads the same post at
3:4, 4:5, square and landscape, in four folders. Crops are worked out again
for each shape, so faces stay in.

### Checked

- 181 web tests (3 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome:
  - on a portrait photo: blurred the background, put a title behind her
    and made a sticker of her (clean outline);
  - on another photo: removed a patch, then showed it whole with a
    mirrored surround;
  - the Every shape ZIP had 32 files in 4 folders;
  - a story with a coloured video background made a 15 s MP4.
  - No page errors.

### Run

    bash .milestones/run.sh 21

## Stickers, sound effects and designs

### What's new

**Stickers (posts and albums).** Under **Edit by hand**, press **Add
sticker** to open the sticker pack:

- **Emoji:** 36 in six groups (Party, Love, Travel, Fun, Food, Festive,
  with a diya, fireworks and more). They're drawn with your device's emoji
  font.
- **Shapes:** heart, star, sparkle, dot, cloud, arrow and washi tape.
- **Date stamp:** a round stamp with the date of the page's photos
  ("1 JUL 2026").

Drag a sticker to move it. Click it to change its size or tilt, or to
remove it.

**Sound effects (story).** The story's edit panel has **Sound effects**:
Off, Soft, Normal or Loud. They're made on your computer (no sound files,
nothing to license):

- a **whoosh** into whip, slide, zoom and wipe cuts;
- a **shutter click** on flashes and glitches;
- a low **boom** on the drop;
- a **pop** on title cards;
- a **riser** building into the chorus or drop.

You hear them in the preview, and they're in the MP4. A limiter keeps the
music, voices and effects from distorting.

**Five new album designs:**

| Design | Look |
| --- | --- |
| Festival of lights | Deep maroon, gold rangoli corners, warm grain (Diwali and other festivals) |
| Winter holidays | Pine green, falling snow and flakes, polaroids |
| Pets | Cream with tiny dots, paw prints, round photos |
| Scrapbook | Kraft paper, hand-drawn stars, hearts and squiggles |
| Summer days | Watercolour wash, sea-blue waves along the foot |

Festivals pick *Festival of lights* by default, or *Winter holidays* when
the title mentions Christmas or New Year.

**From my style:**

- four more page colours: kraft, blush pink, sage green and navy;
- a new **Paper texture** question: smooth, paper, linen, watercolour wash,
  tiny dots or film grain.

**Fix:** the paper and grain textures were drawn without transparency, so
they darkened (paper) or whitened (grain) the whole page. Travel journal
and Collage pages are now the colour they were meant to be.

### Checked

- 183 web tests (2 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome:
  - checked a page in each of the five new designs, plus Travel journal and
    Film;
  - added a date stamp, an emoji and a heart sticker;
  - a 15 s story with loud effects peaked at −1.3 dB, so no clipping.
  - No page errors.

### Run

    bash .milestones/run.sh 22

## More inputs and platforms

### What's new

**Live Photos (iPhone).** Upload the photo and its short `.MOV` (from the
same folder, with the same name, e.g. `IMG_1234.HEIC` and `IMG_1234.MOV`).
Momento treats them as one Live Photo:

- the library shows the photo only, and counts it once;
- posts and albums use the photo;
- the story plays the moving clip instead of the still.

**Motion Photos (Android).** Google and Samsung save the short video inside
the JPEG. Momento finds it and uses it the same way. The clip doesn't count
against the 1 GB limit a second time.

The story's edit panel has **Play the Live and Motion Photos as short
clips**, on by default. Untick it to use the stills.

**Made for (story).** The download panel has **Made for**:

- Instagram Reels and Stories;
- TikTok;
- YouTube Shorts;
- WhatsApp Status.

Titles, captions, labels and speech captions stay inside that app's safe
zone. **Show app buttons** draws that app's buttons. The file name says
which app it's for, e.g. `goa-tiktok.mp4`.

| App | Clear at top / bottom / sides (of 1080 × 1920) |
| --- | --- |
| Instagram | 14% / 35% / 6% |
| TikTok | 12.5% / 34% / 11% left, 16% right (buttons) |
| YouTube Shorts | 15% / 35% / 4% left, 18% right |
| WhatsApp Status | 10% / 15% / 5% (my estimate; WhatsApp doesn't publish one) |

WhatsApp takes Status videos of up to 90 seconds and shows them at 720p, so
the tip suggests making 720p.

**Install Momento as an app.** In Chrome or Edge, **Install app** appears
in the header. Momento then opens in its own window and works offline once
it has been used.

**Please check this one.** A service worker now keeps the app's own files
(code, fonts, models and runtimes) in the browser's cache. That's why it
can open offline. It never stores your photos, videos, songs or anything
you make; those stay only in memory, as before. Your original rule was
"no storage", and this only covers app files. If you'd rather not have it,
delete `public/sw.js` and the `register` line in `src/app/install.ts`.

### Checked

- 185 web tests (2 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome:
  - a Live Photo pair and a Motion Photo showed as 2 photos in the library
    and played as clips in the story;
  - the TikTok and WhatsApp overlays drew their buttons;
  - the service worker registered, and the app reloaded offline.
  - No page errors.

### Run

    bash .milestones/run.sh 23
