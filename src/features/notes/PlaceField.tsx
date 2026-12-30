import { useEffect, useMemo, useState } from 'react';
import {
  distanceText,
  placeOf,
  searchSpots,
  spokenName,
  spotsNear,
  type Spot,
} from '../places/exact.ts';
import { fold, placeLine, suggestPlaces, type Place } from '../places/lookup.ts';
import { loadCities, usePlaces } from '../places/store.ts';

interface Gps {
  lat: number;
  lon: number;
}

interface Found {
  /** What was asked: the words typed, or '' for what is near the photo. */
  ask: string;
  spots: Spot[];
  failed: boolean;
}

/** Long enough to skip the letters in between, short enough to feel direct. */
const PAUSE = 220;
const MOST = 8;

/** Landmarks near the photo while nothing is typed, then matches for the words as they change. */
function useSpots(ask: string | null, gps: Gps | undefined) {
  const [found, setFound] = useState<Found | null>(null);
  const lat = gps?.lat;
  const lon = gps?.lon;
  useEffect(() => {
    if (ask === null) return;
    const here = lat !== undefined && lon !== undefined ? { lat, lon } : null;
    if (!ask && !here) return;
    let live = true;
    const timer = setTimeout(
      () => {
        (ask ? searchSpots(ask, here) : spotsNear(here!.lat, here!.lon))
          .then((spots) => live && setFound({ ask, spots, failed: false }))
          .catch(() => live && setFound({ ask, spots: [], failed: true }));
      },
      ask ? PAUSE : 0,
    );
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [ask, lat, lon]);
  return found;
}

interface Option {
  key: string;
  name: string;
  line: string;
  metres: number | null;
  take: () => Promise<Place> | Place;
}

interface PlaceFieldProps {
  id: string;
  value: string;
  /** The photos have different places. */
  mixed: boolean;
  /** Where the photo was taken, for one photo that knows. */
  gps?: Gps;
  onSave: (place: Place, typed: boolean) => void;
}

/** The Place box: type, and matching cities and landmarks appear below it. */
export function PlaceField({ id, value, mixed, gps, onSave }: PlaceFieldProps) {
  const cities = usePlaces((s) => s.cities);
  const precise = usePlaces((s) => s.precise);
  const [text, setText] = useState(value);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const words = text.trim();
  const untouched = text === value;
  const typing = !untouched && words.length > 0;
  // With "city names only", nothing is sent.
  const ask = !open || !precise ? null : untouched ? '' : words.length >= 2 ? words : null;
  const found = useSpots(ask, gps);
  useEffect(() => {
    if (open) void loadCities();
  }, [open]);

  const waiting = ask !== null && (!!ask || !!gps) && found?.ask !== ask;
  const options = useMemo(() => {
    if (!open) return [];
    const towns: Option[] = (typing && cities ? suggestPlaces(cities, words) : []).map((p) => ({
      key: `c|${p.name}|${placeLine(p)}`,
      name: p.name,
      line: placeLine(p),
      metres: null,
      take: () => p,
    }));
    // Until the next answer comes, keep the matches that still fit the words.
    const want = fold(words);
    const fit =
      found?.ask === ask
        ? found.spots
        : typing && found?.ask
          ? found.spots.filter((s) => fold(s.name).includes(want))
          : [];
    const have = new Set(towns.map((t) => fold(t.name)));
    const spots: Option[] = fit
      .filter((s) => !have.has(fold(spokenName(s.name, []))))
      .map((s) => ({
        key: `s|${s.name}|${s.lat}`,
        name: s.name,
        line: s.hint,
        metres: typing ? null : s.metres,
        take: async () => placeOf(s, await loadCities()),
      }));
    return [...towns.slice(0, 2), ...spots.slice(0, MOST - 2), ...towns.slice(2)].slice(0, MOST);
  }, [open, typing, cities, words, found, ask]);

  const save = (p: Place, typed = false) => {
    setText(p.name);
    setOpen(false);
    setAt(-1);
    onSave(p, typed);
  };
  const choose = async (o: Option) => save(await o.take());
  const keepTyped = () => {
    setOpen(false);
    if (words === value || (mixed && !words)) {
      setText(value);
      return;
    }
    // A city typed in full is that city, chosen from the list or not.
    const known = cities && suggestPlaces(cities, words, 1)[0];
    if (known && fold(known.name) === fold(words)) save(known);
    else save({ name: words, region: '', country: '' }, true);
  };
  const said = !open
    ? null
    : waiting && !options.length
      ? 'Searching…'
      : typing && !options.length
        ? found?.failed && precise
          ? `No connection to search. “${words}” will be used as typed.`
          : `No match. “${words}” will be used as typed.`
        : null;
  const shown = open && (options.length > 0 || said);

  return (
    <div
      className="nf-place"
      onBlur={(e) => {
        // Leaving the box keeps what was typed; choosing from the list is not leaving.
        if (open && !e.currentTarget.contains(e.relatedTarget as Node | null)) keepTyped();
      }}
    >
      <label className="nf-label" htmlFor={id}>
        Place
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="list"
        aria-expanded={options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={at >= 0 ? `${id}-${at}` : undefined}
        maxLength={60}
        value={text}
        placeholder={mixed ? 'Different places' : 'Type a place, e.g. Tower Bridge'}
        onFocus={(e) => {
          setOpen(true);
          // So typing replaces the place there now.
          e.target.select();
        }}
        onClick={(e) => {
          // Back in the box after Escape or a choice: the same as entering it.
          if (open) return;
          setOpen(true);
          e.currentTarget.select();
        }}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setAt(-1);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown' && options.length) {
            e.preventDefault();
            setAt((n) => (n + 1) % options.length);
          } else if (e.key === 'ArrowUp' && options.length) {
            e.preventDefault();
            setAt((n) => (n <= 0 ? options.length - 1 : n - 1));
          } else if (e.key === 'Enter') {
            e.preventDefault();
            const pick = options[at];
            if (pick) void choose(pick);
            else keepTyped();
          } else if (e.key === 'Escape' && open) {
            e.stopPropagation();
            setText(value);
            setOpen(false);
          }
        }}
      />
      {shown && (
        <div className="nf-list">
          {!typing && options.length > 0 && <p className="nf-near">Near this photo</p>}
          <ul id={`${id}-list`} role="listbox" aria-label="Matching places">
            {options.map((o, i) => (
              <li key={o.key} role="presentation">
                <button
                  type="button"
                  id={`${id}-${i}`}
                  role="option"
                  aria-selected={i === at}
                  tabIndex={-1}
                  className={i === at ? 'is-on' : ''}
                  // Keeps the box focused, so a tap on the list never counts as leaving it.
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void choose(o)}
                >
                  <span>{o.name}</span>
                  {o.metres !== null && <small className="nf-far">{distanceText(o.metres)}</small>}
                  <small>{o.line}</small>
                </button>
              </li>
            ))}
          </ul>
          {options.some((o) => o.key.startsWith('s|')) && (
            <p className="nf-from">Landmarks from Wikipedia</p>
          )}
          <p className="nf-said" role="status">
            {said}
          </p>
        </div>
      )}
    </div>
  );
}
