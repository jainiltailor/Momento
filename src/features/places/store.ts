import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import type { MediaItem } from '../media/types.ts';
import { clearlyAt, forgetSpots, placeOf, spotsNear } from './exact.ts';
import { nearestPlace, openCities, type Cities, type CityFile, type Place } from './lookup.ts';
import citiesUrl from './cities.json?url';

interface PlacesState {
  /** The city for each photo that has coordinates; null when none is near. */
  byId: Record<string, Place | null>;
  cities: Cities | null;
  /** Name landmarks, not only cities. On until the user turns it off. */
  precise: boolean;
  /** The landmark each photo was clearly taken at; null when there is none. */
  exact: Record<string, Place | null>;
  looking: boolean;
  /** The lookup failed: city names are used until it is tried again. */
  offline: boolean;
  reset: () => void;
}

let run = 0;

export const usePlaces = create<PlacesState>((set) => ({
  byId: {},
  cities: null,
  precise: true,
  exact: {},
  looking: false,
  offline: false,
  reset: () => {
    forgetSpots();
    queue.length = 0;
    run += 1;
    // Turned off stays off.
    set({ byId: {}, exact: {}, looking: false, offline: false });
  },
}));

onStartOver(() => usePlaces.getState().reset());

let loading: Promise<Cities | null> | null = null;

/** The city list (about 0.6 MB), fetched from this site the first time it is needed. */
export function loadCities(): Promise<Cities | null> {
  loading ??= (async () => {
    try {
      const res = await fetch(citiesUrl);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const cities = openCities((await res.json()) as CityFile);
      usePlaces.setState({ cities });
      return cities;
    } catch (err) {
      console.warn('The city list could not be loaded', err);
      loading = null;
      return null;
    }
  })();
  return loading;
}

/** Name the city for every photo with coordinates that hasn't been looked up yet. */
export async function locate(items: readonly MediaItem[]): Promise<void> {
  const todo = items.filter((i) => i.gps && !(i.id in usePlaces.getState().byId));
  if (!todo.length) return;
  const cities = await loadCities();
  if (!cities) return;
  const found: Record<string, Place | null> = {};
  for (const i of todo) found[i.id] = nearestPlace(cities, i.gps!.lat, i.gps!.lon);
  usePlaces.setState((s) => ({ byId: { ...s.byId, ...found } }));
}

const queue: MediaItem[] = [];
let working: Promise<void> | null = null;

async function work(): Promise<void> {
  const mine = run;
  const cities = await loadCities();
  let fresh: Record<string, Place | null> = {};
  let since = Date.now();
  let failed = 0;
  // Several photos at a time, so stamps and pages aren't drawn again for each one.
  const show = () => {
    if (mine !== run || !Object.keys(fresh).length) return;
    const found = fresh;
    fresh = {};
    since = Date.now();
    usePlaces.setState((s) => ({ exact: { ...s.exact, ...found } }));
  };
  while (queue.length && mine === run && usePlaces.getState().precise) {
    const item = queue.shift()!;
    if (item.id in usePlaces.getState().exact || item.id in fresh) continue;
    try {
      const spot = clearlyAt(await spotsNear(item.gps!.lat, item.gps!.lon));
      fresh[item.id] = spot ? placeOf(spot, cities) : null;
      failed = 0;
    } catch {
      failed += 1;
      // Offline, most likely: no use in trying every photo.
      if (failed === 2) {
        queue.length = 0;
        if (mine === run) usePlaces.setState({ offline: true });
        break;
      }
      queue.push(item);
    }
    if (Date.now() - since > 1200) show();
  }
  show();
}

/**
 * Look up the landmark by every photo with coordinates, one after another.
 * Photos already looked up aren't asked about again.
 */
export function locateExact(items: readonly MediaItem[]): Promise<void> {
  const { precise, offline, exact } = usePlaces.getState();
  if (!precise || offline) return Promise.resolve();
  for (const i of items)
    if (i.gps && !(i.id in exact) && !queue.some((q) => q.id === i.id)) queue.push(i);
  if (!queue.length) return working ?? Promise.resolve();
  if (!working) {
    usePlaces.setState({ looking: true });
    working = work().finally(() => {
      working = null;
      usePlaces.setState({ looking: false });
    });
  }
  return working;
}

// Back online: the next look at the photos may ask again.
if (typeof window !== 'undefined')
  window.addEventListener('online', () => usePlaces.setState({ offline: false }));
