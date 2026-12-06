import { expect, test } from 'vitest';
import { mergeOutfit, mergeRow } from './merge';
import { openMemoryDb } from './sqlite';

const g = (updated_at: string, name: string) => ({
  id: 'g1',
  category: 'top',
  name,
  updated_at
});

test('insert, newer wins, older and equal are ignored', async () => {
  const db = await openMemoryDb();
  const run = (s: string, b?: unknown[]) => db.exec(s, b);
  expect(await mergeRow(run, 'garments', g('2026-01-02T00:00:00.000Z', 'a'))).toBe('inserted');
  expect(await mergeRow(run, 'garments', g('2026-01-01T00:00:00.000Z', 'old'))).toBe('ignored');
  expect(await mergeRow(run, 'garments', g('2026-01-02T00:00:00.000Z', 'same'))).toBe('ignored');
  expect(await mergeRow(run, 'garments', g('2026-01-03T00:00:00.000Z', 'new'))).toBe('updated');
  expect(db.exec('SELECT name FROM garments')).toEqual([{ name: 'new' }]);
});

test('outfit links are replaced only when the outfit changes', async () => {
  const db = await openMemoryDb();
  const run = (s: string, b?: unknown[]) => db.exec(s, b);
  for (const id of ['a', 'b'])
    await mergeRow(run, 'garments', { id, category: 'top', updated_at: '2026' });
  const o = (u: string) => ({ id: 'o1', name: 'x', updated_at: u });
  await mergeOutfit(run, o('2026-01'), ['a']);
  expect(await mergeOutfit(run, o('2026-01'), ['b'])).toBe('ignored');
  expect(db.exec('SELECT garment_id FROM outfit_garments')).toEqual([{ garment_id: 'a' }]);
  expect(await mergeOutfit(run, o('2026-02'), ['b'])).toBe('updated');
  expect(db.exec('SELECT garment_id FROM outfit_garments')).toEqual([{ garment_id: 'b' }]);
});
