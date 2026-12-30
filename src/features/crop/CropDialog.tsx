import { useEffect, useRef, useState } from 'react';
import { context2d } from '../../lib/canvas.ts';
import { decodeScaled } from '../analysis/decode.ts';
import { useMedia } from '../media/store.ts';
import type { MediaItem } from '../media/types.ts';
import { croppedSize, drawTurned, saveEdit } from './apply.ts';
import {
  fitAspect,
  HANDLES,
  isWhole,
  moveRect,
  resizeRect,
  turnedSize,
  turnEdit,
  WHOLE,
  type Handle,
  type PhotoEdit,
  type Rect,
} from './geometry.ts';
import { useCrop } from './store.ts';
import './crop.css';

type Shape = 'free' | 'photo' | '1:1' | '4:5' | '3:4' | '9:16' | '3:2' | '16:9';
const SHAPES: ReadonlyArray<[Shape, string]> = [
  ['free', 'Free'],
  ['photo', 'As photo'],
  ['1:1', 'Square'],
  ['4:5', '4:5'],
  ['3:4', '3:4'],
  ['9:16', '9:16'],
  ['3:2', '3:2'],
  ['16:9', '16:9'],
];
const NAMES: Record<Handle, string> = {
  nw: 'top left corner',
  n: 'top edge',
  ne: 'top right corner',
  e: 'right edge',
  se: 'bottom right corner',
  s: 'bottom edge',
  sw: 'bottom left corner',
  w: 'left edge',
};
const ARROWS: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
const SHOWN = 1400;

const scaled = (r: Rect, W: number, H: number): Rect => ({
  x: r.x * W,
  y: r.y * H,
  w: r.w * W,
  h: r.h * H,
});

/** Crop and turn photos, one after another. Shown over whatever screen opened it. */
export function CropDialog() {
  const { ids, at, go, close } = useCrop();
  const item = useMedia((s) => s.items.find((i) => i.id === ids[at]));
  const dialog = useRef<HTMLDialogElement>(null);
  const open = !!item;
  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal?.();
  }, [open]);
  if (!item) return null;
  return (
    <dialog ref={dialog} className="crop-dialog" aria-label="Crop photo" onClose={close}>
      <Cropper
        key={item.id}
        item={item}
        at={at}
        count={ids.length}
        onGo={go}
        onClose={() => dialog.current?.close()}
      />
    </dialog>
  );
}

interface CropperProps {
  item: MediaItem;
  at: number;
  count: number;
  onGo: (at: number) => void;
  onClose: () => void;
}

