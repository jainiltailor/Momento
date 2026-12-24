import { describe, expect, it } from 'vitest';
import { buildPlan, type MusicClip, type StoryMedia, type StoryOptions } from './plan.ts';
import { applyTimeline, snapTime, transitionTime, type TimelineOp } from './timeline.ts';

const beats = Array.from({ length: 60 }, (_, i) => Math.round(i * 0.5 * 1000) / 1000);
const music: MusicClip = {
  beats,
  downbeats: beats.filter((_, i) => i % 4 === 0),
  energy: Array(61).fill(0.6),
  energyStep: 0.5,
  pace: 'medium',
  hasClearBeat: true,
};
const media: StoryMedia[] = Array.from({ length: 10 }, (_, i) => ({
  id: `p${i}`,
  kind: i === 3 ? 'video' : 'image',
  takenAt: 1_700_000_000_000 + i * 60_000,
  score: 60 + i,
  duration: i === 3 ? 6 : undefined,
}));
const options: StoryOptions = {
  variant: 'beat',
  vibe: 'cinematic',
  length: 20,
  fit: false,
  text: 'title',
  title: 'Goa',
  subtitle: '',
  speed: 1,
  mood: 'clean',
  font: 'serif',
  exclude: [],
};
const base = buildPlan(media, music, options);
const run = (ops: TimelineOp[]) => applyTimeline(base, ops, { p3: 6 }).plan;

describe('timeline edits', () => {
  it('keeps the music on the plan for drawing', () => {
    expect(base.music?.beats.length).toBeGreaterThan(10);
    expect(base.shots.length).toBeGreaterThan(4);
  });

  it('moves a cut, keeping shots joined and at least the minimum length', () => {
    const at = base.shots[2]!.start;
    const p = run([{ type: 'cut', index: 2, time: at + 0.5 }]);
    expect(p.shots[2]!.start).toBeCloseTo(at + 0.5);
    expect(p.shots[1]!.end).toBe(p.shots[2]!.start);
    // Far past the next cut: stops short of it.
    const q = run([{ type: 'cut', index: 2, time: 999 }]);
    expect(q.shots[2]!.end - q.shots[2]!.start).toBeGreaterThanOrEqual(0.35 - 1e-9);
    expect(q.duration).toBe(base.duration);
  });

  it('moves and swaps what shots show, not when they are', () => {
    const p = run([{ type: 'move', from: 0, to: 3 }]);
    expect(p.shots[3]!.items).toEqual(base.shots[0]!.items);
    expect(p.shots[0]!.items).toEqual(base.shots[1]!.items);
    expect(p.shots.map((s) => s.start)).toEqual(base.shots.map((s) => s.start));
    expect(p.shots[3]!.transition).toBe(base.shots[3]!.transition);
    const q = run([{ type: 'swap', a: 1, b: 2 }]);
    expect(q.shots[1]!.items).toEqual(base.shots[2]!.items);
    expect(q.shots[2]!.items).toEqual(base.shots[1]!.items);
  });

  it('removes a shot and gives its time to the one before', () => {
    const p = run([{ type: 'remove', index: 2 }]);
    expect(p.shots.length).toBe(base.shots.length - 1);
    expect(p.shots[1]!.end).toBe(base.shots[2]!.end);
    const first = run([{ type: 'remove', index: 0 }]);
    expect(first.shots[0]!.start).toBe(0);
    expect(first.shots[0]!.items).toEqual(base.shots[1]!.items);
  });

  it('sets a transition and its length, never most of the shot', () => {
    const p = run([{ type: 'transition', index: 2, transition: 'lightleak', time: 0.3 }]);
    expect(p.shots[2]!.transition).toBe('lightleak');
    expect(p.shots[2]!.transitionTime).toBe(0.3);
    const long = run([{ type: 'transition', index: 2, transition: 'fade', time: 9 }]);
    const s = long.shots[2]!;
    expect(transitionTime(s)).toBeLessThanOrEqual((s.end - s.start) * 0.7 + 1e-9);
    const cut = run([{ type: 'transition', index: 2, transition: 'cut', time: 0.4 }]);
    expect(cut.shots[2]!.transitionTime).toBeUndefined();
  });

  it('replays steps in order and skips ones that no longer fit', () => {
    const r = applyTimeline(base, [
      { type: 'remove', index: 1 },
      { type: 'swap', a: 0, b: 99 },
      { type: 'cut', index: 0, time: 1 },
    ]);
    expect(r.skipped).toBe(2);
    expect(r.plan.shots.length).toBe(base.shots.length - 1);
  });

  it('starts a lengthened video earlier so it does not run out', () => {
    const vi = base.shots.findIndex((s) => s.items.some((x) => x.id === 'p3'));
    expect(vi).toBeGreaterThan(-1);
    const p = run([{ type: 'remove', index: vi + 1 < base.shots.length ? vi + 1 : vi - 1 }]);
    const shot = p.shots.find((s) => s.items.some((x) => x.id === 'p3'))!;
    const item = shot.items.find((x) => x.id === 'p3')!;
    expect(item.srcIn + (shot.end - shot.start)).toBeLessThanOrEqual(6);
  });

  it('keeps the title over the first shot', () => {
    const p = run([{ type: 'cut', index: 1, time: 4 }]);
    expect(p.title?.end).toBe(Math.max(2.5, p.shots[0]!.end));
  });

  it('snaps to the nearest beat only when close', () => {
    expect(snapTime(1.1, [0.5, 1, 1.5])).toBe(1);
    expect(snapTime(1.25, [0.5, 1, 1.5], 0.1)).toBe(1.25);
    expect(snapTime(1.234567, undefined)).toBe(1.235);
  });
});
