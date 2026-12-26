import type { Page, TextBlock } from '../../lib/render/recipe.ts';
import type { TargetedOp } from './parseEdit.ts';

export interface ApplyResult {
  pages: Page[];
  /** Short notes for the user about anything that could not be done exactly. */
  notes: string[];
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export const DEFAULT_TEXT: TextBlock = {
  title: '',
  subtitle: '',
  position: 'bottom',
  font: 'serif',
  size: 1,
  align: 'left',
  color: 'auto',
};

/** Album page numbers follow the order of pages. */
function renumber(pages: Page[]) {
  pages.forEach((p, i) => {
    if (p.pageNumber !== undefined) p.pageNumber = i + 1;
  });
}

/**
 * Apply edit operations to a recipe's pages. `pool` lists photo ids that are
 * not used yet, best first, for "replace photo" requests.
 */
export function applyOps(
  input: readonly Page[],
  ops: readonly TargetedOp[],
  pool: readonly string[] = [],
): ApplyResult {
  let pages: Page[] = structuredClone(input as Page[]);
  const notes: string[] = [];
  const spare = [...pool];

  const targets = (op: TargetedOp): number[] => {
    if (op.page !== undefined) {
      const i = op.page === -1 ? pages.length - 1 : op.page - 1;
      if (i < 0 || i >= pages.length) {
        notes.push(
          `There is no page ${op.page}; there ${pages.length === 1 ? 'is 1 page' : `are ${pages.length} pages`}.`,
        );
        return [];
      }
      return [i];
    }
    return pages.map((_, i) => i);
  };

  const textTargets = (op: TargetedOp): number[] => {
    const all = targets(op);
    if (op.page !== undefined) return all;
    const withText = all.filter(
      (i) => pages[i]!.text && (pages[i]!.text!.title || pages[i]!.text!.subtitle),
    );
    return withText.length ? withText : all.slice(0, 1);
  };

  const cells = () => pages.flatMap((p, pi) => p.cells.map((c, ci) => ({ pi, ci, cell: c })));
  const cellAt = (index: number) => {
    const list = cells();
    const i = index === -1 ? list.length - 1 : index - 1;
    return list[i] ?? null;
  };

  for (const op of ops) {
    switch (op.type) {
      case 'title':
      case 'subtitle':
      case 'textSize':
      case 'font':
      case 'textPosition':
      case 'textAlign':
      case 'textColor':
      case 'removeText': {
        for (const i of textTargets(op)) {
          const page = pages[i]!;
          if (op.type === 'removeText') {
            delete page.text;
            continue;
          }
          const text: TextBlock = { ...DEFAULT_TEXT, ...page.text };
          if (op.type === 'title') text.title = op.value;
          if (op.type === 'subtitle') text.subtitle = op.value;
          if (op.type === 'textSize') text.size = clamp(text.size * op.factor, 0.5, 2.2);
          if (op.type === 'font') text.font = op.font;
          if (op.type === 'textPosition') text.position = op.position;
          if (op.type === 'textAlign') text.align = op.align;
          if (op.type === 'textColor') text.color = op.color;
          page.text = text;
        }
        break;
      }
      case 'brightness':
      case 'warmth':
      case 'strength':
      case 'mood':
        for (const i of targets(op)) {
          const look = pages[i]!.look;
          if (op.type === 'brightness')
            look.brightness = clamp(look.brightness + op.delta, -0.3, 0.3);
          if (op.type === 'warmth') look.warmth = clamp(look.warmth + op.delta, -0.3, 0.3);
          if (op.type === 'strength') look.strength = clamp(look.strength + op.delta, 0, 1.5);
          if (op.type === 'mood') look.mood = op.mood;
        }
        break;
      case 'art':
        for (const i of targets(op)) {
          const page = pages[i]!;
          if (!op.on) {
            if (page.art) page.saved = page.art;
            delete page.art;
          } else if (page.saved) page.art = page.saved;
        }
        notes.push(
          op.on ? 'Page art is back.' : 'Plain pages: patterns, tape and doodles are off.',
        );
        break;
      case 'background':
        for (const i of targets(op)) {
          const page = pages[i]!;
          page.background = op.color;
          if (page.margin === 0 && page.cells.length === 1) {
            page.margin = 0.05;
            notes.push('Added a border so the background colour shows.');
          }
        }
        break;
      case 'frame':
        for (const i of targets(op)) {
          const page = pages[i]!;
          page.cells.forEach((c) => (c.frame = op.frame));
          if (op.frame !== 'none' && page.margin === 0) page.margin = 0.05;
        }
        break;
      case 'photoFirst': {
        const from = cellAt(op.index);
        const first = cellAt(1);
        if (!from || !first) {
          notes.push(`There is no photo ${op.index}.`);
          break;
        }
        const a = pages[first.pi]!.cells[first.ci]!;
        const b = pages[from.pi]!.cells[from.ci]!;
        [a.itemId, b.itemId] = [b.itemId, a.itemId];
        break;
      }
      case 'replacePhoto': {
        const at = cellAt(op.index);
        if (!at) {
          notes.push(`There is no photo ${op.index}.`);
          break;
        }
        const used = new Set(cells().map((c) => c.cell.itemId));
        const next = spare.findIndex((id) => !used.has(id));
        if (next < 0) {
          notes.push('No other photos are left to swap in. Add more photos to the library.');
          break;
        }
        pages[at.pi]!.cells[at.ci]!.itemId = spare.splice(next, 1)[0]!;
        break;
      }
      case 'pace':
        notes.push('Pace only applies to videos.');
        break;
      case 'swapPhotos': {
        const a = cellAt(op.a);
        const b = cellAt(op.b);
        if (!a || !b) {
          notes.push(`There is no photo ${!a ? op.a : op.b}.`);
          break;
        }
        const ca = pages[a.pi]!.cells[a.ci]!;
        const cb = pages[b.pi]!.cells[b.ci]!;
        [ca.itemId, cb.itemId] = [cb.itemId, ca.itemId];
        delete ca.crop;
        delete cb.crop;
        break;
      }
      case 'shape':
        for (const i of targets(op)) pages[i]!.cells.forEach((c) => (c.shape = op.shape));
        break;
      case 'removePage': {
        if (op.page === undefined) {
          notes.push('Say which one, e.g. "delete page 3".');
          break;
        }
        const i = op.page === -1 ? pages.length - 1 : op.page - 1;
        if (i < 0 || i >= pages.length) notes.push(`There is no page ${op.page}.`);
        else if (pages.length === 1) notes.push("The only page can't be removed.");
        else {
          const [gone] = pages.splice(i, 1);
          if (i === 0 && gone?.text && pages[0] && !pages[0].text) pages[0].text = gone.text;
          renumber(pages);
        }
        break;
      }
      case 'movePage': {
        if (op.page === undefined) {
          notes.push('Say which one, e.g. "move slide 3 to the start".');
          break;
        }
        const i = op.page === -1 ? pages.length - 1 : op.page - 1;
        if (i < 0 || i >= pages.length) {
          notes.push(`There is no page ${op.page}.`);
          break;
        }
        const [p] = pages.splice(i, 1);
        if (op.to === 'start') pages.unshift(p!);
        else pages.push(p!);
        renumber(pages);
        break;
      }
      case 'addText': {
        const i = op.page !== undefined ? targets(op)[0] : 0;
        if (i === undefined) break;
        const page = pages[i]!;
        const n = page.boxes?.length ?? 0;
        page.boxes = [
          ...(page.boxes ?? []),
          {
            id: `box-text-${i}-${n}-${op.text.length}`,
            text: op.text,
            x: 0.5,
            y: clamp(0.4 + n * 0.08, 0.1, 0.9),
            size: 0.07,
            font: 'bold',
            color: '#ffffff',
            pill: true,
          },
        ];
        notes.push('Added a text box. Drag it into place under "Edit by hand".');
        break;
      }
      case 'zoomPhoto': {
        const at = cellAt(op.index);
        if (!at) {
          notes.push(`There is no photo ${op.index}.`);
          break;
        }
        const c = pages[at.pi]!.cells[at.ci]!;
        const crop = c.crop ?? { x: 0.5, y: 0.45, zoom: 1 };
        c.crop = { ...crop, zoom: clamp(crop.zoom * op.factor, 1, 5) };
        break;
      }
      case 'removePhoto': {
        const at = cellAt(op.index);
        if (!at) {
          notes.push(`There is no photo ${op.index}.`);
          break;
        }
        const page = pages[at.pi]!;
        if (page.cells.length === 1 && pages.length > 1) {
          const removed = pages.splice(at.pi, 1)[0]!;
          // Keep the opening text if the first slide went.
          if (at.pi === 0 && removed.text && pages[0]) pages[0].text = removed.text;
        } else {
          notes.push(
            `Photo ${op.index} is part of a layout, so it can't be removed alone. Try "replace photo ${op.index}".`,
          );
        }
        break;
      }
    }
  }
  pages = pages.filter((p) => p.cells.length > 0 || p.text);
  return { pages, notes };
}
