/** Free song sources, searched by mood and pace. Links only. */
export const MOODS = ['Happy', 'Chill', 'Romantic', 'Epic', 'Travel', 'Party'] as const;
export const PACES = ['Slow', 'Medium', 'Upbeat'] as const;
export type Mood = (typeof MOODS)[number];
export type Pace = (typeof PACES)[number];

export function musicQuery(mood: Mood, pace: Pace): string {
  return `${mood.toLowerCase()} ${pace === 'Medium' ? '' : pace.toLowerCase()}`.trim();
}

export function freeMusicLinks(mood: Mood, pace: Pace) {
  const q = musicQuery(mood, pace);
  return [
    {
      name: 'Pixabay Music',
      url: `https://pixabay.com/music/search/${encodeURIComponent(q)}/`,
      note: 'Free to use, no credit needed.',
    },
    {
      name: 'Free Music Archive',
      url: `https://freemusicarchive.org/search?quicksearch=${encodeURIComponent(q)}`,
      note: 'Each track has its own Creative Commons licence; most ask for a credit.',
    },
    {
      name: 'YouTube Audio Library',
      url: 'https://www.youtube.com/audiolibrary',
      note: `Sign in to YouTube, then filter by mood (${mood}). Some tracks ask for a credit.`,
    },
  ];
}
