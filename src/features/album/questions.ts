import type { ContextHints } from '../context/context.ts';
import type { Answers, Question } from '../wizard/types.ts';

export const ALBUM_QUESTIONS: Question[] = [
  {
    id: 'style',
    title: 'Choose a style',
    options: [
      { value: 'classic', label: 'Classic', hint: 'Clean pages, 1–2 photos, soft shadows' },
      {
        value: 'collage',
        label: 'Collage / scrapbook',
        hint: 'Polaroids, tape, handwritten dates',
      },
      { value: 'magazine', label: 'Magazine', hint: 'Full-bleed photos, bold titles' },
    ],
  },
  {
    id: 'size',
    title: 'Page size',
    options: [
      { value: 'a4', label: 'A4', hint: '21 × 29.7 cm' },
      { value: 'a3', label: 'A3', hint: '29.7 × 42 cm, large' },
      { value: 'a5', label: 'A5', hint: '14.8 × 21 cm, small' },
      { value: 'square', label: 'Square', hint: '21 × 21 cm' },
      { value: 'square30', label: 'Large square', hint: '30 × 30 cm' },
    ],
  },
  {
    id: 'orientation',
    title: 'Orientation',
    help: 'Square pages are the same either way.',
    options: [
      { value: 'portrait', label: 'Portrait', hint: 'Taller than wide' },
      { value: 'landscape', label: 'Landscape', hint: 'Wider than tall' },
    ],
  },
  {
    id: 'pages',
    title: 'How many pages?',
    help: 'Including the cover and the last page.',
    options: [
      { value: 'auto', label: 'Auto', hint: 'Fits your photos' },
      { value: '12', label: 'About 12' },
      { value: '20', label: 'About 20' },
      { value: '30', label: 'About 30' },
    ],
  },
  {
    id: 'captions',
    title: 'Captions',
    options: [
      {
        value: 'smart',
        label: 'Smart captions',
        hint: 'Short lines from what your photos show, plus the day',
      },
      { value: 'dates', label: 'Dates only', hint: 'A date where each day starts' },
      { value: 'none', label: 'No captions' },
    ],
  },
  {
    id: 'theme',
    title: 'Page colour',
    options: [
      { value: 'white', label: 'White' },
      { value: 'cream', label: 'Cream' },
      { value: 'dark', label: 'Dark' },
      { value: 'pastel', label: 'Pastel' },
    ],
  },
  {
    id: 'photos',
    title: 'Which photos?',
    options: [
      { value: 'auto', label: 'All the good ones', hint: 'Skips blurry and similar shots' },
      { value: 'manual', label: "I'll choose", hint: 'Select them next' },
    ],
  },
];

export function albumDefaults(hints: ContextHints): Answers {
  return {
    style: hints.albumStyle,
    size: 'a4',
    orientation: 'portrait',
    pages: 'auto',
    captions: 'smart',
    theme: hints.theme,
    photos: 'auto',
  };
}
