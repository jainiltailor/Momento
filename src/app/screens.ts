import { create } from 'zustand';

/** Top-level screens of the app. New modules add their screen here. */
export type Screen =
  'home' | 'library' | 'create' | 'post' | 'album' | 'story' | 'image' | 'stamps' | 'journal';

interface ScreenState {
  screen: Screen;
  go: (screen: Screen) => void;
}

export const useScreen = create<ScreenState>((set) => ({
  screen: 'home',
  go: (screen) => {
    set({ screen });
    if (typeof window.scrollTo === 'function') {
      try {
        window.scrollTo({ top: 0 });
      } catch {
        // jsdom does not implement scrolling
      }
    }
  },
}));
