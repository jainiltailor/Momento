/**
 * The built-in story designs: hand-made reel templates, each a short intro,
 * a body that repeats to fill the song, and an outro. Text, shapes and extra
 * photos sit on layers with keyframes. Each design says how well it fits a
 * given set of photos and song, so the three smart options change with them.
 */
import type { MediaProfile } from '../../suggest/profile.ts';
import type { BlockSpec, Design, LayerKey, LayerSpec, TextLayer } from './types.ts';

// Keyframe recipes for text and shapes, as shares of the shot's length.
const K = {
  pop: [
    { at: 0, scale: 0.55, opacity: 0 },
    { at: 0.14, scale: 1, opacity: 1, ease: 'back' },
    { at: 0.86, scale: 1, opacity: 1 },
    { at: 1, scale: 1.04, opacity: 0 },
  ],
  rise: [
    { at: 0, y: 0.04, opacity: 0 },
    { at: 0.18, y: 0, opacity: 1, ease: 'out' },
    { at: 0.85, opacity: 1 },
    { at: 1, y: -0.01, opacity: 0 },
  ],
  blurIn: [
    { at: 0, scale: 1.12, opacity: 0, blur: 0.02 },
    { at: 0.25, scale: 1, opacity: 1, blur: 0, ease: 'out' },
    { at: 0.88, opacity: 1 },
    { at: 1, opacity: 0 },
  ],
  slideLeft: [
    { at: 0, x: 0.3, opacity: 0 },
    { at: 0.16, x: 0, opacity: 1, ease: 'out' },
    { at: 0.86, x: 0, opacity: 1 },
    { at: 1, x: -0.2, opacity: 0, ease: 'inOut' },
  ],
  stamp: [
    { at: 0, scale: 1.8, opacity: 0, rot: -8 },
    { at: 0.08, scale: 1, opacity: 1, rot: -4, ease: 'snap' },
    { at: 0.9, scale: 1, opacity: 1, rot: -4 },
    { at: 1, opacity: 0 },
  ],
  fadeLate: [
    { at: 0, opacity: 0 },
    { at: 0.3, opacity: 0 },
    { at: 0.5, opacity: 1, ease: 'out' },
    { at: 0.9, opacity: 1 },
    { at: 1, opacity: 0 },
  ],
  hold: [
    { at: 0, opacity: 0 },
    { at: 0.1, opacity: 1 },
  ],
  drop: [
    { at: 0, y: -0.5, rot: -14, opacity: 1 },
    { at: 0.22, y: 0, rot: 0, opacity: 1, ease: 'back' },
  ],
  growBar: [
    { at: 0, scale: 0, opacity: 1 },
    { at: 0.2, scale: 1, opacity: 1, ease: 'out' },
    { at: 0.88, scale: 1, opacity: 1 },
    { at: 1, scale: 1, opacity: 0 },
  ],
} satisfies Record<string, LayerKey[]>;

type TextOpts = Partial<Omit<TextLayer, 'kind' | 'text'>>;
const text = (t: string, o: TextOpts = {}): TextLayer => ({
  kind: 'text',
  text: t,
  role: 'title',
  font: 'auto',
  size: 0.1,
  color: '#ffffff',
  x: 0.5,
  y: 0.45,
  align: 'center',
  shadow: true,
  keys: K.pop,
  ...o,
});
const deco = (t: string, o: TextOpts = {}) => text(t, { role: 'deco', ...o });
const caption = (t: string, o: TextOpts = {}) =>
  text(t, { role: 'caption', size: 0.045, y: 0.8, keys: K.rise, ...o });
const shade = (color = 'rgba(0,0,0,0.38)'): LayerSpec => ({ kind: 'shape', shape: 'tint', color });
const vignette: LayerSpec = { kind: 'shape', shape: 'vignette', color: 'rgba(0,0,0,0.55)' };
const grain: LayerSpec = { kind: 'shape', shape: 'grain', color: 'rgba(255,255,255,0.08)' };
const letterbox = (w = 0.11): LayerSpec => ({
  kind: 'shape',
  shape: 'letterbox',
  color: '#000',
  w,
});

const b = (beats: number, o: Partial<BlockSpec> = {}): BlockSpec => ({ beats, ...o });

