/**
 * The cut plan: when each shot starts and ends, what it shows and how it
 * moves, derived from the music's beats and energy. Pure, so it can be tested
 * and re-made cheaply after edits.
 */
import type { Vibe } from '../context/context.ts';
import type { FontId, LookMood } from '../../lib/render/recipe.ts';

export type StoryVariant = 'beat' | 'cinematic' | 'montage';
export type Transition = 'cut' | 'fade' | 'flash' | 'zoom' | 'slide';
export type ShotLayout = 'single' | 'split2' | 'grid4';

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
}

export interface ShotItem {
  id: string;
  kind: 'image' | 'video';
  /** Where to start in a video, seconds. */
  srcIn: number;
}

export interface Motion {
  from: { scale: number; x: number; y: number };
  to: { scale: number; x: number; y: number };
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
}

export interface StoryPlan {
  duration: number;
  shots: Shot[];
  title?: { text: string; subtitle: string; start: number; end: number; font: FontId };
  mood: LookMood;
}

export const VARIANT_INFO: Record<StoryVariant, { name: string; description: string }> = {
  beat: { name: 'On the beat', description: 'Energetic: a cut every beat or two.' },
  cinematic: { name: 'Cinematic', description: 'A change every few beats, slow pans and fades.' },
  montage: {
    name: 'Montage',
    description: 'Follows the song: calm parts slow, the drop fast, with split screens.',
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

const round = (v: number) => Math.round(v * 1000) / 1000;

function energyAt(music: MusicClip, t: number): number {
  const i = Math.min(music.energy.length - 1, Math.max(0, Math.floor(t / music.energyStep)));
  return music.energy[i] ?? 0.5;
}

/** Shot boundaries from 0 to `length`, on beats when there's a clear beat. */
export function cutTimes(
  music: MusicClip | null,
  length: number,
  o: Pick<StoryOptions, 'variant' | 'vibe' | 'speed'>,
): number[] {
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
      let next = i + Math.max(1, Math.round(per));
      // Near the end, still cut if the last shot would run too long.
      if (next >= beats.length && length - times.at(-1)! > MAX_SHOT && i < beats.length - 1) {
        next = beats.length - 1;
      }
      // Keep shots under the maximum even with very slow settings.
      while (next > i + 1 && beats[next] !== undefined && beats[next]! - times.at(-1)! > MAX_SHOT)
        next -= 1;
      i = next;
    }
  } else {
    const step = Math.min(
      MAX_SHOT,
      Math.max(1, (STEADY[o.variant] * Math.sqrt(VIBE_FACTOR[o.vibe])) / o.speed),
    );
    for (let t = step; t < length - step * 0.5; t += step) times.push(round(t));
  }
  if (length - times.at(-1)! < MIN_SHOT && times.length > 1) times.pop();
  times.push(round(length));
  return times;
}

interface Candidate extends ShotItem {
  takenAt: number;
  score: number;
}

function candidates(media: readonly StoryMedia[], exclude: readonly string[]): Candidate[] {
  const out: Candidate[] = [];
  for (const m of media) {
    if (exclude.includes(m.id)) continue;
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
          score: m.score * (0.6 + 0.4 * mo.score),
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
  o: Pick<StoryOptions, 'exclude' | 'firstId'>,
): Candidate[] {
  const pool = candidates(media, o.exclude);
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

function motionFor(o: StoryOptions, index: number, accent: boolean, energy: number): Motion {
  const dir = index % 2 === 0 ? 1 : -1;
  const lively = o.variant === 'beat' || (o.variant === 'montage' && energy > 0.6);
  if (lively) {
    return accent
      ? { from: { scale: 1.14, x: 0, y: 0 }, to: { scale: 1.02, x: 0, y: 0 } }
      : { from: { scale: 1.02, x: 0, y: 0 }, to: { scale: 1.07, x: 0.01 * dir, y: 0 } };
  }
  const zoomIn = index % 2 === 0;
  const amount = o.vibe === 'emotional' ? 0.1 : 0.15;
  return {
    from: { scale: zoomIn ? 1 : 1 + amount, x: -0.03 * dir, y: 0.01 },
    to: { scale: zoomIn ? 1 + amount : 1, x: 0.03 * dir, y: -0.01 },
  };
}

function transitionFor(
  o: StoryOptions,
  index: number,
  accent: boolean,
  energy: number,
): Transition {
  if (index === 0) return 'fade';
  if (o.vibe === 'emotional') return 'fade';
  if (o.variant === 'cinematic') return 'fade';
  if (o.variant === 'beat') return accent && o.vibe === 'energetic' ? 'flash' : 'cut';
  if (energy > 0.75) return accent ? 'zoom' : 'cut';
  return index % 3 === 0 ? 'slide' : 'fade';
}

export function buildPlan(
  media: readonly StoryMedia[],
  music: MusicClip | null,
  o: StoryOptions,
): StoryPlan {
  let cuts = cutTimes(music, o.length, o);
  const usable = candidates(media, o.exclude);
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
  let lastDay = '';
  let highCount = 0;
  const shots: Shot[] = [];
  for (let i = 0; i < n; i += 1) {
    const start = cuts[i]!;
    const end = cuts[i + 1]!;
    const item = seq[i % seq.length]!;
    const accent = downbeats.some((d) => Math.abs(d - start) < 0.06);
    const energy = music ? energyAt(music, start) : 0.5;
    let layout: ShotLayout = 'single';
    const items: ShotItem[] = [{ id: item.id, kind: item.kind, srcIn: item.srcIn }];
    if (o.variant === 'montage' && energy > 0.8 && end - start >= 0.4 && photos.length >= 3) {
      highCount += 1;
      const want = highCount % 3 === 0 ? 4 : highCount % 3 === 2 ? 2 : 1;
      if (want > 1) {
        layout = want === 4 ? 'grid4' : 'split2';
        for (let k = 1; k < want; k += 1) {
          const p = nextExtra(item.id);
          if (p) items.push({ id: p.id, kind: 'image', srcIn: 0 });
        }
        if (items.length < want) layout = items.length >= 2 ? 'split2' : 'single';
      }
    }
    const day = new Date(item.takenAt).toDateString();
    const caption = o.text === 'captions' && day !== lastDay ? shortDate(item.takenAt) : undefined;
    lastDay = day;
    shots.push({
      start,
      end,
      layout,
      items: layout === 'split2' ? items.slice(0, 2) : items,
      motion: motionFor(o, i, accent, energy),
      transition: transitionFor(o, i, accent, energy),
      accent,
      caption,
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
        }
      : undefined;
  return { duration, shots, title, mood: o.mood };
}

/** The music clip for a plan, relative to the chosen start. */
export function musicClip(
  a: {
    beats: number[];
    downbeats: number[];
    energy: number[];
    pace: MusicClip['pace'];
    hasClearBeat: boolean;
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
  };
}
