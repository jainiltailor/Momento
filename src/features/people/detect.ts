/**
 * Finds faces and a "face print" (128 numbers) for each, with face-api
 * (MIT licence) on this device. Models are copied from the npm package into
 * /models/faceapi by `npm run setup:models`; nothing is downloaded.
 */
import { decodeScaled } from '../analysis/decode.ts';
import type { MediaItem } from '../media/types.ts';

type FaceApi = typeof import('@vladmandic/face-api');

const MODEL_URL = '/models/faceapi';
let ready: Promise<FaceApi | null> | null = null;

export interface FoundFace {
  /** 0..1 of the photo. */
  box: { x: number; y: number; w: number; h: number };
  vector: Float32Array;
}

/**
 * Free face-api: its models and the WebGL context TensorFlow keeps, which
 * weighs a lot on phones. Loads again on next use (see lib/memory.ts).
 */
export async function unloadFaceApi(): Promise<void> {
  const r = ready;
  ready = null;
  const faceapi = await r?.catch(() => null);
  if (!faceapi) return;
  try {
    faceapi.nets.tinyFaceDetector.dispose();
    faceapi.nets.faceLandmark68TinyNet.dispose();
    faceapi.nets.faceRecognitionNet.dispose();
    const tf = faceapi.tf as unknown as { removeBackend?: (name: string) => void };
    tf.removeBackend?.('webgl');
  } catch (err) {
    console.warn('Could not free face recognition', err);
  }
}

/** Load face-api and its three small models, or null when they aren't installed. */
export function loadFaceApi(): Promise<FaceApi | null> {
  ready ??= (async () => {
    try {
      const probe = await fetch(`${MODEL_URL}/face_recognition_model-weights_manifest.json`);
      if (!probe.ok || !(probe.headers.get('content-type') ?? '').includes('json')) return null;
      const faceapi = await import('@vladmandic/face-api');
      // The bundled TensorFlow.js: its typings leave these out.
      const tf = faceapi.tf as unknown as {
        setBackend: (name: string) => Promise<boolean>;
        ready: () => Promise<void>;
      };
      if (!(await tf.setBackend('webgl').catch(() => false))) await tf.setBackend('cpu');
      await tf.ready();
      await Promise.all([
        faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
        faceapi.nets.faceLandmark68TinyNet.loadFromUri(MODEL_URL),
        faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
      ]);
      return faceapi;
    } catch (err) {
      console.error('Face recognition could not start', err);
      ready = null;
      return null;
    }
  })();
  return ready;
}

/** Faces in one photo (or a video's thumbnail is skipped: photos only). */
export async function facesIn(faceapi: FaceApi, item: MediaItem): Promise<FoundFace[]> {
  const bitmap = await decodeScaled(item.blob, item.width, item.height, 720);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0);
  bitmap.close?.();
  const found = await faceapi
    .detectAllFaces(
      canvas,
      new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.45 }),
    )
    .withFaceLandmarks(true)
    .withFaceDescriptors();
  return found
    .filter((f) => f.detection.box.width >= 28)
    .map((f) => ({
      box: {
        x: f.detection.box.x / canvas.width,
        y: f.detection.box.y / canvas.height,
        w: f.detection.box.width / canvas.width,
        h: f.detection.box.height / canvas.height,
      },
      vector: f.descriptor,
    }));
}

/** A small square picture of a face, as an object URL. */
export async function faceThumb(
  item: MediaItem,
  box: FoundFace['box'],
  size = 96,
): Promise<string | null> {
  try {
    const bitmap = await decodeScaled(item.blob, item.width, item.height, 720);
    const cx = (box.x + box.w / 2) * bitmap.width;
    const cy = (box.y + box.h / 2) * bitmap.height;
    const side = Math.max(box.w * bitmap.width, box.h * bitmap.height) * 1.5;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    c.getContext('2d')!.drawImage(
      bitmap,
      cx - side / 2,
      cy - side / 2,
      side,
      side,
      0,
      0,
      size,
      size,
    );
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.85));
    return blob ? URL.createObjectURL(blob) : null;
  } catch {
    return null;
  }
}
