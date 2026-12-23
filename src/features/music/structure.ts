/**
 * Song structure: splits a song into sections (intro, verse, build, chorus,
 * drop, bridge, outro) and picks the best part of the whole song for a clip.
 *
 * How it works, on mono samples at ANALYSIS_RATE:
 * 1. Per analysis frame: a 12-note chroma (harmony), loudness and brightness.
 * 2. Frames are grouped into units: bars when the song has a clear beat,
 *    otherwise 2-second blocks.
 * 3. A self-similarity matrix between units shows where the song changes
 *    (novelty along the diagonal) and which parts repeat (choruses).
 * 4. Sections get a label from their loudness, how much they repeat and how
 *    they rise or fall.
 * 5. Every phrase-aligned window of the clip length is scored on the whole
 *    song's shape: loud, repeated parts, a lead-in into the chorus or drop,
 *    starting and ending on section edges, and no intro, outro or silence.
 */
import { fft } from './fft.ts';

const FRAME = 4096;
const HOP = 2048;

export type SectionKind = 'intro' | 'verse' | 'build' | 'chorus' | 'drop' | 'bridge' | 'outro';

export interface Section {
  start: number;
  end: number;
  kind: SectionKind;
  /** Mean loudness 0..1, relative to the loudest section. */
  energy: number;
  /** 0..1: how much of this section's harmony repeats elsewhere in the song. */
  repeat: number;
}

export interface ClipSuggestion {
  start: number;
  /** Short label for a button, e.g. "Chorus". */
  label: string;
  /** Why this part, e.g. "Builds into the chorus at 1:04". */
  reason: string;
  score: number;
}

export interface SongStructure {
  sections: Section[];
  /** Big moments: starts of drops and choruses, in seconds. */
  hits: number[];
  /** Best first, up to three, at least 10 s apart; for the first clip length asked for. */
  suggestions: ClipSuggestion[];
  /** The same, for every clip length asked for. */
  byLength: Record<number, ClipSuggestion[]>;
}

interface FrameFeatures {
  chroma: Float32Array[];
  loud: Float32Array;
  bright: Float32Array;
  rate: number;
}

/** Chroma, loudness and spectral centroid per frame. */
export function frameFeatures(samples: Float32Array, sampleRate: number): FrameFeatures {
  const frames = Math.max(0, Math.floor((samples.length - FRAME) / HOP) + 1);
  const re = new Float32Array(FRAME);
  const im = new Float32Array(FRAME);
  const win = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i += 1) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME);
  const binHz = sampleRate / FRAME;
  const lo = Math.max(1, Math.floor(65 / binHz));
  const hi = Math.min(FRAME / 2 - 1, Math.ceil(5000 / binHz));
  const pitchClass = new Int8Array(FRAME / 2);
  for (let k = lo; k <= hi; k += 1) {
    const midi = 69 + 12 * Math.log2((k * binHz) / 440);
    pitchClass[k] = ((Math.round(midi) % 12) + 12) % 12;
  }
  const chroma: Float32Array[] = [];
  const loud = new Float32Array(frames);
  const bright = new Float32Array(frames);
  for (let f = 0; f < frames; f += 1) {
    const off = f * HOP;
    let energy = 0;
    for (let i = 0; i < FRAME; i += 1) {
      const v = samples[off + i]!;
      energy += v * v;
      re[i] = v * win[i]!;
      im[i] = 0;
    }
    fft(re, im);
    const c = new Float32Array(12);
    let total = 0;
    let weighted = 0;
    for (let k = 1; k < FRAME / 2; k += 1) {
      const mag = Math.hypot(re[k]!, im[k]!);
      total += mag;
      weighted += mag * k;
      if (k >= lo && k <= hi) c[pitchClass[k]!]! += mag * mag;
    }
    chroma.push(c);
    loud[f] = Math.sqrt(energy / FRAME);
    bright[f] = total > 0 ? (weighted / total) * binHz : 0;
  }
  return { chroma, loud, bright, rate: sampleRate / HOP };
}

interface Unit {
  start: number;
  end: number;
  chroma: Float32Array;
  loud: number;
  bright: number;
}

function normalise(v: Float32Array): Float32Array {
  let n = 0;
  for (const x of v) n += x * x;
  n = Math.sqrt(n);
  if (n > 0) for (let i = 0; i < v.length; i += 1) v[i] = v[i]! / n;
  return v;
}

