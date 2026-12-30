import { useAnalysis } from '../analysis/store.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoInsight } from './themes.ts';

/** What the quality checks saw in each photo, for writing captions. */
export function photoInsights(photos: readonly MediaItem[]): Map<string, PhotoInsight> {
  const { results } = useAnalysis.getState();
  return new Map(
    photos.map((p) => {
      const r = results[p.id];
      const img = r?.kind === 'image' ? r : null;
      return [
        p.id,
        {
          id: p.id,
          takenAt: p.takenAt,
          faces: img?.faces?.length ?? 0,
          labels: img?.labels ?? null,
          scene: img?.metrics.scene ?? null,
        },
      ];
    }),
  );
}
