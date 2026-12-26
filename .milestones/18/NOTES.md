# Milestone 18: Edit by hand, captions and people

This milestone brings together 3 earlier steps. Each part is below.

## Edit posts and albums by hand

### What's new

Choose a post or an album option. Under it is a new **Edit by hand** panel:
the slides or pages as thumbnails across the top, the chosen one large
below, and the settings for whatever you pick on the right.

- **Swap photos:** drag a photo onto another. Drop it on another page's
  thumbnail to swap it with that page's first photo.
- **Use other photos:** *Other photos* lists the ones not in this post or
  album. Drag one onto a photo, or pick a photo and click one.
- **Crop:** pick a photo and press **Crop**. Drag the photo inside its
  frame and zoom with the slider or the mouse wheel. A red "Cuts a face"
  tag shows while the crop cuts through someone's face, and the panel
  warns again after you press Done. **Automatic crop** goes back to the
  face-safe crop. Videos keep their automatic crop.
- **Layout:** **Change layout** steps through 3–4 layouts for the number
  of photos on the page (side by side, stacked, one big and two small,
  grids, …). Each photo also has a **shape** (rectangle, rounded, arch,
  circle, oval) and a **frame** (none, white border, polaroid, shadow).
- **Title:** drag it anywhere on the page, or double-click it to type a new
  one. The panel has the title, subtitle and size, **Put back** (to its
  original place) and **Remove title**. Pages without a title have
  **Add title**.
- **Text boxes:** **Add text** places a box you can drag anywhere, with
  several lines, 4 fonts, 7 colours, size, tilt, and an optional
  background behind the text.
- **Pages:** drag thumbnails to reorder them, or use **← Move** /
  **Move →** and **Remove**. Album page numbers follow the new order.
- **Undo and Redo** for every change, also with Ctrl+Z and Ctrl+Shift+Z
  (or Ctrl+Y). The edit panel has a Redo button too.
- Edits are faster now: after a change, only the pages that changed are
  drawn again.

### Checked

- 163 web tests (9 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome:
  - on a 10-slide post: reordered slides, added and dragged a text box,
    gave it the orange colour and a background;
  - on an 11-page album: swapped two photos, changed the layout, cropped
    and zoomed a photo, made it a circle, dragged a photo in from the
    tray, moved the title, then Undo and Redo.
  - No page errors. The only console error is the optional Google Photos
    server not running.

### Run

    bash .milestones/run.sh 18

## Speech captions and words

### Before you run it

This milestone adds **Transformers.js** (Apache 2.0) and downloads
**Whisper base** (MIT licence, about 75 MB) during `npm ci`. It also copies
the ONNX runtime into `public/ort/`. All of it is free and runs on your
computer. If the download fails, retry later with `npm run setup:models`;
everything else works without it.

### What's new

**Captions from speech (story video).** Open a story option that has
videos. The edit panel now has a **Captions from speech** section.

1. Pick a language, or leave it on *Detect the language*. The choices are
   English, Hindi, Gujarati, Marathi, Tamil, Telugu, Bengali, Urdu, Punjabi,
   Spanish, French and German.
2. Press **Find speech**. It listens to each video on this computer; the
   first run takes a little longer while the model loads. Silent clips are
   skipped, and so are Whisper's usual mistakes on music ("[Music]",
   "Thank you.").
3. The captions show a few words at a time, low in the safe zone, in one of
   five **caption styles**:
   - **Pop:** the spoken word grows and turns yellow;
   - **Karaoke:** words light up as they're said;
   - **Boxed:** white text on a black box;
   - **Clean:** one quiet line;
   - **Bold:** one big word at a time.
4. Every line is listed underneath. Type a fix and press Enter.
5. With captions on, the videos' voices are kept in the sound, under the
   music.

**A caption for each slide (posts).** Instagram now lets you add a line
under each carousel slide. The download panel lists one for each slide,
with copy buttons. The ZIP also has `captions.txt`, with the caption, the
hashtags and the slide lines.

**Chapter stories (albums).** *Chapter pages?* has a new choice, **A
divider with a short story**. Each day's divider gets two or three
sentences, written from the times and contents of that day's photos, the
occasion and the place. For example: "The birthday weekend began in Goa in
the morning. We spent hours by the sea and stayed out for the sunset."

**Two new title styles:** *Neon sign* (flickers on and glows) and
*Letters wave in*.

### Checked

- 170 web tests (7 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome:
  - with a test clip of synthetic speech (the tiny Whisper model in the
    sandbox), *Find speech* found the four sentences; the karaoke captions
    and the neon title showed in the exported MP4, with the voice in the
    sound;
  - the post ZIP had `captions.txt`;
  - a 17-page album with chapter stories showed "Day 1 · Monday, 1 July"
    with its story.
  - No page errors.

On your PC it uses Whisper base, which is more accurate than the tiny
model, especially for Hindi and Gujarati.

### Run

    bash .milestones/run.sh 19

## People and search

### Before you run it

This milestone adds **face-api** (`@vladmandic/face-api`, MIT licence).
Its three small models (about 7 MB) come with the npm package, so
`npm ci` copies them into `public/models/faceapi/` without downloading
anything else. It's free and runs on your computer.

### What's new

The start screen (after uploading) has a new **Choose photos** card.
Everything in it is optional. Whatever you pick, the post, story and album
use only those photos; press **Make all three** again (or remake one) after
changing it. A bar shows what's in use, with **Use everything** to go back.

**Find people**

- Press **Find people**. It looks at the faces in your photos on this
  computer and groups them into people. Two faces in the same photo are
  never counted as the same person, and people who appear in only one photo
  aren't listed.
- Give people names. Use **Same as…** to join two groups that are the same
  person, or **Hide** to drop someone (for example a stranger in the
  background).
- Tap a face to use only photos with that person. With several faces
  picked, it uses photos with all of them together.
- **Albums:** *Chapter pages?* has **A chapter for each person**. Each
  person gets a page with their name, the number of photos and a round
  photo, then their pages. Named people come first, then "Everyone else".
  Each photo is used once.

**Describe the photos.** Type what you want, for example:

- "the beach day": the whole of the days with beach photos;
- "dinner with everyone", "the cat";
- "Riya in the evening", "Riya and Arjun";
- "day 2 videos", "last day", "Saturday", "July".

It shows how many photos match, with a preview. If nothing matches every
part, it shows photos that match any part and says so. Words it couldn't
use are listed. Press **Use these for all three**.

**Edits in your own words.** The "Describe a change" box now also
understands:

- "swap photo 2 and 4";
- "make the photos round" (also: rounded corners, arches, ovals, square);
- "delete page 4";
- "move slide 3 to the start" (or to the end);
- 'add text "Happy birthday!"';
- "zoom in on photo 1" (or zoom out).

### Checked

- 178 web tests (8 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome with 18 photos (four of the same person):
  - Find people grouped the four as one person;
  - naming her and tapping her face set "Using 4 photos and videos with
    Eileen";
  - searching for her name found her photos.
  - No page errors.

Searches by things (beach, cat, food) use the image classifier from
`npm run setup:models`, which is on your PC but not in my test sandbox.

### Run

    bash .milestones/run.sh 20