// Fit helpers.
const fast = (p: MediaProfile) => p.music?.pace === 'fast' || (p.music?.bpm ?? 0) >= 118;
const slow = (p: MediaProfile) => p.music?.pace === 'slow' || (!!p.music && p.music.bpm < 92);
const total = (p: MediaProfile) => p.photos + p.videos;
const is = (p: MediaProfile, ...o: string[]) => o.includes(p.occasion);
const theme = (p: MediaProfile, ...t: string[]) =>
  t.includes(p.topTheme ?? '') && p.topShare > 0.25;
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export const DESIGNS: Design[] = [
  {
    id: 'travel-title',
    name: 'Travel title reveal',
    hint: 'A big place title, then the trip cut on the beat',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: 'the trip',
    minItems: 5,
    intro: [
      b(8, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [
          text('{title}', { upper: true, size: 0.13, y: 0.4, spacing: 0.12, keys: K.blurIn }),
          text('{subtitle}', {
            size: 0.038,
            y: 0.47,
            font: 'serif',
            italic: true,
            keys: K.fadeLate,
            color: '#f2d27a',
          }),
        ],
      }),
    ],
    body: [
      b(4, { camera: 'push', transition: 'dip' }),
      b(1, { camera: 'still', transition: 'flash' }),
      b(1, { camera: 'still', transition: 'cut' }),
      b(1, { camera: 'still', transition: 'cut' }),
      b(4, { camera: 'tilt', transition: 'zoomblur' }),
      b(4, { pick: 'landscape', camera: 'panRight', transition: 'whip' }),
    ],
    outro: [
      b(6, {
        pick: 'best',
        camera: 'pull',
        transition: 'lightleak',
        layers: [text('{title}', { upper: true, size: 0.08, y: 0.48, keys: K.rise })],
      }),
    ],
    fit: (p) =>
      is(p, 'trip') ||
      p.days >= 2 ||
      theme(p, 'beach', 'mountains', 'city', 'water', 'road', 'flight')
        ? {
            score: 62 + (is(p, 'trip') ? 14 : 0) + (p.landscapes > 0.4 ? 6 : 0),
            why: 'A big title reveal, then the trip on the beat',
          }
        : null,
  },
  {
    id: 'recap',
    name: 'Recap',
    hint: 'Fast highlights with dates in the corner',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: 'recap',
    minItems: 6,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'punch',
        transition: 'flash',
        layers: [
          shade('rgba(0,0,0,0.3)'),
          text('{title}', { upper: true, size: 0.14, keys: K.stamp }),
        ],
      }),
    ],
    body: [
      b(2, {
        camera: 'push',
        transition: 'cut',
        pulse: true,
        layers: [caption('{date}', { x: 0.08, y: 0.12, align: 'left', size: 0.04, keys: K.hold })],
      }),
      b(2, { camera: 'panLeft', transition: 'zoomblur' }),
      b(2, { layout: 'split2', transition: 'cut' }),
      b(2, { camera: 'push', transition: 'whip', pulse: true }),
    ],
    outro: [
      b(4, {
        pick: 'newest',
        camera: 'pull',
        transition: 'fade',
        layers: [text('that was {title}', { size: 0.07, keys: K.rise })],
      }),
    ],
    fit: (p) =>
      total(p) >= 6
        ? {
            score: 50 + (fast(p) ? 10 : 0) + Math.min(10, p.days),
            why: `${plural(total(p), 'moment')} cut fast, with dates`,
          }
        : null,
  },
  {
    id: 'pov',
    name: 'POV',
    hint: '"POV:" text over your best moment, then the vibe',
    mood: 'clean',
    font: 'sans',
    defaultTitle: 'you had to be there',
    minItems: 4,
    intro: [
      b(8, {
        pick: 'best',
        camera: 'drift',
        transition: 'fade',
        layers: [
          text('POV: {title}', {
            size: 0.058,
            y: 0.3,
            box: 'rgba(255,255,255,0.92)',
            color: '#111',
            shadow: false,
            keys: K.rise,
            font: 'sans',
          }),
        ],
      }),
    ],
    body: [
      b(4, { camera: 'drift', transition: 'cut' }),
      b(4, { camera: 'push', transition: 'cut' }),
    ],
    outro: [b(4, { camera: 'still', transition: 'fade' })],
    fit: (p) =>
      p.people > 0.3 || is(p, 'friends', 'party')
        ? {
            score: 48 + (is(p, 'friends', 'party') ? 12 : 0) + (slow(p) ? 4 : 0),
            why: 'One line of POV text, then the moment',
          }
        : null,
  },
  {
    id: 'countdown',
    name: 'Countdown',
    hint: 'Numbered top moments, counting down to the best',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: 'top moments',
    minItems: 5,
    intro: [
      b(4, {
        pick: 'oldest',
        layout: 'card',
        card: { title: '{title}', subtitle: '{subtitle}' },
        transition: 'fade',
      }),
    ],
    body: [
      b(4, {
        camera: 'push',
        transition: 'zoomblur',
        shake: true,
        layers: [deco('{n}', { size: 0.3, x: 0.2, y: 0.2, keys: K.stamp, color: '#ffe14d' })],
      }),
    ],
    outro: [
      b(6, {
        pick: 'best',
        camera: 'punch',
        transition: 'flash',
        shake: true,
        layers: [deco('#1', { size: 0.3, x: 0.2, y: 0.2, keys: K.stamp, color: '#ffe14d' })],
      }),
    ],
    fit: (p) =>
      total(p) >= 5
        ? {
            score: 44 + (fast(p) ? 8 : 0) + (p.music?.hits ? 8 : 0),
            why: 'Counts down your moments to the best one',
          }
        : null,
  },
  {
    id: 'day-by-day',
    name: 'Day by day',
    hint: '"Day 1, Day 2…" chapters through the trip',
    mood: 'clean',
    font: 'sans',
    defaultTitle: 'the trip',
    minItems: 6,
    intro: [
      b(4, {
        pick: 'oldest',
        camera: 'push',
        transition: 'fade',
        layers: [shade(), text('{title}', { upper: true, size: 0.1, keys: K.blurIn })],
      }),
    ],
    body: [
      b(4, {
        camera: 'push',
        transition: 'dip',
        layers: [
          deco('Day {day}', {
            size: 0.075,
            x: 0.08,
            y: 0.14,
            align: 'left',
            keys: K.slideLeft,
            box: 'rgba(0,0,0,0.55)',
            shadow: false,
          }),
        ],
      }),
      b(2, { camera: 'panRight', transition: 'cut' }),
      b(2, { camera: 'drift', transition: 'cut' }),
    ],
    outro: [b(4, { pick: 'newest', camera: 'pull', transition: 'fade' })],
    fit: (p) =>
      p.days >= 2
        ? { score: 50 + Math.min(24, p.days * 4), why: `${p.days} days, one chapter each` }
        : null,
  },
  {
    id: 'glow-up',
    twin: 'thenandnow',
    name: 'Then and now',
    hint: 'Oldest to newest with a wipe and THEN / NOW labels',
    mood: 'clean',
    font: 'sans',
    defaultTitle: 'then & now',
    minItems: 4,
    intro: [
      b(6, {
        pick: 'oldest',
        camera: 'push',
        transition: 'fade',
        label: 'THEN',
        layers: [text('{title}', { size: 0.09, y: 0.42, keys: K.rise })],
      }),
    ],
    body: [b(4, { camera: 'drift', transition: 'wipe' })],
    outro: [b(6, { pick: 'newest', camera: 'pull', transition: 'wipe', label: 'NOW' })],
    fit: (p) =>
      p.years >= 1
        ? {
            score: 60 + Math.min(20, p.years * 5),
            why: `${Math.floor(p.years)}+ years apart, then to now`,
          }
        : null,
  },
  {
    id: 'photo-dump',
    twin: 'photodump',
    name: 'Photo dump',
    hint: 'Quick cuts, polaroid drops and a messy-cute title',
    mood: 'vintage',
    font: 'script',
    defaultTitle: 'photo dump',
    minItems: 8,
    intro: [
      b(4, {
        pick: 'best',
        layout: 'stack',
        transition: 'cut',
        layers: [text('{title}', { size: 0.11, y: 0.15, keys: K.pop })],
      }),
    ],
    body: [
      b(1, { camera: 'still', transition: 'cut' }),
      b(1, { camera: 'still', transition: 'cut' }),
      b(1, { camera: 'still', transition: 'flash' }),
      b(2, { layout: 'stack', transition: 'cut' }),
      b(1, { camera: 'still', transition: 'cut' }),
      b(2, { layout: 'grid4', transition: 'cut' }),
    ],
    outro: [
      b(4, {
        camera: 'still',
        transition: 'cut',
        layers: [deco('fin.', { size: 0.09, y: 0.85, font: 'script', keys: K.rise })],
      }),
    ],
    fit: (p) =>
      p.photos >= 8
        ? {
            score: 46 + Math.min(20, p.photos) + (p.groups > 0.3 ? 6 : 0),
            why: `${plural(p.photos, 'photo')}, dumped fast`,
          }
        : null,
  },
  {
    id: 'cinematic-bars',
    name: 'Cinematic',
    hint: 'Film bars, slow pushes, soft grain and a serif title',
    mood: 'vintage',
    font: 'serif',
    defaultTitle: 'a little film',
    minItems: 3,
    intro: [
      b(8, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [
          letterbox(),
          grain,
          text('{title}', { size: 0.07, font: 'serif', spacing: 0.2, upper: true, keys: K.blurIn }),
        ],
      }),
    ],
    body: [
      b(8, { camera: 'push', transition: 'fade', layers: [letterbox(), grain] }),
      b(8, { camera: 'panRight', transition: 'lightleak', layers: [letterbox(), grain] }),
    ],
    outro: [
      b(8, {
        camera: 'pull',
        transition: 'dip',
        layers: [
          letterbox(),
          grain,
          text('{subtitle}', { size: 0.04, font: 'serif', italic: true, keys: K.fadeLate }),
        ],
      }),
    ],
    fit: (p) => ({
      score:
        40 +
        (slow(p) ? 20 : 0) +
        (p.landscapes > 0.4 ? 8 : 0) +
        (is(p, 'wedding', 'anniversary') ? 8 : 0),
      why: 'Film bars and slow pushes, like a movie',
    }),
  },
  {
    id: 'polaroid-drop',
    name: 'Polaroid drop',
    hint: 'Polaroids fall onto each shot on the beat',
    mood: 'pastel',
    font: 'script',
    defaultTitle: 'memories',
    minItems: 6,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'still',
        fit: 'frame',
        transition: 'fade',
        layers: [text('{title}', { size: 0.1, y: 0.88, font: 'script', keys: K.rise })],
      }),
    ],
    body: [
      b(4, {
        camera: 'drift',
        transition: 'cut',
        layers: [
          {
            kind: 'photo',
            slot: 0,
            x: 0.62,
            y: 0.68,
            w: 0.42,
            h: 0.3,
            frame: 'polaroid',
            rot: 7,
            keys: K.drop,
          },
        ],
      }),
      b(4, {
        camera: 'drift',
        transition: 'cut',
        layers: [
          {
            kind: 'photo',
            slot: 0,
            x: 0.36,
            y: 0.32,
            w: 0.42,
            h: 0.3,
            frame: 'polaroid',
            rot: -6,
            keys: K.drop,
          },
        ],
      }),
    ],
    outro: [b(4, { layout: 'stack', transition: 'cut' })],
    fit: (p) =>
      p.photos >= 6
        ? {
            score: 44 + (is(p, 'friends', 'family', 'birthday') ? 10 : 0) + (slow(p) ? 0 : 4),
            why: 'Polaroids drop in on the beat',
          }
        : null,
  },
  {
    id: 'film-strip',
    name: 'Film strip',
    hint: 'Your photos in three sliding film frames',
    mood: 'vintage',
    font: 'sans',
    defaultTitle: 'roll one',
    minItems: 6,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [
          grain,
          deco('ROLL 01', {
            size: 0.035,
            x: 0.08,
            y: 0.08,
            align: 'left',
            font: 'sans',
            keys: K.hold,
            spacing: 0.3,
          }),
          text('{title}', { size: 0.09, keys: K.rise }),
        ],
      }),
    ],
    body: [
      b(4, { layout: 'split3', transition: 'cut', layers: [grain] }),
      b(2, { camera: 'push', transition: 'flash', layers: [grain] }),
    ],
    outro: [b(4, { camera: 'pull', transition: 'dip', layers: [grain] })],
    fit: (p) =>
      p.photos >= 6 && p.landscapes < 0.6
        ? {
            score: 42 + (is(p, 'friends', 'trip') ? 8 : 0),
            why: 'Film frames that slide in, with grain',
          }
        : null,
  },
  {
    id: 'magazine-cover',
    name: 'Magazine cover',
    hint: 'A cover with a masthead, then the issue inside',
    mood: 'clean',
    font: 'serif',
    defaultTitle: 'the issue',
    minItems: 4,
    intro: [
      b(8, {
        pick: 'people',
        camera: 'push',
        transition: 'fade',
        layers: [
          text('{title}', {
            upper: true,
            size: 0.17,
            y: 0.13,
            font: 'serif',
            spacing: 0.04,
            keys: K.blurIn,
          }),
          text('{month} {year}', {
            role: 'deco',
            size: 0.03,
            y: 0.2,
            spacing: 0.4,
            upper: true,
            font: 'sans',
            keys: K.fadeLate,
          }),
          caption('{subtitle}', {
            x: 0.08,
            y: 0.82,
            align: 'left',
            size: 0.05,
            font: 'serif',
            italic: true,
          }),
        ],
      }),
    ],
    body: [
      b(4, { camera: 'drift', transition: 'slide' }),
      b(4, { layout: 'split2', transition: 'cut' }),
    ],
    outro: [b(4, { camera: 'pull', transition: 'fade' })],
    fit: (p) =>
      p.people > 0.4
        ? {
            score: 46 + (p.people > 0.7 ? 10 : 0) + (is(p, 'birthday', 'graduation') ? 8 : 0),
            why: 'A magazine cover of you, then the inside pages',
          }
        : null,
  },
  {
    id: 'birthday-bash',
    name: 'Birthday bash',
    hint: 'Confetti colours, big words and punches on the beat',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: 'happy birthday',
    minItems: 4,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'punch',
        transition: 'flash',
        shake: true,
        layers: [
          shade('rgba(255,40,140,0.25)'),
          text('{title}', { upper: true, size: 0.12, keys: K.stamp, color: '#fff36b' }),
        ],
      }),
    ],
    body: [
      b(2, { camera: 'push', transition: 'zoomblur', pulse: true }),
      b(2, { camera: 'tilt', transition: 'cut', pulse: true }),
      b(2, { layout: 'grid4', transition: 'flash' }),
    ],
    outro: [
      b(4, {
        pick: 'best',
        camera: 'pull',
        transition: 'flash',
        layers: [text('{title}', { size: 0.09, keys: K.pop, color: '#fff36b' })],
      }),
    ],
    fit: (p) =>
      is(p, 'birthday', 'party')
        ? { score: 70 + (fast(p) ? 8 : 0), why: 'Big words and punches for the party' }
        : null,
  },
  {
    id: 'wedding-film',
    name: 'Wedding film',
    hint: 'Slow, soft and gold: a serif title and long dissolves',
    mood: 'pastel',
    font: 'serif',
    defaultTitle: 'forever',
    minItems: 4,
    intro: [
      b(8, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [
          vignette,
          text('{title}', {
            font: 'serif',
            italic: true,
            size: 0.1,
            color: '#f7e7c4',
            keys: K.blurIn,
          }),
          text('{subtitle}', {
            size: 0.034,
            y: 0.52,
            spacing: 0.3,
            upper: true,
            font: 'sans',
            keys: K.fadeLate,
            color: '#f7e7c4',
          }),
        ],
      }),
    ],
    body: [
      b(8, {
        camera: 'push',
        transition: 'lightleak',
        layers: [vignette],
        ramp: { from: 0.6, to: 0.45 },
      }),
      b(8, { camera: 'panLeft', transition: 'fade', layers: [vignette] }),
    ],
    outro: [
      b(8, {
        pick: 'best',
        camera: 'pull',
        transition: 'dip',
        layers: [
          vignette,
          text('{title}', {
            font: 'serif',
            italic: true,
            size: 0.08,
            color: '#f7e7c4',
            keys: K.rise,
          }),
        ],
      }),
    ],
    fit: (p) =>
      is(p, 'wedding', 'anniversary') || theme(p, 'wedding', 'couple')
        ? { score: 74, why: 'Slow, soft and gold, for the big day' }
        : null,
  },
  {
    id: 'throwback',
    name: 'Throwback',
    hint: 'Old-photo look, date stamps and a gentle pace',
    mood: 'vintage',
    font: 'sans',
    defaultTitle: 'throwback',
    minItems: 4,
    intro: [
      b(6, {
        pick: 'oldest',
        camera: 'push',
        transition: 'fade',
        layers: [grain, text('{title}', { size: 0.1, font: 'script', keys: K.blurIn })],
      }),
    ],
    body: [
      b(6, {
        camera: 'drift',
        transition: 'fade',
        layers: [
          grain,
          deco('{date} {year}', {
            size: 0.036,
            x: 0.92,
            y: 0.9,
            align: 'right',
            color: '#ffb03a',
            font: 'sans',
            keys: K.hold,
            shadow: false,
          }),
        ],
      }),
    ],
    outro: [b(6, { pick: 'newest', camera: 'pull', transition: 'fade', layers: [grain] })],
    fit: (p) =>
      p.years >= 0.8
        ? {
            score: 50 + Math.min(18, p.years * 4) + (slow(p) ? 6 : 0),
            why: 'An old-photo look with date stamps',
          }
        : null,
  },
  {
    id: 'minimal-frame',
    name: 'Minimal frame',
    hint: 'Each photo whole on white, one at a time',
    mood: 'clean',
    font: 'sans',
    defaultTitle: '',
    minItems: 3,
    intro: [
      b(6, {
        pick: 'best',
        fit: 'frame',
        camera: 'still',
        transition: 'fade',
        layers: [
          caption('{title}', {
            y: 0.92,
            color: '#ffffff',
            size: 0.034,
            spacing: 0.3,
            upper: true,
            keys: K.fadeLate,
            shadow: false,
            role: 'title',
          }),
        ],
      }),
    ],
    body: [b(6, { fit: 'frame', camera: 'still', transition: 'fade' })],
    outro: [b(6, { fit: 'frame', camera: 'still', transition: 'fade' })],
    fit: (p) =>
      total(p) <= 10 || p.landscapes > 0.5
        ? {
            score: 40 + (p.landscapes > 0.5 ? 14 : 0) + (slow(p) ? 6 : 0),
            why: 'Each photo whole, with room to breathe',
          }
        : null,
  },
  {
    id: 'split-screen',
    name: 'Split screen',
    hint: 'Two and three photos side by side, swapping on the beat',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: '',
    minItems: 6,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [text('{title}', { upper: true, size: 0.1, keys: K.pop })],
      }),
    ],
    body: [
      b(2, { layout: 'split2', transition: 'cut' }),
      b(2, { layout: 'split3', transition: 'cut' }),
      b(2, { camera: 'punch', transition: 'zoomblur' }),
    ],
    outro: [b(4, { layout: 'grid4', transition: 'flash' })],
    fit: (p) =>
      p.photos >= 6
        ? {
            score: 40 + (fast(p) ? 12 : 0) + (p.landscapes > 0.5 ? 6 : 0),
            why: 'Photos side by side, swapping on the beat',
          }
        : null,
  },
  {
    id: 'neon-night',
    name: 'Neon night',
    hint: 'Dark, punchy and neon text for nights out',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: 'night out',
    minItems: 4,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'punch',
        transition: 'glitch',
        layers: [
          shade('rgba(40,0,80,0.35)'),
          text('{title}', { upper: true, size: 0.12, color: '#ff4fd8', keys: K.stamp }),
        ],
      }),
    ],
    body: [
      b(2, { camera: 'push', transition: 'glitch', pulse: true }),
      b(2, { camera: 'tilt', transition: 'cut', shake: true }),
      b(2, { camera: 'push', transition: 'shutter' }),
    ],
    outro: [
      b(4, {
        camera: 'pull',
        transition: 'glitch',
        layers: [text('{title}', { size: 0.08, color: '#58f3ff', keys: K.pop })],
      }),
    ],
    fit: (p) =>
      theme(p, 'night', 'music', 'drinks') || (is(p, 'party') && fast(p))
        ? { score: 62 + (theme(p, 'night') ? 10 : 0), why: 'Dark and punchy, for the night' }
        : null,
  },
  {
    id: 'hype-drop',
    name: 'Hype drop',
    hint: 'Slow build, then everything hits on the drop',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: "let's go",
    minItems: 6,
    intro: [
      b(4, {
        pick: 'oldest',
        camera: 'push',
        transition: 'fade',
        layers: [text('{title}', { upper: true, size: 0.1, keys: K.blurIn })],
      }),
      b(4, { camera: 'push', transition: 'dip' }),
    ],
    body: [
      b(1, { camera: 'punch', transition: 'flash', shake: true }),
      b(1, { camera: 'punch', transition: 'cut' }),
      b(2, { camera: 'tilt', transition: 'zoomblur', pulse: true }),
      b(1, { layout: 'split3', transition: 'cut' }),
      b(1, { camera: 'punch', transition: 'glitch' }),
    ],
    outro: [b(4, { pick: 'best', camera: 'pull', transition: 'flash' })],
    fit: (p) =>
      fast(p) && (p.music?.hits ?? 0) > 0 && total(p) >= 6
        ? {
            score: 66 + Math.min(10, (p.music?.hits ?? 0) * 4),
            why: 'A slow build, then it all hits on the drop',
          }
        : null,
  },
  {
    id: 'slow-love',
    name: 'Soft and slow',
    hint: 'Long dissolves and a handwritten line, for a slow song',
    mood: 'pastel',
    font: 'script',
    defaultTitle: 'my favourite people',
    minItems: 3,
    intro: [
      b(8, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [text('{title}', { font: 'script', size: 0.09, keys: K.blurIn })],
      }),
    ],
    body: [
      b(8, { camera: 'drift', transition: 'fade' }),
      b(8, { camera: 'push', transition: 'lightleak' }),
    ],
    outro: [b(8, { camera: 'pull', transition: 'dip' })],
    fit: (p) =>
      slow(p) || is(p, 'family', 'baby', 'anniversary')
        ? {
            score: 50 + (slow(p) ? 14 : 0) + (is(p, 'family', 'baby') ? 8 : 0),
            why: 'Long dissolves for a slow song',
          }
        : null,
  },
  {
    id: 'foodie',
    name: 'Foodie diary',
    hint: 'Plate after plate with menu-style labels',
    mood: 'vibrant',
    font: 'serif',
    defaultTitle: 'what we ate',
    minItems: 4,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'push',
        transition: 'fade',
        layers: [
          text('{title}', {
            font: 'serif',
            italic: true,
            size: 0.1,
            box: 'rgba(255,248,235,0.92)',
            color: '#3a2412',
            shadow: false,
            keys: K.rise,
          }),
        ],
      }),
    ],
    body: [
      b(2, { camera: 'push', transition: 'cut', pulse: true }),
      b(2, { camera: 'panRight', transition: 'slide' }),
      b(2, { layout: 'split2', transition: 'cut' }),
    ],
    outro: [
      b(4, {
        camera: 'pull',
        transition: 'fade',
        layers: [deco('10/10', { size: 0.1, font: 'serif', keys: K.stamp })],
      }),
    ],
    fit: (p) =>
      theme(p, 'food', 'coffee', 'drinks')
        ? { score: 72, why: 'Plate after plate, menu style' }
        : null,
  },
  {
    id: 'pet-cam',
    name: 'Pet cam',
    hint: 'Bouncy cuts and paw-sized captions for your pet',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: 'a day in the life',
    minItems: 4,
    intro: [
      b(4, {
        pick: 'best',
        camera: 'punch',
        transition: 'fade',
        layers: [
          text('{title}', {
            size: 0.08,
            box: '#ffd23f',
            color: '#222',
            shadow: false,
            keys: K.pop,
          }),
        ],
      }),
    ],
    body: [
      b(2, { camera: 'push', transition: 'cut', pulse: true }),
      b(2, { camera: 'tilt', transition: 'zoom' }),
    ],
    outro: [
      b(4, {
        camera: 'pull',
        transition: 'fade',
        layers: [deco('good boy/girl', { size: 0.06, y: 0.82, keys: K.rise })],
      }),
    ],
    fit: (p) => (theme(p, 'dog', 'cat') ? { score: 76, why: 'Bouncy cuts for your pet' } : null),
  },
  {
    id: 'festival-lights',
    name: 'Festival lights',
    hint: 'Warm glow, light leaks and gold text for festivals',
    mood: 'vibrant',
    font: 'serif',
    defaultTitle: 'festival of lights',
    minItems: 4,
    intro: [
      b(6, {
        pick: 'best',
        camera: 'push',
        transition: 'lightleak',
        layers: [
          vignette,
          text('{title}', { font: 'serif', size: 0.09, color: '#ffcf5a', keys: K.blurIn }),
        ],
      }),
    ],
    body: [
      b(4, { camera: 'push', transition: 'lightleak', layers: [vignette] }),
      b(2, { camera: 'tilt', transition: 'flash', pulse: true }),
      b(2, { layout: 'split2', transition: 'cut' }),
    ],
    outro: [
      b(6, {
        pick: 'best',
        camera: 'pull',
        transition: 'lightleak',
        layers: [
          vignette,
          text('{title}', { font: 'serif', size: 0.07, color: '#ffcf5a', keys: K.rise }),
        ],
      }),
    ],
    fit: (p) =>
      is(p, 'festival') || theme(p, 'celebration', 'night')
        ? {
            score: 64 + (is(p, 'festival') ? 12 : 0),
            why: 'Warm glow and gold text for the festival',
          }
        : null,
  },
  {
    id: 'weekend-diary',
    name: 'Weekend diary',
    hint: 'Clean labels, time of day and a calm pace',
    mood: 'clean',
    font: 'sans',
    defaultTitle: 'the weekend',
    minItems: 5,
    intro: [
      b(4, {
        pick: 'oldest',
        camera: 'push',
        transition: 'fade',
        layers: [
          text('{title}', {
            size: 0.075,
            x: 0.08,
            y: 0.16,
            align: 'left',
            font: 'sans',
            keys: K.slideLeft,
          }),
        ],
      }),
    ],
    body: [
      b(4, {
        camera: 'drift',
        transition: 'cut',
        layers: [
          {
            kind: 'shape',
            shape: 'bar',
            color: 'rgba(255,255,255,0.9)',
            x: 0.08,
            y: 0.86,
            w: 0.3,
            h: 0.004,
            keys: K.growBar,
          },
          caption('{date}', { x: 0.08, y: 0.83, align: 'left', size: 0.035, keys: K.rise }),
        ],
      }),
      b(4, { camera: 'push', transition: 'slide' }),
    ],
    outro: [b(4, { pick: 'newest', camera: 'pull', transition: 'fade' })],
    fit: (p) =>
      p.days >= 1 && p.days <= 3 && total(p) >= 5
        ? { score: 46 + (slow(p) ? 4 : 0), why: 'A calm diary of the weekend' }
        : null,
  },
  {
    id: 'velocity-flash',
    twin: 'velocity',
    name: 'Velocity',
    hint: 'Clips rush in and land slow on the beat, with flashes',
    mood: 'vibrant',
    font: 'bold',
    defaultTitle: '',
    minItems: 3,
    intro: [
      b(4, { pick: 'video', camera: 'punch', transition: 'flash', ramp: { from: 2.2, to: 0.4 } }),
    ],
    body: [
      b(4, {
        pick: 'video',
        camera: 'punch',
        transition: 'whip',
        ramp: { from: 2.2, to: 0.4 },
        shake: true,
      }),
      b(2, { camera: 'push', transition: 'flash' }),
    ],
    outro: [
      b(4, { pick: 'video', camera: 'pull', transition: 'flash', ramp: { from: 1.6, to: 0.5 } }),
    ],
    fit: (p) =>
      p.videos >= 3 && fast(p)
        ? { score: 64 + p.videos * 2, why: `${plural(p.videos, 'clip')}: rush in, land slow` }
        : null,
  },
];

export function designById(id: string | undefined): Design | undefined {
  return id ? DESIGNS.find((d) => d.id === id) : undefined;
}
