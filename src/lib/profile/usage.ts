import { categoryOf } from '#lib/garments/filter.ts';
import type { Garment } from '#lib/garments/types.ts';

/** Rarely put in an outfit on purpose, so they would only distort the numbers. */
const UNSTYLED = new Set(['underwear', 'swimwear']);

/** In how many saved outfits each piece is, from the rows of `outfit_garments`. */
export function outfitCounts(links: { garment_id: string }[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { garment_id } of links) counts.set(garment_id, (counts.get(garment_id) ?? 0) + 1);
  return counts;
}

/** When a piece joined the wardrobe, as far as we know. */
export function ownedSince(garment: Garment): string {
  return garment.purchaseDate ?? garment.createdAt;
}

/** How the owned pieces are used, where "used" means "in a saved outfit". */
export function wardrobeUsage(garments: Garment[], counts: Map<string, number>) {
  const counted = garments.filter((g) => g.place === 'wardrobe' && !UNSTYLED.has(categoryOf(g)));

  /** Longest owned first. */
  const unused = counted
    .filter((g) => !counts.has(g.id))
    .sort((a, b) => ownedSince(a).localeCompare(ownedSince(b)));

  const versatile = counted
    .flatMap((garment) => {
      const count = counts.get(garment.id);
      return count ? [{ garment, count }] : [];
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 3);

  // Same type and same color: a hint worth a look, not proof that one is superfluous.
  const alike = new Map<string, Garment[]>();
  for (const garment of counted) {
    const type = garment.subType?.trim().toLowerCase();
    if (!type || type === 'other' || !garment.colorName) continue;
    const key = `${type}|${garment.colorName}`;
    alike.set(key, [...(alike.get(key) ?? []), garment]);
  }
  const duplicates = Array.from(alike, ([key, pieces]) => ({ key, pieces }))
    .filter((group) => group.pieces.length > 1)
    .sort((a, b) => b.pieces.length - a.pieces.length);

  return {
    total: counted.length,
    used: counted.length - unused.length,
    unused,
    versatile,
    duplicates
  };
}
