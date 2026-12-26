import { create } from 'zustand';
import { applyFocus } from '../people/focus.ts';
import { currentProfile } from '../suggest/current.ts';
import { suggestPosts } from '../suggest/post.ts';
import { onStartOver } from '../../app/session.ts';
import { rankItems, useAnalysis } from '../analysis/store.ts';
import { dateRangeLabel, type Mood } from '../context/context.ts';
import { sortByDate, useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { createOutputStore, type Variant } from '../output/outputStore.ts';
import { useProject } from '../project/store.ts';
import type { Answers } from '../wizard/types.ts';
import { withDefaults } from '../wizard/types.ts';
import { buildPostRecipes, type PhotoInfo } from './layouts.ts';
import {
  FORMAT_LIMITS,
  POST_QUESTIONS,
  postDefaults,
  postSizes,
  RATIO_ASPECT,
  type PostFormat,
  type PostRatio,
} from './questions.ts';

export { postSizes };

export const currentRatio = (): PostRatio => (currentAnswers().ratio as PostRatio) ?? '3:4';

export const usePostOutput = createOutputStore({
  module: 'post',
  previewSize: () => ({ width: 480, height: Math.round(480 / RATIO_ASPECT[currentRatio()]) }),
  pool: (variant: Variant) => {
    const used = new Set(variant.pages.flatMap((p) => p.cells.map((c) => c.itemId)));
    return usablePhotos()
      .filter((i) => !used.has(i.id))
      .map((i) => i.id);
  },
});

type Phase = 'wizard' | 'pick' | 'results';

interface PostState {
  phase: Phase;
  answers: Answers;
  picked: string[];
  setPhase: (phase: Phase) => void;
  answer: (id: string, value: string) => void;
  togglePick: (id: string) => void;
  reset: () => void;
}

export const usePost = create<PostState>((set, get) => ({
  phase: 'wizard',
  answers: {},
  picked: [],
  setPhase: (phase) => set({ phase }),
  answer: (id, value) => set((s) => ({ answers: { ...s.answers, [id]: value } })),
  togglePick: (id) => {
    const format = currentAnswers().format as PostFormat;
    const max = FORMAT_LIMITS[format].max;
    const picked = get().picked;
    if (picked.includes(id)) set({ picked: picked.filter((p) => p !== id) });
    else if (picked.length < max) set({ picked: [...picked, id] });
  },
  reset: () => set({ phase: 'wizard', answers: {}, picked: [] }),
}));

onStartOver(() => usePost.getState().reset());

export function currentAnswers(): Answers {
  return withDefaults(
    POST_QUESTIONS,
    usePost.getState().answers,
    postDefaults(useProject.getState().hints),
  );
}

/** Photos ranked best first, without near-duplicates. Blurry ones go last. */
/** The best ready videos, for video slides in a carousel. */
export function usableClips(max = 3): MediaItem[] {
  const { items } = useMedia.getState();
  const { results } = useAnalysis.getState();
  return rankItems(
    items.filter((i) => i.kind === 'video' && i.status === 'ready'),
    results,
  ).slice(0, max);
}

export function usablePhotos(): MediaItem[] {
  const { items } = useMedia.getState();
  const { results } = useAnalysis.getState();
  const ranked = rankItems(
    applyFocus(items.filter((i) => i.kind === 'image' && i.status === 'ready')),
    results,
  );
  const blurry = (i: MediaItem) => {
    const r = results[i.id];
    return r?.kind === 'image' && r.flags.blurry;
  };
  return [...ranked.filter((i) => !blurry(i)), ...ranked.filter(blurry)];
}

function info(item: MediaItem): PhotoInfo {
  const r = useAnalysis.getState().results[item.id];
  return {
    id: item.id,
    orientation: item.orientation,
    takenAt: item.takenAt,
    score: r?.score ?? 50,
    kind: item.kind,
    ...(item.width && item.height ? { aspect: item.width / item.height } : {}),
  };
}

/** Build the three variations from the answers and start rendering previews. */
const FORMAT_NAME: Record<PostFormat, string> = {
  single: 'Single photo',
  carousel: 'Carousel',
  collage: 'Collage',
  panorama: 'Seamless carousel',
};

export async function generatePosts() {
  const a = currentAnswers();
  const { picked, answers } = usePost.getState();
  const items = useMedia.getState().items;
  const manual =
    a.photos === 'manual' && picked.length
      ? picked.map((id) => items.find((i) => i.id === id)).filter((i): i is MediaItem => !!i)
      : null;
  const hints = useProject.getState().hints;

  const recipesFor = (format: PostFormat) => {
    const chosen = manual ? [...manual] : usablePhotos().slice(0, FORMAT_LIMITS[format].auto);
    const dates = dateRangeLabel(sortByDate(chosen).map((i) => i.takenAt));
    const title = hints.title || (a.text === 'title' ? dates : '');
    const subtitle = hints.subtitle || (title === dates ? '' : dates);
    // Video slides only for carousels, when asked for.
    if (format === 'carousel' && a.videos === 'yes') chosen.push(...usableClips());
    return buildPostRecipes(chosen.map(info), {
      format,
      ratio: (a.ratio as PostRatio) ?? '3:4',
      mood: a.mood as Mood,
      text: a.text as 'none' | 'title' | 'titleDate',
      strength: a.strength as 'natural' | 'light' | 'strong',
      title,
      subtitle,
    });
  };

  // No kind of post chosen: the three that suit these photos best, one of each.
  const recipes = answers.format
    ? recipesFor(a.format as PostFormat)
    : suggestPosts(currentProfile()).flatMap((pk) => {
        const first = recipesFor(pk.value)[0];
        return first
          ? [{ ...first, name: `${FORMAT_NAME[pk.value]} · ${first.name}`, description: pk.why }]
          : [];
      });
  usePost.getState().setPhase('results');
  await usePostOutput.getState().setVariants(recipes);
}
