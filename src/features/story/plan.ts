/**
 * The cut plan: when each shot starts and ends, what it shows and how it
 * moves, derived from the music's beats and energy. Pure, so it can be tested
 * and re-made cheaply after edits.
 */
import type { Vibe } from '../context/context.ts';
import type { FontId, LookMood } from '../../lib/render/recipe.ts';
import type { ShotLayer } from './design/types.ts';
import { buildDesignPlan } from './design/compile.ts';
import { designById } from './design/library.ts';
import type { SectionKind } from '../music/structure.ts';
import { applyTemplate } from './templates.ts';
import type { TimelineOp } from './timeline.ts';

export type StoryVariant = 'beat' | 'cinematic' | 'montage';
export type Transition =
  | 'cut'
  | 'fade'
  | 'flash'
  | 'zoom'
  | 'slide'
  /** A fast pan with motion blur into the next shot. */
  | 'whip'
  /** A zoom punch with radial blur. */
  | 'zoomblur'
  /** RGB-split slices that settle. */
  | 'glitch'
  /** Black bars open on the new shot. */
  | 'shutter'
  /** A warm light leak sweeps across while the shots cross-fade. */
  | 'lightleak'
  /** Dip to black and back. */
  | 'dip'
  /** A hard edge sweeps across, revealing the next shot (then and now). */
  | 'wipe'
  /** A book page turning (album flipbook). */
  | 'pageturn'
  /** Vertical whips, up or down, with motion streaks. */
  | 'whipUp'
  | 'whipDown'
  /** The old shot stretches and smears upward into the new one. */
  | 'stretch'
  /** White flash with a ripple wobble; the new shot lands bright and settles. */
  | 'ripple'
  /** A blink: two black frames, then the cut. */
  | 'blink'
  /** A fast snap zoom with a radial blur. */
  | 'snap'
  /** A warm film burn across the cross-fade. */
  | 'burn'
  /** RGB split that settles, softer than glitch. */
  | 'rgbsplit'
  /** The new shot opens inside a shape (circle, heart, arch or the title's letters) that grows. */
  | 'shape';
/** single, split screens, a grid, three vertical strips, or a "photo dump" stack of polaroids. */
export type ShotLayout = 'single' | 'split2' | 'split3' | 'grid4' | 'stack' | 'card';

/** Named reel formats. 'auto' is the three styles from the vibe. */
export type TemplateId =
  | 'auto'
  | 'photodump'
  | 'wrapped'
  | 'slowmo'
  | 'hype'
  | 'minimal'
  | 'thenandnow'
  | 'velocity'
  | 'vlog';

/** How the opening title animates. */
export type TitleStyle = 'pop' | 'typewriter' | 'slide' | 'boxed' | 'clean' | 'neon' | 'wave';

/** Where the video will be posted: decides the safe zone for text. */
export type Platform = 'instagram' | 'tiktok' | 'shorts' | 'whatsapp';

/** How speech captions look. */
export type CaptionStyle = 'pop' | 'karaoke' | 'boxed' | 'clean' | 'bold';

/** Seconds each transition takes. Shots shorter than about 1.4x this get a cut instead. */
export const TRANSITION_TIME: Record<Transition, number> = {
  cut: 0,
  fade: 0.4,
  flash: 0.18,
  zoom: 0.3,
  slide: 0.35,
  whip: 0.3,
  zoomblur: 0.32,
  glitch: 0.24,
  shutter: 0.3,
  lightleak: 0.8,
  dip: 0.5,
  wipe: 0.45,
  pageturn: 0.7,
  whipUp: 0.3,
  whipDown: 0.3,
  stretch: 0.36,
  ripple: 0.5,
  blink: 0.12,
  snap: 0.22,
  burn: 0.6,
  rgbsplit: 0.26,
  shape: 0.55,
};

export interface StoryMoment {
  start: number;
  end: number;
  score: number;
}

export interface StoryMedia {
  id: string;
  kind: 'image' | 'video';
  takenAt: number;
  /** 0..100 */
  score: number;
  /** Video length in seconds. */
  duration?: number;
  /** Best moments of a video. */
  moments?: StoryMoment[];
  /** Width / height. */
  aspect?: number;
  /** Something clearly stands out (a subject to lift out), when checked. */
  subject?: boolean;
}

/** Music for the chosen clip, with times relative to the clip start. */
export interface MusicClip {
  beats: number[];
  downbeats: number[];
  /** Energy 0..1 every `energyStep` seconds from the clip start. */
  energy: number[];
  energyStep: number;
  pace: 'fast' | 'medium' | 'slow';
  hasClearBeat: boolean;
  /** Song sections inside the clip, relative to its start. */
  sections?: Array<{ start: number; end: number; kind: SectionKind }>;
  /** Choruses and drops starting inside the clip. */
  hits?: number[];
}

