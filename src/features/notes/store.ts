import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import type { MediaItem } from '../media/types.ts';
import { useUnsaved } from '../output/unsaved.ts';
import type { Place } from '../places/lookup.ts';

/** What the user added or changed about one photo. Memory only. */
export interface PhotoNote {
  /** Typed or chosen; an empty name means the place was taken off on purpose. */
  place?: Place;
  /** 'YYYY-MM-DD'; '' means the date was taken off on purpose. */
  date?: string;
  /** The user's own words, printed with the photo in the journal. */
  line?: string;
  /** Leave the journal's caption out for this photo. */
  hidden?: boolean;
}

const MAX_PAST = 60;

interface NotesState {
  byId: Record<string, PhotoNote>;
  past: Array<Record<string, PhotoNote>>;
  /** Changes with the same tag, one after another, are undone together (typing). */
  tag: string | null;
  /** undefined goes back to what the photo says. */
  change: (ids: readonly string[], patch: PhotoNote, tag?: string) => void;
  /** A change of its own for each photo, undone in one go. */
  changeEach: (patches: Record<string, PhotoNote>) => void;
  undo: () => void;
  reset: () => void;
}

/**
 * Places and dates the user gave their photos, shared by every tab that
 * prints them, so nobody types the same thing twice.
 */
export const useNotes = create<NotesState>((set) => ({
  byId: {},
  past: [],
  tag: null,
  change: (ids, patch, tag) => {
    // Typed places would be lost on leaving: warn until something is downloaded.
    useUnsaved.getState().mark('notes', true);
    set((s) => {
      const byId = { ...s.byId };
      for (const id of ids) byId[id] = { ...byId[id], ...patch };
      const same = !!tag && tag === s.tag;
      return {
        byId,
        tag: tag ?? null,
        past: same ? s.past : [...s.past.slice(1 - MAX_PAST), s.byId],
      };
    });
  },
  changeEach: (patches) => {
    useUnsaved.getState().mark('notes', true);
    set((s) => {
      const byId = { ...s.byId };
      for (const [id, patch] of Object.entries(patches)) byId[id] = { ...byId[id], ...patch };
      return { byId, tag: null, past: [...s.past.slice(1 - MAX_PAST), s.byId] };
    });
  },
  undo: () =>
    set((s) => {
      const byId = s.past.at(-1);
      return byId ? { byId, past: s.past.slice(0, -1), tag: null } : {};
    }),
  reset: () => set({ byId: {}, past: [], tag: null }),
}));

onStartOver(() => useNotes.getState().reset());

export interface PhotoLabel {
  place: string;
  region: string;
  country: string;
  /** The city, when `place` is somewhere exact in it. */
  city?: string;
  /** Day, month and year, or null when nobody knows. */
  date: { day: number; month: string; year: number } | null;
}

export const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

type Dated = Pick<MediaItem, 'takenAt' | 'dateSource'>;

const pad = (n: number) => String(n).padStart(2, '0');

/** The day a photo was taken as 'YYYY-MM-DD', or '' when it isn't known. */
export function dayOf(item: Dated, note?: PhotoNote): string {
  if (note?.date !== undefined) return note.date;
  // A file's saved date is often the day it was copied, so it never counts.
  if (item.dateSource !== 'metadata') return '';
  const d = new Date(item.takenAt);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** For putting photos in order: a date the user gave wins over the file's. */
export function timeOf(item: Dated, note?: PhotoNote): number {
  if (!note?.date || note.date === dayOf(item)) return item.takenAt;
  const [y, m, d] = note.date.split('-').map(Number);
  return new Date(y!, m! - 1, d, 12).getTime();
}

/** The place and date to print for a photo. Unknown parts stay empty, never guessed. */
export function labelOf(item: Dated, note?: PhotoNote, found?: Place | null): PhotoLabel {
  const p = note?.place ?? found ?? null;
  const [y, m, d] = dayOf(item, note).split('-').map(Number);
  return {
    place: p?.name.trim() ?? '',
    region: p?.region ?? '',
    country: p?.country ?? '',
    ...(p?.city && p.name.trim() ? { city: p.city } : {}),
    date: y && m && d ? { day: d, month: MONTHS[m - 1]!, year: y } : null,
  };
}

/** What a photo is filed under: its city, or the place itself. */
export const cityOf = (l: PhotoLabel) => l.city || l.place;

export const dateText = (d: PhotoLabel['date']) => (d ? `${d.day} ${d.month} ${d.year}` : '');
