import { describe, expect, it } from 'vitest';
import { slideshowPlan } from './reel.ts';

describe('carousel as a reel', () => {
  it('shows every slide once, on the beat when there is music', () => {
    const beats = Array.from({ length: 60 }, (_, i) => i * 0.5);
    const plan = slideshowPlan(
      8,
      {
        beats,
        downbeats: beats.filter((_, i) => i % 4 === 0),
        energy: [],
        energyStep: 0.5,
        pace: 'medium',
        hasClearBeat: true,
      },
      20,
    );
    expect(plan.shots.map((s) => s.items[0]!.id)).toEqual(
      Array.from({ length: 8 }, (_, k) => `slide-${k}`),
    );
    for (const s of plan.shots.slice(1)) expect(s.start % 2).toBeCloseTo(0);
    expect(plan.shots.at(-1)!.end).toBe(20);
    expect(plan.shots.every((s) => s.fit === 'frame')).toBe(true);
  });

  it('spaces slides evenly without music', () => {
    const plan = slideshowPlan(4, null, 10);
    expect(plan.shots.map((s) => s.start)).toEqual([0, 2.5, 5, 7.5]);
  });
});
