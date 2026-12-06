import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { crc32, deflateSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';

test.use({ viewport: { width: 390, height: 844 } });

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
const PNG = png();
const photo = createHash('sha256').update(PNG).digest('hex') + '.png';
const stamp = '2026-01-01T00:00:00.000Z';
const garment = (id: string, extra = {}) => ({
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
const sabel = {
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
const zip = Buffer.from(
  zipSync({
    'sabel.json': strToU8(JSON.stringify(sabel)),
    [`photos/${photo}`]: new Uint8Array(PNG)
  })
);

test('import, export and re-import without duplicates', async ({ page }) => {
  await page.goto('/profile');
  const input = page.getByTestId('import-file');
  const status = page.getByRole('status');
  const file = { name: 'in.zip', mimeType: 'application/zip', buffer: zip };

  await input.setInputFiles(file);
  await expect(status).toHaveText('Imported 2 garments, 1 outfits, 1 photos (0 skipped).');

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Export/ }).click();
  const d = await download;
  expect(d.suggestedFilename()).toMatch(/^sabel-\d{4}-\d{2}-\d{2}\.zip$/);
  const out = unzipSync(new Uint8Array(readFileSync((await d.path())!)));
  const json = JSON.parse(strFromU8(out['sabel.json']));
  expect(json.format).toBe('sabel');
  expect(json.garments).toHaveLength(2);
  expect(json.outfits).toHaveLength(1);
  expect(json.outfits[0].garmentIds).toHaveLength(2);
  expect(json.garments[0].materials).toEqual([{ name: 'cotton', pct: 100 }]);
  expect(Object.keys(out).filter((k) => /^photos\/[0-9a-f]{64}\.webp$/.test(k))).toHaveLength(1);

  await input.setInputFiles(file);
  await expect(status).toHaveText('Imported 0 garments, 0 outfits, 1 photos (0 skipped).');
  const download2 = page.waitForEvent('download');
  await page.getByRole('button', { name: /^Export/ }).click();
  const again = JSON.parse(
    strFromU8(
      unzipSync(new Uint8Array(readFileSync((await (await download2).path())!)))['sabel.json']
    )
  );
  expect(again.garments).toHaveLength(2);
  expect(again.outfits).toHaveLength(1);
});
