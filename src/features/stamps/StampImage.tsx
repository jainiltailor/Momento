import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { landscapeOf } from './engine.ts';
import type { StampStyle } from './types.ts';
import { useStampPreview } from './useStampPreview.ts';

interface StampImageProps {
  item: MediaItem;
  style: StampStyle;
  label: PhotoLabel;
  long: number;
  alt: string;
}

/** A stamp's preview, with its space kept while it is drawn. */
export function StampImage({ item, style, label, long, alt }: StampImageProps) {
  const { ref, url, busy } = useStampPreview(item, style, label, long);
  const land = landscapeOf(item, style);
  return (
    <span
      ref={ref}
      className={`stamp-img${land ? ' is-land' : ''}${busy ? ' is-busy' : ''}`}
      aria-busy={busy}
    >
      {url ? <img src={url} alt={alt} /> : <span className="stamp-ghost" aria-label={alt} />}
    </span>
  );
}
