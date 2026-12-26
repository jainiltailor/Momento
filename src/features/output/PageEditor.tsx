import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { StoreApi, UseBoundStore } from 'zustand';
import { layoutPage } from '../../lib/render/compose.ts';
import { cropToCellCrop, faceAwareCrop, manualCrop, rectCutsFaces } from '../../lib/render/crop.ts';
import { FONT_LABEL } from '../../lib/render/fonts.ts';
import type {
  CellCrop,
  FontId,
  Frame,
  Page,
  PhotoShape,
  TextBox,
} from '../../lib/render/recipe.ts';
import { useAnalysis } from '../analysis/store.ts';
import { useMedia } from '../media/store.ts';
import type { OutputState, Variant } from './outputStore.ts';
import { CellTools, EraseBox, StickerPanel } from './CellTools.tsx';
import { StickerPicker } from '../stickers/StickerPicker.tsx';
import {
  addBox,
  addSticker,
  removeSticker,
  updateSticker,
  changeLayout,
  movePage,
  placeItem,
  removeBox,
  removePage,
  setCrop,
  setText,
  swapCells,
  updateBox,
  updateCell,
  type CellRef,
} from './pageOps.ts';
import './page-editor.css';

type Selection =
  | { kind: 'cell'; cell: number }
  | { kind: 'text' }
  | { kind: 'box'; id: string }
  | { kind: 'sticker'; id: string }
  | null;

const LAYOUT_W = 1000;
const FONTS: FontId[] = ['bold', 'sans', 'serif', 'script'];
const COLOURS = ['#ffffff', '#1f1b2e', '#ff6b8b', '#ffb36b', '#ffe36b', '#6bd3ff', '#8be38b'];
const SHAPES: Array<[PhotoShape, string]> = [
  ['rect', 'Rectangle'],
  ['rounded', 'Rounded'],
  ['arch', 'Arch'],
  ['circle', 'Circle'],
  ['oval', 'Oval'],
];
const FRAMES: Array<[Frame, string]> = [
  ['none', 'None'],
  ['border', 'White border'],
  ['polaroid', 'Polaroid'],
  ['shadow', 'Shadow'],
];
const DRAG_CELL = 'text/x-cell';
const DRAG_PAGE = 'text/x-page';
const DRAG_ITEM = 'text/x-item';

const pct = (v: number, of: number) => `${(v / of) * 100}%`;

function isTyping(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable
  );
}

interface PageEditorProps {
  store: UseBoundStore<StoreApi<OutputState>>;
  variant: Variant;
  urls: string[];
  /** Width / height of one page. */
  aspect: number;
  unit: 'slide' | 'page';
}

/**
 * Edit by hand: drag photos between places and pages, crop them, move and
 * edit the text, add text boxes, change a page's layout, and reorder or
 * remove pages. Every change is one step for Undo.
 */
