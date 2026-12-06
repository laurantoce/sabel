// Sync settings live in the `settings` table under `sync.*` keys. They are per device: backups
// export only named keys and the sync triggers watch only the profile keys, so none of this
// leaves the device.
import type { DbClient } from '#lib/db/client.ts';

type Reader = Pick<DbClient, 'select' | 'exec'>;

export interface SyncConfig {
  url: string;
  token: string;
  deviceId: string;
  deviceName: string;
  cursor: number;
  lastSync: string | null;
  lastError: string | null;
}

const KEYS = ['url', 'token', 'deviceId', 'deviceName', 'cursor', 'lastSync', 'lastError'] as const;

/** Null when this device is not connected. */
export async function loadConfig(db: Pick<DbClient, 'select'>): Promise<SyncConfig | null> {
  const rows = await db.select<{ key: string; value: string | null }>(
    `SELECT key, value FROM settings WHERE key LIKE 'sync.%'`
  );
  const get = (k: string) => rows.find((r) => r.key === `sync.${k}`)?.value ?? null;
  const url = get('url');
  const token = get('token');
  if (!url || !token) return null;
  return {
    url,
    token,
    deviceId: get('deviceId') ?? '',
    deviceName: get('deviceName') ?? '',
    cursor: Number(get('cursor') ?? 0) || 0,
    lastSync: get('lastSync'),
    lastError: get('lastError')
  };
}

export async function isConfigured(db: Pick<DbClient, 'select'>): Promise<boolean> {
  return (await db.select(`SELECT 1 FROM settings WHERE key = 'sync.token'`)).length > 0;
}

export async function saveConfig(db: Reader, values: Partial<SyncConfig>): Promise<void> {
  const stamp = new Date().toISOString();
  for (const key of KEYS) {
    if (!(key in values)) continue;
    const v = values[key];
    await db.exec(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [`sync.${key}`, v == null ? null : String(v), stamp]
    );
  }
}

/** Forgets the server, the token and the cursor; the data stays. */
export async function clearConfig(db: Reader): Promise<void> {
  await db.exec(`DELETE FROM settings WHERE key LIKE 'sync.%'`);
  await db.exec('DELETE FROM sync_outbox');
}

/** "https://host:8443/" from what a person types ("host:8443", "http://host"). */
export function normalizeUrl(input: string): string {
  let url = input.trim();
  if (!url) return '';
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  return url.replace(/\/+$/, '');
}

export function defaultDeviceName(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  if (/Android/i.test(ua)) return 'Android phone';
  if (/iPhone|iPad/i.test(ua)) return 'iPhone';
  if (/Windows/i.test(ua)) return 'Windows PC';
  if (/Macintosh|Mac OS/i.test(ua)) return 'Mac';
  if (/Linux/i.test(ua)) return 'Linux PC';
  return 'Sabel';
}
