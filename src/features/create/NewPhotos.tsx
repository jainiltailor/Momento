import { useEffect, useState } from 'react';
import { plural } from '../../lib/format.ts';
import { heldBack, makeAgain, useMade, usePhotoChange, type Maker } from './upToDate.ts';

interface NewPhotosProps {
  module: Maker;
  /** Opens the photo picker, when the user chose the photos by hand. */
  onPick?: () => void;
}

/**
 * On a tab with options made earlier: adds photos uploaded since then. Done at
 * once when nothing was changed by hand; otherwise the user decides.
 */
export function NewPhotos({ module, onPick }: NewPhotosProps) {
  const change = usePhotoChange(module);
  const busy = useMade((s) => !!s.busy[module]);
  const [held, setHeld] = useState<'edited' | 'picked' | null>(null);
  const [failed, setFailed] = useState(false);
  const key = change ? `${change.added.join()}|${change.removed}` : '';

  useEffect(() => {
    if (!key) return;
    let live = true;
    void heldBack(module).then((why) => {
      if (!live) return;
      setHeld(why);
      if (!why) makeAgain(module).catch(() => live && setFailed(true));
    });
    return () => {
      live = false;
    };
  }, [key, module]);

  if (busy)
    return (
      <p className="notice" role="status">
        Making the options again with all your photos…
      </p>
    );
  if (!change || (!held && !failed)) return null;
  const { added, removed } = change;
  const what = added.length
    ? `${plural(added.length, 'new item')} ${added.length === 1 ? "isn't" : "aren't"} in these options yet.`
    : `${plural(removed, 'item')} used here ${removed === 1 ? 'is' : 'are'} no longer in your library.`;
  return (
    <div className="notice new-photos" role="status">
      <span>
        {what} {held === 'edited' && 'Making them again replaces the changes you made by hand.'}
        {held === 'picked' && 'You chose the photos for these yourself.'}
      </span>
      {held === 'picked' && onPick && added.length > 0 ? (
        <button type="button" className="btn btn-sm" onClick={onPick}>
          Choose photos
        </button>
      ) : (
        <button
          type="button"
          className="btn btn-sm"
          onClick={() => {
            setFailed(false);
            makeAgain(module).catch(() => setFailed(true));
          }}
        >
          Make again
        </button>
      )}
    </div>
  );
}
