/** Finds the city for a photo's coordinates, on the device. City list: GeoNames, CC BY 4.0. */

export interface Place {
  name: string;
  region: string;
  country: string;
  /** The city around an exact place ("London" for the London Eye). */
  city?: string;
}

export interface CityFile {
  regions: string;
  names: string;
  /** Thousandths of a degree, sorted by latitude. */
  lat: number[];
  lon: number[];
  /** Thousands of people. */
  people: number[];
  region: number[];
}

export interface Cities {
  names: string[];
  folded: string[];
  regions: Array<{ country: string; name: string }>;
  file: CityFile;
}

const KM_PER_DEGREE = 111.2;
/** Beyond this there is no city to name: at sea, or deep in the wild. */
const FAR_KM = 40;

export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f’']/g, '')
    .toLowerCase()
    .trim();

export function openCities(file: CityFile): Cities {
  const names = file.names.split('\n');
  return {
    file,
    names,
    folded: names.map(fold),
    regions: file.regions.split('\n').map((r) => {
      const [country = '', name = ''] = r.split('|');
      return { country, name };
    }),
  };
}

let countryNames: Intl.DisplayNames | null = null;
function countryName(code: string): string {
  try {
    countryNames ??= new Intl.DisplayNames(['en'], { type: 'region' });
    return countryNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function placeAt(c: Cities, i: number): Place {
  const r = c.regions[c.file.region[i]!]!;
  const name = c.names[i]!;
  // "Tokyo, Tokyo" says nothing twice.
  return {
    name,
    region: fold(r.name) === fold(name) ? '' : r.name,
    country: countryName(r.country),
  };
}

/** How far a city's name reaches, in km: about 3 for a small town, 20 for a very large city. */
const reach = (people: number) => Math.min(20, 1.5 + 0.028 * Math.sqrt(people * 1000));

function firstAtLeast(sorted: number[], value: number): number {
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid]! < value) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/**
 * The city people would say they were in: the largest one whose reach covers
 * the spot (Wembley is London, a campus outside town is that town), else the
 * nearest place, else null.
 */
export function nearestPlace(c: Cities, lat: number, lon: number): Place | null {
  const { lat: lats, lon: lons, people } = c.file;
  const y = lat * 1000;
  const x = lon * 1000;
  const band = (FAR_KM / KM_PER_DEGREE) * 1000;
  const squash = Math.cos((lat * Math.PI) / 180);
  let big = -1;
  let near = -1;
  let nearKm = FAR_KM;
  for (let i = firstAtLeast(lats, y - band); i < lats.length && lats[i]! <= y + band; i += 1) {
    let dx = Math.abs(lons[i]! - x);
    if (dx > 180_000) dx = 360_000 - dx;
    const km = (Math.hypot(lats[i]! - y, dx * squash) / 1000) * KM_PER_DEGREE;
    if (km > FAR_KM) continue;
    if (km <= reach(people[i]!) && (big < 0 || people[i]! > people[big]!)) big = i;
    if (km < nearKm) {
      near = i;
      nearKm = km;
    }
  }
  const best = big >= 0 ? big : near;
  return best >= 0 ? placeAt(c, best) : null;
}

/** Cities whose name starts with what was typed, the largest first. */
export function suggestPlaces(c: Cities, text: string, max = 6): Place[] {
  const want = fold(text);
  if (want.length < 2) return [];
  const hits: number[] = [];
  c.folded.forEach((n, i) => {
    if (n.startsWith(want)) hits.push(i);
  });
  const { people } = c.file;
  const exact = (i: number) => (c.folded[i] === want ? 1 : 0);
  hits.sort((a, b) => exact(b) - exact(a) || people[b]! - people[a]!);
  return hits.slice(0, max).map((i) => placeAt(c, i));
}

export const placeLine = (p: Pick<Place, 'region' | 'country'>) =>
  [p.region, p.country].filter(Boolean).join(', ');
