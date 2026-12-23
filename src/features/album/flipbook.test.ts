import { describe, expect, it } from 'vitest';
import { flipbookPlan } from './flipbook.ts';

describe('album flipbook', () => {
  it('shows every page once and turns pages after the cover', () => {
    const plan = flipbookPlan(12, null);
    expect(plan.shots).toHaveLength(12);
    expect(plan.shots[0]!.transition).toBe('fade');
    expect(plan.shots.slice(1).every((s) => s.transition === 'pageturn')).toBe(true);
    expect(plan.shots.at(-1)!.end).toBe(plan.duration);
  });
});
