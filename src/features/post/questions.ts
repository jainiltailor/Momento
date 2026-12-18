import type { ContextHints } from '../context/context.ts';
import type { Answers, Question } from '../wizard/types.ts';

export type PostFormat = 'single' | 'carousel' | 'collage';

export const POST_QUESTIONS: Question[] = [
  {
    id: 'format',
    title: 'What kind of post?',
    options: [
      { value: 'single', label: 'Single photo', hint: 'Your best shot, 4:5' },
      { value: 'carousel', label: 'Carousel', hint: 'Up to 10 slides' },
      { value: 'collage', label: 'Collage', hint: '2 to 6 photos in one' },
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
    mood: hints.mood,
    text: hints.title ? 'titleDate' : 'none',
    strength: 'light',
    photos: 'auto',
  };
}

/** How many photos a format takes. */
export const FORMAT_LIMITS: Record<PostFormat, { min: number; max: number; auto: number }> = {
  single: { min: 1, max: 3, auto: 3 },
  carousel: { min: 2, max: 10, auto: 10 },
  collage: { min: 2, max: 6, auto: 4 },
};
