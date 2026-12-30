import { useEffect, useRef, useState } from 'react';
import { pictureKey } from '../media/changed.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { requestPreview } from '../../lib/previewQueue.ts';
import { facesOf, stampBlob } from './engine.ts';
import type { StampStyle } from './types.ts';

/**
 * A stamp's preview, drawn when it comes near the screen. While a change is
 * being drawn, the last picture stays, so stamps never flash.
 */
export function useStampPreview(
  item: MediaItem | undefined,
  style: StampStyle,
  label: PhotoLabel,
  long: number,
) {
  const ref = useRef<HTMLElement | null>(null);
  const [near, setNear] = useState(() => typeof IntersectionObserver === 'undefined');
  const [url, setUrl] = useState<string | null>(null);
  const [drawn, setDrawn] = useState('');
  const key = item
    ? `${pictureKey(item)}|${long}|${JSON.stringify(style)}|${JSON.stringify(label)}|${facesOf(item.id)?.length ?? 0}`
    : '';

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setNear(!!e?.isIntersecting), {
      rootMargin: '300px',
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const latest = useRef({ item, style, label });
  useEffect(() => {
    latest.current = { item, style, label };
  });

  useEffect(() => {
    if (!near || !key) return;
    const { item: i, style: s, label: l } = latest.current;
    if (!i) return;
    return requestPreview(
      key,
      () => stampBlob(i, s, l, long),
      (u) => {
        if (u) setUrl(u);
        setDrawn(key);
      },
    );
  }, [near, key, long]);

  return { ref, url, busy: near && drawn !== key };
}
