import { keptDays } from '#lib/garments/past.ts';
import type { Garment } from '#lib/garments/types.ts';

/** Bought and still kept, wherever it lives. */
export function isOwned(g: Pick<Garment, 'place'>): boolean {
  return g.place === 'wardrobe' || g.place === 'home';
}

export interface BrandStats {
  name: string;
  /** Pieces still kept, wherever they live. */
  owned: number;
  spent: number;
  gone: number;
  /** Average days gone pieces were kept, when known. */
  averageKeptDays: number | null;
}

/** One row per brand, most pieces first; brands seen only among past pieces come last. */
export function brandStats(garments: Garment[]): BrandStats[] {
  const groups = new Map<string, Garment[]>();
  for (const g of garments) {
    const name = g.brand?.trim();
    if (!name || g.place === 'trying') continue;
    const key = name.toLowerCase();
    groups.set(key, [...(groups.get(key) ?? []), g]);
  }
  return [...groups.values()]
    .map((pieces) => {
      const owned = pieces.filter(isOwned);
      const gone = pieces.filter((g) => g.place === 'gone');
      const kept = gone.map(keptDays).filter((d): d is number => d !== null);
      return {
        name: mostCommon(pieces.map((g) => g.brand!.trim())),
        owned: owned.length,
        spent: owned.reduce((sum, g) => sum + (g.purchasePrice ?? 0), 0),
        gone: gone.length,
        averageKeptDays: kept.length ? kept.reduce((a, b) => a + b, 0) / kept.length : null
      };
    })
    .sort((a, b) => b.owned - a.owned || b.gone - a.gone || a.name.localeCompare(b.name));
}

/** The spelling used most often, so "uniqlo" and "Uniqlo" show as one brand. */
function mostCommon(names: string[]): string {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}
