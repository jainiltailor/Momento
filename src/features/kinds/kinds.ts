import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';

/** Where an option came from: Momento's own suggestion, a trend, or the user's reference. */
export type OptionKind = 'suggested' | 'trending' | 'reference';

export const KINDS: OptionKind[] = ['suggested', 'trending', 'reference'];

export const KIND_LABEL: Record<OptionKind, string> = {
  suggested: 'Suggested',
  trending: 'Trending',
  reference: 'Your reference',
};

interface KindState {
  /** Which kinds are shown. Any mix works; all on is "All". Memory only. */
  on: Record<OptionKind, boolean>;
  toggle: (kind: OptionKind) => void;
  showAll: () => void;
}

const ALL: Record<OptionKind, boolean> = { suggested: true, trending: true, reference: true };

export const useKinds = create<KindState>((set, get) => ({
  on: { ...ALL },
  toggle: (kind) => {
    const on = { ...get().on, [kind]: !get().on[kind] };
    // Switching the last one off would show nothing: show everything instead.
    set({ on: KINDS.some((k) => on[k]) ? on : { ...ALL } });
  },
  showAll: () => set({ on: { ...ALL } }),
}));

onStartOver(() => useKinds.getState().showAll());

/** An option's kind; options made before kinds existed count as suggested. */
export function kindOf(v: { kind?: OptionKind }): OptionKind {
  return v.kind ?? 'suggested';
}

/** The options to show for the kinds switched on, keeping their order. */
export function visibleByKind<T extends { kind?: OptionKind }>(
  list: readonly T[],
  on: Record<OptionKind, boolean>,
): T[] {
  return list.filter((v) => on[kindOf(v)]);
}
