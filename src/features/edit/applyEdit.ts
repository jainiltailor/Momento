import type { Page, TextBlock, TextBox } from '../../lib/render/recipe.ts';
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

/** Words stay clear of a story's name bar and reply box (and a post's edges). */
const SAFE_Y = { lo: 0.16, hi: 0.84 };

/** Pages whose words are text boxes (story images, designed pages): the title box leads. */
const titleBox = (p: Page): TextBox | undefined => p.boxes?.find((b) => b.id === 'title');
const subtitleBox = (p: Page): TextBox | undefined => p.boxes?.find((b) => b.id === 'subtitle');
const usesBoxes = (p: Page) => !!titleBox(p) && !(p.text && (p.text.title || p.text.subtitle));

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
      (i) =>
        usesBoxes(pages[i]!) ||
        (pages[i]!.text && (pages[i]!.text!.title || pages[i]!.text!.subtitle)),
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
          if (usesBoxes(page)) {
            editBoxes(page, op);
            continue;
          }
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
      case 'nudgeText':
        for (const i of textTargets(op)) {
          const page = pages[i]!;
          if (page.boxes?.length) {
            for (const b of page.boxes) b.y = clamp(b.y + op.dy, SAFE_Y.lo, SAFE_Y.hi);
          } else if (page.text) {
            page.text.position = op.dy < 0 ? 'top' : 'bottom';
          }
        }
        break;
      case 'removeSubtitle':
        for (const i of textTargets(op)) {
          const page = pages[i]!;
          if (page.boxes) page.boxes = page.boxes.filter((b) => b.id !== 'subtitle');
          if (page.text) page.text.subtitle = '';
        }
        break;
      case 'textCase':
        for (const i of textTargets(op)) {
          const page = pages[i]!;
          const t = (v: string) => (op.case === 'upper' ? v.toUpperCase() : v.toLowerCase());
          const box = titleBox(page);
          if (box) box.text = t(box.text);
          if (page.text?.title) page.text.title = t(page.text.title);
        }
        break;
      case 'addSticker': {
        const i = op.page !== undefined ? targets(op)[0] : 0;
        if (i === undefined) break;
        const page = pages[i]!;
        const n = page.stickers?.length ?? 0;
        // Corners first, inside the safe zone, so a sticker never covers the title.
        const spots = [
          [0.84, 0.22],
          [0.16, 0.78],
          [0.84, 0.78],
          [0.16, 0.22],
        ] as const;
        const [x, y] = spots[n % spots.length]!;
        page.stickers = [
          ...(page.stickers ?? []),
          op.emoji
            ? { id: `st-${i}-${n}`, kind: 'emoji', emoji: op.emoji, x, y, size: 0.14, rotate: -8 }
            : {
                id: `st-${i}-${n}`,
                kind: 'shape',
                shape: op.shape ?? 'heart',
                color: op.shape === 'star' || op.shape === 'sparkle' ? '#f4a51c' : '#e8577b',
                x,
                y,
                size: 0.13,
                rotate: n % 2 ? 10 : -10,
              },
        ];
        notes.push('Added a sticker. Drag it into place under "Edit by hand".');
        break;
      }
      case 'removeStickers':
        for (const i of targets(op)) delete pages[i]!.stickers;
        break;
      case 'ornament':
        for (const i of targets(op)) pages[i]!.ornament = op.ornament;
        break;
      case 'tape':
        for (const i of targets(op)) {
          const page = pages[i]!;
          page.cells.forEach((c, k) => (c.tape = op.on && (page.cells.length < 4 || k % 2 === 0)));
          if (!op.on && page.art?.mid) page.art.mid = page.art.mid.filter((m) => m.kind !== 'tape');
        }
        break;
      case 'gap':
        for (const i of targets(op)) {
          const page = pages[i]!;
          if (page.margin === 0 && page.gap === 0 && op.factor > 0) {
            // A page laid out by hand: spread the photos out from the middle instead.
            for (const c of page.cells) {
              c.w *= 0.96;
              c.h *= 0.96;
              c.x += c.w * 0.02;
              c.y += c.h * 0.02;
            }
          } else page.gap = op.factor === 0 ? 0 : clamp((page.gap || 0.02) * op.factor, 0, 0.08);
        }
        break;
      case 'tilt':
        for (const i of targets(op))
          for (const c of pages[i]!.cells) {
            if (op.factor === 0) delete c.rotate;
            else if (c.rotate) c.rotate = clamp(Math.round(c.rotate * op.factor), -20, 20);
            else if (op.factor > 1) c.rotate = c.x < 0.5 ? -4 : 4;
          }
        break;
      case 'growPhoto': {
        const at = cellAt(op.index);
        if (!at) {
          notes.push(`There is no photo ${op.index}.`);
          break;
        }
        const c = pages[at.pi]!.cells[at.ci]!;
        const cx = c.x + c.w / 2;
        const cy = c.y + c.h / 2;
        c.w = clamp(c.w * op.factor, 0.08, 1);
        c.h = clamp(c.h * op.factor, 0.05, 1);
        c.x = clamp(cx - c.w / 2, 0, 1 - c.w);
        c.y = clamp(cy - c.h / 2, 0, 1 - c.h);
        break;
      }
      case 'textBehind':
      case 'cutout':
        for (const i of targets(op)) {
          const page = pages[i]!;
          const main = [...page.cells].sort((a, b) => b.w * b.h - a.w * a.h)[0];
          if (!main) continue;
          if (op.type === 'textBehind') main.front = true;
          else {
            main.subject = { bg: 'none' };
            main.outline = '#ffffff';
            delete main.fit;
          }
        }
        notes.push(
          op.type === 'textBehind'
            ? 'The words now go behind the person in the main photo. This needs a clear subject.'
            : 'Cut out the main photo with a white edge. This needs the free cut-out model for clean edges.',
        );
        break;
      case 'countdown': {
        let found = false;
        for (const i of targets(op)) {
          const numBox = pages[i]!.boxes?.find((b) => b.id === 'num');
          if (!numBox) continue;
          found = true;
          numBox.text = String(op.n);
          const label = pages[i]!.boxes?.find((b) => b.id === 'label');
          const unit = op.n === 1 ? op.unit.replace(/s$/, '') : op.unit.replace(/s?$/, 's');
          if (label) label.text = `${unit} to go`;
        }
        if (!found) notes.push('Only the Countdown story has a number to change.');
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
            y: clamp(0.4 + n * 0.08, SAFE_Y.lo, SAFE_Y.hi),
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
        if (op.index === 0) {
          for (const p of pages)
            for (const c of p.cells) {
              const crop = c.crop ?? { x: 0.5, y: 0.45, zoom: 1 };
              c.crop = { ...crop, zoom: clamp(crop.zoom * op.factor, 1, 5) };
            }
          break;
        }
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
  // A page goes only when nothing is left on it (covers and quote pages have no photos).
  pages = pages.filter(
    (p) => p.cells.length > 0 || p.text || p.boxes?.length || p.art || p.stickers?.length,
  );
  return { pages, notes };
}

