# Milestone 10: song structure and modern story edits

## What was built

### The best part of the whole song

`music/structure.ts` looks at the whole song, not just the beat:

- For every bar it measures the harmony (12-note chroma), loudness and
  brightness. Songs without a steady beat use 2-second blocks instead.
- It compares every bar with every other bar. Changes show where sections
  start; repeated harmony points to choruses.
- Each section gets a name: Intro, Verse, Build-up, Chorus, Drop, Bridge
  or Outro.
- Every 30-second window that starts on a bar is scored. The score favours
  loud, repeated parts and a short lead-in into the chorus or drop. It
  rewards starting and ending on section edges, and avoids the intro, the
  fade-out and silence.

The music step now shows:

- the song's parts under the timeline (tap one to start there);
- why the suggested part was chosen, e.g. "Builds into the chorus at 0:48";
- up to three good parts to try ("Into Chorus 1 · 0:40", "Into Chorus 2 · 1:20"…).

### Modern edits

- **Cuts follow the song.** A new part of the song always starts a new
  shot. Cuts are faster in the chorus and slower in the intro and bridge.
- **New transitions:**
  - whip pan with motion smear;
  - zoom punch with radial blur;
  - glitch slices with colour fringes;
  - shutter bars;
  - warm light leak;
  - dip to black.

  Each style has its own mix. A chorus lands with a zoom punch and a drop
  with a flash and shake. No effect repeats back to back.
- **Shot effects:**
  - a small zoom pulse on each beat;
  - camera shake on drops;
  - landscape photos shown whole on a blurred copy of themselves;
  - "photo dump" stacks of polaroids landing one by one (Montage);
  - three vertical strips sliding in (On the beat, Montage).
- **Text:** title words pop in one by one on the beat; date labels slide in.
- **Emotional** stays gentle: dissolves, light leaks and dips only, with no
  shake or pulses.

The preview and the download use the same drawing code, so what you see
is what you get.

## Checked

- 113 web tests and 12 server tests pass; lint, typecheck and build are clean.
- A synthetic pop song (intro, verse, three choruses, bridge, fade-out):
  sections were found correctly, and the suggestion was "Builds into the
  chorus at 0:48".
- Rendered all three styles to 1080p MP4 in Chrome and checked stills:
  whip, glitch, shutter, zoom punch, light leak, blurred frames, polaroid
  stacks, strips and word-by-word titles all draw as intended.

## Worth trying with your own songs

Section names come from loudness and repetition, so a song with a very
flat mix may show fewer parts. Tell me if a song's suggestion feels wrong
and what you expected.

## Run

    bash .milestones/run.sh 10
