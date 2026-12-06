/** Where a piece is. Only the wardrobe and pieces being tried on are styled into outfits. */
export const GARMENT_PLACES = ['wardrobe', 'trying', 'home', 'gone'] as const;
export type GarmentPlace = (typeof GARMENT_PLACES)[number];
export const GONE_HOW = ['sold', 'donated', 'gifted', 'thrown'] as const;
export type GoneHow = (typeof GONE_HOW)[number];

// Grouped like standard fashion-retail taxonomies: main garments first, then outerwear,
// then specialty apparel, then shoes and accessories.
export const GARMENT_CATEGORIES = [
  'top',
  'bottom',
  'dress',
  'outerwear',
  'activewear',
  'underwear',
  'swimwear',
  'shoes',
  'accessory',
  'other'
] as const;

export interface MaterialEntry {
  name: string;
  pct: number | null;
}

export interface Garment {
  id: string;
  /** The piece's own name; empty when it has none. */
  name: string;
  category: string;
  subType: string | null;
  colorHex: string | null;
  colorName: string | null;
  brand: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  /** Photo file name, for `photoUrl`. */
  imagePath: string | null;
  sourceUrl: string | null;
  notes: string | null;
  occasion: string | null;
  material: MaterialEntry[];
  place: GarmentPlace;
  /** For gone pieces: when and how they left. */
  goneOn: string | null;
  goneHow: GoneHow | null;
  favorite: boolean;
  createdAt: string;
}

/** What the garment form writes. `place` is left out to keep a piece where it is. */
export interface GarmentInput {
  name: string;
  category: string;
  subType: string | null;
  colorHex: string | null;
  colorName: string | null;
  brand: string | null;
  purchaseDate: string | null;
  purchasePrice: number | null;
  notes: string | null;
  material: MaterialEntry[];
  imagePath: string | null;
  place?: GarmentPlace;
}

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);

function materials(v: unknown): MaterialEntry[] {
  if (typeof v !== 'string' || !v) return [];
  try {
    const parsed: unknown = JSON.parse(v);
    return Array.isArray(parsed)
      ? parsed
          .filter((m) => m && typeof m.name === 'string')
          .map((m) => ({ name: m.name, pct: m.pct ?? null }))
      : [];
  } catch {
    return [];
  }
}

/** A row of the `garments` table as the UI uses it. */
export function garmentFromRow(row: Record<string, unknown>): Garment {
  const place = GARMENT_PLACES.find((p) => p === row.place) ?? 'wardrobe';
  return {
    id: String(row.id),
    name: text(row.name) ?? '',
    category: String(row.category),
    subType: text(row.sub_type),
    colorHex: text(row.color_hex),
    colorName: text(row.color_name),
    brand: text(row.brand),
    purchaseDate: text(row.purchase_date),
    purchasePrice: typeof row.purchase_price === 'number' ? row.purchase_price : null,
    imagePath: text(row.image_path),
    sourceUrl: text(row.source_url),
    notes: text(row.notes),
    occasion: text(row.occasion),
    material: materials(row.material),
    place,
    goneOn: text(row.gone_on),
    goneHow: GONE_HOW.find((h) => h === row.gone_how) ?? null,
    favorite: row.favorite === 1 || row.favorite === true,
    createdAt: String(row.created_at)
  };
}
