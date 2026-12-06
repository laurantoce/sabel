import { UPDATE_REPO } from './config.ts';

/** Settings keys (the `settings` table). */
export const KEY_CHECK = 'updates.check';
const KEY_LAST = 'updates.last_check';
const KEY_LATEST = 'updates.latest';
const KEY_DISMISSED = 'updates.dismissed';

export const DAY_MS = 24 * 60 * 60 * 1000;

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export interface Latest {
  version: string;
  url: string;
}

/** "v1.2.3" or "1.2.3" (a pre-release tail is ignored) as numbers, or null. */
export function parseVersion(text: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(text.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** True when `candidate` is a higher version than `current`; false if either is not semver. */
export function isNewer(candidate: string, current: string): boolean {
  const a = parseVersion(candidate);
  const b = parseVersion(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

/** The newest version and its .apk download URL from a GitHub release, if it has both. */
export function readRelease(release: unknown): Latest | null {
  const r = release as { tag_name?: unknown; assets?: unknown } | null;
  if (!r || typeof r.tag_name !== 'string' || !parseVersion(r.tag_name)) return null;
  const assets = Array.isArray(r.assets) ? r.assets : [];
  const apk = assets.find(
    (a: { name?: unknown; browser_download_url?: unknown }) =>
      typeof a?.name === 'string' &&
      a.name.endsWith('.apk') &&
      typeof a.browser_download_url === 'string'
  );
  return apk ? { version: r.tag_name.replace(/^v/, ''), url: apk.browser_download_url } : null;
}

export interface CheckDeps {
  store: Store;
  current: string;
  now?: number;
  fetchLatest?: () => Promise<Response>;
}

const fetchFromGitHub = () =>
  fetch(`https://api.github.com/repos/${UPDATE_REPO}/releases/latest`, {
    headers: { Accept: 'application/vnd.github+json' }
  });

/**
 * The update to offer, or null. Asks GitHub at most once a day and only when the setting is
 * not "off"; in between it reuses the release it remembered. Errors and a missing repository
 * (404 while it is private) are silent. A dismissed version is not offered again.
 */
export async function checkForUpdate(deps: CheckDeps): Promise<Latest | null> {
  const { store, current, now = Date.now(), fetchLatest = fetchFromGitHub } = deps;
  if ((await store.get(KEY_CHECK)) === 'off') return null;

  const last = Number(await store.get(KEY_LAST));
  if (!last || now - last >= DAY_MS || last > now) {
    try {
      const res = await fetchLatest();
      await store.set(KEY_LAST, String(now));
      const latest = res.ok ? readRelease(await res.json()) : null;
      await store.set(KEY_LATEST, latest ? JSON.stringify(latest) : '');
    } catch {
      // Offline or malformed: try again at the next start.
    }
  }

  let latest: Latest | null = null;
  try {
    latest = JSON.parse((await store.get(KEY_LATEST)) || 'null');
  } catch {
    // ignore a corrupted value
  }
  if (!latest || !isNewer(latest.version, current)) return null;
  return latest.version === (await store.get(KEY_DISMISSED)) ? null : latest;
}

export const dismissUpdate = (store: Store, version: string) => store.set(KEY_DISMISSED, version);
