import { CACHE_NAME } from './config.ts';

/** Fetches a file once and keeps it in the Cache API, so later uses work offline. `onBytes`
 *  receives the bytes received so far while downloading (not called for a cached file). */
export async function loadAsset(
  url: string,
  onBytes?: (loaded: number) => void
): Promise<ArrayBuffer> {
  const cache = await openCache();
  const hit = await cache?.match(url);
  if (hit) return hit.arrayBuffer();

  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`Download failed: ${response.status}`);
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    loaded += value.length;
    onBytes?.(loaded);
  }
  const bytes = new Uint8Array(loaded);
  let at = 0;
  for (const c of chunks) {
    bytes.set(c, at);
    at += c.length;
  }
  try {
    await cache?.put(url, new Response(bytes.slice()));
  } catch {
    // Quota or private mode: it works now and downloads again next time.
  }
  return bytes.buffer;
}

async function openCache(): Promise<Cache | undefined> {
  try {
    return await caches.open(CACHE_NAME);
  } catch {
    return undefined;
  }
}
