/**
 * Caption and hashtags to copy into Instagram, written from what the photos
 * show (themes from the on-device analysis) and the "What's this for?" answer.
 * Instagram search now reads caption words, so captions name the place and the
 * moment in plain words, with 3 to 5 hashtags rather than a block of them.
 */
import { useAnalysis } from '../analysis/store.ts';
import { themeOf, type Theme } from '../captions/themes.ts';
import { useMedia } from '../media/store.ts';
import type { ContextHints, Occasion } from '../context/context.ts';

const THEME_WORDS: Partial<Record<Theme, { phrase: string; emoji: string; tags: string[] }>> = {
  beach: {
    phrase: 'salt in the air and sand everywhere',
    emoji: '🌊',
    tags: ['beachdays', 'beachvibes'],
  },
  sunset: { phrase: 'chasing golden hour', emoji: '🌅', tags: ['goldenhour', 'sunset'] },
  mountains: { phrase: 'mountain air and big views', emoji: '⛰️', tags: ['mountains', 'hiking'] },
  nature: { phrase: 'green everywhere we looked', emoji: '🌿', tags: ['naturelovers', 'outdoors'] },
  water: { phrase: 'by the water', emoji: '💧', tags: ['waterside'] },
  city: { phrase: 'city lights and long walks', emoji: '🏙️', tags: ['citylife', 'citybreak'] },
  food: { phrase: 'too good not to share', emoji: '🍽️', tags: ['foodie', 'foodlover'] },
  coffee: { phrase: 'coffee first, always', emoji: '☕', tags: ['coffeetime', 'coffeelover'] },
  drinks: { phrase: 'cheers to this', emoji: '🥂', tags: ['cheers'] },
  celebration: { phrase: 'a night to remember', emoji: '🎉', tags: ['celebration'] },
  cat: { phrase: 'the real star of the show', emoji: '🐱', tags: ['catsofinstagram'] },
  dog: { phrase: 'best friend on duty', emoji: '🐶', tags: ['dogsofinstagram'] },
  snow: { phrase: 'snow days', emoji: '❄️', tags: ['snowday', 'winter'] },
  road: { phrase: 'on the road again', emoji: '🚗', tags: ['roadtrip'] },
  flowers: { phrase: 'in full bloom', emoji: '🌸', tags: ['flowers'] },
  music: { phrase: 'turn it up', emoji: '🎶', tags: ['livemusic'] },
  flight: { phrase: 'window seat views', emoji: '✈️', tags: ['travelgram'] },
  graduation: { phrase: 'we made it', emoji: '🎓', tags: ['graduation', 'classof'] },
  wedding: { phrase: 'happily ever after starts here', emoji: '💍', tags: ['weddingday'] },
  group: { phrase: 'my favourite people', emoji: '🫶', tags: ['friends'] },
  couple: { phrase: 'you and me', emoji: '❤️', tags: ['us'] },
  portrait: { phrase: 'feeling like myself', emoji: '✨', tags: [] },
  night: { phrase: 'after dark', emoji: '🌙', tags: ['nightout'] },
};

const OCCASION: Record<Occasion, { phrase: string; tags: string[] }> = {
  birthday: { phrase: 'another trip around the sun', tags: ['birthday'] },
  wedding: { phrase: 'the best day', tags: ['wedding'] },
  anniversary: { phrase: 'still my favourite', tags: ['anniversary'] },
  graduation: { phrase: 'onwards and upwards', tags: ['graduation'] },
  trip: { phrase: 'places we will never forget', tags: ['travel'] },
  festival: { phrase: 'festival season', tags: ['festival'] },
  baby: { phrase: 'tiny hands, big love', tags: ['babylove'] },
  party: { phrase: 'one for the memories', tags: ['party'] },
  family: { phrase: 'home is these people', tags: ['family'] },
  friends: { phrase: 'the group chat, in real life', tags: ['friends'] },
  general: { phrase: 'a few favourites', tags: [] },
};

export interface PostCaption {
  /** Three options: short, a little story, and a photo-dump list. */
  options: string[];
  hashtags: string[];
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const tagOf = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]/g, '');

/** Themes most common first, without 'general'. */
function topThemes(themes: readonly Theme[]): Theme[] {
  const count = new Map<Theme, number>();
  for (const t of themes) if (t !== 'general') count.set(t, (count.get(t) ?? 0) + 1);
  return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
}

