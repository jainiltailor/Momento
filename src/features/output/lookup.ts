import type { SourceLookup } from '../../lib/render/compose.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import { useCutouts } from '../cutout/store.ts';

/** A lookup from photo id to decoded pixels and faces, backed by the given cache. */
export function makeLookup(cache: SourceCache): SourceLookup {
  return async (itemId, longSide) => {
    const item = useMedia.getState().items.find((i) => i.id === itemId);
    if (!item) return null;
    // Videos show their thumbnail in previews; post downloads make an MP4 for them.
    if (item.kind === 'video') {
      if (!item.thumbUrl) return null;
      try {
        const bitmap = await createImageBitmap(await (await fetch(item.thumbUrl)).blob());
        return { bitmap, faces: null };
      } catch {
        return null;
      }
    }
    const r = useAnalysis.getState().results[itemId];
    const faces = r?.kind === 'image' ? r.faces : null;
    const src = await cache.get(item, longSide, faces);
    const cut = useCutouts.getState();
    // People first (sharper), then any subject; subjects for "break out of the frame" are made when asked.
    const mask =
      cut.masks[itemId] ??
      cut.subjects[itemId] ??
      (cut.wanted.has(itemId) ? await cut.subject(itemId) : undefined);
    return mask ? { ...src, mask } : src;
  };
}
