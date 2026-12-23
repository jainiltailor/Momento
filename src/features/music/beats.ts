/**
 * Music analysis on mono samples, with no DOM so it runs in a worker or in
 * tests: onset strength, tempo, beats and downbeats, an energy curve, the
 * song's sections and the best 30 seconds of the whole song.
 */
import { fft } from './fft.ts';
import { analyseStructure, type ClipSuggestion, type Section } from './structure.ts';

export const ANALYSIS_RATE = 22050;
const FRAME = 1024;
const HOP = 512;
export const FRAME_RATE = ANALYSIS_RATE / HOP; // ≈ 43 onset frames per second

export interface MusicAnalysis {
  duration: number;
  bpm: number;
  /** 0..1: how clearly the song has a steady beat. */
  beatConfidence: number;
  hasClearBeat: boolean;
  /** Beat times in seconds. */
  beats: number[];
  /** Times of the first beat of each bar (4/4 assumed). */
  downbeats: number[];
  /** Loudness per ENERGY_STEP seconds, 0..1. */
  energy: number[];
  /** Suggested start of the best clip, on a downbeat. */
  bestStart: number;
  /** Why the suggested start was chosen. */
  bestReason: string;
  /** Intro, verse, chorus… across the whole song. */
  sections: Section[];
  /** Starts of choruses and drops. */
  hits: number[];
  /** The best few clips, best first. */
  suggestions: ClipSuggestion[];
  /** Best start, reason and suggestions for each story length. */
  clips: Record<number, ClipChoice>;
  pace: 'fast' | 'medium' | 'slow';
}

export const ENERGY_STEP = 0.5;

/** Spectral-flux onset strength, normalised to 0..1, one value per hop. */
export function onsetEnvelope(samples: Float32Array): Float32Array {
  const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1);
  const env = new Float32Array(frames);
  const re = new Float32Array(FRAME);
  const im = new Float32Array(FRAME);
  const window = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME);
  const bins = FRAME / 2;
  let prev = new Float32Array(bins);
  let cur = new Float32Array(bins);
  for (let f = 0; f < frames; f += 1) {
    const off = f * HOP;
    for (let i = 0; i < FRAME; i += 1) {
      re[i] = samples[off + i]! * window[i]!;
      im[i] = 0;
    }
    fft(re, im);
    let flux = 0;
    for (let k = 1; k < bins; k += 1) {
      const mag = Math.log1p(100 * Math.hypot(re[k]!, im[k]!));
      cur[k] = mag;
      const d = mag - prev[k]!;
      if (d > 0) flux += d;
    }
    env[f] = flux;
    [prev, cur] = [cur, prev];
  }
  if (frames) env[0] = env[1] ?? 0;
  // Remove the slowly varying part, keep peaks, normalise.
  const out = new Float32Array(frames);
  const half = Math.round(FRAME_RATE * 0.25);
  let sum = 0;
  let count = 0;
  for (let i = 0; i < Math.min(frames, half); i += 1) {
    sum += env[i]!;
    count += 1;
  }
  let max = 0;
  for (let i = 0; i < frames; i += 1) {
    const add = i + half;
    const drop = i - half - 1;
    if (add < frames) {
      sum += env[add]!;
      count += 1;
    }
    if (drop >= 0) {
      sum -= env[drop]!;
      count -= 1;
    }
    const v = Math.max(0, env[i]! - sum / count);
    out[i] = v;
    if (v > max) max = v;
  }
  if (max > 0) for (let i = 0; i < frames; i += 1) out[i] = out[i]! / max;
  return out;
}

