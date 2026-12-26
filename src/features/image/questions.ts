import type { Tier } from '../analysis/capability.ts';
import type { ContextHints } from '../context/context.ts';
import type { Answers, Question } from '../wizard/types.ts';

export const IMAGE_QUESTIONS: Question[] = [
  {
    id: 'photos',
    title: 'Which photos?',
    options: [
      { value: 'auto', label: 'Pick the best for me', hint: 'Skips blurry and similar shots' },
      { value: 'manual', label: "I'll choose", hint: 'Up to 9, next' },
    ],
  },
  {
    id: 'count',
    title: 'How many photos on the story?',
    help: 'We suggest layouts that fit the number. Only used when we pick the photos.',
    compact: true,
    when: (a) => a.photos !== 'manual',
    options: [
      { value: 'auto', label: 'Suggest for me', hint: 'Based on your photos' },
      { value: '1', label: '1', hint: 'One big photo' },
      { value: '2', label: '2', hint: 'This or that, side by side' },
      { value: '3', label: '3', hint: 'Polaroids, rows' },
      { value: '4', label: '4', hint: 'Grid, film strip' },
      { value: '5', label: '5' },
      { value: '6', label: '6', hint: 'Grid of six' },
      { value: '7', label: '7' },
      { value: '8', label: '8' },
      { value: '9', label: '9', hint: 'Photo dump' },
    ],
  },
  {
    id: 'style',
    title: 'What kind of look?',
    options: [
      { value: 'auto', label: 'Surprise me', hint: 'A mix, best first' },
      { value: 'grid', label: 'Grids', hint: 'Neat rows and columns' },
      { value: 'dump', label: 'Photo dump', hint: 'Messy, scrapbook, fun' },
      { value: 'frames', label: 'Polaroids and film', hint: 'Frames, strips, circles' },
      { value: 'single', label: 'One photo', hint: 'Full screen, cover, postcard' },
      { value: 'text', label: 'Words first', hint: 'Quotes, countdowns, dates' },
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
    title: 'Words on the story?',
    options: [
      { value: 'title', label: 'Title and date' },
      { value: 'none', label: 'No words', hint: 'Just the photos' },
    ],
  },
];

export function imageDefaults(hints: ContextHints): Answers {
  return { photos: 'auto', count: 'auto', style: 'auto', mood: hints.mood, text: 'title' };
}

/** The most photos a story image takes. */
export const MAX_IMAGE_PHOTOS = 9;

/** Story sizes: 1080 × 1920, 2K and 4K. */
export const IMAGE_SIZES = {
  '1080': { width: 1080, height: 1920, label: '1080 × 1920' },
  '2k': { width: 1440, height: 2560, label: '2K (1440 × 2560)' },
  '4k': { width: 2160, height: 3840, label: '4K (2160 × 3840)' },
} as const;
export type ImageSize = keyof typeof IMAGE_SIZES;

/** The largest size the photos can fill sharply. */
export function bestSize(tier: Tier): ImageSize {
  return tier === '4k' ? '4k' : tier === '2k' ? '2k' : '1080';
}