export interface StoryOptions {
  variant: StoryVariant;
  vibe: Vibe;
  /** Wanted length in seconds. */
  length: number;
  /** Shorten the video when there are few photos. */
  fit: boolean;
  text: 'none' | 'title' | 'captions';
  title: string;
  subtitle: string;
  /** Edits: >1 cuts faster, <1 slower. */
  speed: number;
  mood: LookMood;
  font: FontId;
  /** Edits: show this item first. */
  firstId?: string;
  /** Edits: leave these items out. */
  exclude: string[];
  /** The reel format; 'auto' when not given. */
  template?: TemplateId;
  /** Opening title animation; the template's own when not given. */
  titleStyle?: TitleStyle;
  /** Edits: where each video starts, seconds, by item id. */
  trims?: Record<string, number>;
  /** Hand edits from the timeline, replayed on the plan in order (see timeline.ts). */
  timeline?: TimelineOp[];
  /** Show what people say in the videos as captions. */
  speech?: boolean;
  /** Change what's behind people in these videos (by item id). */
  videoBg?: Record<string, { bg: 'blur' | 'color'; color?: string }>;
  /** Sound effects volume, 0 (off) to 1. */
  sfx?: number;
  /** Live and Motion Photos play as clips (default true). */
  live?: boolean;
  /** Where it will be posted (Instagram when not given). */
  platform?: Platform;
  captionStyle?: CaptionStyle;
  /** A hand-made design from design/library.ts, used instead of the template rules. */
  design?: string;
  /** Shuffle: another pick and order of photos, and other camera moves, for the same option. */
  seed?: number;
  /** Open on the strongest photo or clip (on unless turned off). */
  hook?: boolean;
  /** End on the first shot again, so the reel loops without a seam. */
  loop?: boolean;
  /** A closing card with these words. */
  endCard?: string;
}

export type MaskShape = 'circle' | 'heart' | 'arch' | 'letters';

/** Subject effects. Times are shares of the shot's length. */
export type ShotCutout =
  /** The subject stays put while these photos flick past behind it, then the whole photo lands. */
  | { kind: 'reveal'; backs: ShotItem[]; until: number }
  /** The subject pops out with a white outline over a dimmed copy, then the photo returns. */
  | { kind: 'pop'; until: number }
  /** The subject moves more than the background: depth. */
  | { kind: 'parallax' }
  /** From `at`, the picture freezes, the background dims and the subject glows. */
  | { kind: 'lift'; at: number };

/** Effects across a whole shot. Times are shares of the shot's length. */
export type ShotFx =
  /** Starts in black and white and turns to colour by `until`. */
  | { kind: 'bw'; until: number }
  /** Starts over-exposed and settles to normal by `until`. */
  | { kind: 'settle'; until: number }
  /** A small shake on every beat inside the shot. */
  | { kind: 'beatShake' }
  /** An RGB split pulse on every beat inside the shot. */
  | { kind: 'beatRgb' }
  /** The whole shot in black and white. */
  | { kind: 'mono' };

export interface ShotItem {
  id: string;
  kind: 'image' | 'video';
  /** Where to start in a video, seconds. */
  srcIn: number;
}

export interface Motion {
  /** rot: degrees (designs tilt the frame). */
  from: { scale: number; x: number; y: number; rot?: number };
  to: { scale: number; x: number; y: number; rot?: number };
}

export interface Shot {
  start: number;
  end: number;
  layout: ShotLayout;
  items: ShotItem[];
  motion: Motion;
  /** How this shot comes in. */
  transition: Transition;
  /** Starts on a downbeat. */
  accent: boolean;
  /** Date caption, when captions are on and a new day starts. */
  caption?: string;
  /** 'frame': the whole photo on a blurred copy of itself (for landscape photos). */
  fit?: 'cover' | 'frame';
  /** Beats inside the shot, seconds from its start: a small zoom pulse on each. */
  pulses?: number[];
  /** A short camera shake as the shot lands (drops, big accents). */
  shake?: boolean;
  /** The part of the song this shot is in. */
  section?: SectionKind;
  /** layout 'card': a title card drawn over a blurred copy of items[0], if any. */
  card?: { title: string; subtitle?: string };
  /** One big word shown on this shot (glitch and hype). */
  word?: string;
  /** A small label in the corner, e.g. "THEN" / "NOW". */
  label?: string;
  /** Video speed across the shot, from start to end (1 = normal, 0.35 = slow motion). */
  ramp?: { from: number; to: number };
  /** Timeline edits: seconds the transition takes, instead of the default. */
  transitionTime?: number;
  /** Words spoken in this shot's video, seconds from the shot's start (speech captions). */
  speech?: Array<{ text: string; start: number; end: number }>;
  /** Picture effects across the shot (see fx/post.ts). */
  fx?: ShotFx[];
  /** Effects with the photo's subject lifted out (see fx/cutout.ts). */
  cutout?: ShotCutout;
  /** Frame the subject in the same place as the shots around it (a match cut). */
  match?: boolean;
  /** For the 'shape' transition. */
  maskShape?: MaskShape;
  /** Video shots: the picture freezes here (0..1 through the shot). */
  freezeAt?: number;
  /** Design layers drawn over the shot: text, shapes and extra photos (see design/). */
  layers?: ShotLayer[];
}

