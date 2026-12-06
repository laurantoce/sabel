/** `id2label` of Xenova/segformer_b0_clothes (config.json), indexed by class id. */
export const LABELS = [
  'Background',
  'Hat',
  'Hair',
  'Sunglasses',
  'Upper-clothes',
  'Skirt',
  'Pants',
  'Dress',
  'Belt',
  'Left-shoe',
  'Right-shoe',
  'Face',
  'Left-leg',
  'Right-leg',
  'Left-arm',
  'Right-arm',
  'Bag',
  'Scarf'
] as const;

export type Label = (typeof LABELS)[number];

/** "No background" keeps the whole subject; the others keep one kind of worn garment (the old
 *  server modes: `u2net` and `u2net_cloth_seg` upper / lower / full). */
export type CutoutMode = 'subject' | 'upper' | 'lower' | 'full';

export const CUTOUT_MODES: readonly CutoutMode[] = ['subject', 'upper', 'lower', 'full'];

const CLOTHING: Label[] = [
  'Upper-clothes',
  'Skirt',
  'Pants',
  'Dress',
  'Belt',
  'Left-shoe',
  'Right-shoe',
  'Scarf',
  'Hat',
  'Bag'
];

const GARMENT: Record<Exclude<CutoutMode, 'subject'>, Label[]> = {
  upper: ['Upper-clothes'],
  lower: ['Pants', 'Skirt'],
  full: CLOTHING
};

/** Class ids kept by a mode. */
export function modeClasses(mode: CutoutMode): Set<number> {
  const ids = mode === 'subject' ? LABELS.filter((l) => l !== 'Background') : GARMENT[mode];
  return new Set(ids.map((l) => LABELS.indexOf(l)));
}
