import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';

/**
 * Which photos and videos the three outputs use: all of them (null), or a
 * chosen set from a search or from people. Memory only.
 */
interface FocusState {
  ids: string[] | null;
  label: string;
  set: (ids: string[], label: string) => void;
  clear: () => void;
}

export const useFocus = create<FocusState>((set) => ({
  ids: null,
  label: '',
  set: (ids, label) => set({ ids, label }),
  clear: () => set({ ids: null, label: '' }),
}));

onStartOver(() => useFocus.getState().clear());

/** Keep only the focused items, unless that would leave fewer than two. */
export function applyFocus<T extends { id: string }>(items: readonly T[]): T[] {
  const ids = useFocus.getState().ids;
  if (!ids) return [...items];
  const keep = new Set(ids);
  const out = items.filter((i) => keep.has(i.id));
  return out.length >= 2 ? out : [...items];
}
