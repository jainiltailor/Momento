import { useAnalysis } from '../analysis/store.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import type { BookPhoto } from './chapters.ts';

export function bookPhotos(
  items: readonly MediaItem[],
  labelFor: (item: MediaItem) => PhotoLabel,
): BookPhoto[] {
  const { results } = useAnalysis.getState();
  return items.map((i) => ({
    id: i.id,
    label: labelFor(i),
    aspect: i.width && i.height ? i.width / i.height : 1,
    score: results[i.id]?.score ?? 50,
  }));
}
