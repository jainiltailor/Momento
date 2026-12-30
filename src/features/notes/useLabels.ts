import { useCallback, useEffect } from 'react';
import type { MediaItem } from '../media/types.ts';
import { locate, locateExact, usePlaces } from '../places/store.ts';
import { labelOf, useNotes, type PhotoLabel } from './store.ts';

/** The place and date of any photo; looks up cities for the given photos on first use. */
export function useLabels(items: readonly MediaItem[]): (item: MediaItem) => PhotoLabel {
  const notes = useNotes((s) => s.byId);
  const places = usePlaces((s) => s.byId);
  const exact = usePlaces((s) => s.exact);
  const precise = usePlaces((s) => s.precise);
  const offline = usePlaces((s) => s.offline);
  const unnamed = precise && !offline ? items.filter((i) => i.gps && !(i.id in exact)).length : 0;
  const waiting = items.filter((i) => i.gps && !(i.id in places)).length;
  useEffect(() => {
    if (waiting) void locate(items);
    // `items` is a new list each time; only new photos matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting]);
  useEffect(() => {
    if (unnamed) void locateExact(items);
    // As above: only new photos matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unnamed]);
  return useCallback(
    (item: MediaItem) =>
      labelOf(item, notes[item.id], (precise && exact[item.id]) || places[item.id]),
    [notes, places, exact, precise],
  );
}

/** The same, outside React (downloads). */
export async function labelsFor(items: readonly MediaItem[]): Promise<Map<string, PhotoLabel>> {
  await locate(items);
  await locateExact(items);
  const notes = useNotes.getState().byId;
  const { byId: places, exact, precise } = usePlaces.getState();
  return new Map(
    items.map((i) => [i.id, labelOf(i, notes[i.id], (precise && exact[i.id]) || places[i.id])]),
  );
}
