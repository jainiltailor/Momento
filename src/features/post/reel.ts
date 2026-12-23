import type { MusicClip, Shot, StoryPlan, Transition } from '../story/plan.ts';

const TURNS: Transition[] = ['slide', 'whip', 'zoomblur', 'fade'];

/**
 * A 9:16 slideshow of carousel slides: each slide shown whole on a blurred
 * copy of itself, changing on the beat nearest each even step when there is
 * music. Items are named slide-0, slide-1… for the encoder's picture map.
 */
export function slideshowPlan(slides: number, music: MusicClip | null, length: number): StoryPlan {
  const n = Math.max(1, slides);
  const duration = Math.round(length * 1000) / 1000;
  const bars = music?.hasClearBeat ? music.downbeats : [];
  const beats = music?.hasClearBeat ? music.beats : [];
  const nearest = (list: readonly number[], t: number) =>
    list.reduce((b, x) => (Math.abs(x - t) < Math.abs(b - t) ? x : b), Number.POSITIVE_INFINITY);
  const cuts = [0];
  for (let k = 1; k < n; k += 1) {
    const even = (k * duration) / n;
    // Prefer the start of a bar, then any beat, then the even step.
    const bar = nearest(bars, even);
    const beat = nearest(beats, even);
    const t = Math.abs(bar - even) <= 1.2 ? bar : Math.abs(beat - even) <= 0.4 ? beat : even;
    cuts.push(Math.max(cuts.at(-1)! + 0.8, Math.round(t * 1000) / 1000));
  }
  cuts.push(duration);
  const shots: Shot[] = [];
  for (let k = 0; k < n; k += 1) {
    const end = Math.min(cuts[k + 1]!, duration);
    if (end - cuts[k]! < 0.3) break;
    shots.push({
      start: cuts[k]!,
      end,
      layout: 'single',
      items: [{ id: `slide-${k}`, kind: 'image', srcIn: 0 }],
      motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1.06, x: 0, y: 0 } },
      transition: k === 0 ? 'fade' : TURNS[(k - 1) % TURNS.length]!,
      accent: false,
      fit: 'frame',
    });
  }
  if (shots.length) shots[shots.length - 1]!.end = duration;
  return { duration, shots, mood: 'clean' };
}
