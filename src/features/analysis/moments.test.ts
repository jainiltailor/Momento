import { describe, expect, it } from 'vitest';
import { pickMoments, sampleTimes, type FrameSample } from './moments.ts';

describe('moments', () => {
  it('spreads sample times and caps their number', () => {
    expect(sampleTimes(10)).toHaveLength(20);
    const long = sampleTimes(600);
    expect(long).toHaveLength(120);
    expect(long[0]).toBeGreaterThan(0);
    expect(long.at(-1)).toBeLessThan(600);
  });

  it('picks the lively, sharp stretch and keeps moments apart', () => {
    const samples: FrameSample[] = sampleTimes(30).map((t) => {
      const action = t >= 12 && t < 16;
      return { t, motion: action ? 30 : 2, sharpness: action ? 400 : 100, brightness: 120 };
    });
    const moments = pickMoments(samples, 30, { length: 3, max: 3 });
    expect(moments).toHaveLength(3);
    const best = moments.find((m) => m.score === 1)!;
    expect(best.start).toBeGreaterThanOrEqual(12);
    expect(best.end).toBeLessThanOrEqual(16.01);
    for (let i = 1; i < moments.length; i += 1) {
      expect(moments[i]!.start).toBeGreaterThanOrEqual(moments[i - 1]!.end + 1 - 1e-6);
    }
  });

  it('returns the whole clip when it is shorter than a moment', () => {
    expect(pickMoments([{ t: 0.5, motion: 1, sharpness: 1, brightness: 100 }], 2)).toEqual([
      { start: 0, end: 2, score: 1 },
    ]);
  });
});
