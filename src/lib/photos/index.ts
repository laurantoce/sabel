import { select } from '#lib/db/index.ts';
import { orphans } from './orphans.ts';

// Photos live in OPFS under photos/<sha256>.webp; rows store only the file name.
const MAX_SIDE = 1600;
const DIR = 'photos';

const memory = new Map<string, Blob>();
const urls = new Map<string, string>();
/** When each name was last stored. A sweep leaves recent ones alone: a form may have saved the
 *  file and not written its row yet. */
const stored = new Map<string, number>();
const GRACE_MS = 60_000;
let warned = false;

async function dir(): Promise<FileSystemDirectoryHandle | undefined> {
  try {
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(DIR, { create: true });
  } catch (e) {
    if (!warned) {
      warned = true;
      console.warn('OPFS unavailable, keeping photos in memory: they will not persist.', e);
    }
    return undefined;
  }
}

export async function sha256Hex(bytes: ArrayBuffer | Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Downscales to at most 1600px on the long side, stores as WebP, returns the file name.
 *  A WebP that already fits is stored as it is, so restoring a backup never re-encodes. */
export async function savePhoto(blob: Blob): Promise<string> {
  const bitmap = await createImageBitmap(blob);
  if (blob.type === 'image/webp' && Math.max(bitmap.width, bitmap.height) <= MAX_SIDE) {
    bitmap.close();
    return store(blob);
  }
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = new OffscreenCanvas(w, h);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();
  return store(await canvas.convertToBlob({ type: 'image/webp', quality: 0.85 }));
}

async function store(webp: Blob): Promise<string> {
  const name = `${await sha256Hex(await webp.arrayBuffer())}.webp`;
  await write(name, webp);
  return name;
}

/** Stores a file under the name it already has (sync downloads), after checking that the name
 *  is the SHA-256 of the bytes. */
export async function putPhoto(name: string, blob: Blob): Promise<void> {
  if ((await sha256Hex(await blob.arrayBuffer())) !== name.split('.')[0])
    throw new Error(`Photo ${name} does not match its name`);
  await write(name, blob);
}

async function write(name: string, webp: Blob): Promise<void> {
  stored.set(name, Date.now());

  const d = await dir();
  if (!d) {
    memory.set(name, webp);
    return;
  }
  try {
    await d.getFileHandle(name);
  } catch {
    const w = await (await d.getFileHandle(name, { create: true })).createWritable();
    await w.write(webp);
    await w.close();
  }
}

export async function readPhoto(name: string): Promise<Blob | undefined> {
  const d = await dir();
  if (!d) return memory.get(name);
  try {
    return await (await d.getFileHandle(name)).getFile();
  } catch {
    return undefined;
  }
}

/** Object URL for an <img>, cached per name. */
export async function photoUrl(name: string): Promise<string | undefined> {
  const cached = urls.get(name);
  if (cached) return cached;
  const blob = await readPhoto(name);
  if (!blob) return undefined;
  const url = URL.createObjectURL(blob);
  urls.set(name, url);
  return url;
}

function forget(name: string) {
  const url = urls.get(name);
  if (url) URL.revokeObjectURL(url);
  urls.delete(name);
  memory.delete(name);
}

async function referenced(): Promise<(string | null)[]> {
  const rows = await select<{ p: string | null }>(
    'SELECT image_path AS p FROM garments UNION ALL SELECT image_path FROM outfits'
  );
  return rows.map((r) => r.p);
}

/** Deletes the file unless a garment or outfit still points to it (a photo can be shared).
 *  Call it after the write that dropped the reference has committed. */
export async function releasePhoto(name: string | null | undefined): Promise<void> {
  if (!name) return;
  if ((await referenced()).includes(name)) return;
  forget(name);
  const d = await dir();
  try {
    await d?.removeEntry(name);
  } catch {
    // Already gone.
  }
}

/** Deletes every photo file no row points to. Files stored in the last minute are skipped
 *  unless `all` is set (after an import, which stores photos of rows it may have ignored). */
export async function sweepPhotos({ all = false } = {}): Promise<void> {
  const d = await dir();
  const files: string[] = d
    ? await (async () => {
        const names: string[] = [];
        for await (const key of (d as any).keys() as AsyncIterable<string>) names.push(key);
        return names;
      })()
    : [...memory.keys()];
  const rows = await referenced();
  const cutoff = Date.now() - GRACE_MS;
  for (const name of orphans(files, rows)) {
    if (!all && (stored.get(name) ?? 0) > cutoff) continue;
    forget(name);
    try {
      await d?.removeEntry(name);
    } catch {
      // Already gone.
    }
  }
}
