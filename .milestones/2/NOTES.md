# Milestone 2: media analysis

## What was built

Analysis starts on its own as soon as each item has been read. The library
shows progress, then a summary ("Checked: 3 with faces · 1 blurry · 2
near-duplicates") and badges on each tile.

- **Photo quality** (`metrics.ts`): on a 512 px copy, measured in a Web Worker.
  Sharpness is the Laplacian variance of the sharpest tiles (90th percentile of
  a 4x4 grid), so a sharp subject against a plain sky still counts as sharp.
  Exposure from mean brightness and clipped shadows/highlights. Colourfulness
  (Hasler–Süsstrunk). Combined into a 0–100 score, with a bonus for faces.
- **Near-duplicates** (`duplicates.ts`): 64-bit difference hash; photos within
  10 bits are grouped, or within 14 bits if taken within 2 minutes (bursts).
  The highest-scoring photo of each group is kept; others get "Similar".
- **Faces** (`faces.ts`): MediaPipe Face Detector (BlazeFace short range) on the
  CPU. Face boxes are stored for later face-aware cropping.
- **Video moments** (`video.ts`, `moments.ts`): samples frames about every
  0.5 s (at most 120 per video), scores motion, sharpness, faces and audio
  loudness, then picks up to 6 non-overlapping 3-second moments.
- **Device check** (`capability.ts`): asks WebCodecs which H.264 sizes this
  browser can encode, plus cores and memory, and picks 4K, 2K, 1080p or 720p.
  `inputTier` (used from milestone 3) caps quality by input resolution.

## Face model setup

`npm ci` now runs `postinstall` (`scripts/setup-models.mjs`): it copies the
MediaPipe runtime into `public/mediapipe/` and downloads the face model into
`public/models/` (both git-ignored). If the download fails, the app shows
"Face detection is off" and everything else still works. Retry with
`npm run setup:models`.

## Try it

```bash
npm run dev
```

Add a mix of photos including a blurry one, two near-identical shots and some
with people, plus a video.

## Known limits

- I could not test face detection here (the model host was not reachable from
  my build environment); the code path without faces was tested in Chrome.
  Please check that faces are found once the model downloads on your machine.
- Thresholds are heuristics tuned on test images; we can retune with your own
  photos.
- Videos are analysed one at a time on the main thread (seeking needs a
  `<video>` element); a 10-minute video takes a few seconds.
