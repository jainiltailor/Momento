import { plural } from '../../lib/format.ts';
import type { MediaItem } from '../media/types.ts';
import { locateExact, usePlaces } from '../places/store.ts';
import './notes.css';

/** Says how the exact places are coming along, where they come from, and lets the user turn them off. */
export function ExactPlacesBar({ items }: { items: MediaItem[] }) {
  const precise = usePlaces((s) => s.precise);
  const exact = usePlaces((s) => s.exact);
  const looking = usePlaces((s) => s.looking);
  const offline = usePlaces((s) => s.offline);
  const located = items.filter((i) => i.gps);
  if (!located.length) return null;
  const found = located.filter((i) => exact[i.id]).length;
  const checked = located.filter((i) => i.id in exact).length;

  return (
    <div className="notice exact-bar">
      <span>
        <span role="status">
          {!precise
            ? 'Showing city names only.'
            : looking
              ? `Finding exact places: ${checked} of ${located.length}…`
              : offline
                ? "Exact places couldn't be looked up, so city names are shown."
                : found
                  ? `${plural(found, 'photo')} ${found === 1 ? 'has' : 'have'} an exact place.${found < located.length ? ' The others keep their city.' : ''}`
                  : 'No well-known landmark close to these photos, so city names are shown.'}
        </span>
        {precise && (
          <small className="muted">
            {' '}
            Exact places come from Wikipedia. It gets the photo's location and what you type in the
            Place box, never the photo.
          </small>
        )}
      </span>
      <span className="ep-row">
        {precise && offline && !looking && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              usePlaces.setState({ offline: false });
              void locateExact(items);
            }}
          >
            Try again
          </button>
        )}
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            usePlaces.setState({ precise: !precise, offline: false });
            if (!precise) void locateExact(items);
          }}
        >
          {precise ? 'Use city names only' : 'Use exact places'}
        </button>
      </span>
    </div>
  );
}
