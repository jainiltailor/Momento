import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { NO_COVER, type CoverChoice } from '../books/cover.ts';
import { NO_SIZE, type BookSize } from '../books/size.ts';
import type { JournalStyleId, PerPage } from './plan.ts';

interface JournalState {
  step: 'setup' | 'preview';
  style: JournalStyleId;
  size: BookSize;
  perPage: PerPage;
  /** Captions written for every photo, or only its place and date. */
  words: 'written' | 'none';
  cover: CoverChoice;
  page: number;
  set: (patch: Partial<Omit<JournalState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

const START = {
  step: 'setup' as const,
  style: 'travel' as const,
  size: NO_SIZE,
  perPage: 'mix' as const,
  words: 'written' as const,
  cover: NO_COVER,
  page: 0,
};

export const useJournal = create<JournalState>((set, get) => ({
  ...START,
  set: (patch) => set(patch),
  reset: () => {
    const { upload } = get().cover;
    if (upload?.thumbUrl) URL.revokeObjectURL(upload.thumbUrl);
    set(START);
  },
}));

onStartOver(() => useJournal.getState().reset());
