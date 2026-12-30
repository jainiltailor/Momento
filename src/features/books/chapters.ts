import { cityOf, MONTHS, type PhotoLabel } from '../notes/store.ts';

/** A photo with what is known about it, in the order it goes in the book. */
export interface BookPhoto {
  id: string;
  label: PhotoLabel;
  /** Width / height. */
  aspect: number;
  /** 0..100, higher is better: the best photo opens a chapter. */
  score: number;
}

export interface Chapter {
  title: string;
  /** "England, United Kingdom", or '' */
  where: string;
  /** "3 to 28 May 2026", or '' */
  when: string;
  photos: BookPhoto[];
}

type Day = NonNullable<PhotoLabel['date']>;

const num = (d: Day) => d.year * 10000 + MONTHS.indexOf(d.month) * 100 + d.day;

/** The days a set of photos covers, as short as it can be said. */
export function dateSpan(labels: readonly PhotoLabel[]): string {
  const days = labels.flatMap((l) => (l.date ? [l.date] : [])).sort((a, b) => num(a) - num(b));
  const a = days[0];
  const b = days.at(-1);
  if (!a || !b) return '';
  const full = (d: Day) => `${d.day} ${d.month} ${d.year}`;
  if (num(a) === num(b)) return full(a);
  if (a.year !== b.year) return `${full(a)} to ${full(b)}`;
  if (a.month !== b.month) return `${a.day} ${a.month} to ${full(b)}`;
  return `${a.day} to ${full(b)}`;
}

const UNKNOWN = 'More memories';

const monthName = (d: Day) =>
  `${new Date(2000, MONTHS.indexOf(d.month), 1).toLocaleString('en', { month: 'long' })} ${d.year}`;

/** The name a photo is filed under when its place isn't known: its month. */
const blankName = (p: BookPhoto) => (p.label.date ? monthName(p.label.date) : UNKNOWN);

function build(groups: Map<string, BookPhoto[]>, where: (p: BookPhoto) => string): Chapter[] {
  return [...groups.values()].map((photos) => {
    const first = photos[0]!;
    return {
      title: cityOf(first.label) || blankName(first),
      where: first.label.place ? where(first) : '',
      when: dateSpan(photos.map((p) => p.label)),
      photos,
    };
  });
}

/**
 * Chapters by place: every photo of a city together, cities in the order they
 * were first visited. With many cities, chapters are regions or countries
 * instead, so the book isn't mostly title pages.
 */
export function chaptersByPlace(photos: readonly BookPhoto[], most = 14): Chapter[] {
  const group = (key: (p: BookPhoto) => string) => {
    const map = new Map<string, BookPhoto[]>();
    for (const p of photos) {
      const k = p.label.place ? key(p) : `~${blankName(p)}`;
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    return map;
  };
  const line = (...parts: string[]) => parts.filter(Boolean).join(', ');
  const cities = group((p) => `${cityOf(p.label)}|${p.label.country}`);
  if (cities.size <= most) return build(cities, (p) => line(p.label.region, p.label.country));
  const wider = (field: 'region' | 'country') => {
    const groups = group((p) => p.label[field] || p.label.country || cityOf(p.label));
    const out = build(groups, () => '');
    out.forEach((c) => {
      const l = c.photos[0]!.label;
      if (!l.place) return;
      c.title = l[field] || l.country || cityOf(l);
      c.where = field === 'region' && l.region ? l.country : '';
    });
    return out;
  };
  const regions = wider('region');
  return regions.length <= most * 1.5 ? regions : wider('country');
}

type Level = 'place' | 'region' | 'country';

const named = (l: PhotoLabel, level: Level) =>
  (level === 'place' ? cityOf(l) : l[level]) || l.country || cityOf(l);

/** Photos one after another that belong together. One without a place joins the day around it. */
function runsBy(photos: readonly BookPhoto[], level: Level): BookPhoto[][] {
  const runs: BookPhoto[][] = [];
  const key = (p: BookPhoto) =>
    p.label.place ? `${named(p.label, level)}|${p.label.country}` : `~${blankName(p)}`;
  for (const p of photos) {
    const run = runs.at(-1);
    const last = run?.at(-1);
    const sameDay = last?.label.date && p.label.date && num(last.label.date) === num(p.label.date);
    if (run && (key(run[0]!) === key(p) || (sameDay && !p.label.place))) run.push(p);
    else runs.push([p]);
  }
  return runs;
}

function byMonth(photos: readonly BookPhoto[]): Chapter[] {
  const map = new Map<string, BookPhoto[]>();
  for (const p of photos) map.set(blankName(p), [...(map.get(blankName(p)) ?? []), p]);
  return [...map].map(([title, list]) => ({
    title,
    where: '',
    when: dateSpan(list.map((p) => p.label)),
    photos: list,
  }));
}

/**
 * Chapters as the trip went, never out of order: a new one each time the city
 * changes. When that would make a chapter of every other photo, by region,
 * then country, then month.
 */
export function chaptersInOrder(photos: readonly BookPhoto[]): Chapter[] {
  const few = (n: number) => n <= 6 || (n <= 24 && photos.length / n >= 2.5);
  for (const level of ['place', 'region', 'country'] as const) {
    const runs = runsBy(photos, level);
    if (!few(runs.length)) continue;
    return runs.map((run) => {
      const l = run[0]!.label;
      const title = l.place ? named(l, level) : blankName(run[0]!);
      const around =
        level === 'place' ? [l.region, l.country] : level === 'region' ? [l.country] : [];
      return {
        title,
        where: around.filter((x) => x && x !== title).join(', '),
        when: dateSpan(run.map((p) => p.label)),
        photos: run,
      };
    });
  }
  return byMonth(photos);
}

export interface Totals {
  photos: number;
  cities: number;
  countries: number;
  days: number;
}

export function bookTotals(photos: readonly BookPhoto[]): Totals {
  const set = (f: (p: BookPhoto) => string) => new Set(photos.map(f).filter(Boolean)).size;
  return {
    photos: photos.length,
    cities: set((p) => p.label.place),
    countries: set((p) => p.label.country),
    days: set((p) => (p.label.date ? String(num(p.label.date)) : '')),
  };
}

/** Title and subtitle to suggest while the user hasn't written their own. */
export function suggestTitles(photos: readonly BookPhoto[], what: string) {
  const places = [...new Set(photos.map((p) => cityOf(p.label)).filter(Boolean))];
  const years = [
    ...new Set(photos.flatMap((p) => (p.label.date ? [p.label.date.year] : []))),
  ].sort();
  const span =
    years.length > 1 ? `${years[0]} to ${years.at(-1)}` : years.length ? String(years[0]) : '';
  const where =
    places.length === 0
      ? ''
      : places.length === 1
        ? places[0]!
        : places.length === 2
          ? `${places[0]} and ${places[1]}`
          : `${places[0]} to ${places.at(-1)}`;
  return {
    title: years.length === 1 ? `Our Year in ${what}` : `Our Life in ${what}`,
    subtitle: [where, span].filter(Boolean).join(', '),
  };
}
