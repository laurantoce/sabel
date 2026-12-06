import { unzipSync, strFromU8 } from 'fflate';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { openMemoryDb } from '#lib/db/sqlite.ts';

const db = await openMemoryDb();
vi.mock('#lib/db/index.ts', () => ({
  select: async (sql: string, bind?: unknown[]) => db.exec(sql, bind),
  exec: async (sql: string, bind?: unknown[]) => void db.exec(sql, bind)
}));

const { exportBackup } = await import('#lib/backup/export.ts');
const { configFromRows, DEFAULT_CONFIG } = await import('./config.ts');
const { loadAiConfig, saveAiConfig } = await import('./store.ts');
const { addSuggestionSet, deleteSuggestionSet, listSuggestionSets, suggestionsFromJson } =
  await import('./suggestions.ts');

const SECRET = 'sk-very-secret-key';

describe('ai settings', () => {
  beforeAll(async () => {
    await saveAiConfig({
      enabled: true,
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: SECRET,
      models: ['gpt-4o-mini', 'other']
    });
  });

  it('round-trips through the settings table', async () => {
    expect(await loadAiConfig()).toEqual({
      enabled: true,
      provider: 'openai',
      baseUrl: 'https://api.openai.com/v1',
      apiKey: SECRET,
      models: ['gpt-4o-mini', 'other']
    });
    const keys = db.exec(`SELECT key FROM settings WHERE key LIKE 'ai.%'`).map((r) => r.key);
    expect(keys).toContain('ai.apiKey');
  });

  it('is off by default and tolerates damaged values', () => {
    expect(configFromRows([])).toEqual(DEFAULT_CONFIG);
    expect(configFromRows([{ key: 'ai.models', value: '{oops' }]).models).toEqual([]);
    expect(configFromRows([{ key: 'ai.provider', value: 'nope' }]).provider).toBe('gemini');
  });

  it('keeps the key and every ai setting out of a backup', async () => {
    const zip = unzipSync(new Uint8Array(await (await exportBackup()).arrayBuffer()));
    for (const [name, bytes] of Object.entries(zip)) {
      const text = strFromU8(bytes);
      expect(text, name).not.toContain(SECRET);
      expect(text, name).not.toContain('ai.apiKey');
    }
    expect(JSON.parse(strFromU8(zip['sabel.json'])).profile).not.toHaveProperty('apiKey');
  });
});

describe('past suggestions', () => {
  it('are stored locally, newest first, and deleted', async () => {
    const s = {
      title: 'A',
      garmentIds: ['g1', 'g2'],
      reasoning: 'r',
      season: 'autumn',
      occasion: null
    };
    const first = await addSuggestionSet('office', [s]);
    await new Promise((r) => setTimeout(r, 5));
    await addSuggestionSet('  ', [s]);
    const list = await listSuggestionSets();
    expect(list.map((x) => x.question)).toEqual(['', 'office']);
    expect(list[1].suggestions).toEqual([s]);
    await deleteSuggestionSet(first.id);
    expect(await listSuggestionSets()).toHaveLength(1);
  });

  it('reads damaged rows as empty', () => {
    expect(suggestionsFromJson('not json')).toEqual([]);
    expect(suggestionsFromJson('{"a":1}')).toEqual([]);
  });
});
