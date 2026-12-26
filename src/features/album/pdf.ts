import { PDFDocument } from 'pdf-lib';
import { canvasToBlob, releaseCanvas } from '../../lib/canvas.ts';
import { renderPage } from '../../lib/render/compose.ts';
import type { Page } from '../../lib/render/recipe.ts';
import { SourceCache } from '../../lib/render/sources.ts';
import { makeLookup } from '../output/lookup.ts';
import { useMedia } from '../media/store.ts';
import type { Trim } from './layouts.ts';

export const BLEED_MM = 3;
export type PdfMode = 'print' | 'digital';

const TARGET_DPI: Record<PdfMode, number> = { print: 300, digital: 150 };
const QUALITY: Record<PdfMode, number> = { print: 0.92, digital: 0.82 };
/**
 * Largest canvas we draw: Safari on iPhone and iPad refuses canvases over
 * about 16.7 million pixels, so very large pages (A3, 30 cm square) are
 * rendered a little under 300 DPI.
 */
export const MAX_CANVAS_PIXELS = 16_000_000;

export const mmToPt = (mm: number) => (mm * 72) / 25.4;
export const mmToPx = (mm: number, dpi: number) => Math.round((mm / 25.4) * dpi);

function canvasMm(trim: Trim, mode: PdfMode) {
  const bleed = mode === 'print' ? BLEED_MM : 0;
  return { w: trim.w + 2 * bleed, h: trim.h + 2 * bleed, bleed };
}

/** DPI used for a page: the target, lowered only if the canvas would be too big. */
export function pageDpi(trim: Trim, mode: PdfMode): number {
  const { w, h } = canvasMm(trim, mode);
  const inches = (w / 25.4) * (h / 25.4);
  return Math.min(TARGET_DPI[mode], Math.floor(Math.sqrt(MAX_CANVAS_PIXELS / inches)));
}

/** Pixel size of a rendered page, including bleed for print. */
export function pagePixels(trim: Trim, mode: PdfMode) {
  const { w, h } = canvasMm(trim, mode);
  const dpi = pageDpi(trim, mode);
  return { width: mmToPx(w, dpi), height: mmToPx(h, dpi), dpi };
}

/**
 * A page laid out on the trim size, adjusted for a canvas that also includes
 * the bleed: margins grow by the bleed so content stays inside the trim, and
 * full-bleed photos run into the bleed.
 */
export function withBleed(page: Page, trim: Trim): Page {
  const total = trim.w + 2 * BLEED_MM;
  if (page.margin === 0) return page;
  return { ...page, margin: (page.margin * trim.w + BLEED_MM) / total };
}

/** Photos that will print soft: the source has under ~55% of the pixels its spot needs. */
export function softPhotos(
  pages: readonly Page[],
  trim: Trim,
): Array<{ page: number; itemId: string }> {
  const { width, height } = pagePixels(trim, 'print');
  const items = useMedia.getState().items;
  const out: Array<{ page: number; itemId: string }> = [];
  pages.forEach((p, i) => {
    for (const c of p.cells) {
      const item = items.find((x) => x.id === c.itemId);
      if (!item?.width) continue;
      const need = Math.max(c.w * width * (1 - 2 * p.margin), c.h * height * (1 - 2 * p.margin));
      if (Math.max(item.width, item.height) < need * 0.55)
        out.push({ page: i + 1, itemId: c.itemId });
    }
  });
  return out;
}

/** Render every page and assemble the PDF, one page at a time to keep memory low. */
export async function buildAlbumPdf(
  pages: readonly Page[],
  trim: Trim,
  mode: PdfMode,
  title: string,
  onProgress?: (done: number, total: number) => void,
): Promise<Blob> {
  const { w, h, bleed } = canvasMm(trim, mode);
  const px = pagePixels(trim, mode);
  const doc = await PDFDocument.create();
  doc.setTitle(title || 'Momento album');
  doc.setCreator('Momento');
  doc.setProducer('Momento (in-browser)');

  const cache = new SourceCache(6);
  const lookup = makeLookup(cache);
  try {
    for (const [i, page] of pages.entries()) {
      const canvas = await renderPage(
        mode === 'print' ? withBleed(page, trim) : page,
        px.width,
        px.height,
        lookup,
      );
      const jpg = await canvasToBlob(canvas, 'image/jpeg', QUALITY[mode]);
      releaseCanvas(canvas);
      const image = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
      const pdfPage = doc.addPage([mmToPt(w), mmToPt(h)]);
      pdfPage.drawImage(image, {
        x: 0,
        y: 0,
        width: pdfPage.getWidth(),
        height: pdfPage.getHeight(),
      });
      if (bleed) {
        pdfPage.setBleedBox(0, 0, pdfPage.getWidth(), pdfPage.getHeight());
        pdfPage.setTrimBox(mmToPt(bleed), mmToPt(bleed), mmToPt(trim.w), mmToPt(trim.h));
      }
      onProgress?.(i + 1, pages.length);
      // Let the UI breathe between pages.
      await new Promise((r) => setTimeout(r, 0));
    }
  } finally {
    cache.release();
  }
  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
