import { bagBrandKey, bagMaker } from '#lib/garments/bags.ts';
import type { AppLanguage } from '#lib/i18n/language.ts';
import type { Garment } from '#lib/garments/types.ts';
import { isOwned } from './brands.ts';

const stampInks = ['#9c3b22', '#2c4672', '#3b6046', '#6d3a5c'];

/** Distinct brands, as first written, sorted by name; bags without a brand come last. */
export function bagBrands(bags: Garment[], language: AppLanguage): { key: string; name: string }[] {
  const names = new Map<string, string>();
  for (const bag of bags) {
    const key = bagBrandKey(bag.brand);
    if (!names.has(key)) names.set(key, bag.brand?.trim() ?? '');
  }
  const collator = new Intl.Collator(language, { sensitivity: 'base' });
  return Array.from(names, ([key, name]) => ({ key, name })).sort(
    (a, b) => Number(!a.key) - Number(!b.key) || collator.compare(a.name, b.name)
  );
}

/** What counts as hers: brands of bags that are owned, not just being tried out. */
export function ownedBagBrands(bags: Garment[], language: AppLanguage) {
  return bagBrands(bags.filter(isOwned), language).filter(({ key }) => key);
}

/** One stamp per owned brand: the date of its first bag, and an ink that never changes. */
export function bagStamps(bags: Garment[], language: AppLanguage) {
  return ownedBagBrands(bags, language).map(({ key, name }) => {
    const maker = bagMaker(key, language);
    const [firstPurchase] = bags
      .flatMap((bag) =>
        isOwned(bag) && bag.purchaseDate && bagBrandKey(bag.brand) === key ? [bag.purchaseDate] : []
      )
      .sort();
    const hash = Array.from(key).reduce((sum, char) => sum + char.charCodeAt(0), 0);
    return {
      key,
      name,
      maker,
      firstPurchase,
      ink: maker?.ink ?? stampInks[hash % stampInks.length]
    };
  });
}
