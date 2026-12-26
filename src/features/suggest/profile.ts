/**
 * What the uploaded photos, videos and song are like, in a few numbers, so
 * the three options can be chosen to fit them. Pure: built from plain data.
 */
import type { Occasion } from '../context/context.ts';
import type { Theme } from '../captions/themes.ts';

export interface ProfileItem {
  kind: 'image' | 'video';
  takenAt: number;
  orientation: 'portrait' | 'landscape' | 'square';
  faces: number;
  theme: Theme;
  /** Seconds, for videos. */
  duration?: number;
  /** A Live or Motion Photo with a clip. */
  live?: boolean;
  /** Speech was found in it. */
  speech?: boolean;
}

export interface ProfileMusic {
  bpm: number;
  pace: 'fast' | 'medium' | 'slow';
  /** The song has a drop or chorus hits. */
  hits: number;
  /** 0..1, how loud and busy it is on average. */
  energy: number;
}

export interface MediaProfile {
  photos: number;
  videos: number;
  live: number;
  /** Distinct days, and years between the oldest and newest. */
  days: number;
  years: number;
  /** Hours from the first to the last item. */
  spanHours: number;
  /** Share of photos with people, and with groups (3+ faces). */
  people: number;
  groups: number;
  landscapes: number;
  /** The most common theme other than 'general', and its share. */
  topTheme: Theme | null;
  topShare: number;
  speech: boolean;
  occasion: Occasion;
  music: ProfileMusic | null;
}

export function buildProfile(
  items: readonly ProfileItem[],
  occasion: Occasion,
  music: ProfileMusic | null,
): MediaProfile {
  const photos = items.filter((i) => i.kind === 'image');
  const videos = items.filter((i) => i.kind === 'video');
  const times = items.map((i) => i.takenAt).sort((a, b) => a - b);
  const days = new Set(items.map((i) => new Date(i.takenAt).toDateString())).size;
  const span = times.length ? times.at(-1)! - times[0]! : 0;
  const count = new Map<Theme, number>();
  for (const i of items)
    if (i.theme !== 'general') count.set(i.theme, (count.get(i.theme) ?? 0) + 1);
  const top = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  const share = (f: (i: ProfileItem) => boolean) =>
    photos.length ? photos.filter(f).length / photos.length : 0;
  return {
    photos: photos.length,
    videos: videos.length,
    live: items.filter((i) => i.live).length,
    days,
    years: span / (365.25 * 24 * 3600e3),
    spanHours: span / 3600e3,
    people: share((i) => i.faces > 0),
    groups: share((i) => i.faces >= 3),
    landscapes: share((i) => i.orientation === 'landscape'),
    topTheme: top?.[0] ?? null,
    topShare: top && items.length ? top[1] / items.length : 0,
    speech: items.some((i) => i.speech),
    occasion,
    music,
  };
}

export interface Pick<T> {
  value: T;
  /** One short line on why it fits, shown with the option. */
  why: string;
}

/** The best three distinct candidates by score, keeping each one's reason. */
export function topThree<T>(
  scored: ReadonlyArray<{ value: T; score: number; why: string }>,
): Pick<T>[] {
  return [...scored]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map(({ value, why }) => ({ value, why }));
}
