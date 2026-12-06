import { describe, expect, test, vi } from 'vitest';
import {
  checkForUpdate,
  dismissUpdate,
  DAY_MS,
  isNewer,
  KEY_CHECK,
  readRelease,
  type Store
} from './check.ts';

const memoryStore = (
  initial: Record<string, string> = {}
): Store & { data: Map<string, string> } => {
  const data = new Map(Object.entries(initial));
  return {
    data,
    get: async (k) => data.get(k) ?? null,
    set: async (k, v) => void data.set(k, v)
  };
};

const release = (
  tag: string,
  assets = [{ name: 'sabel.apk', browser_download_url: 'https://x/a.apk' }]
) => new Response(JSON.stringify({ tag_name: tag, assets }));

test('semver compare', () => {
  expect(isNewer('0.1.0', '0.0.9')).toBe(true);
  expect(isNewer('v1.0.0', '0.99.99')).toBe(true);
  expect(isNewer('0.0.10', '0.0.9')).toBe(true); // numeric, not text, order
  expect(isNewer('0.0.1', '0.0.1')).toBe(false);
  expect(isNewer('0.0.1', '0.0.2')).toBe(false);
  expect(isNewer('latest', '0.0.1')).toBe(false);
});

test('a release needs a version tag and an apk', () => {
  expect(
    readRelease(
      JSON.parse('{"tag_name":"v0.2.0","assets":[{"name":"n.apk","browser_download_url":"u"}]}')
    )
  ).toEqual({
    version: '0.2.0',
    url: 'u'
  });
  expect(
    readRelease({ tag_name: 'v0.2.0', assets: [{ name: 'notes.txt', browser_download_url: 'u' }] })
  ).toBeNull();
  expect(readRelease({ tag_name: 'nightly', assets: [] })).toBeNull();
  expect(readRelease(null)).toBeNull();
});

describe('checkForUpdate', () => {
  const now = 1_000_000_000_000;

  test('offers a newer release', async () => {
    const fetchLatest = vi.fn(async () => release('v0.2.0'));
    const found = await checkForUpdate({
      store: memoryStore(),
      current: '0.1.0',
      now,
      fetchLatest
    });
    expect(found).toEqual({ version: '0.2.0', url: 'https://x/a.apk' });
  });

  test('asks at most once a day and reuses the remembered release in between', async () => {
    const store = memoryStore();
    const fetchLatest = vi.fn(async () => release('v0.2.0'));
    const deps = { store, current: '0.1.0', fetchLatest };
    await checkForUpdate({ ...deps, now });
    const again = await checkForUpdate({ ...deps, now: now + DAY_MS - 1 });
    expect(fetchLatest).toHaveBeenCalledTimes(1);
    expect(again?.version).toBe('0.2.0');
    await checkForUpdate({ ...deps, now: now + DAY_MS });
    expect(fetchLatest).toHaveBeenCalledTimes(2);
  });

  test('does nothing when the setting is off', async () => {
    const fetchLatest = vi.fn(async () => release('v0.2.0'));
    const store = memoryStore({ [KEY_CHECK]: 'off' });
    expect(await checkForUpdate({ store, current: '0.1.0', now, fetchLatest })).toBeNull();
    expect(fetchLatest).not.toHaveBeenCalled();
  });

  test('a dismissed version is not offered again, a newer one is', async () => {
    const store = memoryStore();
    let tag = 'v0.2.0';
    const fetchLatest = async () => release(tag);
    const deps = { store, current: '0.1.0', fetchLatest };
    await checkForUpdate({ ...deps, now });
    await dismissUpdate(store, '0.2.0');
    expect(await checkForUpdate({ ...deps, now: now + 1 })).toBeNull();
    tag = 'v0.3.0';
    expect((await checkForUpdate({ ...deps, now: now + DAY_MS }))?.version).toBe('0.3.0');
  });

  test('a 404 (private repository), an old release or a network error is silent', async () => {
    const notFound = async () => new Response('{}', { status: 404 });
    expect(
      await checkForUpdate({ store: memoryStore(), current: '0.1.0', now, fetchLatest: notFound })
    ).toBeNull();
    const same = async () => release('v0.1.0');
    expect(
      await checkForUpdate({ store: memoryStore(), current: '0.1.0', now, fetchLatest: same })
    ).toBeNull();
    const store = memoryStore();
    const offline = async (): Promise<Response> => {
      throw new TypeError('offline');
    };
    expect(await checkForUpdate({ store, current: '0.1.0', now, fetchLatest: offline })).toBeNull();
    // A failed attempt does not use up the day.
    expect(store.data.has('updates.last_check')).toBe(false);
  });
});
