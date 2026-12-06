import { expect, test } from 'vitest';
import {
  garmentToExport,
  garmentToRow,
  outfitToExport,
  outfitToRow
} from '#lib/backup/entities.ts';
import { parseGarment, parseOutfit } from '#lib/backup/parse.ts';
import { loadConfig } from './config.ts';
import { connect, disconnect, syncOnce } from './engine.ts';
import { fakeDevice, fakeServer } from './fake-server.ts';

const T = (n: number) => `2026-01-0${n}T00:00:00.000Z`;
const hash = (c: string) => `${c.repeat(64)}.webp`;

async function pair(server: ReturnType<typeof fakeServer>, name: string) {
  const d = await fakeDevice(server);
  await connect(d.deps, { url: 'https://s.test/', code: 'CODE1234', deviceName: name });
  return d;
}
const names = async (d: Awaited<ReturnType<typeof fakeDevice>>) =>
  (await d.db.select<{ name: string }>('SELECT name FROM garments ORDER BY name')).map(
    (r) => r.name
  );
const put = (
  d: Awaited<ReturnType<typeof fakeDevice>>,
  id: string,
  name: string,
  at: string,
  extra = ''
) =>
  d.db.exec(
    `INSERT INTO garments (id, name, category, created_at, updated_at${extra ? ', image_path' : ''})
     VALUES (?, ?, 'top', ?, ?${extra ? ', ?' : ''})`,
    extra ? [id, name, at, at, extra] : [id, name, at, at]
  );

test('entity mapping round-trips through the export shape', async () => {
  const { raw } = await fakeDevice(fakeServer());
  raw.exec(
    `INSERT INTO garments (id, name, category, color_hex, material, purchase_price, place, gone_how, favorite, image_path, created_at, updated_at)
     VALUES ('g', 'Tee', 'top', '#112233', '[{"name":"cotton","pct":80}]', 12.5, 'gone', 'sold', 1, ?, ?, ?)`,
    [hash('a'), T(1), T(2)]
  );
  const [row] = raw.exec('SELECT * FROM garments');
  const exported = garmentToExport(row);
  expect(parseGarment(exported, 'g')).toEqual(exported);
  expect(exported.materials).toEqual([{ name: 'cotton', pct: 80 }]);
  expect(garmentToRow(exported)).toMatchObject({
    id: 'g',
    color_hex: '#112233',
    favorite: 1,
    image_path: hash('a')
  });
  raw.exec(`INSERT INTO outfits (id, name, created_at, updated_at) VALUES ('o', 'Look', ?, ?)`, [
    T(1),
    T(1)
  ]);
  const o = outfitToExport(raw.exec('SELECT * FROM outfits')[0], ['g']);
  expect(parseOutfit(o, 'o', new Set(['g']))).toEqual(o);
  expect(outfitToRow(o)).toMatchObject({ id: 'o', name: 'Look' });
});

