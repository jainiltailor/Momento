import type { Tier } from '../analysis/capability.ts';
import type { ContextHints } from '../context/context.ts';
import type { Answers, Question } from '../wizard/types.ts';

export type PostFormat = 'single' | 'carousel' | 'collage' | 'panorama';
export type PostRatio = '3:4' | '4:5' | '1:1' | '1.91:1';

/** Width / height of each post shape. Instagram keeps 3:4 uncropped when posting from its app. */
export const RATIO_ASPECT: Record<PostRatio, number> = {
  '3:4': 3 / 4,
  '4:5': 4 / 5,
  '1:1': 1,
  '1.91:1': 1.91,
};

export const POST_QUESTIONS: Question[] = [
  {
    id: 'format',
    title: 'What kind of post?',
    options: [
      { value: 'single', label: 'Single photo', hint: 'Your best shot' },
      { value: 'carousel', label: 'Carousel', hint: 'Up to 20 slides' },
      { value: 'collage', label: 'Collage', hint: '2 to 9 photos in one' },
      {
        value: 'panorama',
        label: 'Seamless carousel',
        hint: 'One picture that flows across the slides as you swipe',
      },
    ],
  },
  {
    id: 'ratio',
    title: 'What shape?',
    help: 'Every slide of a carousel uses the same shape, as Instagram crops odd ones to match the first.',
    options: [
      { value: '3:4', label: 'Tall 3:4', hint: '1080 × 1440, fills the profile grid' },
      { value: '4:5', label: 'Portrait 4:5', hint: '1080 × 1350, the classic size' },
      { value: '1:1', label: 'Square 1:1', hint: '1080 × 1080' },
      { value: '1.91:1', label: 'Landscape', hint: '1080 × 566, for wide shots' },
    ],
  },
  {
    id: 'videos',
    title: 'Video clips in a carousel?',
    help: 'Clips become video slides in the Full bleed carousel. Other formats use photos only.',
    options: [
      { value: 'no', label: 'Photos only' },
      { value: 'yes', label: 'Add my best clips', hint: 'Up to 3 short video slides' },
    ],
  },
  {
    id: 'mood',
    title: 'Pick a mood',
    options: [
      { value: 'clean', label: 'Clean', hint: 'Minimal, true colours' },
      { value: 'vibrant', label: 'Bold & vibrant', hint: 'Punchy colour' },
      { value: 'vintage', label: 'Vintage', hint: 'Warm, faded film' },
      { value: 'pastel', label: 'Soft pastel', hint: 'Light and dreamy' },
    ],
  },
  {
    id: 'text',
    title: 'Text on the image?',
    options: [
      { value: 'none', label: 'No text' },
      { value: 'title', label: 'Title only' },
      { value: 'titleDate', label: 'Title + date or place' },
    ],
  },
  {
    id: 'strength',
    title: 'How strong a filter?',
    options: [
      { value: 'natural', label: 'Natural' },
      { value: 'light', label: 'Light' },
      { value: 'strong', label: 'Strong' },
    ],
  },
  {
    id: 'photos',
    title: 'Which photos?',
    options: [
      { value: 'auto', label: 'Pick the best for me', hint: 'Skips blurry and similar shots' },
      { value: 'manual', label: "I'll choose", hint: 'Select them next' },
    ],
  },
];

export function postDefaults(hints: ContextHints): Answers {
  return {
    format: 'carousel',
    ratio: '3:4',
    videos: 'no',
    mood: hints.mood,
    text: hints.title ? 'titleDate' : 'none',
    strength: 'light',
    photos: 'auto',
  };
}

/** How many photos a format takes. */
export const FORMAT_LIMITS: Record<PostFormat, { min: number; max: number; auto: number }> = {
  single: { min: 1, max: 3, auto: 3 },
  carousel: { min: 2, max: 20, auto: 10 },
  collage: { min: 2, max: 9, auto: 4 },
  panorama: { min: 1, max: 15, auto: 8 },
};

const WIDTHS: Record<Tier, number> = { '4k': 2160, '2k': 1440, '1080p': 1080, '720p': 1080 };

/** Export sizes for a post shape, e.g. 3:4 at 1080p is 1080 × 1440. */
export function postSizes(ratio: PostRatio): Record<Tier, { width: number; height: number }> {
  const a = RATIO_ASPECT[ratio];
  const out = {} as Record<Tier, { width: number; height: number }>;
  for (const [tier, width] of Object.entries(WIDTHS) as Array<[Tier, number]>)
    out[tier] = { width, height: Math.round(width / a) };
  return out;
}
