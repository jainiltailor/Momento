import { describe, expect, it } from 'vitest';
import { fft } from './fft.ts';
import { analyseMusic, ANALYSIS_RATE, bestWindow, snapToBeat } from './beats.ts';

/** A drum-like click track: decaying 60 Hz + noise bursts on each beat, accented downbeats. */
function clickTrack(
  bpm: number,
  seconds: number,
  opts: { offset?: number; loud?: [number, number] } = {},
) {
  const out = new Float32Array(Math.round(seconds * ANALYSIS_RATE));
  const period = 60 / bpm;
  let seed = 7;
  const noise = () => {
    seed = (seed * 1103515245 + 12345) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };
  let beat = 0;
  for (let t = opts.offset ?? 0.1; t < seconds; t += period, beat += 1) {
    const start = Math.round(t * ANALYSIS_RATE);
    const inLoud = opts.loud && t >= opts.loud[0] && t < opts.loud[1];
    const amp = (beat % 4 === 0 ? 1 : 0.55) * (opts.loud ? (inLoud ? 1 : 0.3) : 1);
    for (let i = 0; i < ANALYSIS_RATE * 0.12 && start + i < out.length; i += 1) {
      const env = Math.exp(-i / (ANALYSIS_RATE * 0.03));
      out[start + i]! +=
        amp * env * (0.7 * Math.sin((2 * Math.PI * 60 * i) / ANALYSIS_RATE) + 0.3 * noise());
    }
  }
  for (let i = 0; i < out.length; i += 1) out[i]! += 0.01 * noise();
  return out;
}

describe('fft', () => {
  it('finds a pure tone in the right bin', () => {
    const n = 64;
    const re = Float32Array.from({ length: n }, (_, i) => Math.cos((2 * Math.PI * 5 * i) / n));
    const im = new Float32Array(n);
    fft(re, im);
    const mags = Array.from(re, (r, i) => Math.hypot(r, im[i]!));
    expect(mags.indexOf(Math.max(...mags.slice(0, n / 2)))).toBe(5);
  });
});

describe('analyseMusic', () => {
  it.each([90, 120, 128, 150])('finds %i BPM and beats on the clicks', (bpm) => {
    const a = analyseMusic(clickTrack(bpm, 40));
    expect(a.bpm).toBeGreaterThan(bpm * 0.97);
    expect(a.bpm).toBeLessThan(bpm * 1.03);
    expect(a.hasClearBeat).toBe(true);
    const period = 60 / bpm;
    const gaps = a.beats.slice(1).map((b, i) => b - a.beats[i]!);
    const median = [...gaps].sort((x, y) => x - y)[Math.floor(gaps.length / 2)]!;
    expect(median).toBeCloseTo(period, 1);
    // Beats sit on clicks: within 35 ms of a multiple of the period from the first click.
    const off = a.beats.map((b) => {
      const k = Math.round((b - 0.1) / period);
      return Math.abs(b - 0.1 - k * period);
    });
    expect(off.filter((d) => d < 0.035).length / off.length).toBeGreaterThan(0.9);
  });

  it('finds the accented first beat of each bar', () => {
    const bpm = 120;
    const a = analyseMusic(clickTrack(bpm, 30));
    const bar = (4 * 60) / bpm;
    for (const d of a.downbeats.slice(1, -1)) {
      const k = Math.round((d - 0.1) / bar);
      expect(Math.abs(d - 0.1 - k * bar)).toBeLessThan(0.05);
    }
  });

  it('suggests the loud section as the best 30 seconds', () => {
    const a = analyseMusic(clickTrack(124, 90, { loud: [45, 80] }));
    expect(a.bestStart).toBeGreaterThanOrEqual(42);
    expect(a.bestStart).toBeLessThanOrEqual(52);
    expect(a.pace).not.toBe('slow');
  });

  it('reports no clear beat for noise and silence', () => {
    let seed = 1;
    const noise = Float32Array.from({ length: ANALYSIS_RATE * 20 }, () => {
      seed = (seed * 1103515245 + 12345) >>> 0;
      return ((seed / 4294967296) * 2 - 1) * 0.3;
    });
    expect(analyseMusic(noise).hasClearBeat).toBe(false);
    expect(analyseMusic(new Float32Array(ANALYSIS_RATE * 10)).hasClearBeat).toBe(false);
  });
});

describe('windows', () => {
  it('starts at 0 when the song is shorter than the clip and snaps to beats', () => {
    expect(bestWindow([1, 1], 20, 30, [])).toBe(0);
    expect(snapToBeat(10.2, [9, 10, 11])).toBe(10);
    expect(snapToBeat(10.9, [9, 10, 11], 10.5)).toBe(10);
  });
});
