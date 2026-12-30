import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { timeOf, useNotes } from '../notes/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { applyFocus } from '../people/focus.ts';
import { DEFAULT_STYLE, DESIGNS, type StampStyle } from './types.ts';

type Overrides = Record<string, Partial<StampStyle>>;

interface Snapshot {
  all: StampStyle;
  byId: Overrides;
}

interface StampsState extends Snapshot {
  /** Stamps the panel changes; none selected means all of them. */
  selected: string[];
  past: Snapshot[];
  toggle: (id: string) => void;
  select: (ids: string[]) => void;
  /** Change the selected stamps, or every stamp when none is selected. */
  change: (patch: Partial<StampStyle>) => void;
  /** Give every stamp (or the selected ones) a design of its own. */
  shuffle: (ids: readonly string[], random?: () => number) => void;
  undo: () => void;
  /** Back to the starting look, for the selected stamps or all. */
  clearChanges: () => void;
  reset: () => void;
}

const MAX_PAST = 40;

const without = (o: Partial<StampStyle>, keys: ReadonlyArray<keyof StampStyle>) =>
  Object.fromEntries(
    Object.entries(o).filter(([k]) => !keys.includes(k as keyof StampStyle)),
  ) as Partial<StampStyle>;

export const useStamps = create<StampsState>((set, get) => {
  const step = (next: Partial<Snapshot>) => {
    useUnsaved.getState().mark('stamps', true);
    set((s) => ({ ...next, past: [...s.past.slice(1 - MAX_PAST), { all: s.all, byId: s.byId }] }));
  };
  return {
    all: DEFAULT_STYLE,
    byId: {},
    selected: [],
    past: [],
    toggle: (id) =>
      set((s) => ({
        selected: s.selected.includes(id)
          ? s.selected.filter((x) => x !== id)
          : [...s.selected, id],
      })),
    select: (selected) => set({ selected }),
    change: (patch) => {
      const { selected, byId, all } = get();
      if (selected.length) {
        const next = { ...byId };
        for (const id of selected) next[id] = { ...next[id], ...patch };
        step({ byId: next });
        return;
      }
      // For all: the change also replaces what single stamps had for it.
      const keys = Object.keys(patch) as Array<keyof StampStyle>;
      const next: Overrides = {};
      for (const [id, o] of Object.entries(byId)) {
        const rest = without(o, keys);
        if (Object.keys(rest).length) next[id] = rest;
      }
      step({ all: { ...all, ...patch }, byId: next });
    },
    shuffle: (ids, random = Math.random) => {
      const { selected, byId } = get();
      const target = selected.length ? selected : ids;
      const next = { ...byId };
      let last = '';
      for (const id of target) {
        const pool = DESIGNS.filter((d) => d.id !== last);
        const design = pool[Math.floor(random() * pool.length)]!.id;
        last = design;
        next[id] = { ...next[id], design, postmark: null };
      }
      step({ byId: next });
    },
    undo: () =>
      set((s) => {
        const last = s.past.at(-1);
        return last ? { ...last, past: s.past.slice(0, -1) } : {};
      }),
    clearChanges: () => {
      const { selected, byId } = get();
      if (!selected.length) {
        step({ all: DEFAULT_STYLE, byId: {} });
        return;
      }
      const next = { ...byId };
      for (const id of selected) delete next[id];
      step({ byId: next });
    },
    reset: () => set({ all: DEFAULT_STYLE, byId: {}, selected: [], past: [] }),
  };
});

onStartOver(() => useStamps.getState().reset());

export const styleOf = (s: Snapshot, id: string): StampStyle => ({ ...s.all, ...s.byId[id] });

/** Every photo becomes a stamp, oldest first. Videos are left out. */
export function stampItems(items: readonly MediaItem[] = useMedia.getState().items): MediaItem[] {
  const notes = useNotes.getState().byId;
  return applyFocus(items.filter((i) => i.kind === 'image' && i.status === 'ready')).sort(
    (a, b) => timeOf(a, notes[a.id]) - timeOf(b, notes[b.id]) || a.name.localeCompare(b.name),
  );
}
