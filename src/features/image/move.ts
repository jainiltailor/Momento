import { slideshowPlan } from '../post/reel.ts';
import type { MusicClip, StoryPlan } from '../story/plan.ts';

export type MoveKind = 'in' | 'out' | 'pan' | 'still';

export const MOVE_LABEL: Record<MoveKind, string> = {
  in: 'Push in',
  out: 'Pull out',
  pan: 'Slow pan',
  still: 'Still',
};

/** Seconds a story image moves for: a single frame 5 to 7 s, a set about 2.5 s a frame. */
export function moveLength(frames: number, seconds: number): number {
  return frames > 1 ? Math.min(15, frames * 2.5) : Math.min(7, Math.max(5, seconds));
}

const MOTION: Record<MoveKind, StoryPlan['shots'][number]['motion']> = {
  in: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1.1, x: 0, y: 0 } },
  out: { from: { scale: 1.12, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 } },
  pan: { from: { scale: 1.1, x: -0.035, y: 0 }, to: { scale: 1.1, x: 0.035, y: 0 } },
  still: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1, x: 0, y: 0 } },
};

/**
 * "Make it move": the story image (or each frame of a set) filling the 9:16
 * video, with a slow camera move and the song. Items are named frame-0, frame-1….
 */
export function movePlan(
  frames: number,
  kind: MoveKind,
  seconds: number,
  music: MusicClip | null,
): StoryPlan {
  const plan = slideshowPlan(frames, music, moveLength(frames, seconds));
  return {
    ...plan,
    // No fade to black: a story moves straight on to the next one.
    loop: true,
    shots: plan.shots.map((s, k) => ({
      ...s,
      items: s.items.map((it) => ({ ...it, id: `frame-${k}` })),
      // The image already is 9:16: fill the frame, no blurred border.
      fit: 'cover' as const,
      motion: MOTION[kind],
      // Open on the picture itself, so the first frame is the thumbnail.
      transition: k === 0 ? 'cut' : s.transition,
    })),
  };
}
