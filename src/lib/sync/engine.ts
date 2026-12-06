// One sync run (docs/sync.md). Screens never call this; the scheduler does.
import type { DbClient } from '#lib/db/client.ts';
import { createApi, SyncError, type Api, type Change } from './api.ts';
import { clearConfig, loadConfig, normalizeUrl, saveConfig, type SyncConfig } from './config.ts';
import { applyChanges, buildChange, photosOf } from './entities.ts';

export interface PhotoStore {
  read(name: string): Promise<Blob | undefined>;
  put(name: string, blob: Blob): Promise<void>;
  /** Every photo file name that garments and outfits point to. */
  referenced(): Promise<string[]>;
  sweep(): Promise<void>;
}

export interface Deps {
  db: DbClient;
  fetch: typeof fetch;
  photos: PhotoStore;
  /** Called when a pull changed local data, so open screens reload. */
  refresh?: () => void;
  /** Changes per pull request (500; tests use less to exercise paging). */
  pageSize?: number;
}

export interface SyncResult {
  ok: boolean;
  pushed: number;
  pulled: number;
  error?: string;
  /** Local changes were made while the run was going. */
  pending: boolean;
}

const BATCH = 200;
const running = new WeakMap<DbClient, Promise<SyncResult>>();
let active = 0;

/** True while any run is going: its own database writes must not schedule another run. */
export const isSyncing = () => active > 0;

const apiOf = (deps: Deps, cfg: Pick<SyncConfig, 'url' | 'token'>) =>
  createApi(cfg.url, deps.fetch, cfg.token);

/** Runs a sync; a call during a run gets that run's result. Never throws. */
export function syncOnce(deps: Deps): Promise<SyncResult> {
  const current = running.get(deps.db);
  if (current) return current;
  const run = (async () => {
    active++;
    try {
      return await runOnce(deps);
    } finally {
      active--;
      running.delete(deps.db);
    }
  })();
  running.set(deps.db, run);
  return run;
}

async function runOnce(deps: Deps): Promise<SyncResult> {
  const { db } = deps;
  const cfg = await loadConfig(db);
  if (!cfg) return { ok: false, pushed: 0, pulled: 0, pending: false, error: 'not connected' };
  const api = apiOf(deps, cfg);
  let pushed = 0;
  let pulled = 0;
  try {
    pushed = await push(deps, api);
    pulled = await pull(deps, api, cfg.cursor);
    await downloadPhotos(deps, api);
    await deps.photos.sweep();
    await saveConfig(db, { lastSync: new Date().toISOString(), lastError: null });
    const [{ n }] = await db.select<{ n: number }>('SELECT COUNT(*) AS n FROM sync_outbox');
    return { ok: true, pushed, pulled, pending: n > 0 };
  } catch (e) {
    const error =
      e instanceof SyncError && e.status === 401
        ? 'This device was removed from the server.'
        : e instanceof Error
          ? e.message
          : String(e);
    await saveConfig(db, { lastError: error }).catch(() => {});
    return { ok: false, pushed, pulled, error, pending: false };
  }
}

async function push(deps: Deps, api: Api): Promise<number> {
  const { db } = deps;
  const queued = await db.select<{ kind: Change['kind']; id: string }>(
    'SELECT kind, id FROM sync_outbox'
  );
  const changes: Change[] = [];
  for (const q of queued) {
    const change = await buildChange(db.select, q.kind, q.id);
    if (change) changes.push(change);
  }
  // Photos first: a device that pulls the row must find the file on the server.
  await uploadPhotos(deps, api, changes.flatMap(photosOf));
  for (let i = 0; i < changes.length; i += BATCH)
    await pushBatch(deps, api, changes.slice(i, i + BATCH));
  // Entries whose row is gone and that have no tombstone have nothing to send.
  const sent = new Set(changes.map((c) => `${c.kind}/${c.id}`));
  await db.transaction(async (tx) => {
    for (const q of queued)
      if (!sent.has(`${q.kind}/${q.id}`))
        await tx.exec('DELETE FROM sync_outbox WHERE kind = ? AND id = ?', [q.kind, q.id]);
  });
  return changes.length;
}

