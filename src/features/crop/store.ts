import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';

interface CropState {
  /** Photos to go through, and the one being cropped. Empty: closed. */
  ids: string[];
  at: number;
  open: (ids: string[], id?: string) => void;
  go: (at: number) => void;
  close: () => void;
}

export const useCrop = create<CropState>((set) => ({
  ids: [],
  at: 0,
  open: (ids, id) => set({ ids, at: Math.max(0, id ? ids.indexOf(id) : 0) }),
  go: (at) => set({ at }),
  close: () => set({ ids: [], at: 0 }),
}));

onStartOver(() => useCrop.getState().close());