export function postCaption(
  themes: readonly Theme[],
  hints: Pick<ContextHints, 'title' | 'occasion' | 'place' | 'year'>,
  photoCount: number,
): PostCaption {
  const top = topThemes(themes).filter((t) => THEME_WORDS[t]);
  const main = top[0] ? THEME_WORDS[top[0]]! : null;
  const occ = OCCASION[hints.occasion];
  const where = [hints.place, hints.year].filter(Boolean).join(', ');
  const lead = hints.title || cap(main?.phrase ?? occ.phrase);
  const emoji = main?.emoji ?? '✨';

  const short = `${lead} ${emoji}`;
  const storyParts = [cap(main?.phrase ?? occ.phrase)];
  if (hints.title && main) storyParts.unshift(hints.title);
  if (where) storyParts.push(where);
  const story = `${storyParts.join('. ')}.`;
  const bits = top.slice(0, 4).map((t) => THEME_WORDS[t]!.emoji);
  const dump =
    photoCount > 1
      ? `${hints.title ? `${hints.title} ` : ''}photo dump ${bits.join(' ') || emoji}`.trim()
      : `${cap(occ.phrase)}${where ? ` · ${where}` : ''} ${emoji}`;

  const tags: string[] = [];
  const add = (t: string) => {
    const v = tagOf(t);
    if (v && v.length > 2 && !tags.includes(v)) tags.push(v);
  };
  if (hints.place) add(hints.place);
  occ.tags.forEach(add);
  for (const t of top) THEME_WORDS[t]!.tags.slice(0, 1).forEach(add);
  if (photoCount > 3) add('photodump');
  if (hints.place && hints.occasion === 'trip') add(`${hints.place}diaries`);
  if (hints.year) add(`${hints.place ?? ''}${hints.year}`);
  return { options: [short, story, dump], hashtags: tags.slice(0, 5).map((t) => `#${t}`) };
}

/** The theme of each photo, from the on-device analysis. */
export function themesFor(ids: readonly string[]): Theme[] {
  const items = useMedia.getState().items;
  const { results } = useAnalysis.getState();
  return ids.map((id) => {
    const r = results[id];
    const img = r?.kind === 'image' ? r : null;
    const item = items.find((i) => i.id === id);
    return themeOf({
      id,
      takenAt: item?.takenAt ?? 0,
      faces: img?.faces?.length ?? 0,
      labels: img?.labels ?? null,
      scene: img?.metrics.scene ?? null,
    }).theme;
  });
}

const SLIDE_FILLERS = [
  'Moments like this',
  'The little things',
  'Still thinking about this',
  'Core memory unlocked',
  'Best seat in the house',
  'No filter needed',
  'Can we go back?',
  'This one is my favourite',
];

/**
 * A short line for each carousel slide (Instagram shows one under each
 * slide): the first leads with the title, the rest say what each slide
 * shows, and none repeats.
 */
export function slideCaptions(
  slides: ReadonlyArray<readonly Theme[]>,
  hints: Pick<ContextHints, 'title' | 'occasion' | 'place' | 'year'>,
): string[] {
  const used = new Set<string>();
  let filler = 0;
  const occ = OCCASION[hints.occasion];
  return slides.map((themes, i) => {
    if (i === 0) {
      const lead = hints.title || cap(occ.phrase);
      const where = [hints.place, hints.year].filter(Boolean).join(' ');
      const line = where && !lead.includes(hints.place ?? '§') ? `${lead} · ${where}` : lead;
      used.add(line);
      return line;
    }
    for (const t of topThemes(themes)) {
      const w = THEME_WORDS[t];
      if (!w) continue;
      const line = `${cap(w.phrase)} ${w.emoji}`;
      if (!used.has(line)) {
        used.add(line);
        return line;
      }
    }
    while (filler < SLIDE_FILLERS.length * 2) {
      const base = SLIDE_FILLERS[filler % SLIDE_FILLERS.length]!;
      filler++;
      const line = filler > SLIDE_FILLERS.length && hints.place ? `${base}, ${hints.place}` : base;
      if (!used.has(line)) {
        used.add(line);
        return line;
      }
    }
    return `${i + 1}/${slides.length}`;
  });
}

/** The caption text file that goes in the post's ZIP. */
export function captionFile(
  caption: string,
  hashtags: readonly string[],
  slides: readonly string[],
): string {
  const lines = [caption, '', hashtags.join(' ')];
  if (slides.length > 1) {
    lines.push('', 'Captions for each slide:');
    slides.forEach((s, i) => lines.push(`${i + 1}. ${s}`));
  }
  return `${lines.join('\n').trim()}\n`;
}
