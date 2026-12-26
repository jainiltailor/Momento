import type { ContextHints } from '../context/context.ts';
import type { Answers, Question } from '../wizard/types.ts';
import { DESIGN_OPTIONS, designFor } from './designs.ts';

export const ALBUM_QUESTIONS: Question[] = [
  {
    id: 'design',
    title: 'Pick a design',
    help: 'Paper, type, frames and small decorations that suit the occasion.',
    options: DESIGN_OPTIONS,
  },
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
      { value: 'cm20', label: 'Photo book 20 × 20 cm', hint: 'Common square book' },
      { value: 'in8', label: 'Photo book 8 × 8 in', hint: '20.3 × 20.3 cm' },
      { value: 'in8x11', label: 'Photo book 8.5 × 11 in', hint: '21.6 × 27.9 cm, US letter' },
      { value: 'in12', label: 'Photo book 12 × 12 in', hint: '30.5 × 30.5 cm, large' },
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
    id: 'chapters',
    title: 'Chapter pages?',
    help: 'Days for albums over several days, or one chapter for each person.',
    options: [
      { value: 'no', label: 'No dividers' },
      { value: 'yes', label: 'A divider for each day', hint: '"Day 2" with the date and a photo' },
      {
        value: 'story',
        label: 'A divider with a short story',
        hint: 'A few lines about each day, from your photos',
      },
      {
        value: 'people',
        label: 'A chapter for each person',
        hint: 'Uses "Find people" on the start screen',
      },
    ],
  },
  {
    id: 'theme',
    title: 'Page colour',
    help: 'Used with "From my style"; designs bring their own paper.',
    options: [
      { value: 'white', label: 'White' },
      { value: 'cream', label: 'Cream' },
      { value: 'dark', label: 'Dark' },
      { value: 'pastel', label: 'Pastel' },
      { value: 'kraft', label: 'Kraft' },
      { value: 'blush', label: 'Blush pink' },
      { value: 'sage', label: 'Sage green' },
      { value: 'navy', label: 'Navy' },
    ],
  },
  {
    id: 'texture',
    title: 'Paper texture',
    help: 'Used with "From my style"; designs bring their own.',
    options: [
      { value: 'auto', label: 'From the style' },
      { value: 'none', label: 'Smooth' },
      { value: 'paper', label: 'Paper' },
      { value: 'linen', label: 'Linen' },
      { value: 'watercolor', label: 'Watercolour wash' },
      { value: 'dots', label: 'Tiny dots' },
      { value: 'grain', label: 'Film grain' },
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
    design: designFor(hints.occasion, hints.title),
    chapters: 'no',
    style: hints.albumStyle,
    size: 'a4',
    orientation: 'portrait',
    pages: 'auto',
    captions: 'smart',
    theme: hints.theme,
    texture: 'auto',
    photos: 'auto',
  };
}
