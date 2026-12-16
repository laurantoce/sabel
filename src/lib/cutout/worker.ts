/// <reference lib="webworker" />
// Runs the whole cut-out off the main thread: download, model, inference and pixel work.
import { loadAsset } from './assets.ts';
import {
  CUTOUT_ASSETS_URL,
  EXPECTED_BYTES,
  MAX_SIDE,
  MODEL_SIZE,
  RUNTIME_MJS,
  RUNTIME_WASM,
  type ModelKind
} from './config.ts';
import { modeClasses, type CutoutMode } from './labels.ts';
import {
  alphaCoverage,
  argmaxLabels,
  boundingBox,
  cropWithAlpha,
  keepMainRegions,
  maskFromLabels,
  placeMask,
  saliencyMask,
  softenMask,
  toTensorData,
  upsampleAlpha,
  upsampleMask,
  zoomBox
} from './mask.ts';
import type { CutoutError, CutoutReply, CutoutRequest } from './protocol.ts';

type Ort = typeof import('onnxruntime-web/wasm');
type Session = import('onnxruntime-web/wasm').InferenceSession;

/** A part covering less of the photo than this is taken as "not in the picture". */
const MIN_COVERAGE = 0.005;

let runtimeReady: Promise<Ort> | undefined;
let runtimeLoaded = false;
const sessions: Partial<Record<ModelKind, Promise<Session>>> = {};

function loadRuntime(onWasmBytes: (loaded: number) => void): Promise<Ort> {
  if (runtimeReady) return runtimeReady;
  const attempt = (async () => {
    const [ort, mjs, wasm] = await Promise.all([
      import('onnxruntime-web/wasm'),
      loadAsset(`${CUTOUT_ASSETS_URL.runtime}/${RUNTIME_MJS}`),
      loadAsset(`${CUTOUT_ASSETS_URL.runtime}/${RUNTIME_WASM}`, onWasmBytes)
    ]);
    ort.env.wasm.wasmPaths = {
      mjs: URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' }))
    };
    ort.env.wasm.wasmBinary = wasm;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    runtimeLoaded = true;
    return ort;
  })();
  runtimeReady = attempt;
  // A failed download must not stick: the next try starts again.
  attempt.catch(() => {
    if (runtimeReady === attempt) runtimeReady = undefined;
  });
  return attempt;
}

function load(kind: ModelKind, onProgress: (fraction: number) => void) {
  const received = { model: 0, wasm: 0 };
  const total = EXPECTED_BYTES[kind] + (runtimeLoaded ? 0 : EXPECTED_BYTES.wasm);
  const report = () => onProgress(Math.min(1, (received.model + received.wasm) / total));

  const ortPromise = loadRuntime((n) => {
    received.wasm = n;
    report();
  });

  if (!sessions[kind]) {
    const attempt = (async () => {
      // Download the model and the runtime in parallel on first use.
      const [ort, model] = await Promise.all([
        ortPromise,
        loadAsset(CUTOUT_ASSETS_URL[kind], (n) => {
          received.model = n;
          report();
        })
      ]);
      return ort.InferenceSession.create(new Uint8Array(model), {
        executionProviders: ['wasm']
      });
    })();
    sessions[kind] = attempt;
    attempt.catch(() => {
      if (sessions[kind] === attempt) delete sessions[kind];
    });
  }

  return Promise.all([ortPromise, sessions[kind]!]).then(([ort, session]) => ({ ort, session }));
}

async function runOnCrop(
  session: Session,
  ort: Ort,
  source: OffscreenCanvas,
  sx: number,
  sy: number,
  sw: number,
  sh: number
) {
  const small = new OffscreenCanvas(MODEL_SIZE, MODEL_SIZE);
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(source, sx, sy, sw, sh, 0, 0, MODEL_SIZE, MODEL_SIZE);
  const input = toTensorData(sctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data, MODEL_SIZE);
  const outputs = await session.run({
    [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, MODEL_SIZE, MODEL_SIZE])
  });
  return outputs[session.outputNames[0]];
}

async function cutOut(file: Blob, mode: CutoutMode, onProgress: (f: number) => void) {
  const kind: ModelKind = mode === 'subject' ? 'subject' : 'garments';
  const { ort, session } = await load(kind, onProgress);

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const pixels = ctx.getImageData(0, 0, width, height).data;

  let alpha: Uint8Array;
  if (kind === 'subject') {
    const out = await runOnCrop(session, ort, canvas, 0, 0, width, height);
    const h = out.dims[out.dims.length - 2];
    const w = out.dims[out.dims.length - 1];
    const sal = saliencyMask(out.data as Float32Array, w, h);
    if (alphaCoverage(sal) < MIN_COVERAGE) throw new Error('notFound');
    // U2-Netp outputs a soft 320×320 matte; steepening around 0.5 clears faint background haze.
    alpha = softenMask(upsampleAlpha(sal, w, h, width, height), width, height, 2.5, 0);
  } else {
    const first = await runOnCrop(session, ort, canvas, 0, 0, width, height);
    const [, classes, h, w] = first.dims;
    const firstLabels = argmaxLabels(first.data as Float32Array, classes, w, h);
    const zoom = zoomBox(firstLabels, w, h, width, height);
    if (zoom) {
      // Second, closer look around the detected garments for sharper separation.
      const second = await runOnCrop(session, ort, canvas, zoom.x, zoom.y, zoom.width, zoom.height);
      const [, c2, h2, w2] = second.dims;
      const labels2 = argmaxLabels(second.data as Float32Array, c2, w2, h2);
      const mask2 = keepMainRegions(maskFromLabels(labels2, modeClasses(mode)), w2, h2);
      alpha = placeMask(upsampleMask(mask2, w2, h2, zoom.width, zoom.height), zoom, width, height);
    } else {
      const mask = keepMainRegions(maskFromLabels(firstLabels, modeClasses(mode)), w, h);
      alpha = upsampleMask(mask, w, h, width, height);
    }
    if (alphaCoverage(alpha) < MIN_COVERAGE) throw new Error('notFound');
    alpha = softenMask(alpha, width, height);
  }

  const box = boundingBox(alpha, width, height);
  if (!box) throw new Error('notFound');
  const out = new OffscreenCanvas(box.width, box.height);
  out
    .getContext('2d')!
    .putImageData(
      new ImageData(cropWithAlpha(pixels, alpha, width, box), box.width, box.height),
      0,
      0
    );
  return out.convertToBlob({ type: 'image/webp', quality: 0.85 });
}

function failure(e: unknown): CutoutError {
  if (e instanceof Error && e.message === 'notFound') return 'notFound';
  if (e instanceof RangeError || /memory|alloc/i.test(String(e))) return 'memory';
  // fetch() rejects with a TypeError when offline.
  if (e instanceof TypeError || /download/i.test(String(e))) return 'download';
  return 'failed';
}

self.onmessage = async (event: MessageEvent<CutoutRequest>) => {
  const { id, file, mode } = event.data;
  const reply = (r: Omit<CutoutReply, 'id'>) => self.postMessage({ id, ...r });
  try {
    const blob = await cutOut(file, mode, (progress) => reply({ progress }));
    reply({ blob });
  } catch (e) {
    console.warn('Cut-out failed', e);
    reply({ error: failure(e) });
  }
};
