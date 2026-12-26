# Milestone 20: Smart story options and reel designs

This milestone brings together 4 earlier steps. Each part is below.

## Trends, templates and options that fit

### What's new

**The three options now fit what you upload.** You asked for options that
depend on the photos and the song, not the same three every time. That's
now how it works when you leave the format on Auto. Each option shows why
it was picked.

- **Story:** Momento looks at your photos, clips (how many, which days,
  which years), people, what the photos show, speech in the clips and Live
  Photos. It also looks at the song: its tempo, its pace, whether it has
  a drop, and how loud it is. Then it picks the three best of all the
  formats and styles. For example:
  - lots of clips and a fast song: *Velocity edit*, "3 clips and a fast
    song: rush in, land slow";
  - wedding clips and a slow song: *Slow-motion moment*;
  - photos years apart: *Then & now*, "2 years apart";
  - a 5-day trip: *Wrapped*, "5 days: one chapter per day";
  - a loud party song: *Glitch & hype*;
  - clips through one day with talking: *Mini vlog*.
- **Post:** the three mix kinds of post (*Carousel*, *Collage*, *Seamless
  carousel*, *Single photo*), e.g. "8 photos: swipe through them",
  "Wide shots that flow across the slides".
- **Album:** the three mix designs and styles: one made for the occasion,
  one for what's in the photos (pets, the beach…), and *Travel journal*
  with day stories for trips over several days, *Scrapbook* for lots of
  photos, or *Magazine* for wide shots.
- If you choose a format (story), a kind of post or a design (album) in the
  questions, you get three versions of that, as before.

**Two new reel formats:**

- **Velocity edit:** clips rush in fast and land slow on the beat, with
  whip pans, flashes and zoom blurs.
- **Mini vlog:** clips in the order they were taken, with the time of day
  in the corner ("9:14 am"). It shows speech captions when speech has been
  found.

**Templates.** The start screen has a **Templates** card:

- **Save my choices** downloads a small `.momento-template.json` with your
  styles, designs, formats, sounds and platform. It never includes photos,
  names or titles.
- **Use a template** loads one a friend sent you; then press Make all
  three. Files from others are read carefully: only known settings with
  known values are used, and anything else is ignored.

**Music rights.** Before you make a story with a song, a short note
explains that Instagram, TikTok and YouTube can mute a video, or show it to
fewer people, if it uses a song without rights. Untick **Put the song in
the video file** to make a copy without the song. The cuts still follow
it, and you add the same part from the app's music library when posting.

**Grid planner (posts).** Under the download, **Add your recent posts** with
up to 12 pictures. They stay on the page only. **Show** switches between
the three options in the new post's place, and you can drag tiles to try
other orders.

### Checked

- 192 web tests (7 new) and 12 server tests pass; lint, typecheck and
  build are clean.
- In Chrome, with 8 photos, 3 clips, a fast song and "Riya's 21st birthday
  weekend in Goa":
  - **Story:** Then & now ("2 years apart"), Velocity edit ("3 clips and a
    fast song") and Glitch & hype ("a loud, fast song");
  - **Post:** Seamless carousel, Carousel and Collage, each with its
    reason;
  - **Album:** Birthday ("made for the occasion"), Travel journal ("5 days,
    a chapter and a short story for each") and Magazine;
  - a story made without the song had no sound track;
  - a template was saved and loaded, and a bad file was refused;
  - the grid planner showed the new post with 4 recent posts.
  - No page errors.

### Run

    bash .milestones/run.sh 24

## Story designs

### What's new

**Hand-made reel designs.** Momento has 23 new story designs. Each is laid
out shot by shot, like a CapCut template: an opening, a middle that repeats
until the song ends, and an ending. Each shot has its own camera move, cut
and text that animates in.

- Shots are timed in **beats**, so the same design fits a fast or a slow song,
  and every cut lands on a real beat.
- Designs include *Travel title reveal*, *Recap*, *POV*, *Countdown* (numbered
  moments down to #1), *Day by day*, *Polaroid drop* (polaroids fall onto the
  shot), *Film strip*, *Magazine cover*, *Cinematic* (film bars and grain),
  *Birthday bash*, *Wedding film*, *Neon night*, *Hype drop*, *Foodie diary*,
  *Pet cam*, *Festival lights* and more.
- **The three options now draw on these designs.** Food photos get *Foodie
  diary*, pets get *Pet cam*, a wedding with a slow song gets *Wedding film*,
  and a party with a fast song gets *Birthday bash*. Each option still says
  why it was picked.
- Your title, place and dates fill the text. With no title, each design uses
  its own words (for example "the trip" or "photo dump").

### Try it

1. Load photos and a song, then go to Story and skip to the results.
2. The three options now have design names and reasons. Choose one, then
   use Make video.
3. Try "No text" in the questions: the design's title layers go away.

## More options, shuffle and song parts

### What's new

- **Up to 12 story options** instead of 3. The best three come first, and
  the rest are designs and formats that also fit your photos and song.
  Swipe through them, or use the ‹ › arrows.
- **Shuffle** on any option gives you another version of it, with other
  photos in other places and other camera moves.
- **More like this** adds three new takes on that option right after it:
  shuffled, faster and slower.
- **Part of the song:** buttons such as *Chorus 1 · 0:47* move every option
  to that part of the song. The cuts re-time to its beats.

### Try it

Get to the story results, swipe through the options, then press Shuffle and
More like this on a couple of them. Pick another part of the song and press
Play.

## Hook and payoff

### What's new

- **Best moment first.** Every story now opens on your strongest photo or
  clip, so the first second is the one that stops people scrolling. You can
  turn this off under *Opening*.
- **Short (10 s).** One tap makes a 10-second cut. Reels of 7–15 seconds keep
  the most viewers watching to the end. *Full* goes back to your length.
- **Loop to start.** The last moment eases back into the first shot and
  skips the fade to black, so the reel plays round with no jump.
- **Closing card.** It ends on a card with your title and subtitle.

### Try it

Choose an option, press Short (10 s), Loop to start and Closing card, then
press Play and watch the end run back into the start.
