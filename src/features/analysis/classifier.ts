import type { ImageClassifier } from '@mediapipe/tasks-vision';
import { fetchModel, WASM_PATH } from './faces.ts';

/** A label from the ImageNet classes, e.g. "seashore" or "espresso". */
export interface Label {
  name: string;
  score: number;
}

const MODEL_PATH = '/models/efficientnet_lite0.tflite';

let classifier: Promise<ImageClassifier | null> | null = null;

/**
 * The on-device image classifier (EfficientNet-Lite0, 1,000 ImageNet
 * classes), loaded once. Resolves to null when the model isn't installed;
 * captions then use colour cues only.
 */
/** Close the classifier; it loads again on next use (see lib/memory.ts). */
export async function unloadClassifier(): Promise<void> {
  const c = classifier;
  classifier = null;
  (await c?.catch(() => null))?.close();
}

export function loadClassifier(): Promise<ImageClassifier | null> {
  classifier ??= (async () => {
    try {
      const model = await fetchModel(MODEL_PATH);
      if (!model) return null;
      const { ImageClassifier, FilesetResolver } = await import('@mediapipe/tasks-vision');
      const fileset = await FilesetResolver.forVisionTasks(WASM_PATH);
      return await ImageClassifier.createFromOptions(fileset, {
        baseOptions: { modelAssetBuffer: model, delegate: 'CPU' },
        runningMode: 'IMAGE',
        maxResults: 5,
        scoreThreshold: 0.08,
      });
    } catch (err) {
      console.warn('Image classification is unavailable:', err);
      return null;
    }
  })();
  return classifier;
}

/** Top labels for an image, or null when the classifier isn't available. */
export async function classify(image: ImageBitmap | HTMLCanvasElement): Promise<Label[] | null> {
  const c = await loadClassifier();
  if (!c) return null;
  try {
    const result = c.classify(image);
    return (result.classifications[0]?.categories ?? []).map((cat) => ({
      name: (cat.categoryName || cat.displayName || '').toLowerCase(),
      score: Math.round(cat.score * 1000) / 1000,
    }));
  } catch {
    return null;
  }
}
