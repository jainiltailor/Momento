import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { useAnalysis } from '../analysis/store.ts';
import { dateRangeLabel, type AlbumStyle, type ThemeColor } from '../context/context.ts';
import { sortByDate, useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { createOutputStore, type Variant } from '../output/outputStore.ts';
import type { PhotoInfo } from '../post/layouts.ts';
import { usablePhotos } from '../post/store.ts';
import { useProject } from '../project/store.ts';
import { withDefaults, type Answers } from '../wizard/types.ts';
import { buildAlbumRecipes, pageMm, type PageOrientation, type PageSize } from './layouts.ts';
import { ALBUM_QUESTIONS, albumDefaults } from './questions.ts';

const PREVIEW_W = 420;

export const useAlbumOutput = createOutputStore({
  module: 'album',
  previewSize: () => {
    const a = currentAlbumAnswers();
    const { w, h } = pageMm(a.size as PageSize, a.orientation as PageOrientation);
    return { width: PREVIEW_W, height: Math.round((PREVIEW_W * h) / w) };
  },
  pool: (variant: Variant) => {
    const used = new Set(variant.pages.flatMap((p) => p.cells.map((c) => c.itemId)));
    return usablePhotos()
      .filter((i) => !used.has(i.id))
      .map((i) => i.id);
  },
});

type Phase = 'wizard' | 'pick' | 'results';

interface AlbumState {
  phase: Phase;
  answers: Answers;
  picked: string[];
  setPhase: (phase: Phase) => void;
  answer: (id: string, value: string) => void;
  togglePick: (id: string) => void;
  reset: () => void;
}

export const MAX_ALBUM_PHOTOS = 100;

export const useAlbum = create<AlbumState>((set, get) => ({
  phase: 'wizard',
  answers: {},
  picked: [],
  setPhase: (phase) => set({ phase }),
  answer: (id, value) => set((s) => ({ answers: { ...s.answers, [id]: value } })),
  togglePick: (id) => {
    const picked = get().picked;
    set({ picked: picked.includes(id) ? picked.filter((p) => p !== id) : [...picked, id] });
  },
  reset: () => set({ phase: 'wizard', answers: {}, picked: [] }),
}));

onStartOver(() => useAlbum.getState().reset());

export function currentAlbumAnswers(): Answers {
  return withDefaults(
    ALBUM_QUESTIONS,
    useAlbum.getState().answers,
    albumDefaults(useProject.getState().hints),
  );
}

function info(item: MediaItem): PhotoInfo {
  const r = useAnalysis.getState().results[item.id];
  return {
    id: item.id,
    orientation: item.orientation,
    takenAt: item.takenAt,
    score: r?.score ?? 50,
  };
}

/** Photos for the album: all good ones (no near-duplicates; blurry ones only if needed), or the user's pick. */
function albumPhotos(a: Answers): MediaItem[] {
  const items = useMedia.getState().items;
  if (a.photos === 'manual') {
    const picked = useAlbum.getState().picked;
    return picked.map((id) => items.find((i) => i.id === id)).filter((i): i is MediaItem => !!i);
  }
  const { results } = useAnalysis.getState();
  const usable = usablePhotos();
  const sharp = usable.filter((i) => {
    const r = results[i.id];
    return !(r?.kind === 'image' && r.flags.blurry);
  });
  return sharp.length >= 4 ? sharp : usable;
}

export async function generateAlbums() {
  const a = currentAlbumAnswers();
  const photos = albumPhotos(a);
  const hints = useProject.getState().hints;
  const dates = dateRangeLabel(sortByDate(photos).map((i) => i.takenAt));
  const recipes = buildAlbumRecipes(photos.map(info), {
    style: a.style as AlbumStyle,
    size: a.size as PageSize,
    orientation: a.orientation as PageOrientation,
    pages: a.pages === 'auto' ? 'auto' : Number(a.pages),
    captions: a.captions as 'dates' | 'none',
    theme: a.theme as ThemeColor,
    title: hints.title,
    subtitle: hints.subtitle || dates,
  });
  useAlbum.getState().setPhase('results');
  await useAlbumOutput.getState().setVariants(recipes);
}
