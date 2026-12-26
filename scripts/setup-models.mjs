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

// face-api (MIT) ships its models in the npm package: copied, not downloaded.
const FACEAPI_SRC = join(root, 'node_modules/@vladmandic/face-api/model');
const FACEAPI_DST = join(root, 'public/models/faceapi');
const FACEAPI_MODELS = [
  'tiny_face_detector_model',
  'face_landmark_68_tiny_model',
  'face_recognition_model',
];

const ORT_SRC = join(root, 'node_modules/onnxruntime-web/dist');
const ORT_DST = join(root, 'public/ort');

// Whisper base (MIT licence), quantised, for speech captions. About 75 MB, downloaded once.
const WHISPER = 'https://huggingface.co/Xenova/whisper-base/resolve/main';
const WHISPER_DST = join(root, 'public/models/whisper-base');
const WHISPER_FILES = [
  'config.json',
  'generation_config.json',
  'preprocessor_config.json',
  'tokenizer.json',
  'tokenizer_config.json',
  'special_tokens_map.json',
  'added_tokens.json',
  'normalizer.json',
  'vocab.json',
  'merges.txt',
  'onnx/encoder_model_quantized.onnx',
  'onnx/decoder_model_merged_quantized.onnx',
];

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

/** The ONNX runtime for Transformers.js (speech captions), served locally instead of from a CDN. */
async function copyOrt() {
  await mkdir(ORT_DST, { recursive: true });
  const { readdir } = await import('node:fs/promises');
  const files = (await readdir(ORT_SRC)).filter((f) =>
    /^ort-wasm-simd-threaded.*\.(m?js|wasm)$/.test(f),
  );
  for (const file of files) await copyFile(join(ORT_SRC, file), join(ORT_DST, file));
  console.log(`[setup-models] ONNX runtime copied to public/ort (${files.length} files)`);
}

/** Face models for "Find people". */
async function copyFaceApi() {
  await mkdir(FACEAPI_DST, { recursive: true });
  for (const m of FACEAPI_MODELS)
    for (const ext of ['-weights_manifest.json', '.bin'])
      await copyFile(join(FACEAPI_SRC, m + ext), join(FACEAPI_DST, m + ext));
  console.log('[setup-models] face recognition models copied to public/models/faceapi');
}

/** ffmpeg.wasm core, used only by browsers without WebCodecs video encoding. */
async function copyFfmpeg() {
  await mkdir(FFMPEG_DST, { recursive: true });
  for (const file of FFMPEG_FILES) await copyFile(join(FFMPEG_SRC, file), join(FFMPEG_DST, file));
  console.log('[setup-models] ffmpeg.wasm core copied to public/ffmpeg');
}

async function downloadModel({ name, url, dst, minSize }) {
  if (!force && (await exists(dst))) {
    console.log(`[setup-models] ${name} already present`);
    return;
  }
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const bytes = new Uint8Array(await res.arrayBuffer());
  if (bytes.length < (minSize ?? 100_000)) throw new Error(`unexpected size ${bytes.length}`);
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
try {
  await copyFaceApi();
} catch (err) {
  console.warn(`[setup-models] Could not copy the face recognition models: ${err.message}`);
}
try {
  await copyOrt();
} catch (err) {
  console.warn(`[setup-models] Could not copy the ONNX runtime: ${err.message}`);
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

// Hugging Face models for Transformers.js: many small files. Files already present are skipped.
const HF_MODELS = [
  {
    name: 'speech model',
    base: WHISPER,
    dst: WHISPER_DST,
    files: WHISPER_FILES,
    feature: 'Speech captions',
  },
  {
    // MODNet (Apache 2.0), quantised, about 7 MB: cut-outs of people.
    name: 'cut-out model',
    base: 'https://huggingface.co/Xenova/modnet/resolve/main',
    dst: join(root, 'public/models/modnet'),
    files: ['config.json', 'preprocessor_config.json', 'onnx/model_quantized.onnx'],
    feature: 'Cut-outs',
  },
  {
    // BiRefNet lite (MIT), half precision, about 115 MB: cut-outs of any subject (temples,
    // food, pets, things) for story effects. Optional: without it Momento finds the subject
    // by how it stands out from the photo's edges.
    name: 'subject model',
    base: 'https://huggingface.co/onnx-community/BiRefNet_lite/resolve/main',
    dst: join(root, 'public/models/birefnet'),
    files: ['config.json', 'preprocessor_config.json', 'onnx/model_fp16.onnx'],
    feature: 'Sharper story cut-outs (optional)',
  },
];
for (const m of HF_MODELS) {
  let ok = true;
  for (const file of m.files) {
    try {
      await downloadModel({
        name: `${m.name} (${file})`,
        url: `${m.base}/${file}`,
        dst: join(m.dst, file),
        minSize: file.endsWith('.onnx') ? 1_000_000 : 2,
      });
    } catch (err) {
      ok = false;
      console.warn(`[setup-models] Could not download ${m.name} file ${file} (${err.message}).`);
    }
  }
  if (!ok)
    console.warn(
      `[setup-models] ${m.feature} stay off until the ${m.name} is complete. Retry: npm run setup:models`,
    );
}
