import type { ContextHints } from '../context/context.ts';
import type { Answers, Question } from '../wizard/types.ts';
import { TEMPLATES } from './templates.ts';

export const STORY_QUESTIONS: Question[] = [
  {
    id: 'template',
    title: 'Pick a format',
    help: 'Formats people know from Reels. Auto makes three styles from your vibe.',
    options: TEMPLATES.map((t) => ({ value: t.id, label: t.name, hint: t.hint })),
  },
  {
    id: 'vibe',
    title: 'What vibe?',
    help: 'Together with the beat of your song, this sets how fast photos change.',
    options: [
      { value: 'energetic', label: 'Energetic', hint: 'Quick cuts, punchy' },
      { value: 'cinematic', label: 'Cinematic', hint: 'Smooth pans and zooms' },
      { value: 'emotional', label: 'Emotional', hint: 'Slow, soft fades' },
    ],
  },
  {
    id: 'clipAudio',
    title: 'Sound from your own videos?',
    options: [
      { value: 'mute', label: 'Mute them', hint: 'Music only' },
      { value: 'blend', label: 'Blend with the music', hint: 'Voices and sound, quieter' },
    ],
  },
  {
    id: 'text',
    title: 'Text in the video?',
    options: [
      { value: 'title', label: 'Opening title' },
      { value: 'captions', label: 'Title + date captions' },
      { value: 'none', label: 'No text' },
    ],
  },
  {
    id: 'length',
    title: 'Fill the whole length?',
    help: 'You chose the length with your music.',
    options: [
      { value: 'full', label: 'Yes, the full length' },
      { value: 'fit', label: 'Shorter if I have few photos' },
    ],
  },
];

export function storyDefaults(hints: ContextHints): Answers {
  return {
    template: 'auto',
    vibe: hints.vibe,
    clipAudio: 'mute',
    text: hints.title ? 'title' : 'none',
    length: 'full',
  };
}
