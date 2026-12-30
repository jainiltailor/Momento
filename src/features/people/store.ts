import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { onPictureChanged } from '../media/changed.ts';
import { useMedia } from '../media/store.ts';
import { clusterFaces, type FaceVector } from './cluster.ts';
import { faceThumb, facesIn, loadFaceApi, type FoundFace } from './detect.ts';
import { onShed } from '../../lib/memory.ts';
import { unloadFaceApi } from './detect.ts';

export interface Person {
  id: string;
  /** The name the user gave, or '' (shown as "Person 1"…). */
  name: string;
  /** Photos this person is in. */
  itemIds: string[];
  /** Object URL of a face picture. */
  thumb: string | null;
}

type Status = 'idle' | 'loading' | 'running' | 'done' | 'missing' | 'error';

interface PeopleState {
  status: Status;
  progress: { done: number; total: number } | null;
  people: Person[];
  /** Faces found per photo, kept for re-grouping. */
  faces: Record<string, FoundFace[]>;
  run: () => Promise<void>;
  rename: (id: string, name: string) => void;
  /** Join two people the grouping kept apart. */
  merge: (into: string, from: string) => void;
  /** Take a person out of the list (e.g. a stranger in the background). */
  hide: (id: string) => void;
  reset: () => void;
}

let generation = 0;
const revokeAll = (people: readonly Person[]) =>
  people.forEach((p) => p.thumb && URL.revokeObjectURL(p.thumb));

/** People with at least two photos: one-off faces in the background aren't listed. */
const MIN_PHOTOS = 2;

export const usePeople = create<PeopleState>((set, get) => ({
  status: 'idle',
  progress: null,
  people: [],
  faces: {},

  async run() {
    const gen = ++generation;
    set({ status: 'loading', progress: null });
    const api = await loadFaceApi();
    if (gen !== generation) return;
    if (!api) {
      set({ status: 'missing' });
      return;
    }
    const photos = useMedia
      .getState()
      .items.filter((i) => i.kind === 'image' && i.status === 'ready');
    const faces: Record<string, FoundFace[]> = { ...get().faces };
    const todo = photos.filter((p) => !faces[p.id]);
    set({ status: 'running', progress: { done: 0, total: todo.length } });
    try {
      for (const [k, item] of todo.entries()) {
        faces[item.id] = await facesIn(api, item);
        if (gen !== generation) return;
        if (k % 4 === 3 || k === todo.length - 1)
          set({ progress: { done: k + 1, total: todo.length } });
        // Let the page breathe between photos.
        await new Promise((r) => setTimeout(r, 0));
      }
    } catch (err) {
      console.error('Finding people failed', err);
      set({ status: 'error', progress: null });
      return;
    }
    const vectors: FaceVector[] = [];
    for (const p of photos)
      (faces[p.id] ?? []).forEach((f, i) =>
        vectors.push({ id: `${p.id}#${i}`, itemId: p.id, vector: f.vector }),
      );
    const groups = clusterFaces(vectors).filter(
      (g) => new Set(g.map((f) => f.itemId)).size >= MIN_PHOTOS,
    );
    const oldNames = get().people;
    const people: Person[] = [];
    for (const [k, g] of groups.entries()) {
      const itemIds = [...new Set(g.map((f) => f.itemId))];
      // The biggest face makes the clearest picture.
      const best = g
        .map((f) => ({ f, box: faces[f.itemId]![Number(f.id.split('#')[1])]!.box }))
        .sort((a, b) => b.box.w * b.box.h - a.box.w * a.box.h)[0]!;
      const item = photos.find((p) => p.id === best.f.itemId)!;
      // Keep a name given before, if most of the same photos are still in this group.
      const prev = oldNames.find(
        (o) => o.name && o.itemIds.filter((x) => itemIds.includes(x)).length > itemIds.length / 2,
      );
      people.push({
        id: `person-${k + 1}`,
        name: prev?.name ?? '',
        itemIds,
        thumb: await faceThumb(item, best.box),
      });
    }
    if (gen !== generation) {
      revokeAll(people);
      return;
    }
    revokeAll(get().people);
    set({ status: 'done', progress: null, people, faces });
  },

  rename: (id, name) =>
    set((s) => ({ people: s.people.map((p) => (p.id === id ? { ...p, name: name.trim() } : p)) })),

  merge(into, from) {
    const a = get().people.find((p) => p.id === into);
    const b = get().people.find((p) => p.id === from);
    if (!a || !b || a === b) return;
    if (b.thumb) URL.revokeObjectURL(b.thumb);
    set((s) => ({
      people: s.people
        .filter((p) => p.id !== from)
        .map((p) =>
          p.id === into
            ? { ...p, name: p.name || b.name, itemIds: [...new Set([...p.itemIds, ...b.itemIds])] }
            : p,
        ),
    }));
  },

  hide(id) {
    const p = get().people.find((x) => x.id === id);
    if (p?.thumb) URL.revokeObjectURL(p.thumb);
    set((s) => ({ people: s.people.filter((x) => x.id !== id) }));
  },

  reset() {
    generation += 1;
    revokeAll(get().people);
    set({ status: 'idle', progress: null, people: [], faces: {} });
  },
}));

onStartOver(() => usePeople.getState().reset());

export const personName = (p: Person, index: number) => p.name || `Person ${index + 1}`;

// In the background, when no one is being looked for: free face recognition.
onShed(async () => {
  const status = usePeople.getState().status;
  if (status !== 'running' && status !== 'loading') await unloadFaceApi();
});

onPictureChanged((id) =>
  usePeople.setState((s) => {
    const faces = { ...s.faces };
    delete faces[id];
    return { faces };
  }),
);
