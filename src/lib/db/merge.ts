// One rule for every incoming row (import now, sync later): insert if the id is new,
// update if the incoming updated_at is strictly newer, otherwise ignore.
export type Run = (
  sql: string,
  bind?: unknown[]
) => Promise<Record<string, unknown>[]> | Record<string, unknown>[];

export type MergeResult = 'inserted' | 'updated' | 'ignored';

/** `row` maps column name to value and must include the key column and `updated_at`. */
export async function mergeRow(
  run: Run,
  table: string,
  row: Record<string, unknown>,
  key = 'id'
): Promise<MergeResult> {
  const cols = Object.keys(row);
  const vals = cols.map((c) => row[c]);
  const [existing] = await run(`SELECT updated_at FROM ${table} WHERE ${key} = ?`, [row[key]]);
  if (!existing) {
    await run(
      `INSERT INTO ${table} (${cols.join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`,
      vals
    );
    return 'inserted';
  }
  if (String(row.updated_at) <= String(existing.updated_at)) return 'ignored';
  const sets = cols.filter((c) => c !== key);
  await run(`UPDATE ${table} SET ${sets.map((c) => `${c} = ?`).join(', ')} WHERE ${key} = ?`, [
    ...sets.map((c) => row[c]),
    row[key]
  ]);
  return 'updated';
}

/** Merges an outfit; its links are replaced only when the outfit row changed. */
export async function mergeOutfit(
  run: Run,
  row: Record<string, unknown>,
  garmentIds: string[]
): Promise<MergeResult> {
  const result = await mergeRow(run, 'outfits', row);
  if (result === 'ignored') return result;
  await run('DELETE FROM outfit_garments WHERE outfit_id = ?', [row.id]);
  for (const g of garmentIds) {
    await run(
      'INSERT OR IGNORE INTO outfit_garments (outfit_id, garment_id, updated_at) VALUES (?, ?, ?)',
      [row.id, g, row.updated_at]
    );
  }
  return result;
}
