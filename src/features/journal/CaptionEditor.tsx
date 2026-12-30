import { useId } from 'react';
import { plural } from '../../lib/format.ts';
import { useCrop } from '../crop/store.ts';
import type { MediaItem } from '../media/types.ts';
import { PlaceDateForm } from '../notes/PlaceDateForm.tsx';
import { useNotes, type PhotoLabel } from '../notes/store.ts';
import { captionFrom, missing } from './model.ts';

interface CaptionEditorProps {
  items: MediaItem[];
  labelFor: (item: MediaItem) => PhotoLabel;
  selected: string | null;
  onSelect: (id: string) => void;
}

const MOST_LETTERS = 80;

/** One photo's caption: the user's words, its place and its date. */
export function CaptionEditor({ items, labelFor, selected, onSelect }: CaptionEditorProps) {
  const id = useId();
  const notes = useNotes((s) => s.byId);
  const change = useNotes((s) => s.change);
  const undo = useNotes((s) => s.undo);
  const canUndo = useNotes((s) => s.past.length > 0);
  const crop = useCrop((s) => s.open);
  const at = items.findIndex((i) => i.id === selected);
  const item = items[at];
  const lacking = items.filter((i) => missing(captionFrom(labelFor(i), notes[i.id])));
  const nextLacking =
    lacking.find((i) => items.indexOf(i) > at) ?? lacking.find((i) => i.id !== selected);
  const step = (d: number) => {
    const to = items[at + d];
    if (to) onSelect(to.id);
  };

  return (
    <div className="caption-editor">
      {!item ? (
        <p className="muted">Tap a photo in the book to change what is written by it.</p>
      ) : (
        <>
          <div className="ce-photo">
            {item.thumbUrl && <img src={item.thumbUrl} alt="" />}
            <div>
              <strong>
                Photo {at + 1} of {items.length}
              </strong>
              <div className="ce-step">
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={at === 0}
                  onClick={() => step(-1)}
                  aria-label="Previous photo"
                >
                  ‹
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={at === items.length - 1}
                  onClick={() => step(1)}
                  aria-label="Next photo"
                >
                  ›
                </button>
                <button type="button" className="btn btn-sm" onClick={() => crop([item.id])}>
                  Crop
                </button>
              </div>
            </div>
          </div>
          <label className="bf-field" htmlFor={`${id}-line`}>
            <span>Your words</span>
            <textarea
              id={`${id}-line`}
              rows={2}
              maxLength={MOST_LETTERS}
              placeholder="Add a line, if you like"
              value={notes[item.id]?.line ?? ''}
              onChange={(e) =>
                change(
                  [item.id],
                  { line: e.target.value.replace(/\s*\n\s*/g, ' ') },
                  `line|${item.id}`,
                )
              }
            />
          </label>
          <PlaceDateForm items={[item]} all={items} labelFor={labelFor} />
          <label className="ce-hide">
            <input
              type="checkbox"
              checked={!!notes[item.id]?.hidden}
              onChange={(e) => change([item.id], { hidden: e.target.checked })}
            />
            Print this photo without a caption
          </label>
        </>
      )}
      <div className="ce-foot">
        {lacking.length > 0 && (
          <p className="muted">
            {plural(lacking.length, 'photo')} {lacking.length === 1 ? 'has' : 'have'} no place or
            date. Blank parts stay blank in the book.
          </p>
        )}
        {nextLacking && (
          <button type="button" className="btn btn-sm" onClick={() => onSelect(nextLacking.id)}>
            Next missing
          </button>
        )}
        <button type="button" className="btn btn-sm btn-ghost" disabled={!canUndo} onClick={undo}>
          Undo
        </button>
      </div>
    </div>
  );
}