export interface StoryPlan {
  duration: number;
  /** The last moment matches the first, so it loops: no fade to black at the end. */
  loop?: boolean;
  shots: Shot[];
  title?: {
    text: string;
    subtitle: string;
    start: number;
    end: number;
    font: FontId;
    /** Beats while the title shows: its words pop in on them. */
    beats?: number[];
    style?: TitleStyle;
  };
  mood: LookMood;
  /** Sound effects volume (0..1), when on. */
  sfx?: number;
  platform?: Platform;
  /** Backgrounds changed behind people in videos, applied when the video is made. */
  videoBg?: Record<string, { bg: 'blur' | 'color'; color?: string }>;
  /** Speech captions' look, when any shot has speech. */
  captionStyle?: CaptionStyle;
  /** The music under the plan, for the timeline: beats, loudness and sections. */
  music?: {
    beats: number[];
    downbeats: number[];
    energy: number[];
    energyStep: number;
    sections: Array<{ start: number; end: number; kind: SectionKind }>;
  };
}

export const VARIANT_INFO: Record<StoryVariant, { name: string; description: string }> = {
  beat: {
    name: 'On the beat',
    description: 'Energetic: whip pans, zoom punches and glitches on the beat.',
  },
  cinematic: {
    name: 'Cinematic',
    description: 'Slow pushes, light leaks and soft dissolves; faster in the chorus.',
  },
  montage: {
    name: 'Montage',
    description: 'Follows the song: calm parts slow, the chorus fast, photo dumps and splits.',
  },
};

const BEATS_PER_CUT: Record<Exclude<StoryVariant, 'montage'>, Record<MusicClip['pace'], number>> = {
  beat: { fast: 1, medium: 2, slow: 2 },
  cinematic: { fast: 4, medium: 4, slow: 8 },
};
const VIBE_FACTOR: Record<Vibe, number> = { energetic: 0.5, cinematic: 1, emotional: 2 };
/** Seconds per shot without a usable beat. */
const STEADY: Record<StoryVariant, number> = { beat: 2, cinematic: 3.5, montage: 2.5 };
const MIN_SHOT = 0.35;
const MAX_SHOT = 6;

/** How each reel format changes the edit. The format-specific structure lives in templates.ts. */
export interface TemplateRule {
  /** Multiplies beats per cut (>1 slower). */
  pace?: number;
  /** At least this many beats per cut. */
  minBeats?: number;
  /** Longest shot, seconds. */
  maxShot?: number;
  palette?: Record<Level, Transition[]>;
  /** Beat pulses and shake. */
  effects?: boolean;
  /** Every n-th long-enough shot is a stack of polaroids. */
  stackEvery?: number;
  /** Show photos whole on a blurred copy of themselves. */
  frameAll?: boolean;
  /** Speed ramps on videos: slow motion, or a velocity edit (fast into slow on the beat). */
  ramps?: boolean | 'velocity';
  /** Favour videos over photos. */
  videos?: boolean;
  titleStyle: TitleStyle;
}

const HYPE: Record<Level, Transition[]> = {
  calm: ['glitch', 'zoomblur', 'flash', 'whip'],
  mid: ['glitch', 'cut', 'shutter', 'zoomblur', 'flash', 'whip'],
  peak: ['glitch', 'flash', 'cut', 'zoomblur', 'shutter', 'glitch', 'zoom'],
};
const DUMP: Record<Level, Transition[]> = {
  calm: ['cut', 'flash', 'slide'],
  mid: ['cut', 'flash', 'cut', 'slide', 'zoom'],
  peak: ['cut', 'flash', 'cut', 'zoom', 'cut'],
};
const SOFTER: Record<Level, Transition[]> = {
  calm: ['fade', 'lightleak', 'dip'],
  mid: ['fade', 'lightleak', 'fade'],
  peak: ['lightleak', 'fade', 'zoomblur'],
};
const VELOCITY: Record<Level, Transition[]> = {
  calm: ['whip', 'zoomblur', 'cut'],
  mid: ['whip', 'flash', 'zoomblur', 'cut'],
  peak: ['flash', 'whip', 'zoomblur', 'shutter', 'cut'],
};
const CLEAN: Record<Level, Transition[]> = {
  calm: ['fade', 'cut'],
  mid: ['fade', 'cut'],
  peak: ['cut', 'fade'],
};