/** Tempo from the autocorrelation of the onset envelope, favouring 80–160 BPM. */
export function estimateTempo(env: Float32Array): { bpm: number; confidence: number } {
  const minLag = Math.floor((60 / 200) * FRAME_RATE);
  const maxLag = Math.ceil((60 / 55) * FRAME_RATE);
  const n = env.length;
  if (n < maxLag * 2) return { bpm: 120, confidence: 0 };
  let mean = 0;
  for (const v of env) mean += v;
  mean /= n;
  const ac = new Float32Array(maxLag + 2);
  for (let lag = minLag; lag <= maxLag + 1; lag += 1) {
    let s = 0;
    for (let i = lag; i < n; i += 1) s += (env[i]! - mean) * (env[i - lag]! - mean);
    ac[lag] = s / (n - lag);
  }
  let best = minLag;
  let bestScore = -Infinity;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    const bpm = (60 * FRAME_RATE) / lag;
    // Log-normal preference around 120 BPM; also reward a matching double-period peak.
    const prior = Math.exp(-0.5 * (Math.log2(bpm / 120) / 0.9) ** 2);
    const double = lag * 2 <= maxLag + 1 ? Math.max(0, ac[lag * 2]!) * 0.5 : 0;
    const score = (Math.max(0, ac[lag]!) + double) * prior;
    if (score > bestScore) {
      bestScore = score;
      best = lag;
    }
  }
  // Parabolic interpolation for sub-frame precision.
  const a = ac[best - 1] ?? 0;
  const b = ac[best]!;
  const c = ac[best + 1] ?? 0;
  const denom = a - 2 * b + c;
  const shift = denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom)) : 0;
  const bpm = (60 * FRAME_RATE) / (best + shift);
  // Normalised autocorrelation at the beat period: near 0 for noise, high for a steady beat.
  let variance = 0;
  for (const v of env) variance += (v - mean) ** 2;
  variance /= n;
  const confidence = variance > 1e-9 ? Math.min(1, Math.max(0, b / variance)) : 0;
  return { bpm: Math.round(bpm * 10) / 10, confidence };
}

/**
 * Dynamic-programming beat tracker (Ellis 2007): beats land on strong onsets
 * while keeping close to the tempo.
 */
export function trackBeats(env: Float32Array, bpm: number, tightness = 100): number[] {
  const period = (60 / bpm) * FRAME_RATE;
  const n = env.length;
  if (n === 0) return [];
  const score = new Float32Array(n);
  const back = new Int32Array(n).fill(-1);
  const lo = Math.round(period / 2);
  const hi = Math.round(period * 2);
  for (let t = 0; t < n; t += 1) {
    let best = 0;
    let arg = -1;
    for (let tau = t - hi; tau <= t - lo; tau += 1) {
      if (tau < 0) continue;
      const penalty = -tightness * Math.log((t - tau) / period) ** 2;
      const s = score[tau]! + penalty;
      if (arg < 0 || s > best) {
        best = s;
        arg = tau;
      }
    }
    score[t] = env[t]! + (arg >= 0 ? Math.max(0, best) : 0);
    back[t] = arg >= 0 && best > 0 ? arg : -1;
  }
  // Start from the best score near the end.
  let end = n - 1;
  const tail = Math.max(0, n - Math.round(period));
  for (let t = tail; t < n; t += 1) if (score[t]! > score[end]!) end = t;
  const frames: number[] = [];
  for (let t = end; t >= 0; t = back[t]!) {
    frames.push(t);
    if (back[t]! < 0) break;
  }
  frames.reverse();
  // Fill gaps at the start the tracker didn't reach.
  while (frames.length && frames[0]! - period > 0) frames.unshift(Math.round(frames[0]! - period));
  return frames.map((f) => round3((f * HOP + FRAME / 2) / ANALYSIS_RATE));
}

/** First beat of each bar: the phase (of 4) whose beats have the strongest onsets. */
export function findDownbeats(beats: readonly number[], env: Float32Array): number[] {
  if (beats.length < 4) return [...beats];
  const strength = (t: number) => {
    const f = Math.round((t * ANALYSIS_RATE - FRAME / 2) / HOP);
    let m = 0;
    for (let i = f - 1; i <= f + 1; i += 1) m = Math.max(m, env[i] ?? 0);
    return m;
  };
  let bestPhase = 0;
  let bestSum = -1;
  for (let phase = 0; phase < 4; phase += 1) {
    let sum = 0;
    for (let i = phase; i < beats.length; i += 4) sum += strength(beats[i]!);
    if (sum > bestSum) {
      bestSum = sum;
      bestPhase = phase;
    }
  }
  return beats.filter((_, i) => i % 4 === bestPhase % 4);
}

