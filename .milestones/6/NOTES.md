# Milestone 6: story video

## What was built

**Flow:** Story video → add music (or "No music") → Continue → wizard →
three options with live previews → choose → edit → Make video → Download
MP4 (or "Save to gallery" on phones).

- **Wizard** (`story/questions.ts`): the "What's this for?" context, then
  vibe (energetic, cinematic, emotional), sound from your own videos (mute or
  blend), text (opening title, title + date captions, none) and length
  (30 s, or shorter when there are few photos).
- **Cut plan** (`story/plan.ts`, pure and tested):
  - Cuts land exactly on detected beats. On the beat: every 1–2 beats.
    Cinematic: every 4–8. Montage: follows the energy curve, every beat at
    the drop and every 4 in calm parts.
  - The vibe halves or doubles the pace, and edits can speed it up or slow
    it down.
  - No music, or no clear beat: steady cuts (2–3.5 s). No shot lasts over
    6 s.
  - What's shown: the best photos plus each video's best moments (from
    milestone 2), in capture order. The best shot goes on the drop. Items
    repeat only when there aren't enough, never twice in a row.
  - Montage adds split screens and 2×2 grids at the drop.
  - Motion: punch-in zooms on downbeats for lively parts, slow Ken Burns
    pans and zooms for calm ones.
  - Transitions: hard cuts, white flashes on downbeats (energetic), fades
    (cinematic and emotional), zooms and slides (montage).
  - Opening title and subtitle from the context, and date captions when
    each new day starts. Fade in from and out to black.
- **Live preview** (`StoryPreview.tsx`): the plan plays on a canvas in time
  with the song; nothing is encoded until you press "Make video".
- **Export** (`encode.ts`, `sources.ts`, `audio.ts`):
  - Every frame is drawn at 30 fps by the same code as the preview. Video
    frames are decoded in order with WebCodecs through Mediabunny.
  - Encoded to H.264 + AAC MP4. If the browser has no AAC encoder (some
    Firefox and Linux builds), Mediabunny's wasm AAC encoder is used.
  - Browsers without WebCodecs video encoding fall back to ffmpeg.wasm at
    720p (slower). Its core is copied into `public/ffmpeg/` by `postinstall`.
  - Sound: the song clip with a 0.25 s fade in and a 1.5 s fade out. With
    "Blend", each video's own sound plays at 45% under the music while it's
    on screen.
  - Size: 4K (2160×3840), 2K (1440×2560) or 1080p, limited by what the
    device can encode and by the photos' resolution, with a notice when
    it's below 2K.
- **Edits**: title, subtitle, font, look, Slower/Faster, text off, and
  "Describe a change", e.g. "faster cuts, black and white", "use photo 3
  first", "remove photo 2", "change the title to Goa 2026". Each change
  rebuilds the plan instantly; Undo and Reset are in memory only.

## Tested

In Chrome: 14 photos, 2 videos and a 124 BPM song, with Energetic,
captions and blend. It produced a 30.0 s 1080×1920 H.264 MP4 with 48 kHz
stereo AAC. Scene changes measured with ffmpeg sit within 9 ms (median) of
the beat grid, under one frame.

## Try it

```bash
npm run dev
```

Pick a song you know, choose On the beat, press Play, then Make video.

## Known limits

- Rendering runs on the main thread. A 30 s 1080p video took about 70 s in
  my test environment (no GPU); a normal laptop with hardware encoding is
  much faster. 4K takes longer.
- The live preview draws videos from `<video>` elements, so on slow phones
  video shots in the preview may lag; the exported file is exact.
- HEVC (H.265) iPhone videos can only be decoded by browsers that support
  HEVC (Safari, and Chrome or Edge on most recent Windows and Mac machines).
