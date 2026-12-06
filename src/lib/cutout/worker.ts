/// <reference lib="webworker" />
// Runs the whole cut-out off the main thread: download, model, inference and pixel work.
import { loadAsset } from './assets.ts';
import {
  CUTOUT_ASSETS_URL,
  EXPECTED_BYTES,
  MAX_SIDE,
  MODEL_SIZE,
  RUNTIME_MJS,
  RUNTIME_WASM
} from './config.ts';
import { modeClasses, type CutoutMode } from './labels.ts';
import {
  argmaxLabels,
  boundingBox,
  coverage,
  cropWithAlpha,
  keepMainRegions,
  maskFromLabels,
  softenMask,
  toTensorData,
  upsampleMask
} from './mask.ts';
import type { CutoutError, CutoutReply, CutoutRequest } from './protocol.ts';

type Ort = typeof import('onnxruntime-web/wasm');
type Session = import('onnxruntime-web/wasm').InferenceSession;

/** A part covering less of the photo than this is taken as "not in the picture". */
const MIN_COVERAGE = 0.005;

let ready: Promise<{ ort: Ort; session: Session }> | undefined;

function load(onProgress: (fraction: number) => void) {
  ready ??= (async () => {
    const received = { model: 0, wasm: 0 };
    const report = () =>
      onProgress(
        Math.min(1, (received.model + received.wasm) / (EXPECTED_BYTES.model + EXPECTED_BYTES.wasm))
      );
    const [ort, mjs, wasm, model] = await Promise.all([
      import('onnxruntime-web/wasm'),
      loadAsset(`${CUTOUT_ASSETS_URL.runtime}/${RUNTIME_MJS}`),
      loadAsset(`${CUTOUT_ASSETS_URL.runtime}/${RUNTIME_WASM}`, (n) => {
        received.wasm = n;
        report();
      }),
      loadAsset(CUTOUT_ASSETS_URL.model, (n) => {
        received.model = n;
        report();
      })
    ]);
    ort.env.wasm.wasmPaths = {
      mjs: URL.createObjectURL(new Blob([mjs], { type: 'text/javascript' }))
    };
    ort.env.wasm.wasmBinary = wasm;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;
    const session = await ort.InferenceSession.create(new Uint8Array(model), {
      executionProviders: ['wasm']
    });
    return { ort, session };
  })();
  // A failed download must not stick: the next try starts again.
  const attempt = ready;
  attempt.catch(() => {
    if (ready === attempt) ready = undefined;
  });
  return attempt;
}

async function cutOut(file: Blob, mode: CutoutMode, onProgress: (f: number) => void) {
  const { ort, session } = await load(onProgress);

  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;

  const small = new OffscreenCanvas(MODEL_SIZE, MODEL_SIZE);
  const sctx = small.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(bitmap, 0, 0, MODEL_SIZE, MODEL_SIZE);
  bitmap.close();
  const input = toTensorData(sctx.getImageData(0, 0, MODEL_SIZE, MODEL_SIZE).data, MODEL_SIZE);

  const outputs = await session.run({
    [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, MODEL_SIZE, MODEL_SIZE])
  });
  const logits = outputs[session.outputNames[0]];
  const [, classes, h, w] = logits.dims;
  const labels = argmaxLabels(logits.data as Float32Array, classes, w, h);

  let mask = maskFromLabels(labels, modeClasses(mode));
  if (mode !== 'subject') mask = keepMainRegions(mask, w, h);
  if (coverage(mask) < MIN_COVERAGE) throw new Error('notFound');

  const alpha = softenMask(upsampleMask(mask, w, h, width, height), width, height);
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
