import { COLOR_PALETTE } from '#lib/garments/colors.ts';
import { MATERIALS } from '#lib/garments/form.ts';
import type { FormValues } from '#lib/garments/form.ts';
import { findGarmentType } from '#lib/garments/garment-types.ts';
import type { GarmentAnalysis } from './parse.ts';

/** What the AI could fill in on the garment form, and how many fields that is. Only what the
 *  AI is sure of is set; the rest of the form is left as the user has it. */
export function garmentPatch(
  a: GarmentAnalysis,
  currentCategory: string
): { patch: Partial<FormValues>; count: number } {
  const patch: Partial<FormValues> = {};
  let count = 0;
  const set = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    patch[key] = value;
    count++;
  };

  if (a.name) set('name', a.name);
  if (a.brand) set('brand', a.brand);
  const type = findGarmentType(a.subType);
  if (type || a.category || a.subType) {
    patch.category = type?.category ?? a.category ?? currentCategory;
    patch.subType = type?.type ?? a.subType ?? '';
    count++;
  }
  if (a.notes) set('notes', a.notes);
  if (a.purchasePrice !== null) set('purchasePrice', String(a.purchasePrice));
  const color = COLOR_PALETTE.find((c) => c.name.toLowerCase() === a.colorName?.toLowerCase());
  if (color) {
    patch.colorHex = color.hex;
    patch.colorName = color.name;
    count++;
  }
  if (a.material.length) {
    const seen = new Set<string>();
    const materials = a.material
      .map((m) => ({
        name: (MATERIALS as readonly string[]).includes(m.name) ? m.name : 'other',
        pct: m.pct
      }))
      .filter((m) => !seen.has(m.name) && seen.add(m.name));
    set('materials', materials);
  }
  return { patch, count };
}
