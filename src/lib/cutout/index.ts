import type { CutoutMode } from './labels.ts';
import type { CutoutError, CutoutReply } from './protocol.ts';

export { CUTOUT_MODES, type CutoutMode } from './labels.ts';
export type { CutoutError } from './protocol.ts';

export class CutoutFailure extends Error {
  constructor(readonly code: CutoutError) {
    super(code);
  }
}

let worker: Worker | undefined;
let counter = 0;

/** Removes the background of a photo on the device and resolves to a WebP with alpha, cropped
 *  to what is left. The worker (and, on first use, the model download) starts only here; it
 *  rejects with `CutoutFailure` and leaves the photo as it was. `onProgress` gets 0..1 while the
 *  model downloads for the first time. */
export function removeBackground(
  file: Blob,
  mode: CutoutMode,
  onProgress?: (fraction: number) => void
): Promise<File> {
  worker ??= new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const w = worker;
  const id = ++counter;
  return new Promise((resolve, reject) => {
    const cleanup = () => {
      w.removeEventListener('message', onMessage);
      w.removeEventListener('error', onError);
    };
    const onMessage = (event: MessageEvent<CutoutReply>) => {
      const r = event.data;
      if (r.id !== id) return;
      if (r.progress !== undefined) onProgress?.(r.progress);
      else if (r.blob) {
        cleanup();
        resolve(new File([r.blob], 'cutout.webp', { type: 'image/webp' }));
      } else {
        cleanup();
        reject(new CutoutFailure(r.error ?? 'failed'));
      }
    };
    const onError = () => {
      cleanup();
      worker = undefined;
      reject(new CutoutFailure('failed'));
    };
    w.addEventListener('message', onMessage);
    w.addEventListener('error', onError);
    w.postMessage({ id, file, mode });
  });
}
