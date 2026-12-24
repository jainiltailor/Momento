import { create } from 'zustand';

/**
 * The selected preview's play position, shared with the timeline: the
 * preview reports its time, and the timeline asks it to jump.
 */
interface ClockState {
  time: number;
  /** A jump the preview hasn't made yet; `seq` changes on every request. */
  seek: { time: number; seq: number } | null;
  report: (time: number) => void;
  seekTo: (time: number) => void;
}

export const useStoryClock = create<ClockState>((set, get) => ({
  time: 0,
  seek: null,
  report: (time) => set({ time }),
  seekTo: (time) => set({ seek: { time, seq: (get().seek?.seq ?? 0) + 1 }, time }),
}));
