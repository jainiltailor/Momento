import { create } from 'zustand';

export interface Toast {
  id: number;
  text: string;
}

interface ToastState {
  toasts: Toast[];
  push: (text: string) => void;
  dismiss: (id: number) => void;
}

let nextId = 1;
const SHOW_MS = 3500;

/** Short notes that confirm an action, such as a finished download. Memory only. */
export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  push: (text) => {
    const id = nextId++;
    // At most three at once: the oldest goes first.
    set({ toasts: [...get().toasts.slice(-2), { id, text }] });
    setTimeout(() => get().dismiss(id), SHOW_MS);
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}));

export function toast(text: string) {
  useToasts.getState().push(text);
}