/** Group frames into units between the given boundaries (bars, or fixed blocks). */
function toUnits(f: FrameFeatures, edges: readonly number[]): Unit[] {
  const units: Unit[] = [];
  for (let u = 0; u + 1 < edges.length; u += 1) {
    const a = Math.floor(edges[u]! * f.rate);
    const b = Math.max(a + 1, Math.floor(edges[u + 1]! * f.rate));
    const chroma = new Float32Array(12);
    let loud = 0;
    let bright = 0;
    let n = 0;
    for (let i = a; i < b && i < f.chroma.length; i += 1) {
      const c = f.chroma[i]!;
      for (let k = 0; k < 12; k += 1) chroma[k]! += Math.sqrt(c[k]!);
      loud += f.loud[i]!;
      bright += f.bright[i]!;
      n += 1;
    }
    if (n === 0) continue;
    units.push({
      start: edges[u]!,
      end: edges[u + 1]!,
      chroma: normalise(chroma),
      loud: loud / n,
      bright: bright / n,
    });
  }
  return units;
}

/** Unit edges: bars when they are a sensible length, else 2-second blocks. */
export function unitEdges(duration: number, downbeats: readonly number[]): number[] {
  const bars = downbeats.filter((t) => t >= 0 && t < duration);
  if (bars.length >= 8) {
    const gaps = bars.slice(1).map((t, i) => t - bars[i]!);
    const median = [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length / 2)]!;
    if (median >= 0.9 && median <= 4.5) {
      const edges = [...bars];
      // Cover the song's start and end with partial units.
      if (edges[0]! > 0.3) edges.unshift(0);
      else edges[0] = 0;
      if (duration - edges.at(-1)! > 0.3) edges.push(duration);
      else edges[edges.length - 1] = duration;
      return edges;
    }
  }
  const edges: number[] = [];
  for (let t = 0; t < duration - 0.5; t += 2) edges.push(t);
  edges.push(duration);
  return edges;
}

function similarity(a: Unit, b: Unit, brightScale: number): number {
  let dot = 0;
  for (let k = 0; k < 12; k += 1) dot += a.chroma[k]! * b.chroma[k]!;
  const timbre = 1 - Math.min(1, Math.abs(a.bright - b.bright) / brightScale);
  const level = 1 - Math.min(1, Math.abs(a.loud - b.loud) * 2);
  return 0.6 * dot + 0.25 * timbre + 0.15 * level;
}

const mean = (v: ArrayLike<number>) => {
  let s = 0;
  for (let i = 0; i < v.length; i += 1) s += v[i]!;
  return v.length ? s / v.length : 0;
};

/** Section boundaries (unit indices) from novelty peaks of the similarity matrix. */
function boundaries(S: Float32Array[], loud: readonly number[]): number[] {
  const n = S.length;
  const k = Math.min(8, Math.max(2, Math.floor(n / 12)));
  const nov = new Float32Array(n);
  for (let i = 0; i < n; i += 1) {
    let s = 0;
    let w = 0;
    for (let a = -k; a < k; a += 1) {
      for (let b = -k; b < k; b += 1) {
        const x = i + a;
        const y = i + b;
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const sign = a < 0 === b < 0 ? 1 : -1;
        const g = Math.exp(-((a + 0.5) ** 2 + (b + 0.5) ** 2) / (k * k));
        s += sign * g * S[x]![y]!;
        w += g;
      }
    }
    // Loudness steps make clear section changes too (a drop, a quiet bridge).
    const before = mean(loud.slice(Math.max(0, i - 2), i));
    const after = mean(loud.slice(i, Math.min(n, i + 2)));
    nov[i] = Math.max(0, w > 0 ? s / w : 0) + (i > 1 ? Math.abs(after - before) * 0.8 : 0);
  }
  const m = mean(nov);
  let sd = 0;
  for (const v of nov) sd += (v - m) ** 2;
  sd = Math.sqrt(sd / Math.max(1, n));
  const minGap = Math.max(4, Math.round(n / 24));
  const peaks: Array<{ i: number; v: number }> = [];
  for (let i = 2; i < n - 2; i += 1) {
    const v = nov[i]!;
    if (v < m + 0.4 * sd) continue;
    let isPeak = true;
    for (let d = -2; d <= 2; d += 1) if (d !== 0 && nov[i + d]! > v) isPeak = false;
    if (isPeak) peaks.push({ i, v });
  }
  // Strongest first, keeping peaks apart.
  peaks.sort((a, b) => b.v - a.v);
  const chosen: number[] = [];
  for (const p of peaks) if (chosen.every((c) => Math.abs(c - p.i) >= minGap)) chosen.push(p.i);
  return [0, ...chosen.sort((a, b) => a - b), n];
}

