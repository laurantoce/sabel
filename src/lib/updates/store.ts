import { exec, select } from '#lib/db/index.ts';
import type { Store } from './check.ts';

/** The `settings` table as a key/value store. */
export const settingsStore: Store = {
  async get(key) {
    const rows = await select<{ value: string | null }>(
      'SELECT value FROM settings WHERE key = ?',
      [key]
    );
    return rows[0]?.value ?? null;
  },
  async set(key, value) {
    await exec(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, value, new Date().toISOString()]
    );
  }
};
