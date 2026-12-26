/**
 * Find photos from a description ("the beach day with the dog", "Riya in
 * the evening", "day 2 videos"), using what the on-device analysis saw,
 * people's names, dates and times. Pure, so it can be tested.
 */
import { timeOfDay } from '../captions/captions.ts';
import type { Theme } from '../captions/themes.ts';

export interface SearchItem {
  id: string;
  kind: 'image' | 'video';
  takenAt: number;
  theme: Theme;
  /** Classifier labels, lower case. */
  labels: string[];
  /** Ids of the people in it. */
  people: string[];
}

export interface SearchPerson {
  id: string;
  name: string;
}

const THEME_WORDS: Partial<Record<Theme, string[]>> = {
  beach: ['beach', 'beaches', 'sea', 'seaside', 'sand', 'shore', 'ocean', 'waves', 'coast'],
  sunset: ['sunset', 'sunsets', 'sunrise', 'golden hour', 'dusk'],
  mountains: ['mountain', 'mountains', 'hill', 'hills', 'hike', 'hiking', 'trek', 'peak'],
  nature: ['nature', 'forest', 'trees', 'woods', 'park', 'garden', 'greenery'],
  water: ['lake', 'river', 'pool', 'waterfall', 'boat'],
  city: ['city', 'street', 'streets', 'town', 'buildings', 'market'],
  food: ['food', 'dinner', 'lunch', 'breakfast', 'meal', 'meals', 'restaurant', 'eating', 'brunch'],
  coffee: ['coffee', 'cafe', 'café', 'latte', 'espresso'],
  drinks: ['drinks', 'cocktail', 'cocktails', 'beer', 'wine', 'bar'],
  celebration: ['party', 'cake', 'celebration', 'balloons', 'candles'],
  cat: ['cat', 'cats', 'kitten'],
  dog: ['dog', 'dogs', 'puppy', 'pup'],
  snow: ['snow', 'ski', 'skiing', 'winter'],
  road: ['road', 'car', 'drive', 'roadtrip', 'road trip'],
  flowers: ['flower', 'flowers', 'bloom', 'roses'],
  music: ['music', 'concert', 'gig', 'guitar', 'dj'],
  flight: ['flight', 'plane', 'airport', 'airplane'],
  graduation: ['graduation', 'convocation'],
  wedding: ['wedding', 'bride', 'groom', 'ceremony', 'mehndi', 'haldi', 'sangeet'],
  group: ['group', 'everyone', 'friends', 'gang', 'squad', 'together'],
  couple: ['couple', 'us two'],
  portrait: ['selfie', 'selfies', 'portrait', 'portraits'],
};

const TIMES = {
  morning: ['morning', 'mornings', 'breakfast time', 'sunrise'],
  afternoon: ['afternoon', 'midday', 'noon'],
  evening: ['evening', 'evenings'],
  night: ['night', 'nights', 'late', 'after dark', 'nightout', 'night out'],
} as const;

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const ORDINAL: Record<string, number> = {
  first: 1,
  second: 2,
  third: 3,
  fourth: 4,
  fifth: 5,
  last: -1,
};

export interface SearchCriteria {
  themes: Theme[];
  /** Themes said as "<theme> day": the whole of those days. */
  dayThemes: Theme[];
  people: string[];
  times: Array<keyof typeof TIMES>;
  /** 1-based day numbers of the album's days; -1 = the last. */
  days: number[];
  weekdays: number[];
  months: number[];
  videos: boolean;
  /** Words that matched nothing. */
  unknown: string[];
}

const STOP = new Set(
  'the a an with and of on in at my our from all show me photos photo pictures picture pics pic shots of that this those these some any where we were was is are just only who whom to for by'.split(
    ' ',
  ),
);

const has = (text: string, phrase: string) =>
  new RegExp(
    `(^|[^\\p{L}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^\\p{L}]|$)`,
    'iu',
  ).test(text);

