import { useId, useState } from 'react';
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
  /** Captions written for each photo: its own first, then other ideas. */
  lines: Map<string, string[]>;
  /** Whether photos without words of the user's print the written one. */
  written: boolean;
}

const SHOWN = 4;

const MOST_LETTERS = 80;

/** One photo's caption: the user's words, its place and its date. */
export function CaptionEditor(props: CaptionEditorProps) {
  const { items, labelFor, selected, onSelect, lines, written } = props;
  const [more, setMore] = useState({ id: '', from: 0 });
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
  const note = item && notes[item.id];
  const ideas = (item && lines.get(item.id)) ?? [];
  const line = note?.line ?? (written ? (ideas[0] ?? '') : '');
  const others = ideas.filter((t) => t !== line);
  const from = item && more.id === item.id ? more.from % Math.max(1, others.length) : 0;
  const offered = [...others.slice(from), ...others.slice(0, from)].slice(0, SHOWN);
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
            <span>Caption</span>
            <textarea
              id={`${id}-line`}
              rows={2}
              maxLength={MOST_LETTERS}
              placeholder="No caption, only the place and date"
              value={line}
              onChange={(e) =>
                change(
                  [item.id],
                  { line: e.target.value.replace(/\s*\n\s*/g, ' ') },
                  `line|${item.id}`,
                )
              }
            />
          </label>
          {offered.length > 0 && (
            <div className="ce-ideas">
              <span className="nf-label" id={`${id}-ideas`}>
                Other ideas
              </span>
              <div role="group" aria-labelledby={`${id}-ideas`}>
                {offered.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="chip"
                    onClick={() => change([item.id], { line: t })}
                  >
                    {t}
                  </button>
                ))}
              </div>
              {others.length > SHOWN && (
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => setMore({ id: item.id, from: from + SHOWN })}
                >
                  More ideas
                </button>
              )}
            </div>
          )}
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