/** How strongly each unit's 4-unit phrase repeats elsewhere (away from itself). */
function repetition(S: Float32Array[]): Float32Array {
  const n = S.length;
  const rep = new Float32Array(n);
  const L = Math.min(4, Math.max(1, Math.floor(n / 8)));
  for (let i = 0; i < n; i += 1) {
    let best = 0;
    for (let j = 0; j < n; j += 1) {
      if (Math.abs(i - j) < Math.max(4, L * 2)) continue;
      let s = 0;
      let c = 0;
      for (let d = 0; d < L; d += 1) {
        if (i + d >= n || j + d >= n) break;
        s += S[i + d]![j + d]!;
        c += 1;
      }
      if (c && s / c > best) best = s / c;
    }
    rep[i] = best;
  }
  return rep;
}

function label(raw: Array<Omit<Section, 'kind'> & { slope: number; bright: number }>): Section[] {
  const n = raw.length;
  const reps = raw.map((r) => r.repeat).sort((a, b) => a - b);
  const repHigh = reps[Math.floor(n * 0.55)] ?? 1;
  const out: Section[] = raw.map((r) => ({
    start: r.start,
    end: r.end,
    energy: r.energy,
    repeat: r.repeat,
    kind: 'verse' as SectionKind,
  }));
  let peaks = 0;
  for (let i = 0; i < n; i += 1) {
    const r = raw[i]!;
    const prev = raw[i - 1];
    const jump = prev ? r.energy - prev.energy : 0;
    // A drop comes out of a quiet breakdown; a chorus out of a fuller verse.
    if (r.energy >= 0.78 && jump >= 0.4 && (prev?.energy ?? 1) <= 0.5) {
      out[i]!.kind = 'drop';
      peaks += 1;
    } else if (r.energy >= 0.68 && (r.repeat >= repHigh || r.energy >= 0.9)) {
      out[i]!.kind = 'chorus';
      peaks += 1;
    }
  }
  // A song's high points share one name: the kind the first one got.
  const firstPeak = out.find((x) => x.kind === 'chorus' || x.kind === 'drop');
  if (firstPeak)
    for (const x of out) if (x.kind === 'chorus' || x.kind === 'drop') x.kind = firstPeak.kind;
  // No clear chorus: the loudest section is the high point.
  if (peaks === 0 && n > 0) {
    let best = 0;
    for (let i = 1; i < n; i += 1) if (raw[i]!.energy > raw[best]!.energy) best = i;
    if (raw[best]!.energy > 0.5) out[best]!.kind = 'chorus';
  }
  const isPeak = (i: number) => out[i]?.kind === 'chorus' || out[i]?.kind === 'drop';
  for (let i = 0; i < n; i += 1) {
    if (isPeak(i)) continue;
    const r = raw[i]!;
    if (i === 0 && r.energy < 0.6 && n > 2) out[i]!.kind = 'intro';
    else if (i === n - 1 && n > 2 && (r.energy < 0.6 || r.slope < -0.2)) out[i]!.kind = 'outro';
    else if (isPeak(i + 1) && r.slope > 0.08 && r.end - r.start <= 20) out[i]!.kind = 'build';
    else if (
      r.energy < 0.5 &&
      out.slice(0, i).some((s) => s.kind === 'chorus' || s.kind === 'drop')
    )
      out[i]!.kind = 'bridge';
  }
  // Neighbouring sections of the same kind read as one.
  const merged: Section[] = [];
  for (const s of out) {
    const last = merged.at(-1);
    if (last && last.kind === s.kind) {
      const a = last.end - last.start;
      const b = s.end - s.start;
      last.energy = (last.energy * a + s.energy * b) / (a + b);
      last.repeat = (last.repeat * a + s.repeat * b) / (a + b);
      last.end = s.end;
    } else merged.push({ ...s });
  }
  return merged;
}

