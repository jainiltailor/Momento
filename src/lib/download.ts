import { zipSync } from 'fflate';
import { toast } from './toast.ts';

/** Save a blob as a file through the browser's download. */
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Give the browser time to start the download before freeing the memory.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
  toast(`Downloaded ${filename}`);
}

/** True when the share sheet can take these files (phones: "Save to Photos"). */
export function canShareFiles(files: File[]): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof navigator.canShare === 'function' &&
    navigator.canShare({ files })
  );
}

/** Open the share sheet. Resolves false if the user cancelled or sharing failed. */
export async function shareFiles(files: File[], title: string): Promise<boolean> {
  try {
    await navigator.share({ files, title });
    return true;
  } catch {
    return false;
  }
}

/** A ZIP of the given files, stored without recompression (JPEG and PDF are already compressed). */
export async function zipFiles(files: Array<{ name: string; blob: Blob }>): Promise<Blob> {
  const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const f of files)
    entries[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  const zipped = zipSync(entries);
  return new Blob([zipped.buffer as ArrayBuffer], { type: 'application/zip' });
}

/** A filesystem-friendly name from a title, e.g. "Riya's 21st" → "riyas-21st". */
export function slugify(text: string, fallback = 'momento'): string {
  const slug = text
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || fallback;
}
