import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import { decodeAudio, mixAudio } from '../story/audio.ts';
import { encodeStory } from '../story/encode.ts';
import type { StoryPlan } from '../story/plan.ts';
import type { Page } from '../../lib/render/recipe.ts';

/** The video shown alone on a slide, if the slide is a video slide. */
export function videoOf(page: Page): string | null {
  if (page.cells.length !== 1) return null;
  const id = page.cells[0]!.itemId;
  return useMedia.getState().items.find((i) => i.id === id)?.kind === 'video' ? id : null;
}

/** Up to 8 s of a video from its best moment, with its own sound. */
export function videoSlidePlan(id: string, srcIn: number, duration: number): StoryPlan {
  const length = Math.max(1, Math.min(8, duration - srcIn));
  return {
    duration: Math.round(length * 1000) / 1000,
    mood: 'clean',
    shots: [
      {
        start: 0,
        end: Math.round(length * 1000) / 1000,
        layout: 'single',
        items: [{ id, kind: 'video', srcIn }],
        motion: { from: { scale: 1, x: 0, y: 0 }, to: { scale: 1.03, x: 0, y: 0 } },
        transition: 'cut',
        accent: false,
      },
    ],
  };
}

/** Encode a video slide as an MP4 at the slide's size. */
export async function renderVideoSlide(id: string, width: number, height: number): Promise<Blob> {
  const item = useMedia.getState().items.find((i) => i.id === id)!;
  const r = useAnalysis.getState().results[id];
  const srcIn = r?.kind === 'video' ? (r.moments[0]?.start ?? 0) : 0;
  const plan = videoSlidePlan(id, srcIn, item.duration ?? 8);
  const clip = await decodeAudio(item.blob);
  const audio = clip
    ? await mixAudio({ plan, music: null, musicStart: 0, clips: new Map([[id, clip]]) })
    : null;
  // H.264 needs even sizes.
  const even = (v: number) => Math.round(v / 2) * 2;
  return encodeStory({
    plan,
    width: even(width),
    height: even(height),
    audio,
    onProgress: () => undefined,
    isCancelled: () => false,
  });
}
