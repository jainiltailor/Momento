# Milestone 21: Story effects and reference reels

This milestone brings together 4 earlier steps. Each part is below.

## Motion effects

### What's new

These are the effects from the Dwarka reel you sent, and more like them. The
heavy ones run on your graphics card through the browser's built-in WebGL, so
they stay smooth. Browsers without it get a plain version of the same look.

- **New transitions:** *Flash ripple* (a white flash with a wobble, then the
  photo lands bright and settles, as in the reel), *Stretch*, *Whip up* and
  *Whip down* with motion streaks, *Blink*, *Snap zoom*, *Film burn* and *RGB
  split*. You can also pick them on the timeline.
- **Shot effects:** a fade up from **black and white into colour**, exposure
  settling after a flash, and a shake or RGB pulse on every beat.
- **Overlays:** light leak, VHS scan lines, dust and scratches, floating
  bokeh, and a **light bar** that sweeps across at the very end.
- **New camera move:** a punch-in that eases into a new framing.
- The designs use all of this. *Travel title reveal* now opens in black and
  white and lands with ripples and stretches, and two designs are new:
  *Flash montage* (a burst of one photo per beat that lands with a flash
  ripple) and *VHS tape*.

### Try it

Load trip photos and a song, choose *Travel title reveal* and press Play.
On the timeline, set a cut to Flash ripple or Stretch.

## Kinetic text

### What's new

- **Titles build letter by letter**, as in the Dwarka reel, landing on the
  beat. Each design has its own style: blur-in, drop, pop, typewriter,
  slide, rise, flip or wave. Some designs bring in whole words instead.
- **Accent words.** Subtitles can show their last words in gold, or in
  another font. Put *stars* round words to choose which ones, for example
  `The kingdom *of Krishna*`.
- **Highlight bars** grow behind words such as "Day 2" as they type in.
- **Text above transitions.** The title stays on screen while the photos
  change. Through a dip to black it stays bright while the photo goes dark.
- **Two new free fonts:** *Tall display* (Bebas Neue) and *Typewriter*
  (Space Mono). Pick them under Font, or type "tall font" or "typewriter
  font" in Describe a change.

### Try it

Use a trip title such as "Dwarka" and choose *Travel title reveal*. Press
Play and watch the letters land on the beat.

## Subject cut-out effects

### What's new

- **Cut-out reveal**, as in your Dwarka reel. The temple (or a person, a
  plate, a pet) is cut out of the next photo and stays still while the
  photos just shown flick past behind it, one per beat. Then the whole
  photo lands with a flash and a ripple. There's a new design built around
  it, *Cut-out reveal*, and *Travel title reveal* now has one too.
- **Sticker pop:** the subject pops out with a white edge and a bounce. New
  design: *Sticker pop*.
- **3D photos:** the subject floats forward while the background, with the
  subject filled in, moves less. New design: *3D photos*.
- **Freeze and lift:** in clip designs (*Velocity*, *Hype drop*), a clip
  freezes, the background dims and the subject glows.
- **Shape reveal:** the next shot opens inside a circle, heart, arch or the
  title's letters. Pick it on the timeline as *Shape reveal*.
- **Match cuts** keep the subject in the same spot from shot to shot.
- **Text behind the subject:** the *Magazine cover* title sits behind you,
  as on a real cover.
- **Fix:** the extra photos in *Polaroid drop* now show in the preview and
  the video.

### How the subject is found (all free, all on your computer)

- With no model, Momento finds what stands out from the photo's top and
  sides, such as a temple against the sky or a plate on a table. It's quick,
  and it's always there.
- The people model you already have (MODNet) is used for people.
- For sharper cut-outs of anything, `npm run setup:models` now also tries to
  download BiRefNet lite (MIT licence, about 115 MB). It's optional: if it
  can't be downloaded, the quick way is used.

Photos without a clear subject still get the flicking photos, just without a
cut-out on top.

### Try it

Choose *Cut-out reveal*, wait a moment while it checks your best photos, then
press Play.

## Match a reference reel

### What's new

**Got a reel you like?** On the story results there's now a box for one
reel. Drop in its video and Momento adds a fourth option, *Like your
reference*, after the three smart ones. It copies that reel's edit using
your photos and your song. Without a reel, nothing changes.

What it copies:

- where it cuts, counted in beats, so it fits your song's tempo;
- how each cut looks: flash, dip to black, blur, whip (sideways or
  vertical) or fade;
- the camera move in each shot: push-in, pull-out, pan, punch-in or shake;
- split screens and grids;
- the colour look, and a black-and-white opening;
- where the text sits, how big it is, and whether it builds letter by letter
  (your title goes there, never the reel's words);
- held cut-out moments, a flash ending, and a loop back to the start.

The option says what it matched, for example "18 shots in 15 s: 8 hard cuts,
4 fades; title builds letter by letter". Effects Momento doesn't have yet are
swapped for the closest ones.

**Links aren't opened.** Instagram blocks downloads, and fetching one would
need a server. Save or screen-record the reel, then drop the file in. It's read
on your computer and kept only while the page is open. Its footage, words and
song never go into your video.

### Try it

Make a story, then in the results press *Add a reel* and choose a reel video
(one of your own Momento stories works too). Choose *Like your reference* and
press Play.
