import { useEffect, useRef, useState } from 'react';
import { faceAwareCrop, manualCrop } from '../../lib/render/crop.ts';
import type { Cell, Sticker } from '../../lib/render/recipe.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useCutouts } from '../cutout/store.ts';
import { useMedia } from '../media/store.ts';

type Patch = Partial<Pick<Cell, 'subject' | 'front' | 'fit' | 'fill' | 'fillColor' | 'erase'>>;

const BG: Array<[string, string]> = [
  ['keep', 'Keep it'],
  ['blur', 'Blur it'],
  ['color', 'A colour'],
  ['none', 'Remove it'],
];
const BG_COLOURS = ['#ffffff', '#1f1b2e', '#f6c9d4', '#d6e4f5', '#ffe36b', '#8be38b'];

/** Background swap, text behind the person, stickers, whole photo and erase. */
export function CellTools({
  cell,
  isVideo,
  onChange,
  onSticker,
  onErase,
}: {
  cell: Cell;
  isVideo: boolean;
  onChange: (patch: Patch) => void;
  onSticker: () => void;
  onErase: () => void;
}) {
  const { available, busy, check, ensure } = useCutouts();
  const working = !!busy[cell.itemId];
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void check();
  }, [check]);

  /** Make the mask first, then apply the change. */
  const withMask = async (fn: () => void) => {
    setError(null);
    const mask = await ensure(cell.itemId);
    if (!mask) {
      setError('Could not find a person or subject in this photo.');
      return;
    }
    fn();
  };

  const bg = cell.subject?.bg ?? 'keep';
  const contain = cell.fit === 'contain';

  return (
    <div className="pe-tools">
      {!isVideo && available === false && (
        <p className="muted">
          Cut-outs need the free cut-out model. Run <code>npm run setup:models</code>, then reload.
        </p>
      )}
      {!isVideo && available && (
        <>
          <label className="edit-field">
            <span>Background behind the person {working ? '· finding them…' : ''}</span>
            <select
              value={bg}
              disabled={working || contain}
              onChange={(e) => {
                const v = e.target.value;
                if (v === 'keep') onChange({ subject: undefined });
                else
                  void withMask(() =>
                    onChange({
                      subject: {
                        bg: v as 'blur' | 'color' | 'none',
                        ...(v === 'color' ? { color: cell.subject?.color ?? '#ffffff' } : {}),
                      },
                    }),
                  );
              }}
            >
              {BG.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          {bg === 'color' && (
            <div className="pe-swatches">
              {BG_COLOURS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`pe-swatch${cell.subject?.color === c ? ' is-on' : ''}`}
                  style={{ background: c }}
                  aria-label={c}
                  onClick={() => onChange({ subject: { bg: 'color', color: c } })}
                />
              ))}
            </div>
          )}
          <label className="pe-check">
            <input
              type="checkbox"
              checked={!!cell.front}
              disabled={working || contain}
              onChange={(e) => {
                if (!e.target.checked) onChange({ front: undefined });
                else void withMask(() => onChange({ front: true }));
              }}
            />
            Put the title behind the person
          </label>
          <button
            type="button"
            className="btn btn-sm"
            disabled={working}
            onClick={() => void withMask(onSticker)}
          >
            Make a sticker of them
          </button>
          {error && <p className="notice is-warn">{error}</p>}
        </>
      )}
      <label className="pe-check">
        <input
          type="checkbox"
          checked={contain}
          onChange={(e) => onChange({ fit: e.target.checked ? 'contain' : 'cover' })}
        />
        Show the whole photo
      </label>
      {contain && (
        <label className="edit-field">
          <span>Around it</span>
          <select
            value={cell.fill ?? 'blur'}
            onChange={(e) => onChange({ fill: e.target.value as NonNullable<Cell['fill']> })}
          >
            <option value="blur">Soft blur</option>
            <option value="mirror">Mirrored</option>
            <option value="stretch">Stretched edges</option>
            <option value="color">Page colour</option>
          </select>
        </label>
      )}
      {!isVideo && (
        <div className="pe-row">
          <button type="button" className="btn btn-sm" onClick={onErase} disabled={contain}>
            Remove something
          </button>
          {!!cell.erase?.length && (
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => onChange({ erase: undefined })}
            >
              Bring it all back
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Paint over something to remove it; it's filled in from around it.
 * Strokes are kept in the photo's own coordinates.
 */
export function EraseBox({
  rect,
  layoutW,
  layoutH,
  cell,
  onDone,
  onCancel,
}: {
  rect: { x: number; y: number; w: number; h: number };
  layoutW: number;
  layoutH: number;
  cell: Cell;
  onDone: (strokes: NonNullable<Cell['erase']>) => void;
  onCancel: () => void;
}) {
  const item = useMedia((s) => s.items.find((i) => i.id === cell.itemId));
  const faces = useAnalysis((s) => {
    const r = s.results[cell.itemId];
    return r?.kind === 'image' ? r.faces : null;
  });
  const [strokes, setStrokes] = useState<NonNullable<Cell['erase']>>(cell.erase ?? []);
  const [brush, setBrush] = useState(0.04);
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const down = useRef(false);
  const srcW = item?.width || 1;
  const srcH = item?.height || 1;
  const aspect = rect.w / rect.h;
  const view = cell.crop
    ? manualCrop(srcW, srcH, aspect, cell.crop)
    : faceAwareCrop(srcW, srcH, aspect, faces);

  useEffect(() => {
    if (!item?.thumbUrl) return;
    const im = new Image();
    im.onload = () => setImg(im);
    im.src = item.thumbUrl;
  }, [item?.thumbUrl]);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv?.getContext('2d');
    if (!cv || !ctx || !img) return;
    const k = img.naturalWidth / srcW;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(
      img,
      view.sx * k,
      view.sy * k,
      view.sw * k,
      view.sh * k,
      0,
      0,
      cv.width,
      cv.height,
    );
    ctx.fillStyle = 'rgba(255, 60, 110, 0.55)';
    const side = Math.max(srcW, srcH);
    for (const s of strokes) {
      const x = ((s.x * srcW - view.sx) / view.sw) * cv.width;
      const y = ((s.y * srcH - view.sy) / view.sh) * cv.height;
      const r = ((s.r * side) / view.sw) * cv.width;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [img, strokes, view.sx, view.sy, view.sw, view.sh, srcW, srcH]);

  const paint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const fx = (e.clientX - r.left) / r.width;
    const fy = (e.clientY - r.top) / r.height;
    const x = (view.sx + fx * view.sw) / srcW;
    const y = (view.sy + fy * view.sh) / srcH;
    const rr = (brush * view.sw) / Math.max(srcW, srcH);
    setStrokes((s) => [...s, { x, y, r: Math.round(rr * 1e4) / 1e4 }]);
  };

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const W = Math.round(Math.min(480, rect.w));
  return (
    <div
      className="pe-crop"
      style={{
        left: pct(rect.x, layoutW),
        top: pct(rect.y, layoutH),
        width: pct(rect.w, layoutW),
        height: pct(rect.h, layoutH),
      }}
    >
      <canvas
        ref={ref}
        width={W}
        height={Math.round(W / aspect)}
        className="pe-erase"
        aria-label="Paint over what to remove"
        onPointerDown={(e) => {
          down.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          paint(e);
        }}
        onPointerMove={(e) => {
          if (down.current) paint(e);
        }}
        onPointerUp={() => (down.current = false)}
      />
      <div className="pe-crop-bar" onPointerDown={(e) => e.stopPropagation()}>
        <input
          type="range"
          min={0.015}
          max={0.12}
          step={0.005}
          value={brush}
          aria-label="Brush size"
          onChange={(e) => setBrush(Number(e.target.value))}
        />
        <button
          type="button"
          className="btn btn-sm btn-primary"
          disabled={strokes.length === 0}
          onClick={() => onDone(strokes)}
        >
          Remove
        </button>
        <button type="button" className="btn btn-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export function StickerPanel({
  sticker,
  onChange,
  onRemove,
}: {
  sticker: Sticker;
  onChange: (patch: Partial<Sticker>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="pe-panel">
      <h4>Sticker</h4>
      <label className="edit-field">
        <span>Size</span>
        <input
          type="range"
          min={0.06}
          max={0.8}
          step={0.01}
          defaultValue={sticker.size}
          key={`${sticker.id}-s-${sticker.size}`}
          onPointerUp={(e) => onChange({ size: Number(e.currentTarget.value) })}
          onKeyUp={(e) => onChange({ size: Number(e.currentTarget.value) })}
        />
      </label>
      <label className="edit-field">
        <span>Tilt</span>
        <input
          type="range"
          min={-40}
          max={40}
          step={1}
          defaultValue={sticker.rotate ?? 0}
          key={`${sticker.id}-r-${sticker.rotate ?? 0}`}
          onPointerUp={(e) => onChange({ rotate: Number(e.currentTarget.value) })}
          onKeyUp={(e) => onChange({ rotate: Number(e.currentTarget.value) })}
        />
      </label>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onRemove}>
        Remove sticker
      </button>
    </div>
  );
}
