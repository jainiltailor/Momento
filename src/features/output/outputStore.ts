import { lowMemoryDevice } from '../../lib/device.ts';
import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import { forgetPhoto, renderPage } from '../../lib/render/compose.ts';
import type { Page } from '../../lib/render/recipe.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { whenChecked } from '../analysis/store.ts';
import { onPictureChanged, onPicturesSettled } from '../media/changed.ts';
import { useCutouts } from '../cutout/store.ts';
import type { OptionKind } from '../kinds/kinds.ts';
import { applyOps } from '../edit/applyEdit.ts';
import { parseEdit, type TargetedOp } from '../edit/parseEdit.ts';
import { makeLookup } from './lookup.ts';
import { useUnsaved } from './unsaved.ts';
import { onShed } from '../../lib/memory.ts';

export interface Variant {
  id: string;
  name: string;
  description: string;
  pages: Page[];
  /** Suggested (default), Trending or from the user's reference. */
  kind?: OptionKind;
}

export interface EditFeedback {
  /** What was applied, in plain words. */
  applied: number;
  unknown: string[];
  notes: string[];
}

export interface OutputState {
  variants: Variant[];
  /** Preview image URLs per variant, one per page. */
  previews: Record<string, string[]>;
  /** Earlier versions per variant, for Undo. Kept in memory only. */
  history: Record<string, Page[][]>;
  /** Undone versions per variant, for Redo. Cleared by any new change. */
  future: Record<string, Page[][]>;
  /** The original version per variant, for Reset. */
  originals: Record<string, Page[]>;
  selected: string | null;
  rendering: Record<string, boolean>;
  feedback: EditFeedback | null;
  setVariants: (variants: Variant[]) => Promise<void>;
  select: (id: string | null) => void;
  applyOps: (id: string, ops: TargetedOp[]) => Promise<EditFeedback>;
  describeChange: (id: string, text: string) => Promise<EditFeedback>;
  undo: (id: string) => Promise<void>;
  redo: (id: string) => Promise<void>;
  /** Replace a variant's pages after a hand edit, with undo. */
  setPages: (id: string, pages: Page[]) => Promise<void>;
  /** Photos not used by a variant, best first. */
  poolFor: (id: string) => string[];
  resetVariant: (id: string) => Promise<void>;
  markSaved: () => void;
  /** A larger image of one page, for a close-up view. The caller revokes the URL. */
  renderLarge: (id: string, pageIndex: number, width: number) => Promise<string | null>;
  reset: () => void;
}

interface OutputConfig {
  module: string;
  /** Preview size of one page (a function when it depends on answers, e.g. page size). */
  previewSize: { width: number; height: number } | (() => { width: number; height: number });
  /** Photo ids not used by a variant, best first, for "replace photo". */
  pool: (variant: Variant) => string[];
}

/**
 * State for one output module (post, album): its variants as recipes, their
 * previews, and edits with undo. Everything is in memory and released on
 * Start over or when the module resets.
 */
