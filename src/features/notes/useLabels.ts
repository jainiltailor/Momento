import { useCallback, useEffect } from 'react';
import type { MediaItem } from '../media/types.ts';
import { locate, usePlaces } from '../places/store.ts';
import { labelOf, useNotes, type PhotoLabel } from './store.ts';

/** The place and date of any photo; looks up cities for the given photos on first use. */
export function useLabels(items: readonly MediaItem[]): (item: MediaItem) => PhotoLabel {
  const notes = useNotes((s) => s.byId);
  const places = usePlaces((s) => s.byId);
  const waiting = items.filter((i) => i.gps && !(i.id in places)).length;
  useEffect(() => {
    if (waiting) void locate(items);
    // `items` is a new list each time; only new photos matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);
  return useCallback(
    (item: MediaItem) => labelOf(item, notes[item.id], places[item.id]),
    [notes, places],
  );
}

/** The same, outside React (downloads). */
export async function labelsFor(items: readonly MediaItem[]): Promise<Map<string, PhotoLabel>> {
  await locate(items);
  const notes = useNotes.getState().byId;
  const places = usePlaces.getState().byId;
  return new Map(items.map((i) => [i.id, labelOf(i, notes[i.id], places[i.id])]));
}
