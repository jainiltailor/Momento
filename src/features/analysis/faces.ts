import type { FaceDetector } from '@mediapipe/tasks-vision';

/** A face box in 0..1 coordinates of the image. */
export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
}

export const WASM_PATH = '/mediapipe/wasm';
const MODEL_PATH = '/models/blaze_face_short_range.tflite';

/**
 * The model file, or null if it isn't installed. Dev servers answer a missing
 * file with index.html, so check for the TFLite signature ("TFL3" at byte 4).
 */
export async function fetchModel(path: string = MODEL_PATH): Promise<Uint8Array | null> {
  const res = await fetch(path);
  if (!res.ok) return null;
  const bytes = new Uint8Array(await res.arrayBuffer());
  const sig = String.fromCharCode(...bytes.subarray(4, 8));
  return bytes.length > 50_000 && sig === 'TFL3' ? bytes : null;
}

let detector: Promise<FaceDetector | null> | null = null;

/** Close the detector; it loads again on next use (see lib/memory.ts). */
export async function unloadFaceDetector(): Promise<void> {
  const d = detector;
  detector = null;
  (await d?.catch(() => null))?.close();
}

/**
 * The face detector, loaded once on first use. Resolves to null when the model
 * isn't installed (see scripts/setup-models.mjs) or the browser can't run it;
 * the rest of the app then works without faces.
 */
export function loadFaceDetector(): Promise<FaceDetector | null> {
  detector ??= (async () => {
    try {
      const model = await fetchModel();
      if (!model) return null;
      const { FaceDetector, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
      return await FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.55,
      });
    } catch (err) {
      console.warn('Face detection is unavailable:', err);
      return null;
    }
  })();
  return detector;
}

export async function detectFaces(
  image: ImageBitmap | HTMLCanvasElement | HTMLVideoElement,
  width: number,
  height: number,
): Promise<FaceBox[] | null> {
  const fd = await loadFaceDetector();
  if (!fd) return null;
  try {
    const result = fd.detect(image);
    return result.detections
      .map((d) => {
        const b = d.boundingBox;
        if (!b) return null;
        return {
          x: clamp(b.originX / width),
          y: clamp(b.originY / height),
          w: clamp(b.width / width),
          h: clamp(b.height / height),
          score: d.categories[0]?.score ?? 0,
        };
      })
      .filter((f): f is FaceBox => f !== null && f.w > 0.01);
  } catch {
    return null;
  }
}

const clamp = (v: number) => Math.min(1, Math.max(0, v));