export function PageEditor({ store, variant, urls, aspect, unit }: PageEditorProps) {
  const { history, future, rendering } = store();
  const items = useMedia((s) => s.items);
  const results = useAnalysis((s) => s.results);
  const [current, setCurrent] = useState(0);
  const [sel, setSel] = useState<Selection>(null);
  const [swapFrom, setSwapFrom] = useState<{ page: number; cell: number } | null>(null);
  const [cropping, setCropping] = useState(false);
  const [erasing, setErasing] = useState(false);
  const [picking, setPicking] = useState(false);
  const [drop, setDrop] = useState<string | null>(null);
  const id = variant.id;
  const pages = variant.pages;
  const pi = Math.min(current, pages.length - 1);
  const page = pages[pi];
  const H = LAYOUT_W / aspect;
  const layout = useMemo(() => (page ? layoutPage(page, LAYOUT_W, H) : null), [page, H]);
  const Unit = unit === 'page' ? 'Page' : 'Slide';
  const pool = useMemo(
    () => store.getState().poolFor(id),
    // The pool changes when the photos used change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, id, pages],
  );

  const commit = (next: Page[]) => {
    if (next !== pages) void store.getState().setPages(id, next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e.target) || !(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k === 'z' && !e.shiftKey) {
        e.preventDefault();
        void store.getState().undo(id);
      } else if ((k === 'z' && e.shiftKey) || k === 'y') {
        e.preventDefault();
        void store.getState().redo(id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [store, id]);

  if (!page || !layout) return null;

  const cellSel = sel?.kind === 'cell' && sel.cell < page.cells.length ? sel.cell : null;
  const box = sel?.kind === 'box' ? page.boxes?.find((b) => b.id === sel.id) : undefined;
  const sticker = sel?.kind === 'sticker' ? page.stickers?.find((b) => b.id === sel.id) : undefined;
  const busy = !!rendering[id];

  const onCellDrop = (e: DragEvent, target: CellRef) => {
    e.preventDefault();
    setDrop(null);
    const cell = e.dataTransfer.getData(DRAG_CELL);
    const item = e.dataTransfer.getData(DRAG_ITEM);
    if (cell) {
      const [p, c] = cell.split(':').map(Number);
      commit(swapCells(pages, { page: p!, cell: c! }, target));
    } else if (item) {
      commit(placeItem(pages, target, item));
    }
    if (target.page === pi) setSel({ kind: 'cell', cell: target.cell });
  };

  const pickPage = (i: number) => {
    setCurrent(i);
    setSel(null);
    setCropping(false);
    setErasing(false);
  };

  return (
    <section className="page-editor card" aria-label="Edit by hand">
      <div className="pe-head">
        <h3>Edit by hand</h3>
        <div className="pe-head-actions">
          {busy && <span className="muted pe-busy">Updating…</span>}
          <button
            type="button"
            className="btn btn-sm"
            disabled={!(history[id]?.length ?? 0)}
            onClick={() => void store.getState().undo(id)}
            title="Ctrl+Z"
          >
            Undo
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={!(future[id]?.length ?? 0)}
            onClick={() => void store.getState().redo(id)}
            title="Ctrl+Shift+Z"
          >
            Redo
          </button>
        </div>
      </div>
      <p className="muted pe-hint">
        Drag a photo onto another to swap them, even onto another {unit} below. Drag a {unit} to
        reorder. Click a photo or text to change it; drag text to move it.
      </p>

      {pages.length > 1 && (
        <ol className="pe-pages" aria-label={`${Unit}s`}>
          {pages.map((p, i) => (
            <li
              key={i}
              className={`pe-thumb${i === pi ? ' is-current' : ''}${drop === `p${i}` ? ' is-drop' : ''}`}
              style={{ aspectRatio: aspect }}
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(DRAG_PAGE, String(i));
                e.dataTransfer.effectAllowed = 'move';
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDrop(`p${i}`);
              }}
              onDragLeave={() => setDrop((d) => (d === `p${i}` ? null : d))}
              onDrop={(e) => {
                e.preventDefault();
                setDrop(null);
                const from = e.dataTransfer.getData(DRAG_PAGE);
                if (from !== '') {
                  const f = Number(from);
                  commit(movePage(pages, f, i));
                  if (f === pi) setCurrent(i);
                  return;
                }
                // A photo dropped on another page swaps with that page's first photo.
                if (p.cells.length) onCellDrop(e, { page: i, cell: 0 });
              }}
            >
              <button type="button" onClick={() => pickPage(i)} aria-pressed={i === pi}>
                {urls[i] ? <img src={urls[i]} alt="" /> : <span className="media-placeholder" />}
                <span className="pe-num">{i + 1}</span>
              </button>
            </li>
          ))}
        </ol>
      )}

      <div className="pe-body">
        <div className="pe-stage-wrap">
          <div className="pe-stage" style={{ aspectRatio: aspect }}>
            {urls[pi] ? (
              <img src={urls[pi]} alt={`${Unit} ${pi + 1}`} draggable={false} />
            ) : (
              <div className="media-placeholder" />
            )}
            <div className="pe-overlay">
              {page.cells.map((c, ci) => {
                const r = layout.cells[ci]!;
                const picked = cellSel === ci;
                const key = `${pi}:${ci}`;
                if (picked && erasing) {
                  return (
                    <EraseBox
                      key={key}
                      rect={layout.photos[ci]!}
                      layoutW={LAYOUT_W}
                      layoutH={H}
                      cell={c}
                      onDone={(strokes) => {
                        commit(updateCell(pages, { page: pi, cell: ci }, { erase: strokes }));
                        setErasing(false);
                      }}
                      onCancel={() => setErasing(false)}
                    />
                  );
                }
                if (picked && cropping) {
                  return (
                    <CropBox
                      key={key}
                      rect={layout.photos[ci]!}
                      H={H}
                      itemId={c.itemId}
                      crop={c.crop}
                      onDone={(crop) => {
                        commit(setCrop(pages, { page: pi, cell: ci }, crop));
                        setCropping(false);
                      }}
                      onCancel={() => setCropping(false)}
                    />
                  );
                }
                return (
                  <button
                    key={key}
                    type="button"
                    className={`pe-cell${picked ? ' is-picked' : ''}${drop === key ? ' is-drop' : ''}${swapFrom && !picked ? ' is-swap-target' : ''}`}
                    style={{
                      left: pct(r.x, LAYOUT_W),
                      top: pct(r.y, H),
                      width: pct(r.w, LAYOUT_W),
                      height: pct(r.h, H),
                    }}
                    draggable
                    aria-label={`Photo ${ci + 1}`}
                    aria-pressed={picked}
                    onClick={() => {
                      // Touch screens can't drag photos onto each other: tap "Swap", then the other photo.
                      if (swapFrom && !(swapFrom.page === pi && swapFrom.cell === ci)) {
                        commit(swapCells(pages, swapFrom, { page: pi, cell: ci }));
                        setSwapFrom(null);
                      }
                      setSel({ kind: 'cell', cell: ci });
                    }}
                    onDragStart={(e) => {
                      e.dataTransfer.setData(DRAG_CELL, key);
                      e.dataTransfer.effectAllowed = 'move';
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDrop(key);
                    }}
                    onDragLeave={() => setDrop((d) => (d === key ? null : d))}
                    onDrop={(e) => onCellDrop(e, { page: pi, cell: ci })}
                  />
                );
              })}
              {layout.text && page.text && (
                <Movable
                  className={`pe-text${sel?.kind === 'text' ? ' is-picked' : ''}`}
                  rect={layout.text}
                  H={H}
                  label="Title"
                  onPick={() => setSel({ kind: 'text' })}
                  onMove={(cx, cy) => commit(setText(pages, pi, { x: cx, y: cy }))}
                  onEdit={(value) => commit(setText(pages, pi, { title: value }))}
                  value={page.text.title}
                />
              )}
              {(page.boxes ?? []).map((b, k) => (
                <Movable
                  key={b.id}
                  className={`pe-box${sel?.kind === 'box' && sel.id === b.id ? ' is-picked' : ''}`}
                  rect={layout.boxes[k]!}
                  H={H}
                  label={`Text box: ${b.text}`}
                  onPick={() => setSel({ kind: 'box', id: b.id })}
                  onMove={(cx, cy) => commit(updateBox(pages, pi, b.id, { x: cx, y: cy }))}
                  onEdit={(value) => commit(updateBox(pages, pi, b.id, { text: value }))}
                  onGesture={(scale, rotate) =>
                    commit(
                      updateBox(pages, pi, b.id, {
                        size: Math.min(0.5, Math.max(0.02, b.size * scale)),
                        rotate: Math.round((b.rotate ?? 0) + rotate),
                      }),
                    )
                  }
                  onLongPress={() => setSel({ kind: 'box', id: b.id })}
                  value={b.text}
                />
              ))}
              {(page.stickers ?? []).map((st, k) => (
                <Movable
                  key={st.id}
                  className={`pe-box pe-sticker${sel?.kind === 'sticker' && sel.id === st.id ? ' is-picked' : ''}`}
                  rect={layout.stickers[k]!}
                  H={H}
                  label="Sticker"
                  onPick={() => setSel({ kind: 'sticker', id: st.id })}
                  onMove={(cx, cy) => commit(updateSticker(pages, pi, st.id, { x: cx, y: cy }))}
                  onGesture={(scale, rotate) =>
                    commit(
                      updateSticker(pages, pi, st.id, {
                        size: Math.min(0.9, Math.max(0.04, st.size * scale)),
                        rotate: Math.round((st.rotate ?? 0) + rotate),
                      }),
                    )
                  }
                  onLongPress={() => setSel({ kind: 'sticker', id: st.id })}
                  onEdit={() => undefined}
                  value=""
                  noEdit
                />
              ))}
            </div>
          </div>
          <div className="pe-page-actions">
            <button
              type="button"
              className="btn btn-sm"
              disabled={page.cells.length === 0}
              onClick={() => commit(changeLayout(pages, pi))}
            >
              Change layout
            </button>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => {
                const r = addBox(pages, pi);
                commit(r.pages);
                setSel({ kind: 'box', id: r.id });
              }}
            >
              Add text
            </button>
            <button
              type="button"
              className="btn btn-sm"
              aria-pressed={picking}
              onClick={() => setPicking((v) => !v)}
            >
              Add sticker
            </button>
            {!page.text && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  commit(setText(pages, pi, { title: 'Title', position: 'bottom' }));
                  setSel({ kind: 'text' });
                }}
              >
                Add title
              </button>
            )}
            {/* A single story or post has no pages to move or remove. */}
            {pages.length > 1 && (
              <>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={pi === 0}
                  onClick={() => {
                    commit(movePage(pages, pi, pi - 1));
                    setCurrent(pi - 1);
                  }}
                >
                  ← Move {unit}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  disabled={pi >= pages.length - 1}
                  onClick={() => {
                    commit(movePage(pages, pi, pi + 1));
                    setCurrent(pi + 1);
                  }}
                >
                  Move {unit} →
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  disabled={pages.length <= 1}
                  onClick={() => {
                    commit(removePage(pages, pi));
                    setSel(null);
                  }}
                >
                  Remove {unit}
                </button>
              </>
            )}
          </div>
        </div>

        <div className="pe-side">
          {cellSel !== null && page.cells[cellSel] && (
            <CellPanel
              page={page}
              index={cellSel}
              cropping={cropping}
              onCrop={() => setCropping(true)}
              onResetCrop={() => commit(setCrop(pages, { page: pi, cell: cellSel }, null))}
              onChange={(patch) => commit(updateCell(pages, { page: pi, cell: cellSel }, patch))}
              faceWarning={cutsFace(page, cellSel, layout.photos[cellSel]!, items, results)}
              swapping={!!swapFrom}
              onSwap={() => setSwapFrom(swapFrom ? null : { page: pi, cell: cellSel })}
            />
          )}
          {cellSel !== null && page.cells[cellSel] && (
            <CellTools
              cell={page.cells[cellSel]}
              isVideo={items.find((i) => i.id === page.cells[cellSel]!.itemId)?.kind === 'video'}
              onChange={(patch) => commit(updateCell(pages, { page: pi, cell: cellSel }, patch))}
              onSticker={() => {
                const r = addSticker(pages, pi, {
                  kind: 'cutout',
                  itemId: page.cells[cellSel]!.itemId,
                  size: 0.32,
                  rotate: -6,
                });
                commit(r.pages);
                setSel({ kind: 'sticker', id: r.id });
              }}
              onErase={() => {
                setCropping(false);
                setErasing(true);
              }}
            />
          )}
          {sticker && (
            <StickerPanel
              sticker={sticker}
              onChange={(patch) => commit(updateSticker(pages, pi, sticker.id, patch))}
              onRemove={() => {
                commit(removeSticker(pages, pi, sticker.id));
                setSel(null);
              }}
            />
          )}
          {sel?.kind === 'text' && page.text && (
            <div className="pe-panel">
              <h4>Title</h4>
              <label className="edit-field">
                <span>Title</span>
                <input
                  type="text"
                  defaultValue={page.text.title}
                  key={`t-${pi}-${page.text.title}`}
                  onBlur={(e) => commit(setText(pages, pi, { title: e.target.value }))}
                />
              </label>
              <label className="edit-field">
                <span>Subtitle</span>
                <input
                  type="text"
                  defaultValue={page.text.subtitle}
                  key={`s-${pi}-${page.text.subtitle}`}
                  onBlur={(e) => commit(setText(pages, pi, { subtitle: e.target.value }))}
                />
              </label>
              <label className="edit-field">
                <span>Size</span>
                <input
                  type="range"
                  min={0.5}
                  max={2.2}
                  step={0.05}
                  defaultValue={page.text.size}
                  key={`z-${pi}-${page.text.size}`}
                  onPointerUp={(e) =>
                    commit(setText(pages, pi, { size: Number(e.currentTarget.value) }))
                  }
                  onKeyUp={(e) =>
                    commit(setText(pages, pi, { size: Number(e.currentTarget.value) }))
                  }
                />
              </label>
              <div className="pe-row">
                {page.text.x !== undefined && (
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => {
                      const next = setText(pages, pi, {});
                      delete next[pi]!.text?.x;
                      delete next[pi]!.text?.y;
                      commit(next);
                    }}
                  >
                    Put back
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    commit(setText(pages, pi, { title: '', subtitle: '' }));
                    setSel(null);
                  }}
                >
                  Remove title
                </button>
              </div>
            </div>
          )}
          {box && (
            <BoxPanel
              box={box}
              onChange={(patch) => commit(updateBox(pages, pi, box.id, patch))}
              onRemove={() => {
                commit(removeBox(pages, pi, box.id));
                setSel(null);
              }}
            />
          )}
          {picking && (
            <StickerPicker
              takenAt={items.find((i) => i.id === page.cells[0]?.itemId)?.takenAt}
              onPick={(item) => {
                const r = addSticker(pages, pi, item.sticker);
                commit(r.pages);
                setSel({ kind: 'sticker', id: r.id });
              }}
            />
          )}
          {!sel && !picking && (
            <p className="muted pe-empty">
              Pick a photo, the title or a text box on the {unit} to change it.
            </p>
          )}

          {pool.length > 0 && (
            <div className="pe-tray">
              <h4>Other photos</h4>
              <p className="muted">
                Drag one onto a photo to use it there
                {cellSel !== null ? ', or click to replace the selected photo' : ''}.
              </p>
              <ul>
                {pool.slice(0, 40).map((itemId) => {
                  const it = items.find((x) => x.id === itemId);
                  if (!it?.thumbUrl) return null;
                  return (
                    <li key={itemId}>
                      <button
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(DRAG_ITEM, itemId);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => {
                          if (cellSel !== null)
                            commit(placeItem(pages, { page: pi, cell: cellSel }, itemId));
                        }}
                        aria-label={`Use ${it.name}`}
                      >
                        <img src={it.thumbUrl} alt="" draggable={false} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

type Items = ReturnType<typeof useMedia.getState>['items'];
type Results = ReturnType<typeof useAnalysis.getState>['results'];

/** Whether the photo's current hand crop cuts through someone's face. */
function cutsFace(
  page: Page,
  index: number,
  rect: { w: number; h: number },
  items: Items,
  results: Results,
): boolean {
  const c = page.cells[index]!;
  if (!c.crop) return false;
  const it = items.find((x) => x.id === c.itemId);
  const r = results[c.itemId];
  if (!it?.width || r?.kind !== 'image') return false;
  const crop = manualCrop(it.width, it.height, rect.w / rect.h, c.crop);
  return rectCutsFaces(it.width, it.height, crop, r.faces);
}

/** Text or a text box on the page: drag to move, double-click to type. */
function Movable({
  onGesture,
  onLongPress,
  className,
  rect,
  H,
  label,
  value,
  onPick,
  onMove,
  onEdit,
  noEdit = false,
}: {
  noEdit?: boolean;
  className: string;
  rect: { x: number; y: number; w: number; h: number };
  H: number;
  label: string;
  value: string;
  onPick: () => void;
  onMove: (cx: number, cy: number) => void;
  onEdit: (value: string) => void;
  /** Two fingers: pinch to resize (factor) and twist to rotate (degrees). */
  onGesture?: (scale: number, rotate: number) => void;
  /** A long press on a touch screen. */
  onLongPress?: () => void;
}) {
  const [delta, setDelta] = useState<{ dx: number; dy: number } | null>(null);
  const [pinch, setPinch] = useState<{ scale: number; rotate: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; angle: number } | null>(null);
  const press = useRef<ReturnType<typeof setTimeout> | null>(null);
  const twoFinger = () => {
    const [a, b] = [...pointers.current.values()];
    return {
      dist: Math.hypot(b!.x - a!.x, b!.y - a!.y),
      angle: (Math.atan2(b!.y - a!.y, b!.x - a!.x) * 180) / Math.PI,
    };
  };
  const [editing, setEditing] = useState(false);
  const start = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const moved = useRef(false);

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (editing) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 2 && onGesture) {
      // Second finger: stop moving, start pinching.
      start.current = null;
      setDelta(null);
      gesture.current = twoFinger();
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (e.pointerType === 'touch' && onLongPress) {
      press.current = setTimeout(() => {
        press.current = null;
        if (!moved.current) onLongPress();
      }, 650);
    }
    const parent = e.currentTarget.parentElement!.getBoundingClientRect();
    start.current = { x: e.clientX, y: e.clientY, w: parent.width, h: parent.height };
    moved.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    onPick();
  };
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (pointers.current.has(e.pointerId))
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (gesture.current && pointers.current.size === 2) {
      const now = twoFinger();
      setPinch({
        scale: Math.min(4, Math.max(0.25, now.dist / Math.max(1, gesture.current.dist))),
        rotate: now.angle - gesture.current.angle,
      });
      return;
    }
    const s = start.current;
    if (!s) return;
    const dx = (e.clientX - s.x) / s.w;
    const dy = (e.clientY - s.y) / s.h;
    if (Math.abs(dx) + Math.abs(dy) > 0.004) moved.current = true;
    setDelta({ dx, dy });
  };
  const up = (e?: ReactPointerEvent<HTMLDivElement>) => {
    if (press.current) clearTimeout(press.current);
    press.current = null;
    if (e) pointers.current.delete(e.pointerId);
    if (gesture.current) {
      if (pointers.current.size < 2) {
        if (pinch && onGesture) onGesture(pinch.scale, pinch.rotate);
        gesture.current = null;
        setPinch(null);
      }
      start.current = null;
      return;
    }
    const s = start.current;
    start.current = null;
    if (s && moved.current && delta) {
      const cx = (rect.x + rect.w / 2) / LAYOUT_W + delta.dx;
      const cy = (rect.y + rect.h / 2) / H + delta.dy;
      onMove(cx, cy);
    }
    setDelta(null);
  };

  return (
    <div
      className={className}
      style={{
        left: pct(rect.x, LAYOUT_W),
        top: pct(rect.y, H),
        width: pct(rect.w, LAYOUT_W),
        height: pct(Math.max(rect.h, 20), H),
        transform: pinch
          ? `scale(${pinch.scale}) rotate(${pinch.rotate}deg)`
          : delta
            ? `translate(${delta.dx * 100}cqw, ${delta.dy * 100}cqh)`
            : undefined,
      }}
      role="button"
      tabIndex={0}
      aria-label={
        noEdit ? `${label}. Drag to move.` : `${label}. Drag to move, double-click to type.`
      }
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        gesture.current = null;
        setPinch(null);
        start.current = null;
        setDelta(null);
      }}
      onDoubleClick={() => !noEdit && setEditing(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !noEdit) setEditing(true);
      }}
    >
      {editing && (
        <input
          className="pe-inline"
          autoFocus
          defaultValue={value}
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={(e) => {
            setEditing(false);
            if (e.target.value !== value) onEdit(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              e.currentTarget.value = value;
              e.currentTarget.blur();
            }
          }}
        />
      )}
    </div>
  );
}

