import { inputTier, TIER_LABEL, type Tier } from '../analysis/capability.ts';
import { useMedia } from '../media/store.ts';

/** Shortest sides of the photos used, for choosing an output size. */
export function shortSides(ids: readonly string[]): number[] {
  const items = useMedia.getState().items;
  return ids.flatMap((id) => {
    const item = items.find((i) => i.id === id);
    return item && item.width ? [Math.min(item.width, item.height)] : [];
  });
}

export interface QualityChoice<S> {
  tier: Tier;
  size: S;
  /** Shown before rendering when the output is below 2K. */
  notice: string | null;
}

export function chooseQuality<S extends { width: number; height: number }>(
  ids: readonly string[],
  sizes: Record<Tier, S>,
): QualityChoice<S> {
  const tier = inputTier(shortSides(ids));
  const size = sizes[tier];
  const low = tier === '1080p' || tier === '720p';
  return {
    tier,
    size,
    notice: low
      ? `Your photos are fairly small, so this will be ${size.width}×${size.height} (${TIER_LABEL[tier]}) rather than 2K or 4K, to keep it sharp.`
      : null,
  };
}
