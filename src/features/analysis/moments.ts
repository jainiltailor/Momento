/** Choosing the best few seconds of a video from sampled frames. Pure. */

export interface FrameSample {
  /** Time in seconds. */
  t: number;
  /** Mean absolute difference to the previous sample, 0..255. */
  motion: number;
  sharpness: number;
  brightness: number;
  /** Faces seen at this sample, when checked. */
  faces?: number;
  /** Audio loudness (RMS, 0..1) around this sample, when known. */
  loudness?: number;
}

export interface Moment {
  start: number;
  end: number;
  /** 0..1, relative to the best moment in the same video. */
  score: number;
}

export interface MomentOptions {
  length: number;
  max: number;
  /** Minimum gap between chosen moments, seconds. */
  gap: number;
}

function normaliser(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const lo = sorted[Math.floor(sorted.length * 0.05)] ?? 0;
  const hi = sorted[Math.floor(sorted.length * 0.95)] ?? 1;
  const span = hi - lo || 1;
  return (v: number) => Math.min(1, Math.max(0, (v - lo) / span));
}

/** Interest of each sample, 0..1. */
export function sampleScores(samples: readonly FrameSample[]): number[] {
  if (samples.length === 0) return [];
  const nMotion = normaliser(samples.map((s) => s.motion));
  const nSharp = normaliser(samples.map((s) => Math.log(1 + s.sharpness)));
  const hasLoud = samples.some((s) => s.loudness !== undefined);
  const nLoud = normaliser(samples.map((s) => s.loudness ?? 0));
  return samples.map((s) => {
    const motion = nMotion(s.motion);
    // Some movement is lively; the most extreme shake is often a pan or a fumble.
    const lively = motion > 0.9 ? 0.7 : motion;
    const sharp = nSharp(Math.log(1 + s.sharpness));
    const faces = s.faces ? Math.min(1, 0.6 + 0.2 * s.faces) : 0;
    const loud = hasLoud ? nLoud(s.loudness ?? 0) : 0;
    const dark = s.brightness < 35 ? 0.4 : 1;
    const score = (0.35 * lively + 0.3 * sharp + 0.2 * faces + (hasLoud ? 0.15 * loud : 0)) * dark;
    return score / (hasLoud ? 1 : 0.85);
  });
}

/**
 * Pick up to `max` non-overlapping windows of `length` seconds with the
 * highest total interest. Returned in time order.
 */
export function pickMoments(
  samples: readonly FrameSample[],
  duration: number,
  options: Partial<MomentOptions> = {},
): Moment[] {
  const { length, max, gap } = { length: 3, max: 6, gap: 1, ...options };
  if (duration <= 0 || samples.length === 0) return [];
  if (duration <= length) return [{ start: 0, end: duration, score: 1 }];

  const scores = sampleScores(samples);
  const step = Math.max(0.25, Math.min(1, duration / 240));
  const candidates: Moment[] = [];
  for (let start = 0; start + length <= duration + 1e-6; start += step) {
    const end = start + length;
    let sum = 0;
    let n = 0;
    samples.forEach((s, i) => {
      if (s.t >= start && s.t < end) {
        sum += scores[i]!;
        n += 1;
      }
    });
    if (n > 0) candidates.push({ start, end, score: sum / n });
  }
  candidates.sort((a, b) => b.score - a.score);

  const chosen: Moment[] = [];
  for (const c of candidates) {
    if (chosen.length >= max) break;
    const clash = chosen.some((m) => c.start < m.end + gap && c.end + gap > m.start);
    if (!clash) chosen.push(c);
  }
  const best = chosen[0]?.score || 1;
  return chosen
    .map((m) => ({
      start: round(m.start),
      end: round(Math.min(duration, m.end)),
      score: round(m.score / best),
    }))
    .sort((a, b) => a.start - b.start);
}

const round = (v: number) => Math.round(v * 100) / 100;

/** Sample times spread across the video: about every 0.5 s, at most `maxSamples`. */
export function sampleTimes(duration: number, maxSamples = 120): number[] {
  if (duration <= 0) return [];
  const count = Math.max(2, Math.min(maxSamples, Math.ceil(duration / 0.5)));
  const step = duration / count;
  return Array.from({ length: count }, (_, i) =>
    round(Math.min(duration - 0.05, step * (i + 0.5))),
  );
}
