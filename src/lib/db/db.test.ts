import { expect, test } from 'vitest';
import { MIGRATIONS } from './migrations';
import { openMemoryDb } from './sqlite';

test('migrations run and a garment round-trips', async () => {
  const db = await openMemoryDb();
  expect(Number(db.exec('PRAGMA user_version')[0].user_version)).toBe(MIGRATIONS.length);

  const id = crypto.randomUUID();
  db.exec('INSERT INTO garments (id, name, category) VALUES (?, ?, ?)', [id, 'White tee', 'top']);
  const [row] = db.exec('SELECT * FROM garments WHERE id = ?', [id]);
  expect(row).toMatchObject({ id, name: 'White tee', category: 'top', owned: 1, favorite: 0 });
  expect(row.updated_at).toBeTruthy();
});