const NAMES: Record<SectionKind, string> = {
  intro: 'Intro',
  verse: 'Verse',
  build: 'Build-up',
  chorus: 'Chorus',
  drop: 'Drop',
  bridge: 'Bridge',
  outro: 'Outro',
};
export const sectionName = (k: SectionKind) => NAMES[k];

export function formatTime(t: number): string {
  const s = Math.max(0, Math.round(t));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

const isPeakKind = (k: SectionKind) => k === 'chorus' || k === 'drop';

/** Score every phrase-aligned window and describe the best few. */
export function suggestClips(
  sections: readonly Section[],
  unitStarts: readonly number[],
  unitLoud: readonly number[],
  duration: number,
  length: number,
): ClipSuggestion[] {
  if (duration <= length + 0.5) {
    const peak = sections.find((s) => isPeakKind(s.kind));
    return [
      {
        start: 0,
        label: 'Whole song',
        reason: peak
          ? `The whole song, with the ${NAMES[peak.kind].toLowerCase()} at ${formatTime(peak.start)}`
          : 'The whole song',
        score: 1,
      },
    ];
  }
  const maxLoud = Math.max(1e-9, ...unitLoud);
  const sectionAt = (t: number) =>
    sections.find((s) => t >= s.start && t < s.end) ?? sections.at(-1)!;
  const overlap = (a0: number, a1: number, b0: number, b1: number) =>
    Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
  const edges = sections.map((s) => s.start);
  const nearEdge = (t: number, tol: number) => edges.some((e) => Math.abs(e - t) <= tol);

  const scored: ClipSuggestion[] = [];
  for (let u = 0; u < unitStarts.length; u += 1) {
    const start = unitStarts[u]!;
    if (start > duration - length) break;
    const end = start + length;
    let loud = 0;
    let silent = 0;
    let count = 0;
    for (let k = u; k < unitStarts.length && unitStarts[k]! < end; k += 1) {
      const l = unitLoud[k]! / maxLoud;
      loud += l;
      if (l < 0.12) silent += 1;
      count += 1;
    }
    loud /= Math.max(1, count);
    let peakCover = 0;
    let edgeCover = 0;
    let firstPeak: Section | undefined;
    for (const s of sections) {
      const o = overlap(start, end, s.start, s.end);
      if (isPeakKind(s.kind)) {
        peakCover += o;
        if (!firstPeak && s.start >= start - 0.1 && s.start < end - 6) firstPeak = s;
      }
      if (s.kind === 'intro' || s.kind === 'outro') edgeCover += o;
    }
    peakCover /= length;
    edgeCover /= length;
    const here = sectionAt(start + 0.01);
    // A lead-in: the window opens a few bars before the chorus or drop arrives.
    const leadIn = firstPeak ? firstPeak.start - start : -1;
    const leadBonus = leadIn >= 1.5 && leadIn <= 10 ? 0.16 : leadIn >= 0 && leadIn < 1.5 ? 0.1 : 0;
    const startEdge = nearEdge(start, 0.3) ? 0.08 : 0;
    const endEdge = nearEdge(end, 1.2) || end >= duration - 0.5 ? 0.05 : 0;
    const hasDrop = sections.some(
      (s) => s.kind === 'drop' && s.start >= start && s.start < end - 3,
    );
    const score =
      0.38 * loud +
      0.32 * peakCover +
      leadBonus +
      startEdge +
      endEdge +
      (hasDrop ? 0.08 : 0) -
      0.3 * edgeCover -
      0.6 * (silent / Math.max(1, count)) -
      (here.kind === 'outro' ? 0.2 : 0);

    // "Chorus 2" names the second chorus of the song.
    const nth = (sec: Section) => {
      const same = sections.filter((x) => x.kind === sec.kind);
      const i = same.indexOf(sec) + 1;
      return same.length > 1 ? `${NAMES[sec.kind]} ${i}` : NAMES[sec.kind];
    };
    const lower = (sec: Section) => NAMES[sec.kind].toLowerCase();
    let reason: string;
    let labelText: string;
    if (firstPeak && leadIn >= 1.5) {
      reason = `Builds into the ${lower(firstPeak)} at ${formatTime(firstPeak.start)}`;
      labelText = `Into ${nth(firstPeak)}`;
    } else if (isPeakKind(here.kind) && start - here.start <= 1.5) {
      reason = `Starts on the ${lower(here)} at ${formatTime(here.start)}`;
      labelText = nth(here);
    } else if (firstPeak) {
      reason = `Starts on the ${lower(firstPeak)} at ${formatTime(firstPeak.start)}`;
      labelText = nth(firstPeak);
    } else if (isPeakKind(here.kind)) {
      reason = `Inside the ${lower(here)}, from ${formatTime(start)}`;
      labelText = `${nth(here)}, later`;
    } else {
      reason = `The ${lower(here)} from ${formatTime(start)}`;
      labelText = `${NAMES[here.kind]} at ${formatTime(start)}`;
    }
    scored.push({ start, label: labelText, reason, score });
  }
  scored.sort((a, b) => b.score - a.score);
  const picked: ClipSuggestion[] = [];
  for (const s of scored) {
    if (picked.length >= 3) break;
    if (picked.every((p) => Math.abs(p.start - s.start) >= 10)) picked.push(s);
  }
  // Labels stay unique: a second pick inside the same part names its time.
  const used = new Set<string>();
  for (const p of picked) {
    if (used.has(p.label)) {
      const first = picked.find((q) => q !== p && q.label === p.label)!;
      p.label = `${p.label.replace(/, later$/, '')} (${p.start < first.start ? 'earlier' : 'later'})`;
    }
    used.add(p.label);
  }
  return picked;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

export function analyseStructure(
  samples: Float32Array,
  sampleRate: number,
  downbeats: readonly number[],
  clipLength: number | readonly number[],
): SongStructure {
  const lengths = typeof clipLength === 'number' ? [clipLength] : [...clipLength];
  const duration = samples.length / sampleRate;
  const features = frameFeatures(samples, sampleRate);
  const units = toUnits(features, unitEdges(duration, downbeats));
  if (units.length < 4) {
    const sections: Section[] = [{ start: 0, end: duration, kind: 'verse', energy: 1, repeat: 0 }];
    const suggestions = [{ start: 0, label: 'Start', reason: 'The start of the song', score: 0 }];
    return {
      sections,
      hits: [],
      suggestions,
      byLength: Object.fromEntries(lengths.map((l) => [l, suggestions])),
    };
  }
  const brights = units.map((u) => u.bright).sort((a, b) => a - b);
  const brightScale = Math.max(
    200,
    (brights[Math.floor(brights.length * 0.9)]! - brights[Math.floor(brights.length * 0.1)]!) * 1.5,
  );
  const S = units.map((a) => Float32Array.from(units, (b) => similarity(a, b, brightScale)));
  const maxLoud = Math.max(1e-9, ...units.map((u) => u.loud));
  const loudN = units.map((u) => u.loud / maxLoud);
  const cuts = boundaries(S, loudN);
  const rep = repetition(S);

  const raw = [];
  let maxE = 1e-9;
  for (let s = 0; s + 1 < cuts.length; s += 1) {
    const a = cuts[s]!;
    const b = cuts[s + 1]!;
    const slice = loudN.slice(a, b);
    const e = mean(slice);
    maxE = Math.max(maxE, e);
    const half = Math.max(1, Math.floor(slice.length / 2));
    raw.push({
      start: round3(units[a]!.start),
      end: round3(units[b - 1]!.end),
      energy: e,
      repeat: mean(rep.slice(a, b)),
      slope: mean(slice.slice(half)) - mean(slice.slice(0, half)),
      bright: mean(units.slice(a, b).map((u) => u.bright)) / brightScale,
    });
  }
  for (const r of raw) r.energy = round3(r.energy / maxE);
  const sections = label(raw);
  const hits = sections.filter((s) => isPeakKind(s.kind) && s.start > 0).map((s) => s.start);
  const starts = units.map((u) => u.start);
  const louds = units.map((u) => u.loud);
  const byLength: Record<number, ClipSuggestion[]> = {};
  for (const l of lengths) byLength[l] = suggestClips(sections, starts, louds, duration, l);
  return { sections, hits, suggestions: byLength[lengths[0]!]!, byLength };
}
