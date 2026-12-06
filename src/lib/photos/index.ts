// Photos live in OPFS under photos/<sha256>.webp; rows store only the file name.
const MAX_SIDE = 1600;
const DIR = 'photos';

const memory = new Map<string, Blob>();
const urls = new Map<string, string>();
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

  const d = await dir();
  if (!d) {
    memory.set(name, webp);
    return name;
  }
  try {
    await d.getFileHandle(name);
  } catch {
    const w = await (await d.getFileHandle(name, { create: true })).createWritable();
    await w.write(webp);
    await w.close();
  }
  return name;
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
