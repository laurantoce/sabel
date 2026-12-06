import { select } from '#lib/db/index.ts';
import { outfitCounts } from './usage.ts';

/** In how many saved outfits each garment is (empty when there are no outfits). */
export async function loadOutfitCounts(): Promise<Map<string, number>> {
  return outfitCounts(
    await select<{ garment_id: string }>('SELECT garment_id FROM outfit_garments')
  );
}

export async function countOutfits(): Promise<number> {
  const [row] = await select<{ n: number }>('SELECT COUNT(*) AS n FROM outfits');
  return row?.n ?? 0;
}
