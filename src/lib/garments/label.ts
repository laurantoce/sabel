import type { TranslationKey } from '#lib/i18n/translations.ts';
import { colorTranslationKey } from './colors.ts';
import { findGarmentType, garmentTypeKey } from './garment-types.ts';

/** What a piece needs to be described, from a garment or a stylist suggestion. */
export interface LabelSource {
  name: string;
  category?: string | null;
  subType?: string | null;
  colorName?: string | null;
  brand?: string | null;
}

/** The piece's own name, or "T-shirt · white · Uniqlo" built from what it is. */
export function garmentLabel(g: LabelSource, translate: (key: TranslationKey) => string): string {
  if (g.name.trim()) return g.name.trim();
  const type = findGarmentType(g.subType ?? null);
  const kind = type
    ? translate(garmentTypeKey(type.type))
    : g.subType?.trim() ||
      (g.category ? translate(`category.${g.category}` as TranslationKey) : '');
  const color = g.colorName
    ? translate(colorTranslationKey(g.colorName) as TranslationKey).toLowerCase()
    : '';
  return [kind, color, g.brand?.trim()].filter(Boolean).join(' · ');
}
