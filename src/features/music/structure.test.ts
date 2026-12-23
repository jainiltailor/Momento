import { describe, expect, it } from 'vitest';
import { analyseMusic, ANALYSIS_RATE } from './beats.ts';
import { formatTime, unitEdges } from './structure.ts';

const R = ANALYSIS_RATE;
const NOTE: Record<string, number[]> = {
  Am: [220, 261.63, 329.63],
  C: [261.63, 329.63, 392],
  G: [196, 246.94, 293.66],
  F: [174.61, 220, 261.63],
  Dm: [146.83, 174.61, 220],
  E: [164.81, 207.65, 246.94],
};

interface Part {
  len: number;
  chords: string[];
  level: number;
  drums: 0 | 1 | 2;
  /** Level at the end, for builds and fades. */
  to?: number;
}

/** A small synthetic song at 120 BPM: chords (one per bar), kick, snare and hats. */
function song(parts: Part[]): Float32Array {
  const total = parts.reduce((a, p) => a + p.len, 0);
  const out = new Float32Array(Math.round(total * R));
  let t0 = 0;
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (const p of parts) {
    const n0 = Math.round(t0 * R);
    const n1 = Math.round((t0 + p.len) * R);
    for (let n = n0; n < n1; n += 1) {
      const t = n / R;
      const local = t - t0;
      const lvl = p.level + ((p.to ?? p.level) - p.level) * (local / p.len);
      const bar = Math.floor(local / 2);
      const chord = NOTE[p.chords[bar % p.chords.length]!]!;
      let v = 0;
      for (const f of chord)
        v += Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t);
      v *= 0.12 * lvl;
      const beatPos = t % 0.5;
      const beatNo = Math.floor(t / 0.5) % 4;
      if (p.drums >= 1)
        v += Math.exp(-beatPos * 30) * Math.sin(2 * Math.PI * 55 * beatPos) * 0.6 * lvl;
      if (p.drums >= 2) {
        if (beatNo % 2 === 1) v += Math.exp(-beatPos * 25) * rand() * 0.35 * lvl;
        v += Math.exp(-(t % 0.25) * 80) * rand() * 0.12 * lvl;
      }
      out[n] = v;
    }
    t0 += p.len;
  }
  return out;
}

const pop: Part[] = [
  { len: 16, chords: ['Am'], level: 0.25, drums: 0 },
  { len: 24, chords: ['C', 'G'], level: 0.55, drums: 1 },
  { len: 8, chords: ['Dm', 'E'], level: 0.55, drums: 1, to: 0.9 },
  { len: 16, chords: ['F', 'C', 'G', 'Am'], level: 1, drums: 2 },
  { len: 24, chords: ['C', 'G'], level: 0.55, drums: 1 },
  { len: 16, chords: ['F', 'C', 'G', 'Am'], level: 1, drums: 2 },
  { len: 16, chords: ['Dm'], level: 0.3, drums: 0 },
  { len: 16, chords: ['F', 'C', 'G', 'Am'], level: 1, drums: 2 },
  { len: 14, chords: ['Am'], level: 0.4, drums: 0, to: 0.05 },
];
const CHORUS_STARTS = [48, 88, 120];

describe('song structure', () => {
  const a = analyseMusic(song(pop));

  it('finds the choruses', () => {
    const peaks = a.sections.filter((s) => s.kind === 'chorus' || s.kind === 'drop');
    expect(peaks.length).toBeGreaterThanOrEqual(2);
    for (const p of peaks) expect(CHORUS_STARTS.some((c) => Math.abs(c - p.start) <= 4)).toBe(true);
    expect(a.sections[0]!.kind).toBe('intro');
    expect(a.sections.at(-1)!.kind).toBe('outro');
  });

  it('suggests a clip that leads into or starts on a chorus', () => {
    const lead = CHORUS_STARTS.map((c) => c - a.bestStart);
    expect(lead.some((d) => d >= -1 && d <= 10)).toBe(true);
    expect(a.bestReason).toMatch(/chorus|drop/i);
    expect(a.suggestions.length).toBeGreaterThanOrEqual(2);
    expect(a.bestStart).toBeLessThanOrEqual(a.duration - 30);
  });

  it('suggests a clip for every story length', () => {
    for (const l of [15, 30, 60, 90]) {
      const c = a.clips[l]!;
      expect(c.suggestions.length).toBeGreaterThanOrEqual(1);
      expect(c.bestStart + l).toBeLessThanOrEqual(a.duration + 0.01);
    }
    // A short clip still leads into a chorus.
    expect(
      CHORUS_STARTS.some(
        (ch) => ch - a.clips[15]!.bestStart >= -1 && ch - a.clips[15]!.bestStart <= 8,
      ),
    ).toBe(true);
  });

  it('never suggests the intro or the fade-out', () => {
    for (const s of a.suggestions) {
      expect(s.start).toBeGreaterThanOrEqual(10);
      expect(s.start + 30).toBeLessThanOrEqual(a.duration);
    }
  });

  it('spots a drop after a quiet build', () => {
    const edm = analyseMusic(
      song([
        { len: 16, chords: ['Am'], level: 0.3, drums: 1 },
        { len: 16, chords: ['Am', 'F'], level: 0.35, drums: 0, to: 0.5 },
        { len: 24, chords: ['Am', 'F', 'C', 'G'], level: 1, drums: 2 },
        { len: 16, chords: ['Am'], level: 0.3, drums: 1 },
      ]),
    );
    const drop = edm.sections.find((s) => s.kind === 'drop' || s.kind === 'chorus');
    expect(drop).toBeDefined();
    expect(Math.abs(drop!.start - 32)).toBeLessThanOrEqual(4);
    expect(edm.hits.some((h) => Math.abs(h - 32) <= 4)).toBe(true);
  });
});

describe('helpers', () => {
  it('uses bars as units when the beat is clear, else 2 s blocks', () => {
    const bars = Array.from({ length: 20 }, (_, i) => 0.1 + i * 2);
    const e = unitEdges(41, bars);
    expect(e[0]).toBe(0);
    expect(e.at(-1)).toBe(41);
    expect(unitEdges(9, [])).toEqual([0, 2, 4, 6, 8, 9]);
  });

  it('formats times', () => {
    expect(formatTime(64.4)).toBe('1:04');
  });
});