async function pushBatch(deps: Deps, api: Api, batch: Change[]): Promise<void> {
  await api.push(batch);
  // Clear what was pushed in one transaction, unless the entity changed again meanwhile.
  await deps.db.transaction(async (tx) => {
    for (const c of batch) {
      const now = await buildChange(tx.select, c.kind, c.id);
      if (!now || (now.updatedAt === c.updatedAt && now.deleted === c.deleted))
        await tx.exec('DELETE FROM sync_outbox WHERE kind = ? AND id = ?', [c.kind, c.id]);
    }
  });
}

async function uploadPhotos(deps: Deps, api: Api, names: string[]): Promise<void> {
  const unique = [...new Set(names)];
  if (!unique.length) return;
  for (const name of await api.missingPhotos(unique)) {
    const blob = await deps.photos.read(name);
    if (blob) await api.putPhoto(name, blob);
  }
}

async function pull(deps: Deps, api: Api, since: number): Promise<number> {
  // Every page is read before anything is applied: garments must exist before the outfits that
  // link to them, wherever the pages cut.
  const changes: Change[] = [];
  let cursor = since;
  for (;;) {
    const page = await api.pull(cursor, deps.pageSize ?? 500);
    changes.push(...page.changes);
    cursor = page.cursor;
    if (!page.more) break;
  }
  const applied = await deps.db.transaction(async (tx) => {
    await tx.exec('UPDATE sync_flags SET applying = 1');
    try {
      const result = await applyChanges(tx, changes);
      await saveConfig(tx, { cursor });
      return result.applied;
    } finally {
      await tx.exec('UPDATE sync_flags SET applying = 0');
    }
  });
  if (applied > 0) deps.refresh?.();
  return applied;
}

/** Fetches the photos that rows point to and the device lacks (retried on every run). */
async function downloadPhotos(deps: Deps, api: Api): Promise<void> {
  for (const name of await deps.photos.referenced()) {
    if (await deps.photos.read(name)) continue;
    const blob = await api.getPhoto(name);
    if (blob) await deps.photos.put(name, blob).catch(() => {});
  }
}

/** Every row goes to the outbox, so data that was here before sync is not lost. */
export async function queueEverything(db: DbClient): Promise<void> {
  await db.transaction(async (tx) => {
    for (const [kind, table] of [
      ['garment', 'garments'],
      ['outfit', 'outfits'],
      ['suggestion', 'suggestions']
    ])
      await tx.exec(
        `INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT '${kind}', id FROM ${table}`
      );
    await tx.exec(
      `INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT 'profile', 'profile'
       WHERE EXISTS (SELECT 1 FROM settings WHERE key IN ('name', 'gender', 'skinTone', 'age'))`
    );
    await tx.exec('INSERT OR IGNORE INTO sync_outbox (kind, id) SELECT kind, id FROM tombstones');
  });
}

/** Pairs this device with a server and queues what is already here. */
export async function connect(
  deps: Deps,
  input: { url: string; code: string; deviceName: string }
): Promise<void> {
  const url = normalizeUrl(input.url);
  const { deviceId, token } = await createApi(url, deps.fetch).pair(
    input.code.trim(),
    input.deviceName.trim()
  );
  await saveConfig(deps.db, {
    url,
    token,
    deviceId,
    deviceName: input.deviceName.trim(),
    cursor: 0,
    lastSync: null,
    lastError: null
  });
  await queueEverything(deps.db);
}

/** Forgets the server, the token and the cursor; the data stays. */
export const disconnect = (deps: Deps) => clearConfig(deps.db);

export async function newPairCode(deps: Deps) {
  const cfg = await loadConfig(deps.db);
  if (!cfg) throw new Error('not connected');
  return apiOf(deps, cfg).pairCode();
}

export async function listDevices(deps: Deps) {
  const cfg = await loadConfig(deps.db);
  if (!cfg) throw new Error('not connected');
  return apiOf(deps, cfg).devices();
}

export async function revokeDevice(deps: Deps, id: string) {
  const cfg = await loadConfig(deps.db);
  if (!cfg) throw new Error('not connected');
  await apiOf(deps, cfg).revoke(id);
}
