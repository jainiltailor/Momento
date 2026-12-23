import type { MusicClip, Shot, StoryPlan } from '../story/plan.ts';

/**
 * A flipbook video of an album: each page on screen in turn, turning like a
 * book. With music, pages turn near the start of a bar.
 */
export function flipbookPlan(pages: number, music: MusicClip | null, perPage = 1.8): StoryPlan {
  const n = Math.max(1, pages);
  const duration = Math.round(Math.min(90, Math.max(4, n * perPage)) * 1000) / 1000;
  const bars = music?.hasClearBeat ? music.downbeats : [];
  const nearest = (t: number) =>
    bars.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), Number.POSITIVE_INFINITY);
  const cuts = [0];
  for (let k = 1; k < n; k += 1) {
    const even = (k * duration) / n;
    const bar = nearest(even);
    const t = Math.abs(bar - even) <= perPage * 0.45 ? bar : even;
    cuts.push(Math.max(cuts.at(-1)! + 1, Math.round(t * 1000) / 1000));
  }
  const shots: Shot[] = [];
  for (let k = 0; k < n && cuts[k]! < duration - 0.5; k += 1) {
    shots.push({
      start: cuts[k]!,
      end: Math.min(duration, cuts[k + 1] ?? duration),
      layout: 'single',
      items: [{ id: `page-${k}`, kind: 'image', srcIn: 0 }],
      motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1.02, x: 0, y: 0 } },
      transition: k === 0 ? 'fade' : 'pageturn',
      accent: false,
      fit: 'frame',
    });
  }
  if (shots.length) shots[shots.length - 1]!.end = duration;
  return { duration, shots, mood: 'clean' };
}
