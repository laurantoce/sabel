import { readPhoto } from './index.ts';

const known = new Map<string, Promise<boolean>>();

/** True when the stored photo has transparent pixels, which is how a cut-out differs from a
 *  plain photo (every photo is a .webp, so the file name cannot tell). Looked at once per photo
 *  on a small copy, then remembered. */
export function isCutOut(name: string): Promise<boolean> {
  let result = known.get(name);
  if (!result) {
    result = detect(name).catch(() => false);
    known.set(name, result);
  }
  return result;
}

async function detect(name: string): Promise<boolean> {
  const blob = await readPhoto(name);
  if (!blob) return false;
  const bitmap = await createImageBitmap(blob);
  const side = 32;
  const canvas = new OffscreenCanvas(side, side);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0, side, side);
  bitmap.close();
  const { data } = ctx.getImageData(0, 0, side, side);
  for (let i = 3; i < data.length; i += 4) if (data[i] < 250) return true;
  return false;
}
