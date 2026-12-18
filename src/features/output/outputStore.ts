import { create, type StoreApi, type UseBoundStore } from 'zustand';
import { onStartOver } from '../../app/session.ts';
import { canvasToBlob } from '../../lib/canvas.ts';
import { renderPage } from '../../lib/render/compose.ts';
import type { Page } from '../../lib/render/recipe.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { applyOps } from '../edit/applyEdit.ts';
import { parseEdit, type TargetedOp } from '../edit/parseEdit.ts';
import { makeLookup } from './lookup.ts';
import { useUnsaved } from './unsaved.ts';

export interface Variant {
  id: string;
  name: string;
  description: string;
  pages: Page[];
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
  const cache = new SourceCache(40);
  const lookup = makeLookup(cache);
  let generation = 0;
  const tokens: Record<string, number> = {};

  const store = create<OutputState>((set, get) => {
    const revoke = (urls: string[] | undefined) => urls?.forEach((u) => URL.revokeObjectURL(u));

    async function renderPreviews(variant: Variant) {
      const gen = generation;
      const token = (tokens[variant.id] = (tokens[variant.id] ?? 0) + 1);
      set((s) => ({ rendering: { ...s.rendering, [variant.id]: true } }));
      const urls: string[] = [];
      try {
        const size =
          typeof config.previewSize === 'function' ? config.previewSize() : config.previewSize;
        for (const page of variant.pages) {
          const canvas = await renderPage(page, size.width, size.height, lookup);
          urls.push(URL.createObjectURL(await canvasToBlob(canvas, 'image/jpeg', 0.85)));
        }
      } catch (err) {
        console.error('Preview failed', err);
      }
      if (gen !== generation || token !== tokens[variant.id]) {
        revoke(urls);
        return;
      }
      set((s) => {
        revoke(s.previews[variant.id]);
        return {
          previews: { ...s.previews, [variant.id]: urls },
          rendering: { ...s.rendering, [variant.id]: false },
        };
      });
    }

    const update = async (id: string, pages: Page[], pushHistory: boolean) => {
      const current = get().variants.find((v) => v.id === id);
      if (!current) return;
      const next = { ...current, pages };
      set((s) => ({
        variants: s.variants.map((v) => (v.id === id ? next : v)),
        history: pushHistory
          ? { ...s.history, [id]: [...(s.history[id] ?? []), current.pages] }
          : s.history,
      }));
      useUnsaved.getState().mark(config.module, true);
      await renderPreviews(next);
    };

    return {
      variants: [],
      previews: {},
      history: {},
      originals: {},
      selected: null,
      rendering: {},
      feedback: null,

      async setVariants(variants) {
        generation += 1;
        Object.values(get().previews).forEach(revoke);
        set({
          variants,
          previews: {},
          history: {},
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
        const fb = { applied: ops.length, unknown: [], notes: result.notes };
        set({ feedback: fb });
        await update(id, result.pages, true);
        return fb;
      },

      async describeChange(id, text) {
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
        if (!prev) return;
        set((s) => ({ history: { ...s.history, [id]: stack.slice(0, -1) }, feedback: null }));
        await update(id, prev, false);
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
        return URL.createObjectURL(await canvasToBlob(canvas, 'image/jpeg', 0.9));
      },

      reset() {
        generation += 1;
        Object.values(get().previews).forEach(revoke);
        cache.release();
        set({
          variants: [],
          previews: {},
          history: {},
          originals: {},
          selected: null,
          rendering: {},
          feedback: null,
        });
        useUnsaved.getState().mark(config.module, false);
      },
    };
  });

  onStartOver(() => store.getState().reset());
  return store;
}

/** Render every page of a variant at full size, as JPEG blobs, with a fresh cache that is freed afterwards. */
export async function renderFull(
  pages: readonly Page[],
  width: number,
  height: number,
  onProgress?: (done: number, total: number) => void,
  quality = 0.92,
): Promise<Blob[]> {
  const cache = new SourceCache(8);
  const lookup = makeLookup(cache);
  try {
    const out: Blob[] = [];
    for (const [i, page] of pages.entries()) {
      const canvas = await renderPage(page, width, height, lookup);
      out.push(await canvasToBlob(canvas, 'image/jpeg', quality));
      onProgress?.(i + 1, pages.length);
    }
    return out;
  } finally {
    cache.release();
  }
}
