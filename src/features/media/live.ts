/**
 * Live Photos (iPhone: a photo plus a short .MOV with the same name) and
 * Motion Photos (Android: a JPEG with a short MP4 inside it). Both become a
 * photo with a hidden clip that the story can play instead of the still.
 * Pure helpers, so they can be tested.
 */

/** Live Photo clips are about 3 seconds; anything this short with a twin photo counts. */
export const LIVE_MAX_SECONDS = 4.5;

const base = (name: string) => name.replace(/\.[^.]+$/, '').toLowerCase();

export interface PairItem {
  id: string;
  kind: 'image' | 'video';
  name: string;
  folder: string;
  duration?: number;
  /** Already part of a pair. */
  paired?: boolean;
}

/** Pairs of [photo id, clip id] that are one Live Photo. */
export function pairLivePhotos(items: readonly PairItem[]): Array<[string, string]> {
  const photos = new Map<string, PairItem>();
  for (const i of items)
    if (i.kind === 'image' && !i.paired) photos.set(`${i.folder}/${base(i.name)}`, i);
  const out: Array<[string, string]> = [];
  for (const v of items) {
    if (v.kind !== 'video' || v.paired || (v.duration ?? 99) > LIVE_MAX_SECONDS) continue;
    const p = photos.get(`${v.folder}/${base(v.name)}`);
    if (!p) continue;
    out.push([p.id, v.id]);
    photos.delete(`${v.folder}/${base(v.name)}`);
  }
  return out;
}

const BRANDS = ['mp41', 'mp42', 'isom', 'iso2', 'iso4', 'iso5', 'iso6', 'avc1', 'qt  ', 'M4V '];

function ascii(bytes: Uint8Array, at: number, n: number): string {
  let s = '';
  for (let i = 0; i < n; i++) s += String.fromCharCode(bytes[at + i]!);
  return s;
}

/** Does the start of a JPEG say it's a Motion Photo (Google, Samsung)? */
export function looksLikeMotionPhoto(head: Uint8Array): boolean {
  const text = new TextDecoder('latin1').decode(head);
  return /MotionPhoto|MicroVideo|MotionPhoto_Data|GCamera:MicroVideo/.test(text);
}

/**
 * Where the MP4 inside a Motion Photo starts: an "ftyp" box with a known
 * brand after the JPEG data. Returns -1 when there isn't one.
 */
export function embeddedMp4Start(bytes: Uint8Array): number {
  // A size, "ftyp" and a known brand together don't happen by chance in JPEG data.
  for (let i = 8; i + 12 <= bytes.length; i++) {
    if (
      bytes[i] !== 0x66 ||
      bytes[i + 1] !== 0x74 ||
      bytes[i + 2] !== 0x79 ||
      bytes[i + 3] !== 0x70
    )
      continue;
    const size =
      ((bytes[i - 4]! << 24) | (bytes[i - 3]! << 16) | (bytes[i - 2]! << 8) | bytes[i - 1]!) >>> 0;
    if (size < 12 || size > 256) continue;
    if (BRANDS.includes(ascii(bytes, i + 4, 4))) return i - 4;
  }
  return -1;
}
