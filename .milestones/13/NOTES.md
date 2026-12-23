# Milestone 13: carousel upgrade and face-safe crops

## Posts

- **Seamless carousel**, a new post format, comes in three options:
  - *Panorama*: your widest photo spread over 2–5 slides;
  - *Polaroid strip*: prints along a paper strip, every other one crossing
    from one slide to the next;
  - *Panels*: photos of changing widths running across the slides.

  Swiping in Instagram shows one continuous picture.
- **Video slides.** A new question, "Video clips in a carousel?", adds your
  best clips (up to 3) as slides in the *Full bleed* carousel. They are
  placed in time order and never used as the cover slide. The ZIP then holds
  JPEGs and 8-second MP4s with the clip's own sound. Framed and Editorial
  stay photos only.
- **Caption ideas.** Three captions (short, a short story, photo-dump
  style) with 3–5 hashtags, written from the photo content and your "What's
  this for?" answer. Copy puts the caption and hashtags on the clipboard.
- **Music and reel** (multi-slide posts):
  - choose a song to see where to start it in Instagram's music picker, e.g.
    "start at 0:40, builds into the chorus at 0:48";
  - **Make a reel of these slides** turns the slides into a 1080 × 1920 MP4,
    changing slides on the beat with that music.

  The song is the same one the Story module uses.
- **Collages up to 9 photos.** Polaroids on wide posts are now arranged in
  rows of tilted prints rather than small scattered cards.

## Faces and people (all outputs)

- Crops keep the top of the head and the neck, and leave the spare space
  below faces for shoulders and bodies.
- If any crop would cut through someone's face, for example a wide group
  photo in a narrow slot, the whole photo is shown on a soft blurred copy
  of itself instead.
- Story pans and push-ins never move faces out of the frame.
- Without face data, portrait photos are cropped from higher up, where heads
  usually are.

This relies on the face model. `npm ci` downloads it to
`public/models/blaze_face_short_range.tflite`. If that file is missing, run
`npm run setup:models`, then reload the app.

## Checked

- 139 web tests and 12 server tests pass; lint, typecheck and build are clean.
- In Chrome:
  - all three seamless options;
  - a 3:4 carousel with 2 video slides, whose ZIP had 10 JPEGs and 2 H.264
    MP4s with sound at 2160 × 2880;
  - the song tip;
  - the 30-second reel from 13 slides.

## Run

    bash .milestones/run.sh 13
