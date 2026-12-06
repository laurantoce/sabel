// Local rows <-> change records. Building reads current rows and tombstones; applying is the
// import rule (db/merge.ts: newer updated_at wins) plus tombstones.
import {
  garmentToExport,
  garmentToRow,
  outfitToExport,
  outfitToRow,
  PROFILE_KEYS,
  profileFromSettings,
  suggestionToExport,
  suggestionToRow
} from '#lib/backup/entities.ts';
import { parseGarment, parseOutfit, parseSuggestion } from '#lib/backup/parse.ts';
import type { Tx } from '#lib/db/client.ts';
import { mergeOutfit, mergeRow } from '#lib/db/merge.ts';
import type { Change } from './api.ts';

type Select = Pick<Tx, 'select'>['select'];
type Kind = Change['kind'];

const TABLE: Record<Exclude<Kind, 'profile'>, string> = {
  garment: 'garments',
  outfit: 'outfits',
  suggestion: 'suggestions'
};
const PROFILE_SQL = PROFILE_KEYS.map((k) => `'${k}'`).join(', ');

/** The change to send for an entity as it is now: a tombstone, the row, or null if neither. */
export async function buildChange(select: Select, kind: Kind, id: string): Promise<Change | null> {
  const [tomb] = await select<{ updated_at: string }>(
    'SELECT updated_at FROM tombstones WHERE kind = ? AND id = ?',
    [kind, id]
  );
  if (tomb) return { kind, id, updatedAt: tomb.updated_at, deleted: true, data: null };
  const live = (data: { updatedAt: string }): Change => ({
    kind,
    id,
    updatedAt: data.updatedAt,
    deleted: false,
    data
  });
  if (kind === 'profile') {
    const rows = await select<{ key: string; value: string | null; updated_at: string }>(
      `SELECT key, value, updated_at FROM settings WHERE key IN (${PROFILE_SQL})`
    );
    if (!rows.length) return null;
    const updatedAt = rows.map((r) => r.updated_at).sort()[rows.length - 1];
    return live({ ...profileFromSettings(rows), updatedAt });
  }
  const [row] = await select(`SELECT * FROM ${TABLE[kind]} WHERE id = ?`, [id]);
  if (!row) return null;
  if (kind === 'garment') return live(garmentToExport(row));
  if (kind === 'suggestion') return live(suggestionToExport(row));
  const links = await select<{ garment_id: string }>(
    'SELECT garment_id FROM outfit_garments WHERE outfit_id = ?',
    [id]
  );
  return live(
    outfitToExport(
      row,
      links.map((l) => l.garment_id)
    )
  );
}

export function photosOf(change: Change): string[] {
  const photo = (change.data as { photo?: string | null } | null)?.photo;
  return photo ? [photo] : [];
}

const ORDER: Kind[] = ['profile', 'garment', 'outfit', 'suggestion'];

/** Applies pulled changes inside a transaction that has set `sync_flags.applying`. Invalid
 *  changes are skipped, never fatal (they would block the cursor for good). */
export async function applyChanges(
  tx: Tx,
  changes: Change[]
): Promise<{ applied: number; skipped: number; photos: string[] }> {
  let applied = 0;
  let skipped = 0;
  const photos: string[] = [];
  // Garments first, so an outfit finds the pieces it links to.
  const sorted = [...changes].sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  for (const c of sorted) {
    try {
      const done = c.deleted ? await applyDelete(tx, c) : await applyLive(tx, c);
      if (done) {
        applied++;
        photos.push(...photosOf(c));
      }
    } catch {
      skipped++;
    }
  }
  return { applied, skipped, photos };
}

async function applyDelete(tx: Tx, c: Change): Promise<boolean> {
  if (c.kind === 'profile') return false;
  const table = TABLE[c.kind];
  const [row] = await tx.select<{ updated_at: string }>(
    `SELECT updated_at FROM ${table} WHERE id = ?`,
    [c.id]
  );
  if (row && c.updatedAt <= row.updated_at) return false;
  const [tomb] = await tx.select<{ updated_at: string }>(
    'SELECT updated_at FROM tombstones WHERE kind = ? AND id = ?',
    [c.kind, c.id]
  );
  if (!row && tomb && c.updatedAt <= tomb.updated_at) return false;
  if (row) await tx.exec(`DELETE FROM ${table} WHERE id = ?`, [c.id]);
  await tx.exec('INSERT OR REPLACE INTO tombstones (kind, id, updated_at) VALUES (?, ?, ?)', [
    c.kind,
    c.id,
    c.updatedAt
  ]);
  return true;
}

async function applyLive(tx: Tx, c: Change): Promise<boolean> {
  const [tomb] = await tx.select<{ updated_at: string }>(
    'SELECT updated_at FROM tombstones WHERE kind = ? AND id = ?',
    [c.kind, c.id]
  );
  if (tomb && tomb.updated_at >= c.updatedAt) return false;
  const data = { ...(c.data as object), id: c.id, updatedAt: c.updatedAt };
  const where = `${c.kind} ${c.id}`;
  let result;
  if (c.kind === 'garment') {
    result = await mergeRow(tx.select, 'garments', garmentToRow(parseGarment(data, where)));
  } else if (c.kind === 'suggestion') {
    result = await mergeRow(
      tx.select,
      'suggestions',
      suggestionToRow(parseSuggestion(data, where))
    );
  } else if (c.kind === 'outfit') {
    const known = new Set(
      (await tx.select<{ id: string }>('SELECT id FROM garments')).map((g) => g.id)
    );
    const o = parseOutfit(data, where, known);
    result = await mergeOutfit(tx.select, outfitToRow(o), o.garmentIds);
  } else {
    return applyProfile(tx, data as Record<string, unknown> & { updatedAt: string });
  }
  return result !== 'ignored';
}

async function applyProfile(
  tx: Tx,
  data: Record<string, unknown> & { updatedAt: string }
): Promise<boolean> {
  const rows = await tx.select<{ updated_at: string }>(
    `SELECT updated_at FROM settings WHERE key IN (${PROFILE_SQL})`
  );
  const current = rows.map((r) => r.updated_at).sort()[rows.length - 1] ?? '';
  if (data.updatedAt <= current) return false;
  for (const key of PROFILE_KEYS) {
    const v = data[key];
    await tx.exec(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, v == null ? null : String(v), data.updatedAt]
    );
  }
  return true;
}