export const TEMPLATE_RULES: Record<TemplateId, TemplateRule> = {
  auto: { titleStyle: 'pop' },
  photodump: { pace: 0.8, palette: DUMP, stackEvery: 3, titleStyle: 'boxed' },
  wrapped: { pace: 1, titleStyle: 'slide' },
  slowmo: {
    pace: 1.8,
    minBeats: 7,
    maxShot: 8,
    palette: SOFTER,
    effects: false,
    ramps: true,
    videos: true,
    titleStyle: 'clean',
  },
  hype: { pace: 0.7, palette: HYPE, titleStyle: 'pop' },
  minimal: {
    pace: 3,
    minBeats: 8,
    maxShot: 9,
    palette: CLEAN,
    effects: false,
    frameAll: true,
    titleStyle: 'clean',
  },
  thenandnow: { pace: 1.2, titleStyle: 'typewriter' },
  velocity: {
    pace: 1,
    minBeats: 2,
    palette: VELOCITY,
    ramps: 'velocity',
    videos: true,
    titleStyle: 'pop',
  },
  vlog: {
    pace: 2.2,
    minBeats: 4,
    maxShot: 6,
    palette: CLEAN,
    effects: false,
    videos: true,
    titleStyle: 'typewriter',
  },
};
const ruleOf = (o: { template?: TemplateId }) => TEMPLATE_RULES[o.template ?? 'auto'];

const round = (v: number) => Math.round(v * 1000) / 1000;

function energyAt(music: MusicClip, t: number): number {
  const i = Math.min(music.energy.length - 1, Math.max(0, Math.floor(t / music.energyStep)));
  return music.energy[i] ?? 0.5;
}

export function sectionAt(music: MusicClip | null, t: number): SectionKind | undefined {
  return music?.sections?.find((s) => t >= s.start - 0.05 && t < s.end - 0.05)?.kind;
}

type Level = 'calm' | 'mid' | 'peak';

/** How intense this moment of the song is, from its section, else its loudness. */
function levelAt(music: MusicClip | null, t: number): Level {
  const kind = sectionAt(music, t);
  if (kind === 'chorus' || kind === 'drop') return 'peak';
  if (kind === 'intro' || kind === 'outro' || kind === 'bridge') return 'calm';
  if (kind === 'build' || kind === 'verse') return 'mid';
  const e = music ? energyAt(music, t) : 0.5;
  return e > 0.75 ? 'peak' : e < 0.4 ? 'calm' : 'mid';
}

/** Beats per cut change with the part of the song: faster in the chorus, slower in the intro. */
const LEVEL_PACE: Record<StoryVariant, Record<Level, number>> = {
  beat: { calm: 1.5, mid: 1, peak: 0.5 },
  cinematic: { calm: 1.25, mid: 1, peak: 0.5 },
  montage: { calm: 1, mid: 1, peak: 1 },
};

/** Shot boundaries from 0 to `length`, on beats when there's a clear beat. */
export function cutTimes(
  music: MusicClip | null,
  length: number,
  o: Pick<StoryOptions, 'variant' | 'vibe' | 'speed' | 'template'>,
): number[] {
  const rule = ruleOf(o);
  const maxShot = rule.maxShot ?? MAX_SHOT;
  const factor = VIBE_FACTOR[o.vibe] / o.speed;
  const times = [0];
  if (music && music.hasClearBeat && music.beats.length >= 4) {
    const beats = music.beats.filter((b) => b > 0.05 && b < length - MIN_SHOT);
    let i = 0;
    while (i < beats.length) {
      const t = beats[i]!;
      if (t - times.at(-1)! >= MIN_SHOT) times.push(round(t));
      let per: number;
      if (o.variant === 'montage') {
        const e = energyAt(music, t);
        per = (e > 0.75 ? 1 : e > 0.45 ? 2 : 4) * (o.vibe === 'emotional' ? 2 : 1);
        per /= o.speed;
      } else {
        per = BEATS_PER_CUT[o.variant][music.pace] * factor;
      }
      per *= LEVEL_PACE[o.variant][levelAt(music, t)];
      // Cinematic never cuts on every beat.
      if (o.variant === 'cinematic') per = Math.max(2, per);
      per = Math.max(rule.minBeats ?? 0, per * (rule.pace ?? 1));
      let next = i + Math.max(1, Math.round(per));
      // A new part of the song always starts on a new shot.
      const edge = music.sections?.find(
        (s) => s.start > t + MIN_SHOT && beats[next] !== undefined && s.start < beats[next]! - 0.1,
      );
      if (edge) {
        let k = i + 1;
        while (
          k < beats.length - 1 &&
          Math.abs(beats[k + 1]! - edge.start) < Math.abs(beats[k]! - edge.start)
        )
          k += 1;
        next = Math.max(i + 1, k);
      }
      // Near the end, still cut if the last shot would run too long.
      if (next >= beats.length && length - times.at(-1)! > maxShot && i < beats.length - 1) {
        next = beats.length - 1;
      }
      // Keep shots under the maximum even with very slow settings.
      while (next > i + 1 && beats[next] !== undefined && beats[next]! - times.at(-1)! > maxShot)
        next -= 1;
      i = next;
    }
  } else {
    const step = Math.min(
      maxShot,
      Math.max(
        1,
        (STEADY[o.variant] * Math.sqrt(VIBE_FACTOR[o.vibe]) * (rule.pace ?? 1)) / o.speed,
      ),
    );
    for (let t = step; t < length - step * 0.5; t += step) times.push(round(t));
  }
  if (length - times.at(-1)! < MIN_SHOT && times.length > 1) times.pop();
  times.push(round(length));
  return times;
}

