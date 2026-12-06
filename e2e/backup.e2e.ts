import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { zip } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 } });

test('import, export and re-import without duplicates', async ({ page }) => {
  await page.goto('/profile/settings');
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
