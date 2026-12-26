import { CLIP_LENGTHS, ENERGY_STEP, type ClipChoice, type MusicAnalysis } from './beats.ts';
import type { Section } from './structure.ts';

/**
 * Music without a song file: the user taps along to their song (playing in
 * Instagram, Spotify or anywhere) or types its BPM, and optionally says
 * when the big moment comes. The video is cut to that beat and exported
 * without sound; the song is added in Instagram afterwards.
 */
export interface TappedBeat {
  bpm: number;
  /** Seconds after the start where the big moment (drop or chorus) comes. */
  drop: number | null;
  /** The song's name, for the Instagram card. */
  song: string;
  /** Where to start the song in Instagram, in seconds. */
  igStart: number;
}

export const MIN_BPM = 50;
export const MAX_BPM = 200;

/** Fold a tempo into 70–180 by doubling or halving, as people tap half or double time. */
export function foldBpm(bpm: number): number {
  let b = bpm;
  while (b > 180) b /= 2;
  while (b < 70) b *= 2;
  return Math.round(b);
}

/**
 * BPM from tap times (ms), using the median gap so one late tap doesn't
 * throw it. Needs at least 4 taps; a pause of over 2 s starts again.
 */
export function bpmFromTaps(times: readonly number[]): number | null {
  let start = 0;
  for (let i = 1; i < times.length; i += 1) if (times[i]! - times[i - 1]! > 2000) start = i;
  const run = times.slice(start);
  if (run.length < 4) return null;
  const gaps = run
    .slice(1)
    .map((t, i) => t - run[i]!)
    .sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)]!;
  if (median <= 0) return null;
  return foldBpm(60000 / median);
}

/** "0:42" or "42" or "1:05" → seconds; null if it isn't a time. */
export function parseTime(text: string): number | null {
  const t = text.trim();
  if (!t) return null;
  const m = /^(\d{1,2}):([0-5]\d)$/.exec(t);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  return null;
}

const PACE = (bpm: number): MusicAnalysis['pace'] =>
  bpm >= 118 ? 'fast' : bpm >= 88 ? 'medium' : 'slow';

/** A beat grid shaped like a song analysis, so the story is cut the same way. */
export function tappedAnalysis(t: TappedBeat, length: number): MusicAnalysis {
  const longest = Math.max(length, ...CLIP_LENGTHS);
  const duration = longest + 2;
  const beat = 60 / t.bpm;
  const beats: number[] = [];
  for (let b = 0; b < duration; b += beat) beats.push(Math.round(b * 1000) / 1000);
  const downbeats = beats.filter((_, i) => i % 4 === 0);
  const drop = t.drop !== null && t.drop > 0 && t.drop < duration ? t.drop : null;
  const energy = Array.from({ length: Math.ceil(duration / ENERGY_STEP) }, (_, i) =>
    drop !== null && i * ENERGY_STEP >= drop ? 0.9 : 0.55,
  );
  const sections: Section[] =
    drop !== null
      ? [
          { start: 0, end: drop, kind: 'build', energy: 0.6, repeat: 0 },
          { start: drop, end: duration, kind: 'drop', energy: 1, repeat: 0 },
        ]
      : [{ start: 0, end: duration, kind: 'verse', energy: 1, repeat: 0 }];
  const reason = 'Starts where you start the song in Instagram';
  const clips: Record<number, ClipChoice> = {};
  for (const l of [...CLIP_LENGTHS, length])
    clips[l] = { bestStart: 0, bestReason: reason, suggestions: [] };
  return {
    duration,
    bpm: t.bpm,
    beatConfidence: 1,
    hasClearBeat: true,
    beats,
    downbeats,
    energy,
    bestStart: 0,
    bestReason: reason,
    sections,
    hits: drop !== null ? [drop] : [],
    suggestions: [],
    clips,
    pace: PACE(t.bpm),
  };
}
