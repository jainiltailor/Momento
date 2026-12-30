/** Books as files: a print PDF, a lighter PDF, or one page-turning HTML file. */
import { PDFDocument } from 'pdf-lib';
import { canvasToBlob, releaseCanvas, type AnyCanvas } from '../../lib/canvas.ts';
import { ensureFonts } from '../../lib/render/fonts.ts';
import { eAlbumHtml } from '../album/ealbum.ts';
import type { Trim } from '../album/layouts.ts';
import { MAX_CANVAS_PIXELS, mmToPt } from '../album/pdf.ts';

export type BookFormat = 'print' | 'digital' | 'file';

export const BLEED_MM = 3;
const DPI: Record<BookFormat, number> = { print: 300, digital: 150, file: 0 };
const QUALITY: Record<BookFormat, number> = { print: 0.92, digital: 0.82, file: 0.84 };
/** Long side of a page in the page-turning file, in pixels. */
const FILE_LONG = 1500;

/** Draws page `i` at a scale, with bleed when it is going to a print shop. */
export type DrawPage = (i: number, pxPerMm: number, bleedMm: number) => Promise<AnyCanvas>;

export interface BookJob {
  trim: Trim;
  pages: number;
  draw: DrawPage;
  title: string;
  backdrop?: string;
  onProgress: (done: number, total: number) => void;
  signal?: AbortSignal;
}

/** Pixels per millimetre, lowered only when a page would pass the canvas limit of iPhones. */
export function pageScale(trim: Trim, format: BookFormat): number {
  if (format === 'file') return FILE_LONG / Math.max(trim.w, trim.h);
  const bleed = format === 'print' ? BLEED_MM : 0;
  const area = (trim.w + 2 * bleed) * (trim.h + 2 * bleed);
  return Math.min(DPI[format] / 25.4, Math.sqrt(MAX_CANVAS_PIXELS / area));
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error ?? new Error('Could not read the page.'));
    r.readAsDataURL(blob);
  });
}

export class Stopped extends Error {}

async function eachPage(job: BookJob, format: BookFormat, take: (jpg: Blob) => Promise<void>) {
  await ensureFonts();
  const scale = pageScale(job.trim, format);
  for (let i = 0; i < job.pages; i += 1) {
    if (job.signal?.aborted) throw new Stopped();
    const canvas = await job.draw(i, scale, format === 'print' ? BLEED_MM : 0);
    const jpg = await canvasToBlob(canvas, 'image/jpeg', QUALITY[format]);
    releaseCanvas(canvas);
    await take(jpg);
    job.onProgress(i + 1, job.pages);
    await new Promise((r) => setTimeout(r, 0));
  }
}

export async function buildBook(job: BookJob, format: BookFormat): Promise<Blob> {
  if (format === 'file') {
    const pages: string[] = [];
    await eachPage(job, format, async (jpg) => void pages.push(await dataUrl(jpg)));
    const html = eAlbumHtml({
      title: job.title,
      pages,
      aspect: job.trim.w / job.trim.h,
      backdrop: job.backdrop,
    });
    return new Blob([html], { type: 'text/html' });
  }
  const bleed = format === 'print' ? BLEED_MM : 0;
  const { w, h } = job.trim;
  const doc = await PDFDocument.create();
  doc.setTitle(job.title);
  doc.setCreator('Momento');
  doc.setProducer('Momento (in-browser)');
  await eachPage(job, format, async (jpg) => {
    const image = await doc.embedJpg(new Uint8Array(await jpg.arrayBuffer()));
    const page = doc.addPage([mmToPt(w + 2 * bleed), mmToPt(h + 2 * bleed)]);
    page.drawImage(image, { x: 0, y: 0, width: page.getWidth(), height: page.getHeight() });
    if (bleed) {
      page.setBleedBox(0, 0, page.getWidth(), page.getHeight());
      page.setTrimBox(mmToPt(bleed), mmToPt(bleed), mmToPt(w), mmToPt(h));
    }
  });
  const bytes = await doc.save();
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
}
