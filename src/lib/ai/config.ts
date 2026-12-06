// The AI provider the user set up. Nothing here talks to the network: AI is off until the user
// turns it on, and the key is kept in the `settings` table, never in a backup.

export const PROVIDERS = ['gemini', 'openai', 'ollama', 'custom'] as const;
export type Provider = (typeof PROVIDERS)[number];

export interface AiConfig {
  enabled: boolean;
  provider: Provider;
  baseUrl: string;
  apiKey: string;
  /** Tried in order; the next one takes over when a model is overloaded (429) or down (503). */
  models: string[];
}

export const PRESETS: Record<Provider, { baseUrl: string; models: string[]; needsKey: boolean }> = {
  gemini: {
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    models: ['gemini-3.5-flash-lite', 'gemma-4-31b-it', 'gemini-3.1-flash-lite'],
    needsKey: true
  },
  openai: { baseUrl: 'https://api.openai.com/v1', models: ['gpt-4o-mini'], needsKey: true },
  ollama: { baseUrl: 'http://localhost:11434/v1', models: ['gemma3'], needsKey: false },
  custom: { baseUrl: '', models: [], needsKey: false }
};

export const DEFAULT_CONFIG: AiConfig = {
  enabled: false,
  provider: 'gemini',
  baseUrl: PRESETS.gemini.baseUrl,
  apiKey: '',
  models: [...PRESETS.gemini.models]
};

/** Settings keys, all under `ai.`. */
export const KEYS = {
  enabled: 'ai.enabled',
  provider: 'ai.provider',
  baseUrl: 'ai.baseUrl',
  apiKey: 'ai.apiKey',
  models: 'ai.models'
} as const;

/** "a, b\nc" -> ["a", "b", "c"], without blanks or repeats. */
export function parseModels(text: string): string[] {
  return [
    ...new Set(
      text
        .split(/[\n,]/)
        .map((m) => m.trim())
        .filter(Boolean)
    )
  ];
}

/** The configuration stored in `settings` rows; anything missing or odd falls back to off. */
export function configFromRows(rows: { key: string; value: string | null }[]): AiConfig {
  const get = (key: string) => rows.find((r) => r.key === key)?.value ?? null;
  const provider = PROVIDERS.find((p) => p === get(KEYS.provider)) ?? DEFAULT_CONFIG.provider;
  let models: string[] = DEFAULT_CONFIG.models;
  const stored = get(KEYS.models);
  if (stored !== null) {
    try {
      const parsed: unknown = JSON.parse(stored);
      models = Array.isArray(parsed)
        ? parsed.filter((m): m is string => typeof m === 'string' && m.trim() !== '')
        : [];
    } catch {
      models = [];
    }
  }
  return {
    enabled: get(KEYS.enabled) === '1',
    provider,
    baseUrl: get(KEYS.baseUrl) ?? DEFAULT_CONFIG.baseUrl,
    apiKey: get(KEYS.apiKey) ?? '',
    models
  };
}

export function configToRows(c: AiConfig): Record<string, string> {
  return {
    [KEYS.enabled]: c.enabled ? '1' : '0',
    [KEYS.provider]: c.provider,
    [KEYS.baseUrl]: c.baseUrl.trim(),
    [KEYS.apiKey]: c.apiKey.trim(),
    [KEYS.models]: JSON.stringify(c.models)
  };
}

/** On, and complete enough to send a request. The only gate before the network. */
export function isReady(c: AiConfig): boolean {
  return (
    c.enabled &&
    c.baseUrl.trim() !== '' &&
    c.models.length > 0 &&
    (!PRESETS[c.provider].needsKey || c.apiKey.trim() !== '')
  );
}

/** The host a request goes to, for "sent to ..." notes. */
export function providerHost(c: AiConfig): string {
  try {
    return new URL(c.baseUrl).host;
  } catch {
    return c.baseUrl;
  }
}
