// Everything the cut-out needs is downloaded on first use and cached on the device: nothing
// here is in the first-load bundle or in the APK (lightness budget, decision 0001).
//
// For now the model comes from Hugging Face and the ONNX Runtime files from jsDelivr, pinned to
// the installed onnxruntime-web version. At release both move to Sabel's GitHub release assets
// (one base URL), so a build never depends on a third-party host staying put.
export const CUTOUT_ASSETS_URL = {
  /** Xenova/segformer_b0_clothes, int8 (~4 MB). */
  model:
    'https://huggingface.co/Xenova/segformer_b0_clothes/resolve/main/onnx/model_quantized.onnx',
  /** Base of the ONNX Runtime web files; keep the version equal to package.json. */
  runtime: 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.1/dist'
};

/** Files taken from `CUTOUT_ASSETS_URL.runtime`: the loader and the single-thread WASM binary.
 *  vite.config.ts builds ONNX Runtime without them (`onnxruntime-web-use-extern-wasm`), so the
 *  14 MB binary is never copied into the app. Multi-thread needs cross-origin isolation: later. */
export const RUNTIME_MJS = 'ort-wasm-simd-threaded.mjs';
export const RUNTIME_WASM = 'ort-wasm-simd-threaded.wasm';

/** Download sizes, for the progress bar (the servers may compress, so their lengths are no use). */
export const EXPECTED_BYTES = { model: 4_384_537, wasm: 14_848_852 + 24_738 };

/** Cache API bucket holding the downloaded assets; bump the name when the files change. */
export const CACHE_NAME = 'sabel-cutout-v1';

/** The model sees this many pixels per side (the processor of the model squashes to a square). */
export const MODEL_SIZE = 512;

/** Cut-outs are stored at the same size as photos (`savePhoto` keeps a WebP this small as it is). */
export const MAX_SIDE = 1600;
