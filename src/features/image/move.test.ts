import { describe, expect, it } from 'vitest';
import { moveLength, movePlan } from './move.ts';

describe('make it move', () => {
  it('makes a single story 5 to 7 seconds long', () => {
    expect(moveLength(1, 3)).toBe(5);
    expect(moveLength(1, 6)).toBe(6);
    expect(moveLength(1, 12)).toBe(7);
    expect(movePlan(1, 'in', 6, null).duration).toBe(6);
  });

  it('pushes in by default and fills the 9:16 frame', () => {
    const [shot] = movePlan(1, 'in', 6, null).shots;
    expect(shot!.motion.to.scale).toBeGreaterThan(shot!.motion.from.scale);
    expect(shot!.fit).toBe('cover');
    expect(shot!.items[0]!.id).toBe('frame-0');
  });

  it('gives each frame of a set its own shot, in order', () => {
    const plan = movePlan(3, 'pan', 6, null);
    expect(plan.shots.map((s) => s.items[0]!.id)).toEqual(['frame-0', 'frame-1', 'frame-2']);
    expect(plan.duration).toBe(7.5);
    expect(plan.shots.at(-1)!.end).toBe(plan.duration);
  });
});
