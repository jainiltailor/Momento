# Milestone 5: music analysis

## What was built

**Flow:** "What would you like to make?" → Story video → Add your music.
Building the video itself is milestone 6. The song and its analysis are kept
in memory, ready for it.

- **Decoding** (`music/decode.ts`): the browser decodes the song and
  resamples it to 22.05 kHz mono. MP3 and M4A work in every browser; WAV, OGG
  and FLAC in most. Limits: 60 MB and 15 minutes.
- **Analysis** (`music/beats.ts`, runs in `music.worker.ts`):
  1. Onset strength: spectral flux from a 1024-point FFT (`fft.ts`, about
     43 frames per second).
  2. Tempo: autocorrelation of the onsets, favouring 80–160 BPM so a song
     isn't read at half or double speed.
  3. Beats: dynamic-programming beat tracker (Ellis 2007), so beats land on
     real onsets while keeping a steady tempo.
  4. Downbeats: the first beat of each bar (4/4 assumed), from the strongest
     of the four beat phases.
  5. Energy: loudness every 0.5 s, smoothed.
  6. Best 30 seconds: the window with the highest energy (the intro is
     skipped where possible), snapped to a downbeat.
  7. Beat confidence and pace: fast (about 118+ BPM with energy), medium or
     slow. Songs without a steady beat (ambient, spoken word) are flagged and
     will use slow pacing.
- **Music step** (`music/MusicStep.tsx`): choose a song, or "No music". It
  shows BPM, pace and what that means for the cuts, plus a timeline of
  energy bars with bar ticks and the chosen 30 seconds highlighted. Move the
  clip with the slider or by tapping the timeline; it snaps to a downbeat.
  "Play clip" plays exactly those 30 seconds with a light that flashes on
  every detected beat, so you can check the sync by ear.

## Tests

Synthetic click tracks at 90, 120, 128 and 150 BPM: tempo within 3%, at
least 90% of beats within 35 ms of a click, accented downbeats found, the
loud section found as the best 30 seconds, and no beat reported for noise
or silence.

## Try it

```bash
npm run dev
```

Choose a song you know and press "Play clip": the light should flash on the
beat.

## Known limits

- Assumes 4/4 for downbeats; waltzes (3/4) still get correct beats.
- Songs with big tempo changes get one average tempo.
- Analysis is tuned on synthetic tracks; please try a few real songs of
  different styles and tell me which ones go off.