export interface Candidate extends ShotItem {
  takenAt: number;
  score: number;
}

export function candidates(
  media: readonly StoryMedia[],
  exclude: readonly string[],
  o: Pick<StoryOptions, 'trims' | 'template'> = {},
): Candidate[] {
  const out: Candidate[] = [];
  const videoBoost = ruleOf(o).videos ? 1.6 : 1;
  for (const m of media) {
    if (exclude.includes(m.id)) continue;
    const trim = o.trims?.[m.id];
    if (m.kind === 'video' && trim !== undefined) {
      // The user chose where this video starts.
      out.push({
        id: m.id,
        kind: 'video',
        srcIn: trim,
        takenAt: m.takenAt + trim * 1000,
        score: m.score * videoBoost,
      });
      continue;
    }
    if (m.kind === 'image') {
      out.push({ id: m.id, kind: 'image', srcIn: 0, takenAt: m.takenAt, score: m.score });
    } else {
      const moments = m.moments?.length
        ? m.moments
        : [{ start: 0, end: Math.min(3, m.duration ?? 3), score: 1 }];
      for (const mo of moments) {
        out.push({
          id: m.id,
          kind: 'video',
          srcIn: mo.start,
          takenAt: m.takenAt + mo.start * 1000,
          score: m.score * (0.6 + 0.4 * mo.score) * videoBoost,
        });
      }
    }
  }
  return out;
}

const chrono = (a: Candidate, b: Candidate) => a.takenAt - b.takenAt || a.srcIn - b.srcIn;

/** The items for `n` shots: the best n in time order, repeating the best ones when there are too few. */
export function pickSequence(
  media: readonly StoryMedia[],
  n: number,
  o: Pick<StoryOptions, 'exclude' | 'firstId' | 'trims' | 'template'>,
): Candidate[] {
  const pool = candidates(media, o.exclude, o);
  if (pool.length === 0 || n <= 0) return [];
  const ranked = [...pool].sort((a, b) => b.score - a.score);
  let seq: Candidate[];
  if (pool.length >= n) {
    seq = ranked.slice(0, n).sort(chrono);
  } else {
    seq = [...pool].sort(chrono);
    let k = 0;
    while (seq.length < n) {
      const next = ranked[k % ranked.length]!;
      // Avoid showing the same thing twice in a row.
      if (seq.at(-1)?.id === next.id && seq.at(-1)?.srcIn === next.srcIn && ranked.length > 1) {
        k += 1;
        continue;
      }
      seq.push(next);
      k += 1;
    }
  }
  if (o.firstId) {
    const i = seq.findIndex((c) => c.id === o.firstId);
    const item = i >= 0 ? seq[i]! : pool.find((c) => c.id === o.firstId);
    if (item) {
      if (i >= 0) seq.splice(i, 1);
      else seq.pop();
      seq.unshift(item);
    }
  }
  return seq;
}

function shortDate(t: number): string {
  const d = new Date(t);
  return `${d.getDate()} ${d.toLocaleDateString('en-GB', { month: 'short' })}`;
}

function motionFor(o: StoryOptions, index: number, accent: boolean, level: Level): Motion {
  const dir = index % 2 === 0 ? 1 : -1;
  const lively = o.variant === 'beat' || (o.variant !== 'cinematic' && level === 'peak');
  if (lively && o.vibe !== 'emotional') {
    // Punch in on accents, otherwise a quick push, pan or tilt.
    if (accent) return { from: { scale: 1.16, x: 0, y: 0 }, to: { scale: 1.03, x: 0, y: 0 } };
    const kind = index % 3;
    if (kind === 0) return { from: { scale: 1.02, x: 0, y: 0 }, to: { scale: 1.1, x: 0, y: 0 } };
    if (kind === 1)
      return {
        from: { scale: 1.08, x: -0.03 * dir, y: 0 },
        to: { scale: 1.08, x: 0.03 * dir, y: 0 },
      };
    return { from: { scale: 1.1, x: 0, y: 0.02 }, to: { scale: 1.04, x: 0, y: -0.02 } };
  }
  const zoomIn = index % 2 === 0;
  const amount = o.vibe === 'emotional' ? 0.1 : level === 'peak' ? 0.2 : 0.15;
  return {
    from: { scale: zoomIn ? 1 : 1 + amount, x: -0.03 * dir, y: 0.01 },
    to: { scale: zoomIn ? 1 + amount : 1, x: 0.03 * dir, y: -0.01 },
  };
}

