// Everything the cut-out needs is downloaded on first use and cached on the device: nothing
// here is in the first-load bundle or in the APK (lightness budget, decision 0001).
//
// Each model is downloaded only when its mode is first used: `subject` uses U2-Netp (Apache-2.0,
// fp16 weights, ~2.36 MB) for standalone garments; `upper`/`lower`/`full` use `sabel-cutout`
// (Apache-2.0, int8 weights, ~3.84 MB) for worn garments. Served from a CORS-enabled origin
// (GitHub Pages; GitHub release redirects lack Access-Control-Allow-Origin for browser fetch).
// Override with VITE_CUTOUT_MODEL_BASE when testing against a local server.
const MODEL_BASE = (
  import.meta.env.VITE_CUTOUT_MODEL_BASE || 'https://laurantoce.github.io/sabel/cutout'
).replace(/\/$/, '');

export const CUTOUT_ASSETS_URL = {
  /** Official U2-Netp (Apache-2.0) compressed to fp16 weights (~2.36 MB). */
  subject: `${MODEL_BASE}/u2netp-fp16.onnx`,
  /** sabel-cutout MobileNetV3 Large (Apache-2.0) compressed to int8 weights (~3.84 MB). */
  garments: `${MODEL_BASE}/sabel-garments-int8.onnx`,
  /** Base of the ONNX Runtime web files; keep the version equal to package.json. */
  runtime: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist'
};

export type ModelKind = 'subject' | 'garments';

/** Files taken from `CUTOUT_ASSETS_URL.runtime`: the loader and the single-thread WASM binary.
 *  vite.config.ts builds ONNX Runtime without them (`onnxruntime-web-use-extern-wasm`), so the
 *  14 MB binary is never copied into the app. Multi-thread needs cross-origin isolation: later. */
export const RUNTIME_MJS = 'ort-wasm-simd-threaded.mjs';
export const RUNTIME_WASM = 'ort-wasm-simd-threaded.wasm';

/** Download sizes, for the progress bar (the servers may compress, so their lengths are no use). */
export const EXPECTED_BYTES = {
  subject: 2_363_650,
  garments: 3_838_915,
  wasm: 14_848_852 + 24_738
};

/** Cache API bucket holding the downloaded assets; bump the name when the files change. */
export const CACHE_NAME = 'sabel-cutout-v2';

/** Both models take a 320×320 square normalized with the ImageNet mean and std. */
export const MODEL_SIZE = 320;

/** Cut-outs are stored at the same size as photos (`savePhoto` keeps a WebP this small as it is). */
export const MAX_SIDE = 1600;