function Cropper({ item, at, count, onGo, onClose }: CropperProps) {
  const from = item.uncropped ?? item;
  const [edit, setEdit] = useState<PhotoEdit>(item.edit ?? WHOLE);
  const [shape, setShape] = useState<Shape>('free');
  const [bitmap, setBitmap] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<{ handle: Handle | null; x: number; y: number; rect: Rect } | null>(null);
  const { blob } = from;

  useEffect(() => {
    let live = true;
    let made: ImageBitmap | null = null;
    decodeScaled(blob, from.width, from.height, SHOWN)
      .then((b) => {
        if (!live) b.close();
        else setBitmap((made = b));
      })
      .catch(() => live && setError('This photo could not be opened for cropping.'));
    return () => {
      live = false;
      made?.close();
    };
  }, [blob, from.width, from.height]);

  // The picture as turned; the crop is measured in its pixels.
  const { w: W, h: H } = turnedSize(from.width, from.height, edit.turn);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !bitmap) return;
    const size = turnedSize(bitmap.width, bitmap.height, edit.turn);
    c.width = size.w;
    c.height = size.h;
    drawTurned(context2d(c), bitmap, size.w, size.h, edit.turn);
  }, [bitmap, edit.turn]);

  const aspectOf = (s: Shape): number | null => {
    if (s === 'free') return null;
    if (s === 'photo') return W / H;
    const [a, b] = s.split(':').map(Number);
    return a! / b!;
  };
  const min = Math.max(16, Math.min(W, H) * 0.08);
  const rect = scaled(edit.rect, W, H);
  const put = (r: Rect) =>
    setEdit((e) => ({ ...e, rect: { x: r.x / W, y: r.y / H, w: r.w / W, h: r.h / H } }));
  const change = (handle: Handle | null, start: Rect, dx: number, dy: number) => {
    if (!handle) {
      put(moveRect(start, dx, dy, W, H));
      return;
    }
    const px = (handle.includes('w') ? start.x : start.x + start.w) + dx;
    const py = (handle.includes('n') ? start.y : start.y + start.h) + dy;
    put(resizeRect(start, handle, px, py, W, H, aspectOf(shape), min));
  };

  const down = (e: React.PointerEvent, handle: Handle | null) => {
    if (busy || e.button > 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, rect };
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    const box = area.current?.getBoundingClientRect();
    if (!d || !box?.width) return;
    const k = W / box.width;
    change(d.handle, d.rect, (e.clientX - d.x) * k, (e.clientY - d.y) * k);
  };
  const up = () => {
    drag.current = null;
  };
  const keys = (e: React.KeyboardEvent, handle: Handle | null) => {
    const to = ARROWS[e.key];
    if (!to || busy) return;
    e.preventDefault();
    e.stopPropagation();
    const step = Math.max(W, H) * (e.shiftKey ? 0.05 : 0.01);
    change(handle, rect, to[0] * step, to[1] * step);
  };

  const before = item.edit ?? WHOLE;
  const changed = JSON.stringify(before) !== JSON.stringify(edit);
  const save = async (next: number | null) => {
    setError(null);
    if (changed) {
      setBusy(true);
      try {
        await saveEdit(item.id, edit);
      } catch (err) {
        console.error('Crop failed', err);
        setError('This photo could not be cropped. Close other tabs and try again.');
        setBusy(false);
        return;
      }
      setBusy(false);
    }
    if (next === null) onClose();
    else onGo(next);
  };
  const size = croppedSize(from.width, from.height, edit);
  const pct = (v: number) => `${v * 100}%`;
  const { x, y, w, h } = edit.rect;
  return (
    <div className="cropper">
      <header className="crop-top">
        <h2>Crop photo</h2>
        <span className="crop-size" aria-live="polite">
          {size.w} × {size.h} px
        </span>
        {count > 1 && (
          <span className="crop-count">
            {at + 1} of {count}
          </span>
        )}
      </header>
      <div className="crop-stage">
        <div
          ref={area}
          className="crop-area"
          style={{ aspectRatio: `${W} / ${H}`, '--ratio': W / H } as React.CSSProperties}
        >
          <canvas ref={canvas} role="img" aria-label={item.name} />
          {bitmap ? (
            <div
              className="crop-box"
              role="group"
              tabIndex={0}
              aria-label="Crop area. Arrow keys move it."
              style={{ left: pct(x), top: pct(y), width: pct(w), height: pct(h) }}
              onPointerDown={(e) => down(e, null)}
              onPointerMove={move}
              onPointerUp={up}
              onPointerCancel={up}
              onKeyDown={(e) => keys(e, null)}
            >
              {HANDLES.map((k) => (
                <button
                  key={k}
                  type="button"
                  className={`crop-handle is-${k}`}
                  aria-label={`Move the ${NAMES[k]} with the arrow keys`}
                  onPointerDown={(e) => down(e, k)}
                  onKeyDown={(e) => keys(e, k)}
                />
              ))}
            </div>
          ) : (
            !error && <p className="crop-wait">Opening…</p>
          )}
        </div>
      </div>
      <div className="crop-tools">
        <div className="crop-shapes" role="group" aria-label="Shape">
          {SHAPES.map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`btn btn-sm${shape === id ? ' btn-primary' : ''}`}
              aria-pressed={shape === id}
              disabled={busy}
              onClick={() => {
                setShape(id);
                const a = aspectOf(id);
                if (a) put(fitAspect(rect, a, W, H));
              }}
            >
              {label}
            </button>
          ))}
        </div>
        {error && (
          <p className="notice is-warn" role="alert">
            {error}
          </p>
        )}
        <div className="crop-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy}
            onClick={() => {
              // A fixed shape would no longer match the turned crop.
              if (shape !== '1:1' && shape !== 'photo') setShape('free');
              setEdit(turnEdit);
            }}
          >
            Turn
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={busy || isWhole(edit)}
            onClick={() => {
              setShape('free');
              setEdit(WHOLE);
            }}
          >
            Whole photo
          </button>
          <span className="crop-gap" />
          <button type="button" className="btn btn-ghost" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          {at < count - 1 && (
            <button
              type="button"
              className="btn"
              disabled={busy || !bitmap}
              onClick={() => void save(at + 1)}
            >
              {changed ? 'Save and next' : 'Next photo'}
            </button>
          )}
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !bitmap}
            onClick={() => void save(null)}
          >
            {busy ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  );
}
