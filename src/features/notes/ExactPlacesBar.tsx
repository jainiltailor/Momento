import { useRef, useState } from 'react';
import { plural } from '../../lib/format.ts';
import type { MediaItem } from '../media/types.ts';
import { AskFirst } from '../places/ExactPlace.tsx';
import { clearlyAt, placeOf, spotsNear } from '../places/exact.ts';
import { loadCities, usePlaces } from '../places/store.ts';
import { useNotes, type PhotoNote } from './store.ts';
import './notes.css';

/** One press: the landmark for every photo that was clearly taken at one. */
export function ExactPlacesBar({ items }: { items: MediaItem[] }) {
  const notes = useNotes((s) => s.byId);
  const changeEach = useNotes((s) => s.changeEach);
  const undo = useNotes((s) => s.undo);
  const mayAsk = usePlaces((s) => s.mayAsk);
  const [asking, setAsking] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [note, setNote] = useState<{ text: string; mark: unknown } | null>(null);
  const stop = useRef(false);
  // A place the user gave is never replaced.
  const todo = items.filter((i) => i.gps && !notes[i.id]?.place);

  const run = async () => {
    setAsking(false);
    setNote(null);
    stop.current = false;
    const cities = await loadCities();
    const found: Record<string, PhotoNote> = {};
    let failed = 0;
    for (const [i, item] of todo.entries()) {
      if (stop.current) break;
      setProgress(`Looking up photo ${i + 1} of ${todo.length}…`);
      try {
        const spot = clearlyAt(await spotsNear(item.gps!.lat, item.gps!.lon));
        if (spot) found[item.id] = { place: placeOf(spot, cities) };
        failed = 0;
      } catch {
        failed += 1;
        // Offline, most likely: no use in trying every photo.
        if (failed === 2) break;
      }
    }
    setProgress(null);
    const n = Object.keys(found).length;
    if (n) changeEach(found);
    setNote({
      text:
        failed === 2
          ? "Wikipedia didn't answer. Check your connection and try again."
          : n
            ? `${plural(n, 'photo')} now ${n === 1 ? 'has' : 'have'} an exact place. The others keep their city.`
            : 'No clear landmark near these photos, so they keep their city.',
      mark: n ? useNotes.getState().byId : null,
    });
  };

  if (!todo.length && !note && !progress) return null;
  return (
    <div className="notice exact-bar">
      {asking && !mayAsk ? (
        <AskFirst onYes={() => void run()} onNo={() => setAsking(false)} />
      ) : (
        <>
          <span role="status">
            {progress ??
              note?.text ??
              'Want "London Eye" instead of "London"? Momento can look up the landmark by each photo.'}
          </span>
          {progress ? (
            <button type="button" className="btn btn-sm" onClick={() => (stop.current = true)}>
              Stop
            </button>
          ) : note ? (
            <span className="ep-row">
              {note.mark === notes && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => {
                    undo();
                    setNote(null);
                  }}
                >
                  Undo
                </button>
              )}
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setNote(null)}>
                OK
              </button>
            </span>
          ) : (
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => (mayAsk ? void run() : setAsking(true))}
            >
              Find exact places
            </button>
          )}
        </>
      )}
    </div>
  );
}