test('triggers fill the outbox, deletes leave tombstones, applying suppresses', async () => {
  const { raw } = await fakeDevice(fakeServer());
  const outbox = () => raw.exec('SELECT kind, id FROM sync_outbox ORDER BY kind, id');
  raw.exec(`INSERT INTO garments (id, category) VALUES ('g', 'top')`);
  raw.exec(`INSERT INTO outfits (id, name) VALUES ('o', 'Look')`);
  raw.exec(`INSERT INTO suggestions (id, result) VALUES ('s', '[]')`);
  raw.exec(`INSERT INTO settings (key, value) VALUES ('name', 'Ada')`);
  raw.exec(`INSERT INTO settings (key, value) VALUES ('ai.apiKey', 'secret')`);
  raw.exec(`INSERT INTO settings (key, value) VALUES ('sync.token', 'x')`);
  expect(outbox()).toEqual([
    { kind: 'garment', id: 'g' },
    { kind: 'outfit', id: 'o' },
    { kind: 'profile', id: 'profile' },
    { kind: 'suggestion', id: 's' }
  ]);

  raw.exec('DELETE FROM sync_outbox');
  raw.exec(`INSERT INTO outfit_garments (outfit_id, garment_id) VALUES ('o', 'g')`);
  expect(outbox()).toEqual([{ kind: 'outfit', id: 'o' }]);

  raw.exec('DELETE FROM sync_outbox');
  raw.exec(`UPDATE garments SET name = 'x' WHERE id = 'g'`);
  raw.exec(`UPDATE settings SET value = 'Bo' WHERE key = 'name'`);
  expect(outbox()).toEqual([
    { kind: 'garment', id: 'g' },
    { kind: 'profile', id: 'profile' }
  ]);

  // A delete queues the entity, leaves a tombstone and (cascade) marks the outfit.
  raw.exec('DELETE FROM sync_outbox');
  raw.exec(`DELETE FROM garments WHERE id = 'g'`);
  expect(outbox()).toEqual([
    { kind: 'garment', id: 'g' },
    { kind: 'outfit', id: 'o' }
  ]);
  expect(raw.exec(`SELECT kind, id FROM tombstones`)).toEqual([{ kind: 'garment', id: 'g' }]);
  // Creating it again clears the tombstone.
  raw.exec(`INSERT INTO garments (id, category) VALUES ('g', 'top')`);
  expect(raw.exec('SELECT * FROM tombstones')).toEqual([]);

  raw.exec('DELETE FROM sync_outbox');
  raw.exec('UPDATE sync_flags SET applying = 1');
  raw.exec(`INSERT INTO garments (id, category) VALUES ('h', 'top')`);
  raw.exec(`UPDATE garments SET name = 'y' WHERE id = 'h'`);
  raw.exec(`DELETE FROM garments WHERE id = 'h'`);
  raw.exec(`UPDATE settings SET value = 'Cy' WHERE key = 'name'`);
  raw.exec('UPDATE sync_flags SET applying = 0');
  expect(outbox()).toEqual([]);
  expect(raw.exec('SELECT * FROM tombstones')).toEqual([]);
});

test('create on A appears on B, delete on B disappears on A, newer edit wins', async () => {
  const server = fakeServer();
  const a = await pair(server, 'A');
  const b = await pair(server, 'B');

  await put(a, 'g1', 'Tee', T(1));
  await a.db.exec(
    `INSERT INTO outfits (id, name, created_at, updated_at) VALUES ('o1', 'Look', ?, ?)`,
    [T(1), T(1)]
  );
  await a.db.exec(`INSERT INTO outfit_garments (outfit_id, garment_id) VALUES ('o1', 'g1')`);
  await a.db.exec(`INSERT INTO settings (key, value, updated_at) VALUES ('name', 'Ada', ?)`, [
    T(1)
  ]);
  expect((await syncOnce(a.deps)).ok).toBe(true);
  expect((await syncOnce(b.deps)).ok).toBe(true);
  expect(await names(b)).toEqual(['Tee']);
  expect(
    await b.db.select('SELECT garment_id FROM outfit_garments WHERE outfit_id = ?', ['o1'])
  ).toEqual([{ garment_id: 'g1' }]);
  expect(await b.db.select(`SELECT value FROM settings WHERE key = 'name'`)).toEqual([
    { value: 'Ada' }
  ]);
  expect(b.refreshed.count).toBe(1);
  // What was pulled is not pushed back.
  expect(await b.db.select('SELECT * FROM sync_outbox')).toEqual([]);
  expect(await a.db.select('SELECT * FROM sync_outbox')).toEqual([]);

  // Newer edit on B wins on A; an older edit made on A afterwards does not.
  await b.db.exec(`UPDATE garments SET name = 'Tee B', updated_at = ? WHERE id = 'g1'`, [T(3)]);
  await a.db.exec(`UPDATE garments SET name = 'Tee A', updated_at = ? WHERE id = 'g1'`, [T(2)]);
  await syncOnce(b.deps);
  await syncOnce(a.deps);
  expect(await names(a)).toEqual(['Tee B']);
  await syncOnce(b.deps);
  expect(await names(b)).toEqual(['Tee B']);

  // Delete on B.
  await b.db.exec(`DELETE FROM garments WHERE id = 'g1'`);
  await syncOnce(b.deps);
  await syncOnce(a.deps);
  expect(await names(a)).toEqual([]);
  expect(await a.db.select('SELECT * FROM outfit_garments')).toEqual([]);
  expect(await a.db.select('SELECT kind, id FROM tombstones')).toEqual([
    { kind: 'garment', id: 'g1' }
  ]);
  expect(await a.db.select('SELECT * FROM sync_outbox')).toEqual([]);
});

