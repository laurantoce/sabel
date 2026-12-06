import { exec, select } from '#lib/db/index.ts';
import { configFromRows, configToRows, type AiConfig } from './config.ts';

export async function loadAiConfig(): Promise<AiConfig> {
  const rows = await select<{ key: string; value: string | null }>(
    `SELECT key, value FROM settings WHERE key LIKE 'ai.%'`
  );
  return configFromRows(rows);
}

export async function saveAiConfig(config: AiConfig): Promise<void> {
  const stamp = new Date().toISOString();
  for (const [key, value] of Object.entries(configToRows(config))) {
    await exec(
      `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
      [key, value, stamp]
    );
  }
}