/** Transitions to rotate through, by style and how intense the music is. */
const PALETTE: Record<StoryVariant, Record<Level, Transition[]>> = {
  beat: {
    calm: ['fade', 'whip', 'zoomblur', 'slide'],
    mid: ['whip', 'cut', 'zoomblur', 'slide', 'cut', 'glitch', 'shutter'],
    peak: ['cut', 'glitch', 'zoomblur', 'whip', 'cut', 'flash', 'shutter', 'zoom'],
  },
  cinematic: {
    calm: ['fade', 'lightleak', 'dip', 'fade'],
    mid: ['fade', 'whip', 'lightleak', 'zoomblur', 'fade'],
    peak: ['zoomblur', 'whip', 'lightleak', 'cut', 'flash', 'whip'],
  },
  montage: {
    calm: ['fade', 'lightleak', 'slide', 'fade'],
    mid: ['whip', 'slide', 'zoomblur', 'cut', 'shutter', 'fade'],
    peak: ['cut', 'zoomblur', 'glitch', 'whip', 'flash', 'cut', 'shutter'],
  },
};
const SOFT: Transition[] = ['fade', 'lightleak', 'dip', 'fade', 'slide'];

/**
 * The transition into a shot: varied, never the same effect twice in a row
 * (plain cuts aside), and never longer than the shot can hold.
 */
export function transitionFor(
  o: StoryOptions,
  index: number,
  level: Level,
  opts: { accent: boolean; length: number; previous?: Transition; sectionStart?: SectionKind },
): Transition {
  let pick: Transition;
  if (index === 0) {
    pick = o.variant === 'cinematic' || o.vibe === 'emotional' ? 'lightleak' : 'fade';
  } else if (opts.sectionStart && ruleOf(o).palette) {
    // Formats with their own transitions mark a new part of the song in their own way.
    pick = ruleOf(o).palette!.peak[0]!;
  } else if (opts.sectionStart === 'drop') {
    pick = o.vibe === 'emotional' ? 'lightleak' : 'flash';
  } else if (opts.sectionStart === 'chorus') {
    pick = o.vibe === 'emotional' ? 'fade' : 'zoomblur';
  } else {
    const own = ruleOf(o).palette;
    const list = own ? own[level] : o.vibe === 'emotional' ? SOFT : PALETTE[o.variant][level];
    const salt = o.variant === 'beat' ? 1 : o.variant === 'montage' ? 3 : 5;
    let k = (index * 5 + salt) % list.length;
    pick = list[k]!;
    if (pick === opts.previous && pick !== 'cut') {
      k = (k + 1) % list.length;
      pick = list[k]!;
    }
    // Energetic edits land a downbeat with a punch rather than a plain cut.
    if (!own && opts.accent && o.vibe === 'energetic' && level !== 'calm' && pick === 'cut')
      pick = 'zoomblur';
  }
  // A transition must finish well inside its shot.
  // (The opening fade comes from black, so it may run into the next shot.)
  if (index === 0 && TRANSITION_TIME[pick] > opts.length) pick = 'fade';
  else if (index > 0 && TRANSITION_TIME[pick] * 1.4 > opts.length) {
    const flashFits = TRANSITION_TIME.flash * 1.4 <= opts.length;
    pick = index > 0 && flashFits && level === 'peak' && o.vibe !== 'emotional' ? 'flash' : 'cut';
  }
  return pick;
}

/** A small, repeatable change to every item's score, so a new seed picks and orders differently. */
export function shuffled(media: readonly StoryMedia[], seed: number): StoryMedia[] {
  return media.map((m) => {
    let h = seed * 2654435761;
    for (let i = 0; i < m.id.length; i += 1) h = Math.imul(h ^ m.id.charCodeAt(i), 2246822519);
    const r = ((h >>> 0) % 10000) / 10000;
    return { ...m, score: m.score + (r - 0.5) * 36 };
  });
}

export function buildPlan(
  media: readonly StoryMedia[],
  music: MusicClip | null,
  o: StoryOptions,
): StoryPlan {
  if (o.seed) media = shuffled(media, o.seed);
  // The hook: the strongest photo or clip opens the reel, unless one was chosen.
  if (o.hook !== false && !o.firstId) {
    const best = bestOpener(media, o.exclude);
    if (best) o = { ...o, firstId: best };
  }
  const design = designById(o.design);
  const plan = design ? buildDesignPlan(design, media, music, o) : buildCutPlan(media, music, o);
  return finishPlan(plan, o);
}

/** The best item to open on: high score, and a photo or video that isn't left out. */
export function bestOpener(
  media: readonly StoryMedia[],
  exclude: readonly string[],
): string | null {
  let best: StoryMedia | null = null;
  for (const m of media) {
    if (exclude.includes(m.id)) continue;
    if (!best || m.score > best.score) best = m;
  }
  return best?.id ?? null;
}

