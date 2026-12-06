import { categoryOf } from '#lib/garments/filter.ts';
import { GARMENT_CATEGORIES, type Garment } from '#lib/garments/types.ts';
import { garmentLabel } from '#lib/garments/label.ts';
import type { TranslationKey } from '#lib/i18n/translations.ts';

/** Only pieces you wear (wardrobe) or are deciding on (trying) are offered. A piece already in
 *  the outfit stays, even if it has since gone, so it can be taken out. */
export function pickable(garments: Garment[], selected: ReadonlySet<string>): Garment[] {
  return garments.filter(
    (g) => g.place === 'wardrobe' || g.place === 'trying' || selected.has(g.id)
  );
}

/** Categories of the offered pieces, in the wardrobe's category order. */
export function pickCategories(offered: Garment[]): string[] {
  const present = new Set(offered.map(categoryOf));
  return GARMENT_CATEGORIES.filter((c) => present.has(c));
}

/** By category (empty: all) and by text over the label and brand. */
export function filterPick(
  offered: Garment[],
  category: string,
  query: string,
  translate: (key: TranslationKey) => string
): Garment[] {
  const q = query.trim().toLowerCase();
  return offered.filter(
    (g) =>
      (!category || categoryOf(g) === category) &&
      (!q ||
        garmentLabel(g, translate).toLowerCase().includes(q) ||
        (g.brand?.toLowerCase().includes(q) ?? false))
  );
}
