import { findGarmentType } from './garment-types.ts';
import { GARMENT_PLACES, type Garment, type GarmentPlace } from './types.ts';

export function parsePlace(value: string | null): GarmentPlace {
  return GARMENT_PLACES.find((p) => p === value) ?? 'wardrobe';
}

/** The type decides, so a hoodie saved as outerwear still shows under tops. */
export function categoryOf(g: Garment): string {
  return findGarmentType(g.subType)?.category ?? g.category;
}

export function inCategory(garments: Garment[], category: string | null): Garment[] {
  return category ? garments.filter((g) => categoryOf(g) === category) : garments;
}

/** One place at a time, optionally one brand (case-insensitive). */
export function inPlace(garments: Garment[], place: GarmentPlace, brand: string | null): Garment[] {
  const wanted = brand?.trim().toLowerCase();
  return garments.filter(
    (g) => g.place === place && (!wanted || g.brand?.trim().toLowerCase() === wanted)
  );
}

/** The places that hold something, plus the current one; the wardrobe is always there. */
export function placeCounts(garments: Garment[], current: GarmentPlace) {
  const counts = new Map<GarmentPlace, number>();
  for (const g of garments) counts.set(g.place, (counts.get(g.place) ?? 0) + 1);
  return GARMENT_PLACES.filter((p) => p === 'wardrobe' || counts.get(p) || p === current).map(
    (place) => ({ place, count: counts.get(place) ?? 0 })
  );
}
