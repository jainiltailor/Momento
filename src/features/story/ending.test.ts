import { describe, expect, it } from 'vitest';
import { bestOpener, buildPlan, finishPlan, type StoryMedia, type StoryOptions } from './plan.ts';

const media: StoryMedia[] = Array.from({ length: 8 }, (_, i) => ({
  id: `p${i}`,
  kind: 'image',
  takenAt: 1_700_000_000_000 + i * 3600e3,
  score: i === 5 ? 95 : 40 + i,
}));
const o = (x: Partial<StoryOptions> = {}): StoryOptions => ({
  variant: 'beat',
  vibe: 'energetic',
  length: 12,
  fit: false,
  text: 'title',
  title: 'Goa',
  subtitle: '2026',
  speed: 1,
  mood: 'clean',
  font: 'bold',
  exclude: [],
  ...x,
});

describe('hook and ending', () => {
  it('opens on the strongest photo unless turned off', () => {
    expect(bestOpener(media, [])).toBe('p5');
    expect(buildPlan(media, null, o()).shots[0]!.items[0]!.id).toBe('p5');
    expect(buildPlan(media, null, o({ design: 'recap' })).shots[0]!.items[0]!.id).toBe('p5');
    expect(buildPlan(media, null, o({ hook: false })).shots[0]!.items[0]!.id).not.toBe('p5');
  });

  it('loops back to the first shot at the end, with no fade to black', () => {
    const plan = buildPlan(media, null, o({ loop: true }));
    expect(plan.loop).toBe(true);
    const last = plan.shots.at(-1)!;
    expect(last.items[0]!.id).toBe(plan.shots[0]!.items[0]!.id);
    expect(last.motion.from).toEqual(plan.shots[0]!.motion.from);
    expect(last.end).toBeCloseTo(plan.duration);
  });

  it('adds a closing card', () => {
    const plan = buildPlan(media, null, o({ endCard: 'see you soon' }));
    const last = plan.shots.at(-1)!;
    expect(last.layout).toBe('card');
    expect(last.card?.title).toBe('see you soon');
    expect(finishPlan(plan, { subtitle: '' })).toBe(plan);
  });

  it('a short version is shorter', () => {
    expect(buildPlan(media, null, o({ length: 10 })).duration).toBeLessThanOrEqual(10.01);
  });
});
