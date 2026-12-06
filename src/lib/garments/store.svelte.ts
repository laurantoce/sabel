import { exec, select } from '#lib/db/index.ts';
import { garmentFromRow, type Garment, type GoneHow } from './types.ts';

/** Every garment on the device. Writers reload it after saving. */
export const garments = $state<{ list: Garment[]; loaded: boolean; error: string | null }>({
  list: [],
  loaded: false,
  error: null
});

export async function loadGarments(): Promise<void> {
  try {
    garments.list = (await select('SELECT * FROM garments')).map(garmentFromRow);
    garments.error = null;
  } catch (e) {
    garments.error = e instanceof Error ? e.message : String(e);
  } finally {
    garments.loaded = true;
  }
}

export async function loadGarment(id: string): Promise<Garment | undefined> {
  const [row] = await select('SELECT * FROM garments WHERE id = ?', [id]);
  return row ? garmentFromRow(row) : undefined;
}

const now = () => new Date().toISOString();

/** The piece is no longer owned: it moves to the past, with when and how it left. */
export async function leaveGarment(
  id: string,
  goneOn: string | null,
  goneHow: GoneHow | null
): Promise<void> {
  await exec(
    `UPDATE garments SET place = 'gone', gone_on = ?, gone_how = ?, updated_at = ? WHERE id = ?`,
    [goneOn, goneHow, now(), id]
  );
  await loadGarments();
}

/** A past piece is owned again. */
export async function bringBack(id: string): Promise<void> {
  await exec(
    `UPDATE garments SET place = 'wardrobe', gone_on = NULL, gone_how = NULL, updated_at = ? WHERE id = ?`,
    [now(), id]
  );
  await loadGarments();
}

export async function setFavorite(id: string, favorite: boolean): Promise<void> {
  await exec('UPDATE garments SET favorite = ?, updated_at = ? WHERE id = ?', [
    favorite ? 1 : 0,
    now(),
    id
  ]);
  await loadGarments();
}

// ponytail: a hard delete. Its outfit_garments rows go with it (ON DELETE CASCADE; the worker
// turns foreign_keys on). Sync will need a tombstone here.
export async function deleteGarment(id: string): Promise<void> {
  await exec('DELETE FROM garments WHERE id = ?', [id]);
  await loadGarments();
}

/** In how many saved outfits the piece is. */
export async function outfitCount(id: string): Promise<number> {
  const [row] = await select<{ n: number }>(
    'SELECT COUNT(*) AS n FROM outfit_garments WHERE garment_id = ?',
    [id]
  );
  return row?.n ?? 0;
}
