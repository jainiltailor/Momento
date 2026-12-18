import type { MediaKind } from './types.ts';

/** Whichever is reached first: 500 items or 1 GB in total. */
export const MAX_ITEMS = 500;
export const MAX_TOTAL_BYTES = 1024 ** 3;
export const TOTAL_LIMIT_LABEL = '1 GB';
export const MAX_VIDEO_SECONDS = 10 * 60;

const IMAGE_EXT = new Set(['jpg', 'jpeg', 'png', 'webp', 'heic', 'heif', 'avif', 'gif', 'bmp']);
const VIDEO_EXT = new Set(['mp4', 'mov', 'm4v', 'webm', '3gp']);
const HEIC_EXT = new Set(['heic', 'heif']);

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot >= 0 ? name.slice(dot + 1).toLowerCase() : '';
}

/** Image, video, or null for anything we don't accept. Mime types are often empty on Windows. */
export function classifyFile(file: Pick<File, 'name' | 'type'>): MediaKind | null {
  const ext = extensionOf(file.name);
  if (file.type.startsWith('image/') || IMAGE_EXT.has(ext)) return 'image';
  if (file.type.startsWith('video/') || VIDEO_EXT.has(ext)) return 'video';
  return null;
}

export function isHeic(file: Pick<File, 'name' | 'type'>): boolean {
  return /image\/hei[cf]/.test(file.type) || HEIC_EXT.has(extensionOf(file.name));
}

export function fileKey(file: Pick<File, 'name' | 'size' | 'lastModified'>): string {
  return `${file.name}::${file.size}::${file.lastModified}`;
}

export type RejectReason = 'unsupported' | 'duplicate' | 'too-many' | 'too-large' | 'empty';

export interface Rejection {
  name: string;
  reason: RejectReason;
}

export interface SelectionPlan<F> {
  accepted: Array<{ file: F; kind: MediaKind }>;
  rejected: Rejection[];
}

interface Existing {
  count: number;
  bytes: number;
  keys: ReadonlySet<string>;
}

/**
 * Decide which newly picked files to accept, in the order given, so the
 * library stays within the item and size limits. Video length is checked
 * later, once each video's metadata has been read.
 */
export function planSelection<F extends Pick<File, 'name' | 'type' | 'size' | 'lastModified'>>(
  existing: Existing,
  files: readonly F[],
  limits = { maxItems: MAX_ITEMS, maxBytes: MAX_TOTAL_BYTES },
): SelectionPlan<F> {
  const accepted: SelectionPlan<F>['accepted'] = [];
  const rejected: Rejection[] = [];
  const keys = new Set(existing.keys);
  let count = existing.count;
  let bytes = existing.bytes;

  for (const file of files) {
    const kind = classifyFile(file);
    if (!kind) {
      // Hidden and system files (.DS_Store, Thumbs.db) are skipped silently.
      if (!file.name.startsWith('.') && file.name.toLowerCase() !== 'thumbs.db') {
        rejected.push({ name: file.name, reason: 'unsupported' });
      }
      continue;
    }
    if (file.size === 0) {
      rejected.push({ name: file.name, reason: 'empty' });
      continue;
    }
    const key = fileKey(file);
    if (keys.has(key)) {
      rejected.push({ name: file.name, reason: 'duplicate' });
      continue;
    }
    if (count >= limits.maxItems) {
      rejected.push({ name: file.name, reason: 'too-many' });
      continue;
    }
    if (bytes + file.size > limits.maxBytes) {
      rejected.push({ name: file.name, reason: 'too-large' });
      continue;
    }
    keys.add(key);
    count += 1;
    bytes += file.size;
    accepted.push({ file, kind });
  }

  return { accepted, rejected };
}

/** One short message per reason, e.g. "12 files skipped: the limit is 500 items." */
export function describeRejections(rejected: readonly Rejection[]): string[] {
  const byReason = new Map<RejectReason, number>();
  for (const r of rejected) byReason.set(r.reason, (byReason.get(r.reason) ?? 0) + 1);
  const n = (count: number) => (count === 1 ? '1 file' : `${count} files`);
  const messages: string[] = [];
  for (const [reason, count] of byReason) {
    switch (reason) {
      case 'too-many':
        messages.push(`${n(count)} skipped: the limit is ${MAX_ITEMS} items.`);
        break;
      case 'too-large':
        messages.push(`${n(count)} skipped: the limit is ${TOTAL_LIMIT_LABEL} in total.`);
        break;
      case 'duplicate':
        messages.push(`${n(count)} already added.`);
        break;
      case 'unsupported':
        messages.push(`${n(count)} skipped: not a photo or video.`);
        break;
      case 'empty':
        messages.push(`${n(count)} skipped: empty file.`);
        break;
    }
  }
  return messages;
}