function CellPanel({
  page,
  index,
  cropping,
  onCrop,
  onResetCrop,
  onChange,
  faceWarning,
  swapping = false,
  onSwap,
}: {
  page: Page;
  index: number;
  cropping: boolean;
  onCrop: () => void;
  onResetCrop: () => void;
  onChange: (patch: { shape?: PhotoShape; frame?: Frame }) => void;
  faceWarning: boolean;
  swapping?: boolean;
  onSwap?: () => void;
}) {
  const c = page.cells[index]!;
  const item = useMedia((s) => s.items.find((i) => i.id === c.itemId));
  const isVideo = item?.kind === 'video';
  return (
    <div className="pe-panel">
      <h4>Photo {index + 1}</h4>
      {faceWarning && (
        <p className="notice is-warn" role="status">
          This crop cuts through someone's face.
        </p>
      )}
      <div className="pe-row">
        <button
          type="button"
          className="btn btn-sm"
          onClick={onCrop}
          disabled={cropping || isVideo}
        >
          {c.crop ? 'Crop again' : 'Crop'}
        </button>
        {onSwap && page.cells.length > 1 && (
          <button type="button" className="btn btn-sm" aria-pressed={swapping} onClick={onSwap}>
            {swapping ? 'Now tap the other photo' : 'Swap with…'}
          </button>
        )}
        {c.crop && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={onResetCrop}>
            Automatic crop
          </button>
        )}
      </div>
      {isVideo && <p className="muted">Videos keep their automatic crop.</p>}
      <label className="edit-field">
        <span>Shape</span>
        <select
          value={c.shape ?? 'rect'}
          onChange={(e) => onChange({ shape: e.target.value as PhotoShape })}
        >
          {SHAPES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
      <label className="edit-field">
        <span>Frame</span>
        <select value={c.frame} onChange={(e) => onChange({ frame: e.target.value as Frame })}>
          {FRAMES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function BoxPanel({
  box,
  onChange,
  onRemove,
}: {
  box: TextBox;
  onChange: (patch: Partial<TextBox>) => void;
  onRemove: () => void;
}) {
  return (
    <div className="pe-panel">
      <h4>Text box</h4>
      <label className="edit-field">
        <span>Text (Enter for a new line)</span>
        <textarea
          rows={2}
          defaultValue={box.text}
          key={`${box.id}-${box.text}`}
          onBlur={(e) => {
            if (e.target.value !== box.text) onChange({ text: e.target.value });
          }}
        />
      </label>
      <label className="edit-field">
        <span>Font</span>
        <select value={box.font} onChange={(e) => onChange({ font: e.target.value as FontId })}>
          {FONTS.map((f) => (
            <option key={f} value={f}>
              {FONT_LABEL[f]}
            </option>
          ))}
        </select>
      </label>
      <div className="edit-field">
        <span>Colour</span>
        <div className="pe-swatches">
          {COLOURS.map((c) => (
            <button
              key={c}
              type="button"
              className={`pe-swatch${box.color === c ? ' is-on' : ''}`}
              style={{ background: c }}
              aria-label={c}
              aria-pressed={box.color === c}
              onClick={() => onChange({ color: c })}
            />
          ))}
        </div>
      </div>
      <label className="edit-field">
        <span>Size</span>
        <input
          type="range"
          min={0.02}
          max={0.2}
          step={0.005}
          defaultValue={box.size}
          key={`${box.id}-size-${box.size}`}
          onPointerUp={(e) => onChange({ size: Number(e.currentTarget.value) })}
          onKeyUp={(e) => onChange({ size: Number(e.currentTarget.value) })}
        />
      </label>
      <label className="edit-field">
        <span>Tilt</span>
        <input
          type="range"
          min={-30}
          max={30}
          step={1}
          defaultValue={box.rotate ?? 0}
          key={`${box.id}-rot-${box.rotate ?? 0}`}
          onPointerUp={(e) => onChange({ rotate: Number(e.currentTarget.value) })}
          onKeyUp={(e) => onChange({ rotate: Number(e.currentTarget.value) })}
        />
      </label>
      <label className="pe-check">
        <input
          type="checkbox"
          checked={!!box.pill}
          onChange={(e) => onChange({ pill: e.target.checked })}
        />
        Background behind the text
      </label>
      <button type="button" className="btn btn-sm btn-ghost" onClick={onRemove}>
        Remove text box
      </button>
    </div>
  );
}

/**
 * Crop by hand: drag the photo to move it, use the slider (or the mouse
 * wheel) to zoom. Shows the photo's small preview while dragging.
 */
function CropBox({
  rect,
  H,
  itemId,
  crop,
  onDone,
  onCancel,
}: {
  rect: { x: number; y: number; w: number; h: number };
  H: number;
  itemId: string;
  crop?: CellCrop;
  onDone: (crop: CellCrop) => void;
  onCancel: () => void;
}) {
  const item = useMedia((s) => s.items.find((i) => i.id === itemId));
  const faces = useAnalysis((s) => {
    const r = s.results[itemId];
    return r?.kind === 'image' ? r.faces : null;
  });
  const srcW = item?.width || 1;
  const srcH = item?.height || 1;
  const aspect = rect.w / rect.h;
  const [draft, setDraft] = useState<CellCrop>(
    () => crop ?? cropToCellCrop(srcW, srcH, faceAwareCrop(srcW, srcH, aspect, faces)),
  );
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const drag = useRef<{ x: number; y: number; start: CellCrop; w: number; h: number } | null>(null);
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const pinchStart = useRef<{ dist: number; zoom: number } | null>(null);
  const spread = () => {
    const [a, b] = [...fingers.current.values()];
    return Math.hypot(b!.x - a!.x, b!.y - a!.y);
  };

  useEffect(() => {
    if (!item?.thumbUrl) return;
    const im = new Image();
    im.onload = () => setImg(im);
    im.src = item.thumbUrl;
  }, [item?.thumbUrl]);

  const view = manualCrop(srcW, srcH, aspect, draft);
  const warn = rectCutsFaces(srcW, srcH, view, faces);

  useEffect(() => {
    const cv = canvasRef.current;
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
  }, [img, view.sx, view.sy, view.sw, view.sh, srcW]);

  return (
    <div
      className="pe-crop"
      style={{
        left: pct(rect.x, LAYOUT_W),
        top: pct(rect.y, H),
        width: pct(rect.w, LAYOUT_W),
        height: pct(rect.h, H),
      }}
    >
      <canvas
        ref={canvasRef}
        width={Math.round(Math.min(480, rect.w))}
        height={Math.round(Math.min(480, rect.w) / aspect)}
        aria-label="Drag to move the photo in its frame"
        onPointerDown={(e) => {
          fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          e.currentTarget.setPointerCapture(e.pointerId);
          if (fingers.current.size === 2) {
            // Two fingers: pinch to zoom.
            drag.current = null;
            pinchStart.current = { dist: spread(), zoom: draft.zoom };
            return;
          }
          const r = e.currentTarget.getBoundingClientRect();
          drag.current = { x: e.clientX, y: e.clientY, start: draft, w: r.width, h: r.height };
        }}
        onPointerMove={(e) => {
          if (fingers.current.has(e.pointerId))
            fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
          const p0 = pinchStart.current;
          if (p0 && fingers.current.size === 2) {
            const zoom = Math.min(5, Math.max(1, (p0.zoom * spread()) / Math.max(1, p0.dist)));
            setDraft((d) => ({ ...d, zoom }));
            return;
          }
          const d = drag.current;
          if (!d) return;
          const v = manualCrop(srcW, srcH, aspect, d.start);
          const dx = ((e.clientX - d.x) / d.w) * (v.sw / srcW);
          const dy = ((e.clientY - d.y) / d.h) * (v.sh / srcH);
          setDraft({ ...d.start, x: d.start.x - dx, y: d.start.y - dy });
        }}
        onPointerUp={(e) => {
          fingers.current.delete(e.pointerId);
          if (fingers.current.size < 2) pinchStart.current = null;
          drag.current = null;
          // Keep the centre where the crop actually is (it stops at the photo's edges).
          const v = manualCrop(srcW, srcH, aspect, draft);
          setDraft(cropToCellCrop(srcW, srcH, v, draft.zoom));
        }}
        onWheel={(e) =>
          setDraft((d) => ({
            ...d,
            zoom: Math.min(5, Math.max(1, d.zoom * (e.deltaY < 0 ? 1.08 : 0.93))),
          }))
        }
      />
      <div className="pe-crop-bar" onPointerDown={(e) => e.stopPropagation()}>
        <input
          type="range"
          min={1}
          max={5}
          step={0.05}
          value={draft.zoom}
          aria-label="Zoom"
          onChange={(e) => setDraft((d) => ({ ...d, zoom: Number(e.target.value) }))}
        />
        <button type="button" className="btn btn-sm btn-primary" onClick={() => onDone(draft)}>
          Done
        </button>
        <button type="button" className="btn btn-sm" onClick={onCancel}>
          Cancel
        </button>
      </div>
      {warn && <span className="pe-crop-warn">Cuts a face</span>}
    </div>
  );
}