/** A closing card, and a last moment that loops back to the first shot. Pure. */
export function finishPlan(
  plan: StoryPlan,
  o: Pick<StoryOptions, 'loop' | 'endCard' | 'subtitle'>,
): StoryPlan {
  if (plan.shots.length < 2 || (!o.loop && !o.endCard)) return plan;
  let shots = [...plan.shots];
  if (o.endCard?.trim()) {
    let last = shots.at(-1)!;
    if (last.end - last.start < 1.6 && shots.length > 2) {
      shots.pop();
      last = { ...shots.at(-1)!, end: last.end };
    } else shots.pop();
    shots.push({
      ...last,
      layout: 'card',
      items: last.items.slice(0, 1),
      card: { title: o.endCard.trim(), subtitle: o.subtitle || undefined },
      transition: last.transition === 'cut' ? 'fade' : last.transition,
      layers: undefined,
      label: undefined,
      word: undefined,
    });
  }
  if (o.loop) {
    const last = shots.at(-1)!;
    const tail = Math.min(0.7, (last.end - last.start) * 0.45);
    const first = shots[0]!;
    shots = [
      ...shots.slice(0, -1),
      { ...last, end: round(last.end - tail) },
      {
        start: round(last.end - tail),
        end: last.end,
        layout: first.layout === 'card' ? 'single' : first.layout,
        items: first.items,
        motion: { from: first.motion.from, to: first.motion.from },
        transition: 'fade',
        accent: false,
        ...(first.fit ? { fit: first.fit } : {}),
      },
    ];
  }
  return { ...plan, shots, ...(o.loop ? { loop: true } : {}) };
}

function buildCutPlan(
  media: readonly StoryMedia[],
  music: MusicClip | null,
  o: StoryOptions,
): StoryPlan {
  let cuts = cutTimes(music, o.length, o);
  const usable = candidates(media, o.exclude, o);
  if (o.fit && usable.length > 0 && usable.length < (cuts.length - 1) / 1.5) {
    // Few photos: end once each has been shown about once and a half.
    const shots = Math.max(3, Math.ceil(usable.length * 1.5));
    const end = cuts[Math.min(cuts.length - 1, shots)]!;
    const length = Math.max(6, end);
    cuts = [...cuts.filter((c) => c < length - MIN_SHOT), round(length)];
  }
  const duration = cuts.at(-1)!;
  const n = cuts.length - 1;
  const seq = pickSequence(media, n, o);
  if (seq.length === 0) return { duration, shots: [], mood: o.mood };

  // The best item goes on the most energetic shot (the drop), if it isn't first.
  if (music && n > 2 && !o.firstId) {
    let drop = 1;
    for (let i = 1; i < n; i += 1)
      if (energyAt(music, cuts[i]!) > energyAt(music, cuts[drop]!)) drop = i;
    let best = 0;
    for (let i = 0; i < seq.length; i += 1) if (seq[i]!.score > seq[best]!.score) best = i;
    if (best !== 0 && best !== drop) [seq[best], seq[drop]] = [seq[drop]!, seq[best]!];
  }

  const photos = usable.filter((c) => c.kind === 'image').sort((a, b) => b.score - a.score);
  let extra = 0;
  const nextExtra = (not: string) => {
    for (let k = 0; k < photos.length; k += 1) {
      const p = photos[(extra + k) % photos.length]!;
      if (p.id !== not) {
        extra = (extra + k + 1) % photos.length;
        return p;
      }
    }
    return null;
  };

  const downbeats = music?.downbeats ?? [];
  const beats = music?.hasClearBeat ? music.beats : [];
  const hits = music?.hits ?? [];
  const aspectOf = new Map(media.map((m) => [m.id, m.aspect ?? 0.5625]));
  const rule = ruleOf(o);
  const gentle = o.vibe === 'emotional' || rule.effects === false;
  let stackCount = 0;
  let lastDay = '';
  let peakCount = 0;
  let midCount = 0;
  let landscapeCount = 0;
  let previous: Transition | undefined;
  let prevSection: SectionKind | undefined;
  const shots: Shot[] = [];
  for (let i = 0; i < n; i += 1) {
    const start = cuts[i]!;
    const end = cuts[i + 1]!;
    const len = end - start;
    const item = seq[i % seq.length]!;
    const accent = downbeats.some((d) => Math.abs(d - start) < 0.06);
    const level = levelAt(music, start);
    const section = sectionAt(music, start);
    const sectionStart = i > 0 && section && section !== prevSection ? section : undefined;
    prevSection = section;
    const isHit = hits.some((h) => Math.abs(h - start) < 0.3);

    let layout: ShotLayout = 'single';
    const items: ShotItem[] = [{ id: item.id, kind: item.kind, srcIn: item.srcIn }];
    const addPhotos = (want: number) => {
      for (let tries = 0; items.length < want && tries < photos.length; tries += 1) {
        const p = nextExtra(item.id);
        if (p && !items.some((x) => x.id === p.id))
          items.push({ id: p.id, kind: 'image', srcIn: 0 });
      }
      return items.length >= want;
    };
    if (photos.length >= 3 && !sectionStart && i > 0) {
      if (level === 'peak' && len >= 0.4 && o.variant !== 'cinematic') {
        peakCount += 1;
        // Montage: single, split, strips, grid. On the beat: three strips now and then.
        const cycle: ShotLayout[] =
          o.variant === 'montage'
            ? ['single', 'split2', 'single', 'split3', 'grid4']
            : ['single', 'single', 'single', 'split3'];
        const want = cycle[peakCount % cycle.length]!;
        const need = want === 'grid4' ? 4 : want === 'split3' ? 3 : want === 'split2' ? 2 : 1;
        if (need > 1 && (want !== 'split3' || len >= 0.8) && addPhotos(need)) layout = want;
      } else if (level !== 'peak' && o.variant === 'montage' && len >= 0.95) {
        // A "photo dump": three polaroids land one after another.
        midCount += 1;
        if (midCount % 3 === 0 && addPhotos(3)) layout = 'stack';
      }
    }
    // Photo dump: polaroids land one after another on every few shots.
    if (
      rule.stackEvery &&
      layout === 'single' &&
      i > 0 &&
      !sectionStart &&
      len >= 0.9 &&
      photos.length >= 3
    ) {
      stackCount += 1;
      if (stackCount % rule.stackEvery === 0 && addPhotos(3)) layout = 'stack';
    }
    if (layout === 'single') items.length = 1;

    // Landscape photos: the whole photo on a blurred copy of itself, now and then.
    let fit: Shot['fit'];
    if (layout === 'single' && rule.frameAll) fit = 'frame';
    else if (layout === 'single' && (aspectOf.get(item.id) ?? 0.5625) > 1.15) {
      landscapeCount += 1;
      const want =
        o.variant === 'cinematic'
          ? true
          : o.variant === 'montage'
            ? level !== 'peak'
            : landscapeCount % 2 === 0 && level !== 'peak';
      if (want) fit = 'frame';
    }

    const transition = transitionFor(o, i, level, { accent, length: len, previous, sectionStart });
    previous = transition;
    const pulseOn = !gentle && level !== 'calm' && (o.variant !== 'cinematic' || level === 'peak');
    const pulses = pulseOn
      ? beats.filter((b) => b > start + 0.05 && b < end - 0.05).map((b) => round(b - start))
      : [];
    const shake =
      !gentle &&
      (isHit || sectionStart === 'drop' || (accent && level === 'peak' && o.variant === 'beat'));

    // Slow motion: videos play slowed, ramping down into big moments.
    let ramp: Shot['ramp'];
    if (rule.ramps === 'velocity' && item.kind === 'video' && layout === 'single')
      // Velocity edit: rushes in fast and lands slow on the next beat.
      ramp = accent || isHit ? { from: 2.4, to: 0.4 } : { from: 1.8, to: 0.6 };
    else if (rule.ramps && item.kind === 'video' && layout === 'single')
      ramp = accent || isHit || sectionStart ? { from: 1, to: 0.3 } : { from: 0.5, to: 0.5 };

    const day = new Date(item.takenAt).toDateString();
    const caption = o.text === 'captions' && day !== lastDay ? shortDate(item.takenAt) : undefined;
    lastDay = day;
    shots.push({
      start,
      end,
      layout,
      items,
      motion: motionFor(o, i, accent, level),
      transition,
      accent,
      caption,
      ...(fit ? { fit } : {}),
      ...(pulses.length ? { pulses } : {}),
      ...(shake ? { shake } : {}),
      ...(section ? { section } : {}),
      ...(ramp ? { ramp } : {}),
    });
  }

  const title =
    o.text !== 'none' && (o.title || o.subtitle)
      ? {
          text: o.title,
          subtitle: o.subtitle,
          start: 0,
          end: round(Math.min(duration, Math.max(2.5, shots[0]!.end))),
          font: o.font,
          style: o.titleStyle ?? rule.titleStyle,
          ...(beats.length ? { beats: beats.filter((b) => b < Math.max(2.5, shots[0]!.end)) } : {}),
        }
      : undefined;
  const plan = applyTemplate({ duration, shots, title, mood: o.mood }, media, music, o);
  return music ? { ...plan, music: musicInfo(music) } : plan;
}

