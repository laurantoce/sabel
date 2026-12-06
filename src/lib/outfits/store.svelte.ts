import { exec, select, transaction, type Tx } from '#lib/db/index.ts';
import { releasePhoto } from '#lib/photos/index.ts';
import { outfitFromRow, type Outfit, type OutfitInput } from './types.ts';

/** Every outfit on the device, newest first. Writers reload it after saving. */
export const outfits = $state<{ list: Outfit[]; loaded: boolean; error: string | null }>({
  list: [],
  loaded: false,
  error: null
});

const now = () => new Date().toISOString();

function group(links: { outfit_id: string; garment_id: string }[]): Map<string, string[]> {
  const byOutfit = new Map<string, string[]>();
  for (const l of links)
    byOutfit.set(l.outfit_id, [...(byOutfit.get(l.outfit_id) ?? []), l.garment_id]);
  return byOutfit;
}

export async function loadOutfits(): Promise<void> {
  try {
    const rows = await select('SELECT * FROM outfits ORDER BY created_at DESC');
    const links = group(
      await select<{ outfit_id: string; garment_id: string }>(
        'SELECT outfit_id, garment_id FROM outfit_garments'
      )
    );
    outfits.list = rows.map((r) => outfitFromRow(r, links.get(String(r.id)) ?? []));
    outfits.error = null;
  } catch (e) {
    outfits.error = e instanceof Error ? e.message : String(e);
  } finally {
    outfits.loaded = true;
  }
}

export async function loadOutfit(id: string): Promise<Outfit | undefined> {
  const [row] = await select('SELECT * FROM outfits WHERE id = ?', [id]);
  if (!row) return undefined;
  const links = await select<{ garment_id: string }>(
    'SELECT garment_id FROM outfit_garments WHERE outfit_id = ?',
    [id]
  );
  return outfitFromRow(
    row,
    links.map((l) => l.garment_id)
  );
}

async function link(tx: Tx, outfitId: string, garmentIds: string[], stamp: string): Promise<void> {
  for (const garmentId of garmentIds) {
    await tx.exec(
      'INSERT OR IGNORE INTO outfit_garments (outfit_id, garment_id, updated_at) VALUES (?, ?, ?)',
      [outfitId, garmentId, stamp]
    );
  }
}

export async function createOutfit(input: OutfitInput): Promise<string> {
  const id = crypto.randomUUID();
  const stamp = now();
  await transaction(async (tx) => {
    await tx.exec(
      `INSERT INTO outfits (id, name, season, occasion, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, input.name, input.season, input.occasion, input.notes, stamp, stamp]
    );
    await link(tx, id, input.garmentIds, stamp);
  });
  await loadOutfits();
  return id;
}

export async function updateOutfit(id: string, input: OutfitInput): Promise<void> {
  const stamp = now();
  await transaction(async (tx) => {
    await tx.exec(
      'UPDATE outfits SET name = ?, season = ?, occasion = ?, notes = ?, updated_at = ? WHERE id = ?',
      [input.name, input.season, input.occasion, input.notes, stamp, id]
    );
    // Links that stay are left alone, so their updated_at keeps saying when they were added.
    const kept = await tx.select<{ garment_id: string }>(
      'SELECT garment_id FROM outfit_garments WHERE outfit_id = ?',
      [id]
    );
    for (const { garment_id } of kept) {
      // ponytail: a hard delete of a link; sync will need a tombstone here.
      if (!input.garmentIds.includes(garment_id)) {
        await tx.exec('DELETE FROM outfit_garments WHERE outfit_id = ? AND garment_id = ?', [
          id,
          garment_id
        ]);
      }
    }
    await link(tx, id, input.garmentIds, stamp);
  });
  await loadOutfits();
}

export async function setOutfitFavorite(id: string, favorite: boolean): Promise<void> {
  await exec('UPDATE outfits SET favorite = ?, updated_at = ? WHERE id = ?', [
    favorite ? 1 : 0,
    now(),
    id
  ]);
  await loadOutfits();
}

// ponytail: a hard delete; its links go with it (ON DELETE CASCADE). Sync will need a tombstone.
export async function deleteOutfit(id: string): Promise<void> {
  const old = await transaction(async (tx) => {
    const [row] = await tx.select<{ image_path: string | null }>(
      'SELECT image_path FROM outfits WHERE id = ?',
      [id]
    );
    await tx.exec('DELETE FROM outfits WHERE id = ?', [id]);
    return row?.image_path;
  });
  await releasePhoto(old);
  await loadOutfits();
}