type TextOp = Extract<
  TargetedOp,
  {
    type:
      | 'title'
      | 'subtitle'
      | 'textSize'
      | 'font'
      | 'textPosition'
      | 'textAlign'
      | 'textColor'
      | 'removeText';
  }
>;

/** Text edits on a page whose words are boxes: change the template's own words, in place. */
function editBoxes(page: Page, op: TextOp) {
  const boxes = page.boxes ?? [];
  const title = titleBox(page)!;
  switch (op.type) {
    case 'title':
      title.text = op.value;
      break;
    case 'subtitle': {
      const sub = subtitleBox(page);
      if (sub) sub.text = op.value;
      else
        boxes.push({
          ...title,
          id: 'subtitle',
          text: op.value,
          size: Math.max(0.035, title.size * 0.4),
          font: 'sans',
          y: clamp(title.y + title.size * 0.75, SAFE_Y.lo, SAFE_Y.hi),
        });
      break;
    }
    case 'textSize':
      for (const b of boxes) b.size = clamp(b.size * op.factor, 0.02, 0.5);
      break;
    case 'font':
      title.font = op.font;
      break;
    case 'textColor':
      for (const b of boxes) b.color = op.color;
      break;
    case 'textAlign':
      if (op.align === 'center') for (const b of boxes) b.x = 0.5;
      break;
    case 'textPosition': {
      const to = op.position === 'top' ? 0.2 : op.position === 'bottom' ? 0.78 : 0.5;
      const dy = to - title.y;
      for (const b of boxes) b.y = clamp(b.y + dy, SAFE_Y.lo, SAFE_Y.hi);
      break;
    }
    case 'removeText':
      page.boxes = [];
      page.cells.forEach((c) => delete c.caption);
      if (page.art?.mid) page.art.mid = page.art.mid.filter((m) => m.kind !== 'label');
      delete page.stampText;
      break;
  }
}