export function createOutputStore(config: OutputConfig): UseBoundStore<StoreApi<OutputState>> {
  // Fewer decoded photos kept on phones, where memory is tight.
  const cache = new SourceCache(lowMemoryDevice() ? 14 : 40);
  const lookup = makeLookup(cache);
  /** Draw again every option that shows one of these photos. */
  let redraw: (ids: readonly string[]) => Promise<void> = () => Promise.resolve();
  let generation = 0;
  const tokens: Record<string, number> = {};
  let rendering = (): boolean => false;
  // In the background, when nothing is being drawn: free the decoded photos.
  onShed(() => {
    if (!rendering()) cache.release();
  });

  const store = create<OutputState>((set, get) => {
    rendering = () => Object.values(get().rendering).some(Boolean);
    const revoke = (urls: string[] | undefined) => urls?.forEach((u) => URL.revokeObjectURL(u));
    const releaseDrawn = () => {
      for (const id of Object.keys(drawn)) {
        revoke([...drawn[id]!.values()]);
        delete drawn[id];
      }
      Object.values(get().previews).forEach(revoke);
    };

    /** Rendered previews by page recipe, so unchanged pages aren't drawn again. */
    const drawn: Record<string, Map<string, string>> = {};

    async function renderPreviews(variant: Variant) {
      const gen = generation;
      const token = (tokens[variant.id] = (tokens[variant.id] ?? 0) + 1);
      set((s) => ({ rendering: { ...s.rendering, [variant.id]: true } }));
      const urls: string[] = [];
      const old = drawn[variant.id] ?? new Map<string, string>();
      const fresh = new Map<string, string>();
      const made: string[] = [];
      try {
        const size =
          typeof config.previewSize === 'function' ? config.previewSize() : config.previewSize;
        for (const page of variant.pages) {
          const key = `${size.width}x${size.height}|${JSON.stringify(page)}`;
          let url = old.get(key) ?? fresh.get(key);
          if (!url) {
            const canvas = await renderPage(page, size.width, size.height, lookup);
            const blob = await canvasToBlob(canvas, 'image/jpeg', 0.85);
            releaseCanvas(canvas);
            url = URL.createObjectURL(blob);
            made.push(url);
          }
          fresh.set(key, url);
          urls.push(url);
        }
      } catch (err) {
        console.error('Preview failed', err);
      }
      if (gen !== generation || token !== tokens[variant.id]) {
        revoke(made);
        return;
      }
      const keep = new Set(urls);
      revoke([...old.values()].filter((u) => !keep.has(u)));
      drawn[variant.id] = fresh;
      set((s) => {
        return {
          previews: { ...s.previews, [variant.id]: urls },
          rendering: { ...s.rendering, [variant.id]: false },
        };
      });
    }

    redraw = async (ids) => {
      const uses = (text: string) => ids.some((id) => text.includes(`"${id}"`));
      const hit = get().variants.filter((v) => uses(JSON.stringify(v.pages)));
      if (!hit.length) return;
      const gen = generation;
      for (const v of hit) {
        // Old pictures stay up until the new ones are drawn, but are never reused.
        const kept = [...(drawn[v.id] ?? [])];
        drawn[v.id] = new Map(kept.map(([k, url]) => [uses(k) ? `old|${url}` : k, url]));
      }
      set((s) => ({
        rendering: { ...s.rendering, ...Object.fromEntries(hit.map((v) => [v.id, true])) },
      }));
      useUnsaved.getState().mark(config.module, true);
      // Faces first, so no crop cuts one.
      await whenChecked(ids);
      for (const { id } of hit) {
        const now = get().variants.find((v) => v.id === id);
        if (gen !== generation) return;
        if (now) await renderPreviews(now);
      }
    };

    const update = async (id: string, pages: Page[], pushHistory: boolean) => {
      const current = get().variants.find((v) => v.id === id);
      if (!current) return;
      const next = { ...current, pages };
      set((s) => ({
        variants: s.variants.map((v) => (v.id === id ? next : v)),
        history: pushHistory
          ? { ...s.history, [id]: [...(s.history[id] ?? []), current.pages] }
          : s.history,
        future: pushHistory ? { ...s.future, [id]: [] } : s.future,
      }));
      useUnsaved.getState().mark(config.module, true);
      await renderPreviews(next);
    };

    return {
      variants: [],
      previews: {},
      history: {},
      future: {},
      originals: {},
      selected: null,
      rendering: {},
      feedback: null,

      async setVariants(variants) {
        generation += 1;
        releaseDrawn();
        set({
          variants,
          previews: {},
          history: {},
          future: {},
          originals: Object.fromEntries(variants.map((v) => [v.id, structuredClone(v.pages)])),
          selected: null,
          feedback: null,
          rendering: Object.fromEntries(variants.map((v) => [v.id, true])),
        });
        useUnsaved.getState().mark(config.module, variants.length > 0);
        for (const v of variants) await renderPreviews(v);
      },

      select: (id) => set({ selected: id, feedback: null }),

      async applyOps(id, ops) {
        const variant = get().variants.find((v) => v.id === id);
        if (!variant || ops.length === 0) {
          const fb = { applied: 0, unknown: [], notes: [] };
          set({ feedback: fb });
          return fb;
        }
        const result = applyOps(variant.pages, ops, config.pool(variant));
        // Cut-out edits need the subject masks of those photos.
        const cut = result.pages.flatMap((p) =>
          p.cells.filter((c) => c.subject || c.front || c.breakout).map((c) => c.itemId),
        );
        if (cut.length) useCutouts.getState().want([...new Set(cut)]);
        const fb = { applied: ops.length, unknown: [], notes: result.notes };
        set({ feedback: fb });
        await update(id, result.pages, true);
        return fb;
      },

      async describeChange(id, text) {
        // Spoken commands the panel's buttons also do.
        const command = text
          .trim()
          .toLowerCase()
          .replace(/[.!]+$/, '');
        if (/^(undo|undo that|go back|take that back)$/.test(command)) {
          await get().undo(id);
          const fb = { applied: 1, unknown: [], notes: ['Undone.'] };
          set({ feedback: fb });
          return fb;
        }
        if (/^(redo|redo that)$/.test(command)) {
          await get().redo(id);
          const fb = { applied: 1, unknown: [], notes: ['Redone.'] };
          set({ feedback: fb });
          return fb;
        }
        if (/^(shuffle|shuffle it|another layout|mix it up)$/.test(command)) {
          const fb = {
            applied: 0,
            unknown: [],
            notes: ['Press Shuffle under the option to remake it with the photos moved round.'],
          };
          set({ feedback: fb });
          return fb;
        }
        const parsed = parseEdit(text);
        const fb = parsed.ops.length
          ? await get().applyOps(id, parsed.ops)
          : { applied: 0, unknown: [], notes: [] };
        const merged = { ...fb, unknown: parsed.unknown };
        set({ feedback: merged });
        return merged;
      },

      async undo(id) {
        const stack = get().history[id] ?? [];
        const prev = stack.at(-1);
        const current = get().variants.find((v) => v.id === id);
        if (!prev || !current) return;
        set((s) => ({
          history: { ...s.history, [id]: stack.slice(0, -1) },
          future: { ...s.future, [id]: [current.pages, ...(s.future[id] ?? [])] },
          feedback: null,
        }));
        await update(id, prev, false);
      },

      async redo(id) {
        const stack = get().future[id] ?? [];
        const next = stack[0];
        const current = get().variants.find((v) => v.id === id);
        if (!next || !current) return;
        set((s) => ({
          future: { ...s.future, [id]: stack.slice(1) },
          history: { ...s.history, [id]: [...(s.history[id] ?? []), current.pages] },
          feedback: null,
        }));
        await update(id, next, false);
      },

      async setPages(id, pages) {
        set({ feedback: null });
        await update(id, pages, true);
      },

      poolFor(id) {
        const v = get().variants.find((x) => x.id === id);
        return v ? config.pool(v) : [];
      },

      async resetVariant(id) {
        const original = get().originals[id];
        if (original) await update(id, structuredClone(original), true);
      },

      markSaved: () => useUnsaved.getState().mark(config.module, false),

      async renderLarge(id, pageIndex, width) {
        const page = get().variants.find((v) => v.id === id)?.pages[pageIndex];
        if (!page) return null;
        const size =
          typeof config.previewSize === 'function' ? config.previewSize() : config.previewSize;
        const height = Math.round((width * size.height) / size.width);
        const canvas = await renderPage(page, width, height, lookup);
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
        releaseCanvas(canvas);
        return URL.createObjectURL(blob);
      },

      reset() {
        generation += 1;
        releaseDrawn();
        cache.release();
        set({
          variants: [],
          previews: {},
          history: {},
          future: {},
          originals: {},
          selected: null,
          rendering: {},
          feedback: null,
        });
        useUnsaved.getState().mark(config.module, false);
      },
    };
  });

  onPicturesSettled((ids) => void redraw(ids));
  onStartOver(() => store.getState().reset());
  return store;
}

onPictureChanged(forgetPhoto);

/** Render every page of a variant at full size, as JPEG blobs, with a fresh cache that is freed afterwards. */
export async function renderFull(
  pages: readonly Page[],
  width: number,
  height: number,
  onProgress?: (done: number, total: number) => void,
  quality = 0.92,
  type: 'image/jpeg' | 'image/png' = 'image/jpeg',
): Promise<Blob[]> {
  const cache = new SourceCache(8);
  const lookup = makeLookup(cache);
  try {
    const out: Blob[] = [];
    for (const [i, page] of pages.entries()) {
      const canvas = await renderPage(page, width, height, lookup);
      out.push(await canvasToBlob(canvas, type, quality));
      releaseCanvas(canvas);
      onProgress?.(i + 1, pages.length);
    }
    return out;
  } finally {
    cache.release();
  }
}
