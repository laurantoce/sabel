import { exec, select, transaction } from '#lib/db/index.ts';
import { releasePhoto } from '#lib/photos/index.ts';
import { garmentFromRow, type Garment, type GarmentInput, type GoneHow } from './types.ts';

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

const materialJson = (g: GarmentInput) => (g.material.length ? JSON.stringify(g.material) : null);

/** Adds a piece and returns its id. */
export async function createGarment(input: GarmentInput): Promise<string> {
  const id = crypto.randomUUID();
  const stamp = now();
  await exec(
    `INSERT INTO garments (id, name, category, sub_type, color_hex, color_name, brand,
       purchase_date, purchase_price, image_path, notes, material, place, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.name || null,
      input.category,
      input.subType,
      input.colorHex,
      input.colorName,
      input.brand,
      input.purchaseDate,
      input.purchasePrice,
      input.imagePath,
      input.notes,
      materialJson(input),
      input.place ?? 'wardrobe',
      stamp,
      stamp
    ]
  );
  await loadGarments();
  return id;
}

/** Saves what the form edits. Place (and so the gone fields) changes only when `place` is given. */
export async function updateGarment(id: string, input: GarmentInput): Promise<void> {
  const place = input.place;
  const old = await transaction(async (tx) => {
    const [row] = await tx.select<{ image_path: string | null }>(
      'SELECT image_path FROM garments WHERE id = ?',
      [id]
    );
    await tx.exec(
      `UPDATE garments SET name = ?, category = ?, sub_type = ?, color_hex = ?, color_name = ?,
       brand = ?, purchase_date = ?, purchase_price = ?, image_path = ?, notes = ?, material = ?,
       ${place ? 'place = ?, gone_on = NULL, gone_how = NULL,' : ''}
       updated_at = ?
     WHERE id = ?`,
      [
        input.name || null,
        input.category,
        input.subType,
        input.colorHex,
        input.colorName,
        input.brand,
        input.purchaseDate,
        input.purchasePrice,
        input.imagePath,
        input.notes,
        materialJson(input),
        ...(place ? [place] : []),
        now(),
        id
      ]
    );
    return row?.image_path;
  });
  if (old && old !== input.imagePath) await releasePhoto(old);
  await loadGarments();
}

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
  const old = await transaction(async (tx) => {
    const [row] = await tx.select<{ image_path: string | null }>(
      'SELECT image_path FROM garments WHERE id = ?',
      [id]
    );
    await tx.exec('DELETE FROM garments WHERE id = ?', [id]);
    return row?.image_path;
  });
  await releasePhoto(old);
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
