/** Classes of `sabel-garments-int8.onnx` (`sabel-cutout/labels.py`), indexed by class id. */
export const LABELS = ['rest', 'top', 'outer', 'bottom', 'dress', 'shoes'] as const;

export type Label = (typeof LABELS)[number];

/** "No background" (`subject`) runs the standalone saliency model (U2-Netp); the others run
 *  `sabel-cutout` to keep one kind of worn garment. */
export type CutoutMode = 'subject' | 'upper' | 'lower' | 'full';

export const CUTOUT_MODES: readonly CutoutMode[] = ['subject', 'upper', 'lower', 'full'];

const ALL_GARMENTS: Label[] = ['top', 'outer', 'bottom', 'dress', 'shoes'];

const GARMENT: Record<Exclude<CutoutMode, 'subject'>, Label[]> = {
  upper: ['top', 'outer'],
  lower: ['bottom'],
  full: ALL_GARMENTS
};

/** Class ids kept by a mode in the garment-parsing model. */
export function modeClasses(mode: CutoutMode): Set<number> {
  const ids = mode === 'subject' ? ALL_GARMENTS : GARMENT[mode];
  return new Set(ids.map((l) => LABELS.indexOf(l)));
}
