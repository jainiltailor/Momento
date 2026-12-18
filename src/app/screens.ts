import { create } from 'zustand';

/** Top-level screens of the app. New modules add their screen here. */
export type Screen = 'home';

interface ScreenState {
  screen: Screen;
  go: (screen: Screen) => void;
}

export const useScreen = create<ScreenState>((set) => ({
  screen: 'home',
  go: (screen) => {
    set({ screen });
    window.scrollTo({ top: 0 });
  },
}));
