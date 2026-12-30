import { create } from 'zustand';
import { applyFocus } from '../people/focus.ts';
import { currentProfile } from '../suggest/current.ts';
import { rankStories, type StoryChoice } from '../suggest/story.ts';
import { designById } from './design/library.ts';
import { useCutouts } from '../cutout/store.ts';
import type { OptionKind } from '../kinds/kinds.ts';
import { useReference } from '../reference/store.ts';
import { pickTrends } from '../trends/pack.ts';
import { noteMade } from '../create/upToDate.ts';
import { onStartOver } from '../../app/session.ts';
import type { FontId, LookMood } from '../../lib/render/recipe.ts';
import { inputTier, lowerTier, STORY_SIZE, TIER_LABEL, type Tier } from '../analysis/capability.ts';
import { rankItems, useAnalysis, whenChecked } from '../analysis/store.ts';
import { dateRangeLabel, type Vibe } from '../context/context.ts';
import { parseEdit, type TargetedOp } from '../edit/parseEdit.ts';
import { onPicturesSettled } from '../media/changed.ts';
import { sortByDate, useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { ENERGY_STEP } from '../music/beats.ts';
import { useMusic } from '../music/store.ts';
import { useUnsaved } from '../output/unsaved.ts';
import { useProject } from '../project/store.ts';
import { withDefaults, type Answers } from '../wizard/types.ts';
import {
  buildPlan,
  musicClip,
  VARIANT_INFO,
  type StoryMedia,
  type StoryOptions,
  type StoryPlan,
  type StoryVariant,
  type TemplateId,
} from './plan.ts';
import { templateName, TEMPLATES } from './templates.ts';
import { applyTimeline, type TimelineOp } from './timeline.ts';
import { attachSpeech } from './speech.ts';
import { useSpeech } from '../speech/store.ts';
import { STORY_QUESTIONS, storyDefaults } from './questions.ts';

export interface StoryVariantState {
  /** 'opt-0'… for smart options, 'beat' / 'cinematic' / 'montage' for takes on a chosen format. */
  id: string;
  name: string;
  description: string;
  /** Suggested (default), Trending or from the user's reference reel. */
  kind?: OptionKind;
  options: StoryOptions;
  plan: StoryPlan;
  /** Earlier options, for Undo. Memory only. */
  history: StoryOptions[];
  /** Options undone, for Redo. Cleared by any new change. */
  future: StoryOptions[];
  original: StoryOptions;
}

export interface StoryFeedback {
  unknown: string[];
  notes: string[];
}

type Phase = 'music' | 'wizard' | 'results';

interface StoryState {
  phase: Phase;
  answers: Answers;
  variants: StoryVariantState[];
  selected: string | null;
  feedback: StoryFeedback | null;
  setPhase: (phase: Phase) => void;
  answer: (id: string, value: string) => void;
  select: (id: string) => void;
  edit: (id: string, ops: TargetedOp[]) => void;
  describeChange: (id: string, text: string) => StoryFeedback;
  undo: (id: string) => void;
  redo: (id: string) => void;
  /** A hand edit on the timeline, with undo. */
  timelineEdit: (id: string, op: TimelineOp) => void;
  resetVariant: (id: string) => void;
  /** The last video made, for "Download everything". */
  made: File | null;
  setMade: (file: File | null) => void;
  /** Style from a loaded template, applied to new stories (memory only). */
  style: Partial<StoryOptions> | null;
  /** Change options directly (title style, video start points), with undo. */
  setOptions: (id: string, patch: Partial<StoryOptions>) => void;
  reset: () => void;
}

export function currentStoryAnswers(): Answers {
  return withDefaults(
    STORY_QUESTIONS,
    useStory.getState().answers,
    storyDefaults(useProject.getState().hints),
  );
}

/**
 * Photos and videos for the story: no near-duplicates, no blurry photos
 * (unless that's all there is). Live and Motion Photos play their clip
 * instead of the still unless `live` is false.
 */
export function storyItems(live = true): MediaItem[] {
  const { items } = useMedia.getState();
  const { results } = useAnalysis.getState();
  const byId = new Map(items.map((i) => [i.id, i]));
  const ready = applyFocus(items.filter((i) => i.status === 'ready' && !i.liveOf)).map((i) => {
    // A cropped photo is shown as the user cropped it: its clip can't be.
    const clip = live && i.live && !i.edit ? byId.get(i.live) : undefined;
    return clip?.status === 'ready' ? clip : i;
  });
  const ranked = rankItems(ready, results);
  const sharp = ranked.filter((i) => {
    const r = results[i.id];
    return !(r?.kind === 'image' && r.flags.blurry);
  });
  return sharp.length >= 3 ? sharp : ranked;
}

function storyMedia(items: readonly MediaItem[]): StoryMedia[] {
  const { results } = useAnalysis.getState();
  return items.map((i) => {
    const r = results[i.id];
    return {
      id: i.id,
      kind: i.kind,
      takenAt: i.takenAt,
      score: r?.score ?? 50,
      duration: i.duration,
      moments: r?.kind === 'video' ? r.moments : undefined,
      aspect: i.width && i.height ? i.width / i.height : undefined,
      subject: useCutouts.getState().quick[i.id],
    };
  });
}

function makePlan(options: StoryOptions): StoryPlan {
  const m = useMusic.getState();
  const clip = m.analysis ? musicClip(m.analysis, m.start, options.length, ENERGY_STEP) : null;
  let plan = buildPlan(storyMedia(storyItems(options.live !== false)), clip, options);
  if (options.timeline?.length) {
    const durations: Record<string, number> = {};
    for (const i of useMedia.getState().items) if (i.duration) durations[i.id] = i.duration;
    plan = applyTimeline(plan, options.timeline, durations).plan;
  }
  if (options.speech) plan = attachSpeech(plan, useSpeech.getState().words, options.captionStyle);
  if (options.videoBg && Object.keys(options.videoBg).length)
    plan = { ...plan, videoBg: options.videoBg };
  if (options.sfx) plan = { ...plan, sfx: options.sfx };
  if (options.platform && options.platform !== 'instagram')
    plan = { ...plan, platform: options.platform };
  return plan;
}

/** Re-make the plans after speech was found or a caption was corrected. */
export function refreshStoryPlans() {
  useStory.setState((s) => ({
    variants: s.variants.map((v) => (v.options.speech ? { ...v, plan: makePlan(v.options) } : v)),
  }));
}

/** Edits that re-make the cuts, so earlier timeline changes no longer line up. */
const RECUTS = new Set(['pace', 'photoFirst', 'replacePhoto', 'removePhoto']);

const MOOD_FOR_VIBE: Record<Vibe, LookMood> = {
  energetic: 'vibrant',
  cinematic: 'clean',
  emotional: 'vintage',
};
const FONT_FOR_VIBE: Record<Vibe, FontId> = {
  energetic: 'bold',
  cinematic: 'serif',
  emotional: 'script',
};

function baseOptions(variant: StoryVariant): StoryOptions {
  const a = currentStoryAnswers();
  const hints = useProject.getState().hints;
  const m = useMusic.getState();
  const vibe = a.vibe as Vibe;
  const songLeft = m.analysis ? m.analysis.duration - m.start : m.length;
  const items = storyItems();
  const dates = dateRangeLabel(sortByDate(items).map((i) => i.takenAt));
  const template = ((a.template as TemplateId | undefined) ?? 'auto') as TemplateId;
  // A photo dump has a well-known title when the user gave none.
  const fallback = template === 'photodump' ? 'photo dump' : dates;
  return {
    variant,
    template,
    vibe,
    length: Math.max(5, Math.min(m.length, songLeft)),
    fit: a.length === 'fit',
    text: a.text as StoryOptions['text'],
    title: hints.title || (a.text !== 'none' ? fallback : ''),
    subtitle: hints.title ? hints.subtitle || dates : template === 'photodump' ? dates : '',
    speed: 1,
    mood: MOOD_FOR_VIBE[vibe],
    font: FONT_FOR_VIBE[vibe],
    exclude: [],
    // A vlog shows what people say, when speech has been found.
    ...(template === 'vlog' ? { speech: true } : {}),
    // A loaded template's style (never its text or photos).
    ...(useStory.getState().style ?? {}),
  };
}

/** Distinct items in order of first appearance, for "photo 3" in edits. */
export function itemOrder(plan: StoryPlan): string[] {
  const seen: string[] = [];
  for (const shot of plan.shots)
    for (const it of shot.items) if (!seen.includes(it.id)) seen.push(it.id);
  return seen;
}

function applyStoryOps(options: StoryOptions, plan: StoryPlan, ops: readonly TargetedOp[]) {
  const next: StoryOptions = { ...options, exclude: [...options.exclude] };
  const notes: string[] = [];
  const order = itemOrder(plan);
  if (next.timeline?.length && ops.some((op) => RECUTS.has(op.type))) {
    delete next.timeline;
    notes.push(
      'The cuts were re-made, so your timeline changes were cleared. Undo brings them back.',
    );
  }
  const at = (index: number) => (index === -1 ? order.at(-1) : order[index - 1]);
  for (const op of ops) {
    switch (op.type) {
      case 'title':
        next.title = op.value;
        if (next.text === 'none') next.text = 'title';
        break;
      case 'subtitle':
        next.subtitle = op.value;
        if (next.text === 'none') next.text = 'title';
        break;
      case 'removeText':
        next.text = 'none';
        break;
      case 'font':
        next.font = op.font;
        break;
      case 'mood':
        next.mood = op.mood;
        break;
      case 'pace':
        next.speed = Math.min(3, Math.max(0.33, next.speed * op.factor));
        break;
      case 'photoFirst': {
        const id = at(op.index);
        if (id) next.firstId = id;
        else notes.push(`There is no photo ${op.index}.`);
        break;
      }
      case 'replacePhoto':
      case 'removePhoto': {
        const id = at(op.index);
        if (!id) notes.push(`There is no photo ${op.index}.`);
        else if (order.length - next.exclude.length <= 2)
          notes.push('At least two photos or videos are needed.');
        else next.exclude.push(id);
        break;
      }
      default:
        notes.push(
          'Videos support text, font, look, pace and photo changes. Size, position and colour edits are for posts and albums.',
        );
    }
  }
  return { options: next, notes: [...new Set(notes)] };
}

export const useStory = create<StoryState>((set, get) => ({
  phase: 'music',
  answers: {},
  variants: [],
  selected: null,
  feedback: null,
  made: null,
  style: null,
  setMade: (made) => set({ made }),
  setPhase: (phase) => set({ phase }),
  answer: (id, value) => set((s) => ({ answers: { ...s.answers, [id]: value } })),
  select: (id) => set({ selected: id, feedback: null }),

  edit(id, ops) {
    const v = get().variants.find((x) => x.id === id);
    if (!v || !ops.length) return;
    const { options, notes } = applyStoryOps(v.options, v.plan, ops);
    const plan = makePlan(options);
    set((s) => ({
      variants: s.variants.map((x) =>
        x.id === id ? { ...x, options, plan, history: [...x.history, x.options], future: [] } : x,
      ),
      feedback: { unknown: [], notes },
    }));
    useUnsaved.getState().mark('story', true);
  },

  setOptions(id, patch) {
    const v = get().variants.find((x) => x.id === id);
    if (!v) return;
    const options = { ...v.options, ...patch };
    set((s) => ({
      variants: s.variants.map((x) =>
        x.id === id
          ? {
              ...x,
              options,
              plan: makePlan(options),
              history: [...x.history, x.options],
              future: [],
            }
          : x,
      ),
      feedback: null,
    }));
    useUnsaved.getState().mark('story', true);
  },

  timelineEdit(id, op) {
    const v = get().variants.find((x) => x.id === id);
    if (!v) return;
    get().setOptions(id, { timeline: [...(v.options.timeline ?? []), op] });
  },

  describeChange(id, text) {
    const parsed = parseEdit(text);
    get().edit(id, parsed.ops);
    const fb = { unknown: parsed.unknown, notes: get().feedback?.notes ?? [] };
    set({ feedback: fb });
    return fb;
  },

  undo(id) {
    const v = get().variants.find((x) => x.id === id);
    const prev = v?.history.at(-1);
    if (!v || !prev) return;
    set((s) => ({
      variants: s.variants.map((x) =>
        x.id === id
          ? {
              ...x,
              options: prev,
              plan: makePlan(prev),
              history: x.history.slice(0, -1),
              future: [x.options, ...x.future],
            }
          : x,
      ),
      feedback: null,
    }));
  },

  redo(id) {
    const v = get().variants.find((x) => x.id === id);
    const next = v?.future[0];
    if (!v || !next) return;
    set((s) => ({
      variants: s.variants.map((x) =>
        x.id === id
          ? {
              ...x,
              options: next,
              plan: makePlan(next),
              history: [...x.history, x.options],
              future: x.future.slice(1),
            }
          : x,
      ),
      feedback: null,
    }));
  },

  resetVariant(id) {
    if (!get().variants.some((x) => x.id === id)) return;
    set((s) => ({
      variants: s.variants.map((x) =>
        x.id === id
          ? {
              ...x,
              options: x.original,
              plan: makePlan(x.original),
              history: [...x.history, x.options],
              future: [],
            }
          : x,
      ),
      feedback: null,
    }));
  },

  reset: () =>
    set({ phase: 'music', answers: {}, variants: [], selected: null, feedback: null, made: null }),
}));

onStartOver(() => useStory.getState().reset());

/** With a format chosen, the three options are three takes on it. */
const TAKE_NAME: Record<StoryVariant, string> = {
  beat: 'Punchy',
  cinematic: 'Smooth',
  montage: 'Mixed',
};
const TAKE_HINT: Record<StoryVariant, string> = {
  beat: 'Cuts closest to the beat.',
  cinematic: 'Longer shots and softer moves.',
  montage: 'Follows the song, with splits and stacks.',
};

/**
 * Make the three plans from the music and the answers. With the format left
 * on Auto, the three are chosen to fit these photos, videos and song (each
 * says why); with a format chosen, they are three takes on it.
 */
export function generateStories() {
  noteMade('story');
  const chosenFormat = useStory.getState().answers.template;
  const smart = !chosenFormat || chosenFormat === 'auto';
  const ids = ['beat', 'cinematic', 'montage'] as const;
  const variants: StoryVariantState[] = smart
    ? rankStories(currentProfile(), MAX_OPTIONS).map((pk, k) =>
        fromChoice(pk.value, pk.why, `opt-${k}`),
      )
    : ids.map((id) => {
        const options = baseOptions(id);
        const t = options.template ?? 'auto';
        const info =
          t === 'auto'
            ? VARIANT_INFO[id]
            : {
                name: `${templateName(t)} · ${TAKE_NAME[id]}`,
                description: `${TEMPLATES.find((x) => x.id === t)!.hint}. ${TAKE_HINT[id]}`,
              };
        return {
          id,
          ...info,
          options,
          original: options,
          plan: makePlan(options),
          history: [],
          future: [],
        };
      });
  // Trending: designs for the trends that fit what was written, after the first three.
  if (smart) {
    const p = currentProfile();
    const have = new Set(variants.slice(0, 3).map((v) => v.options.design));
    const trending = pickTrends(useProject.getState().context, p.occasion, p.photos, 'story')
      .filter((t) => designById(t.trend.story) && !have.has(t.trend.story))
      .map((t) => ({
        ...fromChoice(
          { template: 'auto', variant: 'montage', design: t.trend.story! },
          t.why,
          `trend-${t.trend.id}`,
        ),
        name: t.trend.name,
        kind: 'trending' as const,
      }));
    // A trend's design shouldn't also appear further down as a suggestion.
    const trendDesigns = new Set(trending.map((t) => t.options.design));
    const rest = variants.slice(3).filter((v) => !trendDesigns.has(v.options.design));
    variants.splice(3, variants.length, ...trending, ...rest);
  }
  const ref = referenceVariant();
  if (ref && smart) variants.splice(Math.min(3, variants.length), 0, ref);
  useStory.setState({ variants, selected: null, phase: 'results', feedback: null });
  useUnsaved.getState().mark('story', true);
  void warmSubjects();
}

/** The "+1" option made from the reference reel, when one was given. */
function referenceVariant(): StoryVariantState | null {
  const r = useReference.getState();
  if (r.status !== 'ready' || !r.designId || !designById(r.designId)) return null;
  const v = fromChoice(
    { template: 'auto', variant: 'montage', design: r.designId },
    r.summary.join('; ') + '.',
    'ref',
  );
  v.kind = 'reference';
  v.name = `From your reference: ${v.name}`;
  if (!r.loops) return v;
  const options = { ...v.options, loop: true };
  return { ...v, options, original: options, plan: makePlan(options) };
}

/** Adds (or replaces) the reference option in the results, after the three best. */
export function showReferenceOption() {
  const ref = referenceVariant();
  useStory.setState((s) => {
    const rest = s.variants.filter((v) => v.id !== 'ref');
    if (!ref) return { variants: rest, selected: s.selected === 'ref' ? null : s.selected };
    rest.splice(Math.min(3, rest.length), 0, ref);
    return { variants: rest };
  });
}

/**
 * The quick subject check on the best photos (no model, a few ms each). When
 * it learns something, options with subject effects pick their photos again,
 * so the cut-outs land on photos that have a clear subject.
 */
async function warmSubjects() {
  const ids = storyMedia(storyItems())
    .filter((m) => m.kind === 'image')
    .sort((a, b) => b.score - a.score)
    .slice(0, 24)
    .map((m) => m.id);
  if (!(await useCutouts.getState().warm(ids))) return;
  useStory.setState((s) => ({
    variants: s.variants.map((v) =>
      v.options.design && designById(v.options.design)?.usesSubject
        ? { ...v, plan: makePlan(v.options) }
        : v,
    ),
  }));
}

/** How many options the results show: the three best first, then more to swipe through. */
export const MAX_OPTIONS = 12;

function fromChoice(choice: StoryChoice, why: string, id: string): StoryVariantState {
  const { template, variant, design } = choice;
  const d = designById(design);
  const base = baseOptions(variant);
  const options: StoryOptions = d
    ? {
        ...base,
        design: d.id,
        mood: d.mood,
        font: d.font,
        // Designs carry their own title text unless the user said "No text".
        text: useStory.getState().answers.text ? base.text : 'title',
        title: useProject.getState().hints.title || '',
      }
    : {
        ...base,
        template,
        ...(template === 'vlog' ? { speech: true } : {}),
      };
  return {
    id,
    name: d ? d.name : template === 'auto' ? VARIANT_INFO[variant].name : templateName(template),
    description: why,
    options,
    original: options,
    plan: makePlan(options),
    history: [],
    future: [],
  };
}

let shuffles = 0;

/** Shuffle: the same option with another pick and order of photos and other camera moves. */
export function shuffleStory(id: string) {
  shuffles += 1;
  const seed = 1 + (((Date.now() / 997 + shuffles * 131) % 9973) | 0);
  useStory.getState().setOptions(id, { seed });
}

/** More like this: three new takes on an option (shuffled, faster, slower), right after it. */
export function moreLikeStory(id: string) {
  const s = useStory.getState();
  const at = s.variants.findIndex((v) => v.id === id);
  const v = s.variants[at];
  if (!v) return;
  const n = s.variants.filter((x) => x.id.startsWith(`${id}-more`)).length;
  const takes: Array<{ name: string; patch: Partial<StoryOptions> }> = [
    { name: 'shuffled', patch: { seed: 17 + n * 31 } },
    { name: 'faster', patch: { speed: Math.min(2, v.options.speed * 1.35), seed: 5 + n } },
    { name: 'slower', patch: { speed: Math.max(0.5, v.options.speed * 0.75), seed: 9 + n } },
  ];
  const extra = takes.map(({ name, patch }, k): StoryVariantState => {
    const options = { ...v.options, ...patch };
    return {
      id: `${id}-more${n + k}`,
      name: `${v.name} · ${name}`,
      description: v.description,
      options,
      original: options,
      plan: makePlan(options),
      history: [],
      future: [],
    };
  });
  useStory.setState({
    variants: [...s.variants.slice(0, at + 1), ...extra, ...s.variants.slice(at + 1)],
  });
}

/** Another part of the song for every option: the plans re-time to it, keeping each option's settings. */
export function repaceStories(start: number) {
  useMusic.getState().setStart(start);
  useStory.setState((s) => ({
    variants: s.variants.map((v) => ({ ...v, plan: makePlan(v.options) })),
  }));
}

export interface StoryQuality {
  tier: Tier;
  width: number;
  height: number;
  notice: string | null;
}

/** Output size: limited by the device's encoder and by the photos' resolution. */
export function storyQuality(plan: StoryPlan, device: Tier | null): StoryQuality {
  const items = useMedia.getState().items;
  const ids = itemOrder(plan);
  const sides = ids.flatMap((id) => {
    const i = items.find((x) => x.id === id);
    return i?.width ? [Math.min(i.width, i.height)] : [];
  });
  const fromInputs = inputTier(sides);
  let tier = lowerTier(device ?? '1080p', fromInputs);
  // Long videos at 4K make very large files and use a lot of memory.
  const long = plan.duration > 35 && tier === '4k';
  if (long) tier = '2k';
  const { width, height } = STORY_SIZE[tier];
  let notice: string | null = long
    ? `Videos longer than 30 seconds are made at up to 2K (${width}×${height}) to keep the file size and memory use manageable.`
    : null;
  if (tier === '1080p' || tier === '720p') {
    const why =
      fromInputs === tier
        ? 'your photos and videos are fairly small'
        : 'this device can encode up to that size';
    notice = `This video will be ${width}×${height} (${TIER_LABEL[tier]}) because ${why}.`;
  }
  return { tier, width, height, notice };
}

/** Photos were cropped: the plans follow their new shapes, and a finished video is out of date. */
onPicturesSettled(async (ids) => {
  if (!useStory.getState().variants.length) return;
  await whenChecked(ids);
  const s = useStory.getState();
  if (!s.variants.length) return;
  useStory.setState({
    variants: s.variants.map((v) => ({ ...v, plan: makePlan(v.options) })),
    made: null,
  });
  useUnsaved.getState().mark('story', true);
});
