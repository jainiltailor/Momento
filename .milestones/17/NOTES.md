# Milestone 17: story timeline

## What's new

Pick one of the three story options and a **Timeline** appears under the
preview.

- **Top rows:** the song. Seconds, the parts of the song (Verse, Chorus,
  Drop, …, with the chorus and drop tinted), loudness bars, and a tick on
  every beat (taller on the first beat of each bar).
- **Bottom row:** the shots, each with its thumbnail and number. An orange
  bar at the top left of a shot shows how long its transition takes.
- **Move a cut:** drag the white line between two shots. It snaps to the
  nearest beat; hold **Shift** (or untick *Snap to beats*) to place it
  anywhere. With a line focused, the **← →** keys move it one beat
  (Shift + arrow: 0.1 s). A shot is never shorter than 0.35 s.
- **Reorder:** drag a shot onto another to move it there. The cut times stay
  where they are; only what's shown moves.
- **Change a shot:** click it. The preview jumps there, and the panel below
  shows:
  - *Comes in with*: any of 12 transitions (Cut, Fade, Flash, Zoom, Slide,
    Whip pan, Zoom blur, Glitch, Shutter, Light leak, Dip to black, Wipe);
  - *Transition length*: 0.1 s up to 70% of the shot;
  - *Video plays from … to …*: for a video shot;
  - **← Earlier**, **Later →**, **Swap with next** and **Remove shot**
    (or press Delete on a focused shot).
- Click the ruler or the song rows to jump the preview there. The red line
  follows playback. Use **− / +** to zoom.
- **Undo and Redo** for every change, also from the keyboard: Ctrl+Z, and
  Ctrl+Shift+Z or Ctrl+Y. The edit panel has a Redo button too.
- If a lengthened shot would run past the end of its video, the clip starts
  earlier so it never freezes.
- Typed changes that re-make the cuts ("faster", "photo 3 first", "remove
  photo 2") clear your timeline changes and say so; Undo brings them back.
  Title, font and look changes keep them.

## Checked

- 154 web tests (9 new, for the timeline steps) and 12 server tests pass;
  lint, typecheck and build are clean.
- In Chrome, on a 30 s Auto story (60 shots):
  - dragging a cut, moving shot 1 onto shot 4, setting Light leak, Remove
    shot, Ctrl+Z, Ctrl+Shift+Z and the arrow keys all worked;
  - the 720p MP4 (30.0 s) showed the moved shots.
  - No page errors.

## Not in this milestone

Dragging photos in posts and albums by hand. That's Milestone 18.

## Run

    bash .milestones/run.sh 17
