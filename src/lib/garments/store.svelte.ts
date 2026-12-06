import { select } from '#lib/db/index.ts';
import { garmentFromRow, type Garment } from './types.ts';

/** Every garment on the device. Reads only; writers will reload after saving. */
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
