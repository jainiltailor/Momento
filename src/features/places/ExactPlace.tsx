import { useEffect, useState } from 'react';
import { distanceText, findSpots, placeOf, spotsNear, type Spot } from './exact.ts';
import type { Place } from './lookup.ts';
import { loadCities, usePlaces } from './store.ts';

/** Said once, before anything is sent. */
export function AskFirst({ onYes, onNo }: { onYes?: () => void; onNo: () => void }) {
  return (
    <div className="ep-ask">
      <p>
        To find exact places, Momento asks Wikipedia. It sends the photo's location or the words you
        type, never the photo itself.
      </p>
      <div className="ep-row">
        <button
          type="button"
          className="btn btn-sm btn-primary"
          onClick={() => {
            usePlaces.setState({ mayAsk: true });
            onYes?.();
          }}
        >
          OK, look it up
        </button>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onNo}>
          Not now
        </button>
      </div>
    </div>
  );
}

interface ExactPlaceProps {
  /** Where the photo was taken, when that is known. */
  gps?: { lat: number; lon: number };
  onChoose: (place: Place) => void;
  onClose: () => void;
}

/** Landmarks near a photo, and a search by name. */
export function ExactPlace({ gps, onChoose, onClose }: ExactPlaceProps) {
  const mayAsk = usePlaces((s) => s.mayAsk);
  const [text, setText] = useState('');
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [state, setState] = useState<'idle' | 'looking' | 'failed'>(gps ? 'looking' : 'idle');
  const [searched, setSearched] = useState(false);
  const lat = gps?.lat;
  const lon = gps?.lon;

  useEffect(() => {
    if (!mayAsk || lat === undefined || lon === undefined) return;
    let live = true;
    spotsNear(lat, lon)
      .then((found) => {
        if (!live) return;
        setSpots(found.slice(0, 10));
        setState('idle');
      })
      .catch(() => live && setState('failed'));
    return () => {
      live = false;
    };
  }, [mayAsk, lat, lon]);

  if (!mayAsk) return <AskFirst onNo={onClose} />;

  const search = async () => {
    if (text.trim().length < 2) return;
    setState('looking');
    try {
      setSpots(await findSpots(text));
      setSearched(true);
      setState('idle');
    } catch {
      setState('failed');
    }
  };
  const choose = async (spot: Spot) => onChoose(placeOf(spot, await loadCities()));

  return (
    <div className="ep">
      <form
        className="ep-row"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
      >
        <input
          type="search"
          value={text}
          maxLength={80}
          aria-label="Search for a place"
          placeholder="e.g. Tower Bridge"
          onChange={(e) => setText(e.target.value)}
        />
        <button type="submit" className="btn btn-sm" disabled={text.trim().length < 2}>
          Search
        </button>
      </form>
      <div role="status">
        {state === 'looking' && <p className="muted">Looking…</p>}
        {state === 'failed' && (
          <p className="muted">
            Wikipedia didn't answer. Check your connection, or type the place yourself.
          </p>
        )}
        {state === 'idle' && spots?.length === 0 && (
          <p className="muted">
            {searched
              ? 'Nothing found. You can still type any name in the Place box.'
              : 'No known landmarks nearby. Search by name, or type any name in the Place box.'}
          </p>
        )}
      </div>
      {state === 'idle' && !!spots?.length && (
        <ul className="ep-list" aria-label={searched ? 'Places found' : 'Near this photo'}>
          {spots.map((s) => (
            <li key={`${s.name}|${s.lat}`}>
              <button type="button" onClick={() => void choose(s)}>
                <strong>{s.name}</strong>
                {!searched && s.metres !== null && <span>{distanceText(s.metres)}</span>}
                <small>{s.hint}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="ep-row">
        <small className="muted">Places from Wikipedia</small>
        <button type="button" className="btn btn-sm btn-ghost" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
