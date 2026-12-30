import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import type { MediaItem } from '../media/types.ts';

/** What the user added or changed about one photo. Memory only. */
export interface PhotoNote {
  /** '' means the user cleared it on purpose. */
  place?: string;
}

interface NotesState {
  byId: Record<string, PhotoNote>;
  setPlace: (ids: readonly string[], place: string) => void;
  reset: () => void;
}

/**
 * Places the user typed for their photos, shared by every tab that prints
 * them, so nobody types the same place twice.
 */
export const useNotes = create<NotesState>((set) => ({
  byId: {},
  setPlace: (ids, place) =>
    set((s) => {
      const byId = { ...s.byId };
      for (const id of ids) byId[id] = { ...byId[id], place };
      return { byId };
    }),
  reset: () => set({ byId: {} }),
}));

onStartOver(() => useNotes.getState().reset());

export interface PhotoLabel {
  place: string;
  /** Day, month and year, or null when the photo doesn't say. */
  date: { day: number; month: string; year: number } | null;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The place and date to print for a photo. The date is only ever the one in
 * the photo itself: a file's saved date is often the day it was copied.
 */
export function labelOf(
  item: Pick<MediaItem, 'takenAt' | 'dateSource'>,
  note?: PhotoNote,
): PhotoLabel {
  const d = item.dateSource === 'metadata' ? new Date(item.takenAt) : null;
  return {
    place: (note?.place ?? '').trim(),
    date:
      d && !Number.isNaN(d.getTime())
        ? { day: d.getDate(), month: MONTHS[d.getMonth()]!, year: d.getFullYear() }
        : null,
  };
}

export const dateText = (d: PhotoLabel['date']) => (d ? `${d.day} ${d.month} ${d.year}` : '');
