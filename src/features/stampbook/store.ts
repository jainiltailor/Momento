import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { NO_COVER, type CoverChoice } from '../books/cover.ts';
import { NO_SIZE, type BookSize } from '../books/size.ts';
import type { BookStyleId, Density } from './plan.ts';

interface StampBookState {
  /** off: the stamps themselves; setup: the questions; preview: the finished book. */
  step: 'off' | 'setup' | 'preview';
  style: BookStyleId;
  size: BookSize;
  density: Density;
  cover: CoverChoice;
  page: number;
  set: (patch: Partial<Omit<StampBookState, 'set' | 'reset'>>) => void;
  reset: () => void;
}

const START = {
  step: 'off' as const,
  style: 'heritage' as const,
  size: NO_SIZE,
  density: 'auto' as const,
  cover: NO_COVER,
  page: 0,
};

/** Kept while the user moves between tabs, so a preview is never lost. */
export const useStampBook = create<StampBookState>((set, get) => ({
  ...START,
  set: (patch) => set(patch),
  reset: () => {
    const { upload } = get().cover;
    if (upload?.thumbUrl) URL.revokeObjectURL(upload.thumbUrl);
    set(START);
  },
}));

onStartOver(() => useStampBook.getState().reset());