test('a stale tombstone does not delete a newer edit, and a newer one wins', async () => {
  const server = fakeServer();
  const a = await pair(server, 'A');
  const b = await pair(server, 'B');
  await put(a, 'g1', 'Tee', T(1));
  await syncOnce(a.deps);
  await syncOnce(b.deps);
  await b.db.exec(`DELETE FROM garments WHERE id = 'g1'`);
  await b.db.exec(`UPDATE tombstones SET updated_at = ?`, [T(2)]);
  await a.db.exec(`UPDATE garments SET name = 'Kept', updated_at = ? WHERE id = 'g1'`, [T(3)]);
  await syncOnce(a.deps);
  await syncOnce(b.deps);
  // A's edit is newer than B's delete: the server took A's first, B's tombstone was ignored.
  await syncOnce(b.deps);
  expect(await names(b)).toEqual(['Kept']);
});

test('pulls in pages, uploads and downloads photos, connecting queues existing rows', async () => {
  const server = fakeServer();
  const a = await fakeDevice(server);
  // Data that exists before sync is connected.
  const photo = hash('b');
  await put(a, 'g0', 'Old', T(1), photo);
  a.files.set(photo, new Blob(['x']));
  for (let i = 1; i <= 5; i++) await put(a, `g${i}`, `G${i}`, T(1));
  await a.db.exec(`DELETE FROM sync_outbox`);
  await connect(a.deps, { url: 'https://s.test', code: 'CODE1234', deviceName: 'A' });
  expect(await a.db.select<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox')).toEqual([
    { n: 6 }
  ]);
  const cfg = await loadConfig(a.db);
  expect(cfg).toMatchObject({ url: 'https://s.test', deviceName: 'A', cursor: 0 });

  expect((await syncOnce(a.deps)).pushed).toBe(6);
  expect(server.photos.has(photo)).toBe(true);

  // The real files are checked by hash on the server; here the fake accepts any bytes.
  const b = await pair(server, 'B');
  b.deps.pageSize = 2;
  const result = await syncOnce(b.deps);
  expect(result).toMatchObject({ ok: true, pulled: 6 });
  expect(await names(b)).toHaveLength(6);
  expect(b.files.has(photo)).toBe(true);
  expect((await loadConfig(b.db))?.cursor).toBe(6);
  expect(server.calls.filter((c) => c === 'GET /v1/pull').length).toBeGreaterThanOrEqual(3);
  expect((await loadConfig(b.db))?.lastSync).toBeTruthy();
});

test('errors are recorded, a rejected token is explained, disconnect forgets the server', async () => {
  const server = fakeServer();
  const a = await pair(server, 'A');
  await put(a, 'g1', 'Tee', T(1));
  const failing = {
    ...a.deps,
    fetch: (async () => {
      throw new Error('offline');
    }) as typeof fetch
  };
  const r = await syncOnce(failing);
  expect(r.ok).toBe(false);
  expect((await loadConfig(a.db))?.lastError).toMatch(/offline/);
  // The change is still queued.
  expect(await a.db.select('SELECT * FROM sync_outbox')).toHaveLength(1);

  await a.db.exec(`UPDATE settings SET value = 'revoked' WHERE key = 'sync.token'`);
  expect((await syncOnce(a.deps)).error).toMatch(/removed/);

  await disconnect(a.deps);
  expect(await loadConfig(a.db)).toBeNull();
  expect(await a.db.select(`SELECT * FROM settings WHERE key LIKE 'sync.%'`)).toEqual([]);
  expect(await names(a)).toEqual(['Tee']);
});
