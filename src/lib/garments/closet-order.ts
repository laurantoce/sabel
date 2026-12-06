import { COLOR_PALETTE, type PaletteColor } from './colors.ts';
import { findGarmentType, GARMENT_TYPE_GROUPS, type GarmentType } from './garment-types.ts';
import { GARMENT_CATEGORIES, type Garment } from './types.ts';

/** Light neutrals, browns, warm, cool, then greys to black: how a closet is hung. */
const COLOR_ORDER = [
  'White',
  'Cream',
  'Beige',
  'Camel',
  'Brown',
  'Yellow',
  'Orange',
  'Pink',
  'Red',
  'Burgundy',
  'Purple',
  'Green',
  'Olive',
  'Teal',
  'Light Blue',
  'Blue',
  'Navy',
  'Grey',
  'Charcoal',
  'Black'
];

const TYPE_ORDER: GarmentType[] = GARMENT_TYPE_GROUPS.flatMap((group) => [...group.types]);

function colorRank(name: string | null): number {
  const index = name ? COLOR_ORDER.indexOf(name) : -1;
  return index === -1 ? COLOR_ORDER.length : index;
}

export interface ClosetSection {
  /** A garment type, or the category for pieces with no known type. */
  key: string;
  type: GarmentType | null;
  category: string;
  garments: Garment[];
}

/** One section per type, in category then type order; inside each, light to dark. */
export function closetSections(garments: Garment[]): ClosetSection[] {
  const sections = new Map<string, ClosetSection>();
  for (const garment of garments) {
    const found = findGarmentType(garment.subType);
    const type = found?.type ?? null;
    const category = found?.category ?? garment.category;
    const key = type ?? `category:${category}`;
    if (!sections.has(key)) sections.set(key, { key, type, category, garments: [] });
    sections.get(key)!.garments.push(garment);
  }
  const categoryRank = (c: string) => {
    const index = (GARMENT_CATEGORIES as readonly string[]).indexOf(c);
    return index === -1 ? GARMENT_CATEGORIES.length : index;
  };
  // Untyped pieces close their category.
  const typeRank = (s: ClosetSection) => (s.type ? TYPE_ORDER.indexOf(s.type) : TYPE_ORDER.length);
  return [...sections.values()]
    .sort(
      (a, b) => categoryRank(a.category) - categoryRank(b.category) || typeRank(a) - typeRank(b)
    )
    .map((section) => ({
      ...section,
      garments: [...section.garments].sort(
        (a, b) => colorRank(a.colorName) - colorRank(b.colorName) || a.name.localeCompare(b.name)
      )
    }));
}

/** The palette colors these garments come in, in closet order. */
export function closetColors(garments: Garment[]): PaletteColor[] {
  const names = new Set(garments.map((g) => g.colorName));
  return COLOR_PALETTE.filter((c) => names.has(c.name)).sort(
    (a, b) => colorRank(a.name) - colorRank(b.name)
  );
}
