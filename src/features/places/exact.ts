/**
 * Exact places (London Eye, not just London), looked up on Wikipedia unless
 * the user turns it off. What is sent: a photo's coordinates, or the words
 * typed. Never the photo.
 */
import { nearestPlace, type Cities, type Place } from './lookup.ts';

export interface Spot {
  /** "London Eye" */
  name: string;
  /** "Observation wheel in London, England" */
  hint: string;
  lat: number;
  lon: number;
  /** Metres from the photo, when it has a location. */
  metres: number | null;
  score: number;
}

interface WikiPage {
  title: string;
  index?: number;
  description?: string;
  length?: number;
  redirect?: boolean;
  coordinates?: Array<{ lat: number; lon: number; type?: string }>;
}

const API = 'https://en.wikipedia.org/w/api.php';
/** Coordinates also belong to events, companies and the like: not places to be at. */
const NOT_A_PLACE =
  /\b(attacks?|battle|bombing|murders?|riots?|rebellion|uprising|siege|incident|accident|crash|disaster|fire|earthquake|protests?|march|campaign|election|strike|pageant|celebrations?|company|corporation|agency|organi[sz]ation|charity|fund|trust|institution|political|parliamentary|legislature|(lower|upper) house|parliament of|government department|constituency|regiment|newspaper|magazine|football club|team|band|season|diocese|former parish|ward|borough|postcode|listed buildings)\b/i;
const EVENT_TITLE =
  /^\d{4}\b|^(List|History|Timeline|Listed buildings|Burning|Murder|Siege|Battle) (of|in)\b/;
const NOT_TYPES = new Set(['event', 'country', 'adm1st', 'adm2nd', 'adm3rd', 'edu', 'city']);

export function metresBetween(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const r = Math.PI / 180;
  const x = (bLon - aLon) * r * Math.cos(((aLat + bLat) / 2) * r);
  const y = (bLat - aLat) * r;
  return Math.hypot(x, y) * 6_371_000;
}

/** Wikipedia's answer as places, best first. Near a photo, close and well known come first. */
export function readSpots(json: unknown, from: { lat: number; lon: number } | null): Spot[] {
  const pages = (json as { query?: { pages?: WikiPage[] } })?.query?.pages ?? [];
  const out: Spot[] = [];
  for (const p of pages) {
    const c = p.coordinates?.[0];
    const hint = p.description ?? '';
    if (!c || p.redirect || EVENT_TITLE.test(p.title)) continue;
    // Searching by name may well mean a town; near a photo, the city is known already.
    if (NOT_A_PLACE.test(hint) || (from && NOT_TYPES.has(c.type ?? '')) || c.type === 'event')
      continue;
    const metres = from ? metresBetween(from.lat, from.lon, c.lat, c.lon) : null;
    // A longer article: a better-known place.
    const known = Math.log(Math.max(500, p.length ?? 500));
    const minor = /^(Statue|Bust|Memorial) (of|to)\b/.test(p.title) ? 1.2 : 0;
    const score =
      metres === null
        ? 100 - (p.index ?? 50)
        : known + (c.type === 'landmark' ? 0.4 : 0) - minor - metres / 120;
    out.push({ name: p.title, hint, lat: c.lat, lon: c.lon, metres, score });
  }
  return out.sort((a, b) => b.score - a.score);
}

const MOST = 8;

const kept = new Map<string, unknown>();

async function ask(params: Record<string, string>): Promise<unknown> {
  const q = new URLSearchParams({
    action: 'query',
    format: 'json',
    formatversion: '2',
    // Lets a web page read the answer, without cookies.
    origin: '*',
    prop: 'coordinates|description|info',
    coprop: 'type',
    colimit: '50',
    ...params,
  });
  const key = q.toString();
  if (kept.has(key)) return kept.get(key);
  const res = await fetch(`${API}?${key}`, {
    credentials: 'omit',
    referrerPolicy: 'origin',
    signal: AbortSignal.timeout(12_000),
  });
  if (!res.ok) throw new Error(`Wikipedia answered ${res.status}`);
  const json: unknown = await res.json();
  if ((json as { error?: unknown }).error) throw new Error('Wikipedia could not answer');
  if (kept.size > 300) kept.clear();
  kept.set(key, json);
  return json;
}

export const forgetSpots = () => kept.clear();

/** About 10 m: near enough for a landmark, and photos of one spot share an answer. */
const round = (v: number) => (Math.round(v * 1e4) / 1e4).toFixed(4);

export async function spotsNear(lat: number, lon: number, radius = 800): Promise<Spot[]> {
  const json = await ask({
    generator: 'geosearch',
    ggscoord: `${round(lat)}|${round(lon)}`,
    ggsradius: String(radius),
    ggslimit: '50',
  });
  return readSpots(json, { lat, lon });
}

/**
 * Places matching the words typed so far: names that start with them, then,
 * when those are few, any that contain them. Ones around the photo come first.
 */
export async function searchSpots(
  text: string,
  near: { lat: number; lon: number } | null = null,
): Promise<Spot[]> {
  const words = text.trim().replace(/\s+/g, ' ');
  if (words.length < 2) return [];
  const spots = readSpots(
    await ask({ generator: 'prefixsearch', gpssearch: words, gpslimit: '20', redirects: '1' }),
    null,
  );
  if (spots.length < 3 && words.length >= 4) {
    const more = readSpots(
      await ask({ generator: 'search', gsrsearch: words, gsrlimit: '20' }),
      null,
    );
    const have = new Set(spots.map((s) => s.name));
    spots.push(...more.filter((s) => !have.has(s.name)));
  }
  const around = (s: Spot) =>
    near && metresBetween(near.lat, near.lon, s.lat, s.lon) < 40_000 ? 1 : 0;
  // Sorting keeps the order of equals: the best match first in each half.
  return spots.sort((a, b) => around(b) - around(a)).slice(0, MOST);
}

/** The landmark a photo was clearly taken at, or null to keep the city. */
export function clearlyAt(spots: readonly Spot[]): Spot | null {
  return spots.find((s) => s.metres !== null && s.metres <= 300 && s.score >= 8.2) ?? null;
}

/** "Bridge Theatre (London)" or "Tower Hotel, London" as you'd say it when in London. */
export function spokenName(title: string, around: readonly string[]): string {
  const bare = title.replace(/\s+\([^)]*\)$/, '');
  const at = bare.lastIndexOf(', ');
  return at > 0 && around.includes(bare.slice(at + 2)) ? bare.slice(0, at) : bare;
}

/** A place to print: the exact name, with the city it is in from the list on the device. */
export function placeOf(spot: Spot, cities: Cities | null): Place {
  const city = cities ? nearestPlace(cities, spot.lat, spot.lon) : null;
  if (!city) return { name: spokenName(spot.name, []), region: '', country: '' };
  const name = spokenName(spot.name, [city.name, city.region, city.country]);
  return name === city.name ? city : { ...city, name, city: city.name };
}

export const distanceText = (m: number) =>
  m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(1)} km`;
