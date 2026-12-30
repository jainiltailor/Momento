import { useEffect, useRef, useState } from 'react';
import { runHeavy } from '../../lib/heavy.ts';
import { releaseCanvas, type AnyCanvas } from '../../lib/canvas.ts';
import type { MediaItem } from '../media/types.ts';
import type { PhotoLabel } from '../notes/store.ts';
import { renderStamp, stampSharpness } from './engine.ts';
import { SHARPNESS_LABEL } from './geometry.ts';
import { LONG_4K, type StampStyle } from './types.ts';

interface StampViewerProps {
  item: MediaItem;
  style: StampStyle;
  label: PhotoLabel;
  onClose: () => void;
}

/** Put a finished canvas on the page without copying its pixels, where the browser can. */
function show(host: HTMLElement, canvas: AnyCanvas, alt: string): HTMLCanvasElement {
  let el: HTMLCanvasElement;
  if (canvas instanceof HTMLCanvasElement) el = canvas;
  else {
    el = document.createElement('canvas');
    el.width = canvas.width;
    el.height = canvas.height;
    el.getContext('bitmaprenderer')?.transferFromImageBitmap(canvas.transferToImageBitmap());
  }
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', alt);
  host.replaceChildren(el);
  return el;
}

/** One stamp at its full 4K size: the whole stamp, or every pixel of it. */
export function StampViewer({ item, style, label, onClose }: StampViewerProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<'drawing' | 'ready' | 'failed'>('drawing');
  const [full, setFull] = useState(false);
  const sharp = stampSharpness(item, style, label);

  useEffect(() => {
    const d = dialog.current;
    if (d && !d.open) d.showModal?.();
    return () => d?.close?.();
  }, []);

  useEffect(() => {
    let live = true;
    let el: HTMLCanvasElement | null = null;
    runHeavy(async () => {
      if (!live) return;
      const canvas = await renderStamp(item, style, label, LONG_4K);
      if (!live || !host.current) {
        releaseCanvas(canvas);
        return;
      }
      el = show(host.current, canvas, `${item.name} as a 4K stamp`);
      setState('ready');
    }).catch((err) => {
      console.error('4K stamp failed', err);
      if (live) setState('failed');
    });
    return () => {
      live = false;
      releaseCanvas(el);
    };
    // The stamp is drawn once, as it was when opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <dialog ref={dialog} className="stamp-viewer" aria-label="Stamp in 4K" onClose={onClose}>
      <div className="sv-top">
        <span className={`sv-tag is-${sharp}`}>{SHARPNESS_LABEL[sharp]}</span>
        <button
          type="button"
          className="btn btn-sm"
          disabled={state !== 'ready'}
          aria-pressed={full}
          onClick={() => setFull((f) => !f)}
        >
          {full ? 'Show whole stamp' : 'Look closer'}
        </button>
        <button type="button" className="btn btn-sm" onClick={() => dialog.current?.close()}>
          Close
        </button>
      </div>
      {sharp !== '4k' && (
        <p className="sv-note">
          {sharp === 'low'
            ? 'This photo is small (often a chat-app copy), so the picture will look soft. The paper, print and text stay sharp.'
            : 'This photo has fewer pixels than 4K needs, so the picture is enlarged a little.'}
        </p>
      )}
      <div className={`sv-stage${full ? ' is-full' : ''}`} tabIndex={0}>
        {state === 'drawing' && <p className="muted">Drawing it in 4K…</p>}
        {state === 'failed' && (
          <p>This stamp could not be drawn in 4K. Close other tabs and try again.</p>
        )}
        <div ref={host} className="sv-host" />
      </div>
    </dialog>
  );
}