/** RMS loudness per step, smoothed and normalised to 0..1. */
export function energyCurve(
  samples: Float32Array,
  rate = ANALYSIS_RATE,
  step = ENERGY_STEP,
): number[] {
  const size = Math.round(rate * step);
  const out: number[] = [];
  for (let i = 0; i < samples.length; i += size) {
    let s = 0;
    const end = Math.min(samples.length, i + size);
    for (let j = i; j < end; j += 2) s += samples[j]! * samples[j]!;
    out.push(Math.sqrt(s / Math.max(1, (end - i) / 2)));
  }
  const smooth = out.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let k = i - 2; k <= i + 2; k += 1) {
      if (k >= 0 && k < out.length) {
        s += out[k]!;
        n += 1;
      }
    }
    return s / n;
  });
  const max = Math.max(1e-9, ...smooth);
  return smooth.map((v) => round3(v / max));
}

/**
 * Best clip start: the window with the highest average energy (the chorus or
 * drop, usually), snapped to a downbeat. Skips the first few seconds of
 * intros when there's a choice.
 */
export function bestWindow(
  energy: readonly number[],
  duration: number,
  length: number,
  downbeats: readonly number[],
): number {
  if (duration <= length) return 0;
  const steps = Math.round(length / ENERGY_STEP);
  let best = 0;
  let bestScore = -Infinity;
  for (let i = 0; i + steps <= energy.length; i += 1) {
    let s = 0;
    for (let k = i; k < i + steps; k += 1) s += energy[k]!;
    const start = i * ENERGY_STEP;
    const introPenalty = start < 5 ? 0.02 * steps : 0;
    if (s - introPenalty > bestScore) {
      bestScore = s - introPenalty;
      best = start;
    }
  }
  return snapToBeat(best, downbeats, Math.max(0, duration - length));
}

/** The beat nearest to t, not later than `max`. */
export function snapToBeat(t: number, beats: readonly number[], max = Infinity): number {
  let best = t;
  let dist = Infinity;
  for (const b of beats) {
    if (b > max) break;
    const d = Math.abs(b - t);
    if (d < dist) {
      dist = d;
      best = b;
    }
  }
  return round3(Math.min(best, max));
}

export function paceOf(bpm: number, energyMean: number): MusicAnalysis['pace'] {
  if (bpm >= 118 && energyMean > 0.35) return 'fast';
  if (bpm < 90 || energyMean < 0.25) return 'slow';
  return 'medium';
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export const CLIP_LENGTH = 30;
/** Story lengths a user can choose, in seconds. */
export const CLIP_LENGTHS = [15, 30, 60, 90] as const;

export interface ClipChoice {
  bestStart: number;
  bestReason: string;
  suggestions: ClipSuggestion[];
}

export function analyseMusic(samples: Float32Array, clipLength = CLIP_LENGTH): MusicAnalysis {
  const duration = samples.length / ANALYSIS_RATE;
  const env = onsetEnvelope(samples);
  const { bpm, confidence } = estimateTempo(env);
  const beats = confidence > 0.05 ? trackBeats(env, bpm) : [];
  const downbeats = findDownbeats(beats, env);
  const energy = energyCurve(samples);
  const hasClearBeat = confidence >= 0.25 && beats.length >= 8;
  const lengths = [clipLength, ...CLIP_LENGTHS.filter((l) => l !== clipLength)];
  const structure = analyseStructure(
    samples,
    ANALYSIS_RATE,
    hasClearBeat ? downbeats : [],
    lengths,
  );
  const grid = downbeats.length ? downbeats : beats;
  const choose = (length: number): ClipChoice => {
    const max = Math.max(0, duration - length);
    const snap = (t: number) => (grid.length ? snapToBeat(t, grid, max) : round3(Math.min(t, max)));
    const suggestions = (structure.byLength[length] ?? []).map((sg) => ({
      ...sg,
      start: snap(sg.start),
    }));
    const top = suggestions[0];
    return {
      bestStart: top ? top.start : bestWindow(energy, duration, length, grid),
      bestReason: top?.reason ?? 'The liveliest part',
      suggestions,
    };
  };
  const clips: Record<number, ClipChoice> = {};
  for (const l of lengths) clips[l] = choose(l);
  const { bestStart, bestReason, suggestions } = clips[clipLength]!;
  const mean = energy.reduce((a, b) => a + b, 0) / Math.max(1, energy.length);
  return {
    duration: round3(duration),
    bpm,
    beatConfidence: round3(confidence),
    hasClearBeat,
    beats,
    downbeats,
    energy,
    bestStart,
    bestReason,
    clips,
    sections: structure.sections,
    hits: structure.hits,
    suggestions,
    pace: hasClearBeat ? paceOf(bpm, mean) : 'slow',
  };
}
