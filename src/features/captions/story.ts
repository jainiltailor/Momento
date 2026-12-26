/**
 * A short story paragraph for an album chapter (one day), written from when
 * the photos were taken, what they show and the "What's this for?" answer.
 * Deterministic: the same photos always give the same words.
 */
import type { Occasion } from '../context/context.ts';
import { timeOfDay } from './captions.ts';
import { themeOf, type PhotoInsight, type Theme } from './themes.ts';

/** What a theme says in a sentence about the day. */
const DID: Partial<Record<Theme, string[]>> = {
  beach: ['spent hours by the sea', 'had sand in our shoes all day', 'followed the shoreline'],
  sunset: ['stayed out for the sunset', 'watched the sky turn gold'],
  mountains: ['climbed up into the hills', 'took in the big views'],
  nature: ['found some green and quiet', 'went out into the fresh air'],
  water: ['stayed close to the water'],
  city: ['wandered the streets', 'got lost in the old lanes'],
  food: ['ate far too well', 'found a table worth remembering'],
  coffee: ['started with good coffee', 'stopped for coffee, twice'],
  drinks: ['raised a glass or two'],
  celebration: ['celebrated properly', 'made a lot of noise'],
  cat: ['made friends with a cat', 'were watched over by a cat'],
  dog: ['had a dog by our side'],
  snow: ['played in the snow'],
  road: ['hit the road', 'had the windows down'],
  flowers: ['stopped for the flowers'],
  music: ['turned the music up'],
  flight: ['took to the sky'],
  graduation: ['finally threw our caps'],
  wedding: ['said yes, and meant it'],
  group: ['were all together', 'had everyone in one place'],
  couple: ['had time, just the two of us'],
  portrait: ['smiled a lot'],
  night: ['stayed up late'],
};

const OPEN_FIRST: Partial<Record<Occasion, string>> = {
  birthday: 'The birthday weekend began',
  wedding: 'The big day began',
  trip: 'The trip began',
  festival: 'The celebrations began',
  baby: 'Our little one’s story began',
  graduation: 'The big day began',
  party: 'The party began',
};

const TIME_WORDS = {
  morning: 'in the morning',
  afternoon: 'in the afternoon',
  evening: 'in the evening',
  night: 'late at night',
} as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

const pick = <T>(list: readonly T[], seed: number): T => list[seed % list.length]!;

export interface ChapterInput {
  /** 1-based day number and how many days the album has. */
  day: number;
  days: number;
  photos: readonly PhotoInsight[];
  occasion?: Occasion;
  place?: string;
}

/** Two or three sentences, about 20–40 words. */
export function chapterStory({ day, days, photos, occasion, place }: ChapterInput): string {
  if (photos.length === 0) return '';
  const times = photos.map((p) => p.takenAt).sort((a, b) => a - b);
  const seed = hash(photos.map((p) => p.id).join('|'));
  const start = timeOfDay(times[0]!);
  const end = timeOfDay(times.at(-1)!);
  const count = new Map<Theme, number>();
  for (const p of photos) {
    const t = themeOf(p).theme;
    if (t !== 'general' && DID[t]) count.set(t, (count.get(t) ?? 0) + 1);
  }
  const themes = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const where = place ? ` in ${place}` : '';

  let first: string;
  if (day === 1) {
    const open = (occasion && OPEN_FIRST[occasion]) || 'It all began';
    first = `${open}${where} ${TIME_WORDS[start]}.`;
  } else if (day === days) {
    first = `Day ${day}, the last one${where}, and we made it count.`;
  } else {
    first = pick([`Day ${day}${where}.`, `On day ${day} we were up ${TIME_WORDS[start]}.`], seed);
  }

  const things = themes.slice(0, 2).map((t, k) => pick(DID[t]!, seed + k));
  const quiet = [
    'We took it slow and kept the camera close.',
    'Small moments, all of them worth keeping.',
  ];
  const middle =
    things.length === 2
      ? `We ${things[0]} and ${things[1]}.`
      : things.length === 1
        ? `We ${things[0]}.`
        : pick(quiet, seed);

  const span =
    start !== end && end === 'night'
      ? 'It went on long after dark.'
      : photos.length >= 12
        ? `${photos.length} photos, and still not enough.`
        : '';
  return [first, middle, span].filter(Boolean).join(' ');
}
