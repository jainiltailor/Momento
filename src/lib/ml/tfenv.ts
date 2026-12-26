/**
 * Transformers.js settings shared by Momento's workers: models only from
 * /models on this server, the ONNX runtime from /ort, nothing from the web.
 */
import { env } from '@huggingface/transformers';

env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = false;
if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmPaths = '/ort/';

/** True when /models/<name>/<file> is really there (dev servers answer missing files with the page). */
export async function hasModelFile(name: string, file = 'config.json'): Promise<boolean> {
  try {
    const res = await fetch(`/models/${name}/${file}`);
    return res.ok && (res.headers.get('content-type') ?? '').includes('json');
  } catch {
    return false;
  }
}
