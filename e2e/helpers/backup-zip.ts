import { createHash } from 'node:crypto';
import { crc32, deflateSync } from 'node:zlib';
import { expect, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';

// A valid 2x2 RGBA PNG built by hand (zlib + crc32 from node).
function png(): Buffer {
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr.set([8, 6, 0, 0, 0], 8);
  const row = Buffer.from([0, 200, 30, 30, 255, 200, 30, 30, 128]);
  const raw = Buffer.concat([row, row]);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0))
  ]);
}
export const PNG = png();
export const photo = createHash('sha256').update(PNG).digest('hex') + '.png';
export const stamp = '2026-01-01T00:00:00.000Z';
export const garment = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  name: null,
  category: 'top',
  subType: null,
  color: { hex: '#112233', name: null },
  materials: [{ name: 'cotton', pct: 100 }],
  brand: null,
  purchase: null,
  photo: null,
  sourceUrl: null,
  notes: null,
  occasion: null,
  place: 'wardrobe',
  gone: null,
  favorite: false,
  createdAt: stamp,
  updatedAt: stamp,
  ...extra
});
export const sabel = {
  format: 'sabel',
  version: 1,
  exportedAt: stamp,
  profile: { name: null, language: null, gender: null, skinTone: null, age: null },
  garments: [garment('g1', { photo }), garment('g2')],
  outfits: [
    {
      id: 'o1',
      name: 'Look',
      season: null,
      occasion: null,
      notes: null,
      photo: null,
      garmentIds: ['g1', 'g2'],
      favorite: false,
      createdAt: stamp,
      updatedAt: stamp
    }
  ]
};
export const zip = Buffer.from(
  zipSync({
    'sabel.json': strToU8(JSON.stringify(sabel)),
    [`photos/${photo}`]: new Uint8Array(PNG)
  })
);

export const outfit = (id: string, name: string, garmentIds: string[], extra = {}) => ({
  id,
  name,
  season: null,
  occasion: null,
  notes: null,
  photo: null,
  garmentIds,
  favorite: false,
  createdAt: stamp,
  updatedAt: stamp,
  ...extra
});

export interface BackupExtra {
  outfits?: unknown[];
  profile?: Partial<Record<keyof typeof sabel.profile, unknown>>;
}

/** A backup zip holding these garments (and optionally outfits and profile fields), in the
 *  format of docs/export-format.md. */
export function backupZip(
  garments: unknown[],
  photos: Record<string, Uint8Array> = {},
  extra: BackupExtra | unknown[] = {}
): Buffer {
  if (Array.isArray(extra)) extra = { outfits: extra };
  const data = {
    ...sabel,
    garments,
    outfits: extra.outfits ?? [],
    profile: { ...sabel.profile, ...extra.profile }
  };
  const files: Record<string, Uint8Array> = { 'sabel.json': strToU8(JSON.stringify(data)) };
  for (const [name, bytes] of Object.entries(photos)) files[`photos/${name}`] = bytes;
  return Buffer.from(zipSync(files));
}

/** Seeds the local database through the profile Import. */
export async function importGarments(
  page: Page,
  garments: unknown[],
  photos: Record<string, Uint8Array> = {},
  extra: BackupExtra | unknown[] = {}
) {
  await page.goto('/profile/settings');
  await page.getByTestId('import-file').setInputFiles({
    name: 'in.zip',
    mimeType: 'application/zip',
    buffer: backupZip(garments, photos, extra)
  });
  await expect(page.getByRole('status')).toContainText('Imported');
}
