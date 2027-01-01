import { create } from 'zustand';
import { noteMade } from '../create/upToDate.ts';
import { lowMemoryDevice } from '../../lib/device.ts';
import { onStartOver } from '../../app/session.ts';
import type { Look, Page } from '../../lib/render/recipe.ts';
import { dateRangeLabel, type Mood } from '../context/context.ts';
import { sortByDate, useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { maskCoverage } from '../cutout/mask.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useCutouts } from '../cutout/store.ts';
import { createOutputStore, type Variant } from '../output/outputStore.ts';
import { usablePhotos } from '../post/store.ts';
import { useProject } from '../project/store.ts';
import { pickTrends } from '../trends/pack.ts';
import type { Answers } from '../wizard/types.ts';
import { withDefaults } from '../wizard/types.ts';
import { forgetColors, photoColors } from './colors.ts';
import { IMAGE_QUESTIONS, imageDefaults, MAX_IMAGE_PHOTOS } from './questions.ts';
import { rankImages, suggestedCount, type StyleChoice } from './suggest.ts';
import { templateById, type ImageContext } from './templates.ts';

export const useImageOutput = createOutputStore({
  module: 'image',
  previewSize: { width: 360, height: 640 },
  pool: (variant: Variant) => {
    const used = new Set(variant.pages.flatMap((p) => p.cells.map((c) => c.itemId)));
    return usablePhotos()
      .filter((i) => !used.has(i.id))
      .map((i) => i.id);
  },
});

type Phase = 'wizard' | 'pick' | 'results';

interface ImageState {
  phase: Phase;
  answers: Answers;
  picked: string[];
  /** Cut-out stories were left out: no cut-out model installed. */
  cutoutsOff: boolean;
  setPhase: (phase: Phase) => void;
  answer: (id: string, value: string) => void;
  togglePick: (id: string) => void;
  reset: () => void;
}

export const useImage = create<ImageState>((set, get) => ({
  phase: 'wizard',
  answers: {},
  picked: [],
  cutoutsOff: false,
  setPhase: (phase) => set({ phase }),
  answer: (id, value) => set((s) => ({ answers: { ...s.answers, [id]: value } })),
  togglePick: (id) => {
    const picked = get().picked;
    if (picked.includes(id)) set({ picked: picked.filter((p) => p !== id) });
    else if (picked.length < MAX_IMAGE_PHOTOS) set({ picked: [...picked, id] });
  },
  reset: () => set({ phase: 'wizard', answers: {}, picked: [], cutoutsOff: false }),
}));

/** How each option was made, so Shuffle can make it again differently. Memory only. */
interface Build {
  template: string;
  ids: string[];
  aspects: number[];
  seed: number;
  ctx: Omit<ImageContext, 'ids' | 'aspects' | 'seed'>;
  words: boolean;
}
const builds = new Map<string, Build>();

onStartOver(() => {
  useImage.getState().reset();
  builds.clear();
  forgetColors();
});

export function currentImageAnswers(): Answers {
  return withDefaults(
    IMAGE_QUESTIONS,
    useImage.getState().answers,
    imageDefaults(useProject.getState().hints),
  );
}

const STRENGTH = 0.6;

function lookFor(mood: Mood | Look['mood']): Look {
  return { mood, strength: STRENGTH, brightness: 0, warmth: 0 };
}

/** Words off: no title boxes, labels or captions; the photos stay. */
function withoutWords(p: Page): Page {
  return {
    ...p,
    boxes: [],
    cells: p.cells.map((c) => ({ ...c, caption: undefined })),
    ...(p.art ? { art: { ...p.art, mid: p.art.mid?.filter((m) => m.kind !== 'label') } } : {}),
    stampText: undefined,
  };
}

function buildPages(b: Build): Page[] {
  const t = templateById(b.template);
  if (!t) return [];
  const c = { ...b.ctx, ids: b.ids, aspects: b.aspects, seed: b.seed };
  const pages = t.buildSet ? t.buildSet(c) : [t.build(c)];
  return b.words ? pages : pages.map(withoutWords);
}

/** Photos whose subject is cut out (or drawn over text) in these pages. */
function cutoutIds(pages: Page[]): string[] {
  return pages.flatMap((p) =>
    p.cells.filter((c) => c.subject || c.front || c.breakout).map((c) => c.itemId),
  );
}

function aspectOf(i: MediaItem) {
  return i.width && i.height ? i.width / i.height : 1;
}

/** The photos to use, best first: the user's picks, or the best of the library. */
function chosenPhotos(a: Answers): { photos: MediaItem[]; exact: boolean } {
  const { picked } = useImage.getState();
  const items = useMedia.getState().items;
  if (a.photos === 'manual' && picked.length) {
    const photos = picked
      .map((id) => items.find((i) => i.id === id))
      .filter((i): i is MediaItem => !!i);
    return { photos, exact: true };
  }
  const best = usablePhotos();
  const hints = useProject.getState().hints;
  const count =
    a.count && a.count !== 'auto'
      ? Math.min(Number(a.count), best.length)
      : suggestedCount(best.length, hints.occasion);
  return { photos: best.slice(0, Math.min(count, MAX_IMAGE_PHOTOS)), exact: false };
}

/**
 * A person mask worth cutting out: a sensible size, and mostly crisp. The
 * person model also draws masks on cups and cats, but those come out either
 * nearly full-frame or soft-edged (measured on test photos: a person 38% of
 * the frame with 9% soft pixels, a cup 75%, a cat 29% soft).
 */
function personLike(alpha: ArrayLike<number>): boolean {
  const cover = maskCoverage(alpha);
  let soft = 0;
  let any = 0;
  for (let i = 0; i < alpha.length; i++) {
    const a = alpha[i]!;
    if (a > 25) {
      any++;
      if (a < 230) soft++;
    }
  }
  return cover > 0.06 && cover < 0.6 && soft / Math.max(1, any) < 0.2;
}

/** Make the options (three smart picks first, more to scroll) and render previews. */
export async function generateImages() {
  noteMade('image');
  const a = currentImageAnswers();
  const hints = useProject.getState().hints;
  const { photos, exact } = chosenPhotos(a);
  builds.clear();
  if (!photos.length) {
    useImage.getState().setPhase('results');
    await useImageOutput.getState().setVariants([]);
    return;
  }
  const picks = rankImages(photos.length, hints.occasion, {
    exact,
    style: (a.style as StyleChoice) ?? 'auto',
  });
  const colors = await photoColors(photos.map((p) => p.thumbUrl));
  const date = dateRangeLabel(sortByDate(photos).map((i) => i.takenAt));
  const ctx: Build['ctx'] = {
    title: hints.title,
    subtitle: hints.subtitle,
    date,
    place: hints.place ?? '',
    occasion: hints.occasion,
    names: hints.names,
    colors,
    look: lookFor((a.mood as Mood) ?? 'clean'),
  };
  // Cut-out stories need a model for clean edges, and a photo with a clear subject.
  let canCut = false;
  const withSubject: MediaItem[] = [];
  // Not on phones: the models that cut subjects out use more memory than a phone's browser allows.
  const phone = lowMemoryDevice();
  if (!phone && picks.some((p) => p.template.cutout)) {
    const cutouts = useCutouts.getState();
    if (await cutouts.check()) {
      // People only: the photos where the person model finds someone.
      canCut = true;
      // The person model draws a mask on anything, so photos where face detection
      // found nobody are left out.
      const { results } = useAnalysis.getState();
      // Each takes a few seconds: enough for the biggest design, from the first few photos.
      const enough = Math.max(...picks.map((p) => (p.template.cutout ? p.template.max : 0)));
      let tries = enough + 4;
      for (const p of photos) {
        const r = results[p.id];
        const faces = r?.kind === 'image' ? r.faces : null;
        // faces is null when face detection couldn't run: then only the mask size decides.
        if (faces && faces.length === 0) continue;
        if (withSubject.length >= enough || tries-- <= 0) break;
        const m = await cutouts.ensure(p.id);
        if (m && personLike(m.alpha)) withSubject.push(p);
      }
    }
  }
  useImage.setState({ cutoutsOff: !phone && !canCut && picks.some((p) => p.template.cutout) });
  const variants: Variant[] = [];
  picks.forEach((pick, k) => {
    let use = photos.slice(0, pick.count);
    if (pick.template.cutout) {
      if (!canCut) return;
      // Only photos with a clean subject: a bad mask looks worse than no cut-out.
      if (withSubject.length < pick.template.min) return;
      use = withSubject.slice(0, Math.min(pick.count, pick.template.max));
    }
    const b: Build = {
      template: pick.template.id,
      ids: use.map((p) => p.id),
      aspects: use.map(aspectOf),
      seed: 11 + k,
      ctx,
      words: a.text !== 'none',
    };
    const pages = buildPages(b);
    if (!pages.length) return;
    const id = `image-${pick.template.id}`;
    builds.set(id, b);
    variants.push({
      id,
      name: pick.template.name,
      description: pick.why,
      pages,
      kind: 'suggested',
    });
  });
  // Trending: the trends that fit what was written, made with these photos, after the first three.
  const trending: Variant[] = [];
  for (const [k, pick] of pickTrends(
    useProject.getState().context,
    hints.occasion,
    photos.length,
    'image',
  ).entries()) {
    const t = templateById(pick.trend.image!);
    if (!t || t.min > photos.length || (t.cutout && !canCut)) continue;
    // The same template as a suggestion above, with no look of its own, would be a copy.
    if (!pick.trend.mood && variants.slice(0, 3).some((v) => builds.get(v.id)?.template === t.id))
      continue;
    const use = (t.cutout ? withSubject : photos).slice(0, Math.min(t.max, photos.length));
    if (use.length < t.min) continue;
    const b: Build = {
      template: t.id,
      ids: use.map((p) => p.id),
      aspects: use.map(aspectOf),
      seed: 51 + k,
      ctx: pick.trend.mood ? { ...ctx, look: lookFor(pick.trend.mood) } : ctx,
      words: a.text !== 'none',
    };
    const pages = buildPages(b);
    if (!pages.length) continue;
    const id = `image-trend-${pick.trend.id}`;
    builds.set(id, b);
    trending.push({ id, name: pick.trend.name, description: pick.why, pages, kind: 'trending' });
  }
  variants.splice(Math.min(3, variants.length), 0, ...trending);
  // Cut-outs: the subject masks are made when a page needs them.
  const cut = [...new Set(variants.flatMap((v) => cutoutIds(v.pages)))];
  if (cut.length) useCutouts.getState().want(cut);
  useImage.getState().setPhase('results');
  await useImageOutput.getState().setVariants(variants);
}

export function canShuffleImage(id: string): boolean {
  return builds.has(id);
}

/** The same template made again: photos in another order and a fresh scatter. Undo brings it back. */
export async function shuffleImage(id: string) {
  const b = builds.get(id);
  if (!b) return;
  const order = b.ids.map((_, i) => i);
  // Keep the best photo in the lead spot now and then, otherwise rotate.
  const shift = 1 + (b.seed % Math.max(1, order.length - 1));
  const rotated = order.map((_, i) => order[(i + shift) % order.length]!);
  const next: Build = {
    ...b,
    ids: rotated.map((i) => b.ids[i]!),
    aspects: rotated.map((i) => b.aspects[i]!),
    seed: b.seed + 101,
  };
  const pages = buildPages(next);
  if (!pages.length) return;
  builds.set(id, next);
  await useImageOutput.getState().setPages(id, pages);
}
