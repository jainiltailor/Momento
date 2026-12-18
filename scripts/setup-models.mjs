// Copies the MediaPipe runtime and the ffmpeg.wasm core into public/ and
// downloads the face detection
// model. Runs after `npm ci` / `npm install` (postinstall). It never fails the
// install: without the model, the app simply works without face detection.
//
//   node scripts/setup-models.mjs           copy runtime + download model if missing
//   node scripts/setup-models.mjs --force   download the model again

import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const force = process.argv.includes('--force');

const WASM_SRC = join(root, 'node_modules/@mediapipe/tasks-vision/wasm');
const WASM_DST = join(root, 'public/mediapipe/wasm');
const WASM_FILES = ['vision_wasm_internal.js', 'vision_wasm_internal.wasm'];

const FFMPEG_SRC = join(root, 'node_modules/@ffmpeg/core/dist/esm');
const FFMPEG_DST = join(root, 'public/ffmpeg');
const FFMPEG_FILES = ['ffmpeg-core.js', 'ffmpeg-core.wasm'];

const MODELS = [
  {
    name: 'face detection model',
    url: 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite',
    dst: join(root, 'public/models/blaze_face_short_range.tflite'),
  },
  {
    name: 'image classification model (album captions)',
    url: 'https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite',
    dst: join(root, 'public/models/efficientnet_lite0.tflite'),
  },
];

const exists = async (path) => {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
};

async function copyRuntime() {
  await mkdir(WASM_DST, { recursive: true });
  for (const file of WASM_FILES) await copyFile(join(WASM_SRC, file), join(WASM_DST, file));
  console.log('[setup-models] MediaPipe runtime copied to public/mediapipe/wasm');
}

/** ffmpeg.wasm core, used only by browsers without WebCodecs video encoding. */
async function copyFfmpeg() {
  await mkdir(FFMPEG_DST, { recursive: true });
  for (const file of FFMPEG_FILES) await copyFile(join(FFMPEG_SRC, file), join(FFMPEG_DST, file));
  console.log('[setup-models] ffmpeg.wasm core copied to public/ffmpeg');
}

async function downloadModel({ name, url, dst }) {
  if (!force && (await exists(dst))) {
    console.log(`[setup-models] ${name} already present`);
    return;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < 100_000) throw new Error(`unexpected size ${bytes.length}`);
  await mkdir(dirname(dst), { recursive: true });
  await writeFile(dst, bytes);
  console.log(`[setup-models] ${name} downloaded (${(bytes.length / 1024).toFixed(0)} KB)`);
}

try {
  await copyRuntime();
} catch (err) {
  console.warn(`[setup-models] Could not copy the MediaPipe runtime: ${err.message}`);
}
try {
  await copyFfmpeg();
} catch (err) {
  console.warn(`[setup-models] Could not copy ffmpeg.wasm: ${err.message}`);
}
for (const model of MODELS) {
  try {
    await downloadModel(model);
  } catch (err) {
    console.warn(
      `[setup-models] Could not download the ${model.name} (${err.message}). ` +
        'The app still works without it. Retry: npm run setup:models',
    );
  }
}
