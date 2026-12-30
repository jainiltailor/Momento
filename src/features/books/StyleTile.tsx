import { useEffect, useRef, useState } from 'react';
import { requestPreview } from '../../lib/previewQueue.ts';

interface StyleTileProps {
  name: string;
  hint: string;
  on: boolean;
  pictureKey: string;
  draw: () => Promise<Blob>;
  onPick: () => void;
}

/** A book style shown with the user's own cover. */
export function StyleTile({ name, hint, on, pictureKey, draw, onPick }: StyleTileProps) {
  const [url, setUrl] = useState<string | null>(null);
  const latest = useRef(draw);
  useEffect(() => {
    latest.current = draw;
  });
  useEffect(
    () =>
      requestPreview(
        pictureKey,
        () => latest.current(),
        (u) => u && setUrl(u),
      ),
    [pictureKey],
  );
  return (
    <button
      type="button"
      className={`book-style${on ? ' is-on' : ''}`}
      aria-pressed={on}
      onClick={onPick}
    >
      <span className="bs-picture">{url && <img src={url} alt="" />}</span>
      <strong>{name}</strong>
      <small>{hint}</small>
    </button>
  );
}
