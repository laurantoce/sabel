export const SEASONS = ['spring', 'summer', 'autumn', 'winter', 'all_season'] as const;
export const OCCASIONS = ['casual', 'work', 'formal', 'sport', 'travel', 'party'] as const;

export interface Outfit {
  id: string;
  name: string;
  season: string | null;
  occasion: string | null;
  notes: string | null;
  /** A photo of the look (arrives with a backup); shown instead of the flat lay. */
  imagePath: string | null;
  favorite: boolean;
  createdAt: string;
  garmentIds: string[];
}

export interface OutfitInput {
  name: string;
  season: string | null;
  occasion: string | null;
  notes: string | null;
  garmentIds: string[];
}

const text = (v: unknown) => (typeof v === 'string' && v !== '' ? v : null);

/** A row of the `outfits` table, with the ids of its garments. */
export function outfitFromRow(row: Record<string, unknown>, garmentIds: string[]): Outfit {
  return {
    id: String(row.id),
    name: String(row.name),
    season: text(row.season),
    occasion: text(row.occasion),
    notes: text(row.notes),
    imagePath: text(row.image_path),
    favorite: row.favorite === 1 || row.favorite === true,
    createdAt: String(row.created_at),
    garmentIds
  };
}
