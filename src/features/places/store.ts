import { create } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import type { MediaItem } from '../media/types.ts';
import { forgetSpots } from './exact.ts';
import { nearestPlace, openCities, type Cities, type CityFile, type Place } from './lookup.ts';
import citiesUrl from './cities.json?url';

interface PlacesState {
  /** The city for each photo that has coordinates; null when none is near. */
  byId: Record<string, Place | null>;
  cities: Cities | null;
  /** The user said yes to asking Wikipedia, for this visit. */
  mayAsk: boolean;
  reset: () => void;
}

export const usePlaces = create<PlacesState>((set) => ({
  byId: {},
  cities: null,
  mayAsk: false,
  reset: () => {
    forgetSpots();
    set({ byId: {}, mayAsk: false });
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
