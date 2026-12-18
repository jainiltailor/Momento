import type { SourceLookup } from '../../lib/render/compose.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';

/** A lookup from photo id to decoded pixels and faces, backed by the given cache. */
export function makeLookup(cache: SourceCache): SourceLookup {
  return async (itemId, longSide) => {
    const item = useMedia.getState().items.find((i) => i.id === itemId);
    if (!item || item.kind !== 'image') return null;
    const r = useAnalysis.getState().results[itemId];
    const faces = r?.kind === 'image' ? r.faces : null;
    return cache.get(item, longSide, faces);
  };
}