export function parseSearch(query: string, people: readonly SearchPerson[]): SearchCriteria {
  let q = ` ${query.toLowerCase().replace(/[’']s\b/g, '')} `;
  const c: SearchCriteria = {
    themes: [],
    dayThemes: [],
    people: [],
    times: [],
    days: [],
    weekdays: [],
    months: [],
    videos: false,
    unknown: [],
  };
  const take = (phrase: string) => {
    q = q.replace(
      new RegExp(
        `(^|[^\\p{L}])${phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=[^\\p{L}]|$)`,
        'iu',
      ),
      '$1 ',
    );
  };
  for (const p of people) {
    const name = p.name.trim().toLowerCase();
    if (name && has(q, name)) {
      c.people.push(p.id);
      take(name);
    }
  }
  const dayNum =
    q.match(/\bday\s+(\d+)\b/) ?? q.match(/\b(first|second|third|fourth|fifth|last)\s+day\b/);
  if (dayNum) {
    const n = Number(dayNum[1]) || ORDINAL[dayNum[1]!] || 0;
    if (n) c.days.push(n);
    take(dayNum[0]);
  }
  for (const [theme, words] of Object.entries(THEME_WORDS) as Array<[Theme, string[]]>) {
    for (const w of [...words].sort((a, b) => b.length - a.length)) {
      if (has(q, `${w} day`) || has(q, `${w} days`)) {
        if (!c.dayThemes.includes(theme)) c.dayThemes.push(theme);
        take(`${w} days`);
        take(`${w} day`);
      } else if (has(q, w)) {
        if (!c.themes.includes(theme)) c.themes.push(theme);
        take(w);
      }
    }
  }
  for (const [t, words] of Object.entries(TIMES) as Array<[keyof typeof TIMES, readonly string[]]>)
    for (const w of words)
      if (has(q, w)) {
        if (!c.times.includes(t)) c.times.push(t);
        take(w);
      }
  WEEKDAYS.forEach((d, i) => {
    if (has(q, d)) {
      c.weekdays.push(i);
      take(d);
    }
  });
  MONTHS.forEach((m, i) => {
    if (has(q, m) || has(q, m.slice(0, 3))) {
      c.months.push(i);
      take(m);
      take(m.slice(0, 3));
    }
  });
  if (/\b(videos?|clips?|reels?)\b/.test(q)) {
    c.videos = true;
    q = q.replace(/\b(videos?|clips?|reels?)\b/g, ' ');
  }
  c.unknown = q
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w) && w !== 'day' && w !== 'days');
  return c;
}

const dayKey = (t: number) => new Date(t).toDateString();

function themeMatch(item: SearchItem, theme: Theme): boolean {
  if (item.theme === theme) return true;
  const words = THEME_WORDS[theme] ?? [];
  return item.labels.some((l) => words.some((w) => l.includes(w)));
}

export interface SearchResult {
  ids: string[];
  criteria: SearchCriteria;
  /** True when nothing matched everything, so photos matching any part are shown. */
  loose: boolean;
}

/** Items matching the description: all parts if possible, else any part. */
export function searchItems(
  items: readonly SearchItem[],
  query: string,
  people: readonly SearchPerson[],
): SearchResult {
  const c = parseSearch(query, people);
  const days = [...new Set(items.map((i) => dayKey(i.takenAt)))].sort(
    (a, b) => new Date(a).getTime() - new Date(b).getTime(),
  );
  const dayIndex = (t: number) => days.indexOf(dayKey(t)) + 1;
  const themedDays = new Set(
    items.filter((i) => c.dayThemes.some((t) => themeMatch(i, t))).map((i) => dayKey(i.takenAt)),
  );
  const tests: Array<(i: SearchItem) => boolean> = [];
  if (c.dayThemes.length) tests.push((i) => themedDays.has(dayKey(i.takenAt)));
  if (c.themes.length) tests.push((i) => c.themes.some((t) => themeMatch(i, t)));
  if (c.people.length) tests.push((i) => c.people.every((p) => i.people.includes(p)));
  if (c.times.length) tests.push((i) => c.times.includes(timeOfDay(i.takenAt)));
  if (c.days.length)
    tests.push((i) =>
      c.days.some((d) =>
        d === -1 ? dayIndex(i.takenAt) === days.length : dayIndex(i.takenAt) === d,
      ),
    );
  if (c.weekdays.length) tests.push((i) => c.weekdays.includes(new Date(i.takenAt).getDay()));
  if (c.months.length) tests.push((i) => c.months.includes(new Date(i.takenAt).getMonth()));
  if (c.videos) tests.push((i) => i.kind === 'video');
  if (tests.length === 0) return { ids: [], criteria: c, loose: false };
  const all = items.filter((i) => tests.every((t) => t(i)));
  if (all.length) return { ids: all.map((i) => i.id), criteria: c, loose: false };
  const any = items.filter((i) => tests.some((t) => t(i)));
  return { ids: any.map((i) => i.id), criteria: c, loose: true };
}
