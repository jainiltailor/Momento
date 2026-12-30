/**
 * Writes a caption for every photo in the journal from what it shows, where
 * and when it was taken, with other ideas to choose from. The same photos
 * always get the same words.
 */
import { BY_TIME, OCCASION, PAGE, timeOfDay } from '../captions/captions.ts';
import { themeOf, type PhotoInsight, type Theme } from '../captions/themes.ts';
import type { Occasion } from '../context/context.ts';
import { hashId } from '../stamps/geometry.ts';

export interface LineInput {
  insight: PhotoInsight;
  place: string;
  /** Set when `place` is somewhere exact, such as a landmark. */
  city: string;
  /** The hour can be trusted: from the photo itself, on the day it was taken. */
  timed: boolean;
}

/** Below this, a guess about the photo is more likely wrong than nice. */
const SURE = 0.25;

const AT_LANDMARK = [
  'Hello, {p}',
  '{p}, up close',
  'Face to face with {p}',
  '{p}, worth the walk',
  'Postcard from {p}',
  'A stop at {p}',
];
const IN_CITY = [
  'Postcard from {p}',
  'Out and about in {p}',
  '{p}, as we found it',
  'Somewhere in {p}',
  'A little piece of {p}',
  'One more from {p}',
  '{p} days',
];
/** What a photo shows, in its city. */
const SHOWN: Partial<Record<Theme, string[]>> = {
  beach: ['By the sea in {p}', 'Salt air in {p}'],
  sunset: ['Golden hour in {p}', 'The sun going down over {p}'],
  mountains: ['High above {p}'],
  nature: ['A green corner of {p}'],
  water: ['By the water in {p}'],
  city: ['Wandering through {p}', 'The streets of {p}'],
  food: ['A good meal in {p}', 'Eating our way through {p}'],
  coffee: ['Coffee stop in {p}', 'Slow coffee in {p}'],
  drinks: ['Cheers from {p}'],
  celebration: ['Celebrating in {p}'],
  cat: ['A friend made in {p}'],
  dog: ['Good company in {p}'],
  snow: ['Snow day in {p}'],
  road: ['On the road near {p}'],
  flowers: ['Flowers in {p}', 'In bloom in {p}'],
  music: ['Live in {p}'],
  graduation: ['Graduation day in {p}'],
  wedding: ['The big day in {p}'],
  group: ['All of us in {p}'],
  couple: ['The two of us in {p}'],
  portrait: ['All smiles in {p}'],
  night: ['{p} after dark', 'Late in {p}'],
};
const ANY = [
  'One for the book',
  'A moment to keep',
  'Worth remembering',
  'Little moments',
  'Just like that',
  'This one stays',
  'Stop and look',
  'Right here, right then',
  'Caught in passing',
  'Still one of my favourites',
];
const COLOUR_ONLY = new Set<Theme>(['sunset', 'beach', 'water', 'snow', 'nature']);
const PEOPLE = new Set<Theme>(['group', 'couple', 'portrait']);
/** Names that read badly after "in" or "from": "My balcony", "Home". */
const OWN_NAME = /^(my|our|home|mum|dad|gran|nan)\b/i;

interface Idea {
  /** The pattern, so the same one isn't used on photo after photo. */
  form: string;
  text: string;
}

const turned = <T>(list: readonly T[], by: number): T[] =>
  list.map((_, i) => list[(i + by) % list.length]!);

/** Every idea for one photo, the most fitting first. */
export function ideasFor(p: LineInput, occasion: Occasion = 'general'): Idea[] {
  const seed = hashId(p.insight.id);
  const { theme, confidence } = themeOf(p.insight);
  // Colours alone take a red saucer for a sunset, so these need something recognised.
  const guess = !p.insight.labels?.length && COLOUR_ONLY.has(theme);
  const sure = theme !== 'general' && confidence >= SURE && !guess;
  const forms = (list: readonly string[], place = '') =>
    turned(list, seed).map((form) => ({ form, text: form.replace('{p}', place) }));
  const own = OWN_NAME.test(p.place);
  const exact = !!p.city && !own;
  const town = p.city || (own ? '' : p.place);

  const out: Idea[] = [];
  if (exact) out.push(...forms(AT_LANDMARK, p.place).slice(0, 2));
  if (sure) {
    if (town) out.push(...forms(SHOWN[theme] ?? [], town));
    if (PEOPLE.has(theme) && OCCASION[occasion]) out.push(...forms(OCCASION[occasion]).slice(0, 2));
    out.push(...forms(PAGE[theme]).slice(0, 2));
  }
  if (p.timed) {
    const time = timeOfDay(p.insight.takenAt);
    if (town)
      out.push({
        form: `time ${time}`,
        text: `${time === 'afternoon' || time === 'evening' ? 'An' : 'A'} ${time} in ${town}`,
      });
    // The clock says when, not that the sun was out.
    out.push(
      ...forms(BY_TIME[time].filter((t) => !/sun|gold|light|glow|shine/i.test(t))).slice(0, 1),
    );
  }
  if (town) out.push(...forms(IN_CITY, town));
  if (exact) out.push(...forms(AT_LANDMARK, p.place).slice(2));
  if (sure) out.push(...forms(PAGE[theme]).slice(2));
  out.push(...forms(ANY));
  const seen = new Set<string>();
  return out.filter((i) => !seen.has(i.text) && seen.add(i.text));
}

/**
 * The captions for a whole journal: for each photo its own line first, then
 * other ideas. No two photos share a line until the ideas run out, and
 * neighbours don't follow the same pattern.
 */
export function writeLines(
  photos: readonly LineInput[],
  occasion: Occasion = 'general',
): Map<string, string[]> {
  const texts = new Map<string, number>();
  const forms = new Map<string, number>();
  const out = new Map<string, string[]>();
  for (const p of photos) {
    const ideas = ideasFor(p, occasion);
    const cost = (i: Idea, k: number) =>
      k + 40 * (texts.get(i.text) ?? 0) + 2.5 * (forms.get(i.form) ?? 0);
    let best = 0;
    for (const [k, idea] of ideas.entries()) if (cost(idea, k) < cost(ideas[best]!, best)) best = k;
    const pick = ideas[best]!;
    texts.set(pick.text, (texts.get(pick.text) ?? 0) + 1);
    forms.set(pick.form, (forms.get(pick.form) ?? 0) + 1);
    const rest = ideas.filter((i) => i !== pick);
    out.set(
      p.insight.id,
      [pick, ...rest].map((i) => i.text),
    );
  }
  return out;
}
