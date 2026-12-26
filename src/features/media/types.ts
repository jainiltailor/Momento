export type MediaKind = 'image' | 'video';
export type MediaSource = 'device' | 'google';
export type Orientation = 'portrait' | 'landscape' | 'square';
export type MediaStatus = 'reading' | 'ready' | 'error';

export interface MediaItem {
  id: string;
  source: MediaSource;
  kind: MediaKind;
  /** The file as the user picked it. */
  file: File;
  /** What to decode: the original file, or a JPEG converted from HEIC. */
  blob: Blob;
  name: string;
  /** Size of the original file in bytes (counts toward the 1 GB limit). */
  size: number;
  /** Relative folder path when picked from a folder, e.g. "Trip/Day 1". */
  folder: string;
  status: MediaStatus;
  error?: string;
  /** Capture time in ms since epoch. */
  takenAt: number;
  /** Where takenAt came from: photo/video metadata, or the file's modified time. */
  dateSource: 'metadata' | 'file';
  /** Display size after orientation is applied. 0 until read. */
  width: number;
  height: number;
  orientation: Orientation;
  /** Videos only, in seconds. */
  duration?: number;
  /** Object URL of a small JPEG preview. */
  thumbUrl?: string;
  convertedFromHeic?: boolean;
  /** Where it was taken (photo metadata), memory only: for the album's route map. */
  gps?: { lat: number; lon: number };
  /** Live or Motion Photo: the id of its hidden clip. */
  live?: string;
  /** A Live or Motion Photo's clip: not shown in the library, used by the story. */
  liveOf?: string;
}

export function orientationOf(width: number, height: number): Orientation {
  if (!width || !height) return 'square';
  const ratio = width / height;
  if (ratio > 1.05) return 'landscape';
  if (ratio < 0.95) return 'portrait';
  return 'square';
}
