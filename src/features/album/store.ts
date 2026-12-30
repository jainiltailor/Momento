import { create } from 'zustand';
import { noteMade } from '../create/upToDate.ts';
import { onStartOver } from '../../app/session.ts';
import { useAnalysis } from '../analysis/store.ts';
import { DESIGNS, type DesignId, type Texture } from './designs.ts';
import { currentProfile } from '../suggest/current.ts';
import { rankAlbums } from '../suggest/album.ts';
import { dateRangeLabel, type AlbumStyle, type ThemeColor } from '../context/context.ts';
import { MAX_ITEMS } from '../media/limits.ts';
import { sortByDate, useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { createOutputStore, type Variant } from '../output/outputStore.ts';
import type { PhotoInsight } from '../captions/themes.ts';
import type { PhotoInfo } from '../post/layouts.ts';
import { usablePhotos } from '../post/store.ts';
import { useProject } from '../project/store.ts';
import { pickTrends } from '../trends/pack.ts';
import { personName, usePeople } from '../people/store.ts';
import { withDefaults, type Answers } from '../wizard/types.ts';
import { useCutouts } from '../cutout/store.ts';
import {
  buildAlbumPages,
  buildAlbumRecipes,
  pageMm,
  type AlbumOptions,
  type PageOrientation,
  type PageSize,
} from './layouts.ts';
import { ALBUM_QUESTIONS, albumDefaults } from './questions.ts';

// Sharp enough for a page grid on high-density screens; close-ups render larger on demand.
const PREVIEW_W = 560;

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

/** An album can use everything in the library. */
export const MAX_ALBUM_PHOTOS = MAX_ITEMS;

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
    ...(item.gps ? { gps: item.gps } : {}),
    ...(r?.kind === 'image' && r.faces ? { faces: r.faces.length } : {}),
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

/** What each photo shows, for captions: faces, classifier labels and colour cues. */
function photoInsights(photos: readonly MediaItem[]): Map<string, PhotoInsight> {
  const { results } = useAnalysis.getState();
  return new Map(
    photos.map((p) => {
      const r = results[p.id];
      const img = r?.kind === 'image' ? r : null;
      return [
        p.id,
        {
          id: p.id,
          takenAt: p.takenAt,
          faces: img?.faces?.length ?? 0,
          labels: img?.labels ?? null,
          scene: img?.metrics.scene ?? null,
        },
      ];
    }),
  );
}

/** People found in the photos, as album chapters (named people first). */
function peopleChapters() {
  const people = usePeople.getState().people;
  return people
    .map((p, i) => ({ name: personName(p, i), ids: p.itemIds, named: !!p.name }))
    .sort((a, b) => Number(b.named) - Number(a.named) || b.ids.length - a.ids.length)
    .map(({ name, ids }) => ({ name, ids }));
}

export async function generateAlbums() {
  noteMade('album');
  const a = currentAlbumAnswers();
  const photos = albumPhotos(a);
  const hints = useProject.getState().hints;
  const dates = dateRangeLabel(sortByDate(photos).map((i) => i.takenAt));
  const asked = useAlbum.getState().answers;
  const infos = photos.map(info);
  const base = {
    size: a.size as PageSize,
    orientation: a.orientation as PageOrientation,
    pages: a.pages === 'auto' ? ('auto' as const) : Number(a.pages),
    captions: a.captions as 'smart' | 'dates' | 'none',
    occasion: hints.occasion,
    insights: photoInsights(photos),
    theme: a.theme as ThemeColor,
    texture: (a.texture as Texture | 'auto' | undefined) ?? 'auto',
    place: hints.place ?? undefined,
    ...(a.chapters === 'people' ? { people: peopleChapters() } : {}),
    title: hints.title,
    subtitle: hints.subtitle || dates,
  };
  const chapterOpts = (c: string | undefined) => ({
    chapters: c === 'yes' || c === 'story',
    chapterStories: c === 'story',
  });
  // Neither a design nor a style chosen: three looks that suit these photos and the occasion.
  const smart = !asked.design && !asked.style;
  const recipes = smart
    ? rankAlbums(currentProfile(), hints.title, 8).flatMap((pk, k) => {
        const c = pk.value;
        const options = {
          ...base,
          style: c.style,
          design: c.design,
          ...chapterOpts(asked.chapters ?? c.chapters),
        };
        const pages = buildAlbumPages(infos, options, c.density, k);
        if (!pages.length) return [];
        const id = `album-${k}-${c.design}-${c.style}`;
        builds.set(id, { infos, options, density: c.density, seed: k });
        const name =
          c.design === 'auto'
            ? `${c.style[0]!.toUpperCase()}${c.style.slice(1)}`
            : (DESIGNS[c.design]?.name ?? 'Album');
        return [{ id, name, description: `${pk.why} · ${pages.length} pages`, pages }];
      })
    : buildAlbumRecipes(infos, {
        ...base,
        style: a.style as AlbumStyle,
        design: (a.design as DesignId | undefined) ?? 'auto',
        ...chapterOpts(a.chapters),
      });
  // Photos that break out of their frames need their subject found.
  useCutouts
    .getState()
    .want(
      recipes.flatMap((r) =>
        r.pages.flatMap((p) => p.cells.filter((c) => c.breakout).map((c) => c.itemId)),
      ),
    );
  // Trending looks: the best album again in a trend's colours (albums take a trend's look only).
  const trending = smart
    ? pickTrends(useProject.getState().context, hints.occasion, photos.length, 'album')
        .filter((p) => p.trend.mood && recipes[0])
        .map((p) => ({
          id: `album-trend-${p.trend.id}`,
          name: `${recipes[0]!.name} · ${p.trend.name}`,
          description: p.why,
          pages: recipes[0]!.pages.map((pg) => ({
            ...pg,
            look: { ...pg.look, mood: p.trend.mood! },
          })),
          kind: 'trending' as const,
        }))
    : [];
  const all = [...recipes.slice(0, 3), ...trending, ...recipes.slice(3)];
  useAlbum.getState().setPhase('results');
  await useAlbumOutput.getState().setVariants(all);
}

/** How each smart option was made, so Shuffle can make it again with other layouts. Memory only. */
const builds = new Map<
  string,
  { infos: PhotoInfo[]; options: AlbumOptions; density: 'balanced' | 'airy' | 'rich'; seed: number }
>();

/** Shuffle: the same look with other layouts, other page art and doodles (Undo brings the last back). */
export async function shuffleAlbum(id: string) {
  const b = builds.get(id);
  if (!b) return;
  b.seed += 11;
  await useAlbumOutput
    .getState()
    .setPages(id, buildAlbumPages(b.infos, b.options, b.density, b.seed));
}

export const canShuffleAlbum = (id: string) => builds.has(id);

onStartOver(() => builds.clear());
