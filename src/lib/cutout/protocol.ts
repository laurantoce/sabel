import type { CutoutMode } from './labels.ts';

export interface CutoutRequest {
  id: number;
  file: Blob;
  mode: CutoutMode;
}

/** `progress` (0..1) while the model downloads the first time, then `blob` or `error`. */
export interface CutoutReply {
  id: number;
  progress?: number;
  blob?: Blob;
  error?: CutoutError;
}

export type CutoutError = 'download' | 'memory' | 'notFound' | 'failed';