function musicInfo(m: MusicClip): NonNullable<StoryPlan['music']> {
  return {
    beats: m.beats,
    downbeats: m.downbeats,
    energy: m.energy,
    energyStep: m.energyStep,
    sections: m.sections ?? [],
  };
}

/** The music clip for a plan, relative to the chosen start. */
export function musicClip(
  a: {
    beats: number[];
    downbeats: number[];
    energy: number[];
    pace: MusicClip['pace'];
    hasClearBeat: boolean;
    sections?: Array<{ start: number; end: number; kind: SectionKind }>;
    hits?: number[];
  },
  start: number,
  length: number,
  energyStep: number,
): MusicClip {
  const rel = (list: number[]) =>
    list.filter((b) => b >= start && b < start + length).map((b) => round(b - start));
  const from = Math.floor(start / energyStep);
  return {
    beats: rel(a.beats),
    downbeats: rel(a.downbeats),
    energy: a.energy.slice(from, from + Math.ceil(length / energyStep) + 1),
    energyStep,
    pace: a.pace,
    hasClearBeat: a.hasClearBeat,
    sections: (a.sections ?? [])
      .filter((s) => s.end > start && s.start < start + length)
      .map((s) => ({
        start: round(Math.max(0, s.start - start)),
        end: round(Math.min(length, s.end - start)),
        kind: s.kind,
      })),
    hits: rel(a.hits ?? []),
  };
}
