import { expect, test, type Page } from '@playwright/test';
import { garment, importGarments, photo, PNG } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

/** File names under photos/ in OPFS. */
const files = (page: Page) =>
  page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('photos', { create: true });
    const names: string[] = [];
    for await (const key of (dir as any).keys()) names.push(key);
    return names.sort();
  });

/** A PNG that differs from the helper's one, so it gets another file name. */
const otherPng = (page: Page) =>
  page.evaluate(async () => {
    const canvas = new OffscreenCanvas(3, 3);
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#2255aa';
    c.fillRect(0, 0, 3, 3);
    return [
      ...new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
    ];
  });

const piece = (id: string, extra: Record<string, unknown> = {}) =>
  garment(id, { name: `Piece ${id}`, subType: 't-shirt', ...extra });
const png = { [photo]: new Uint8Array(PNG) };

test('replacing a photo in the form deletes the old file', async ({ page }) => {
  await importGarments(page, [piece('1', { photo })], png);
  const [old] = await files(page);
  expect(await files(page)).toHaveLength(1);

  await page.goto('/wardrobe/1');
  await page.getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('dialog', { name: 'Edit garment' });
  await form.getByRole('button', { name: 'Remove photo' }).click();
  const choosing = page.waitForEvent('filechooser');
  await form.getByRole('button', { name: 'Choose photo' }).click();
  await (
    await choosing
  ).setFiles({
    name: 'new.png',
    mimeType: 'image/png',
    buffer: Buffer.from(await otherPng(page))
  });
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();

  await expect.poll(() => files(page)).toHaveLength(1);
  expect(await files(page)).not.toContain(old);
});

test('deleting a garment deletes its photo, but a shared file stays while used', async ({
  page
}) => {
  // Two pieces share one photo.
  await importGarments(page, [piece('1', { photo }), piece('2', { photo })], png);
  expect(await files(page)).toHaveLength(1);

  await page.goto('/wardrobe/1');
  await page.getByRole('button', { name: 'Delete garment' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  expect(await files(page)).toHaveLength(1);

  await page.goto('/wardrobe/2');
  await page.getByRole('button', { name: 'Delete garment' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect.poll(() => files(page)).toEqual([]);
});

test('files no row points to are swept when the app starts', async ({ page }) => {
  await importGarments(page, [piece('1', { photo })], png);
  await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('photos');
    const w = await (await dir.getFileHandle('stray.webp', { create: true })).createWritable();
    await w.write('x');
    await w.close();
  });
  expect(await files(page)).toHaveLength(2);
  await page.reload();
  await expect.poll(() => files(page), { timeout: 15_000 }).toHaveLength(1);
  expect(await files(page)).not.toContain('stray.webp');
});

test('the photo viewer replaces and deletes the photo', async ({ page }) => {
  await importGarments(page, [piece('1', { photo })], png);
  const [old] = await files(page);
  await page.goto('/wardrobe/1');

  await page.getByRole('button', { name: 'Open photo' }).click();
  const viewer = page.getByRole('dialog', { name: 'Piece 1' });
  const choosing = page.waitForEvent('filechooser');
  await viewer.getByRole('button', { name: 'Replace photo' }).click();
  await (
    await choosing
  ).setFiles({
    name: 'new.png',
    mimeType: 'image/png',
    buffer: Buffer.from(await otherPng(page))
  });
  await expect.poll(async () => (await files(page))[0]).not.toBe(old);
  expect(await files(page)).toHaveLength(1);
  await expect(viewer.getByRole('img')).toBeVisible();

  // Delete asks first.
  await viewer.getByRole('button', { name: 'Delete photo' }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation.getByRole('heading')).toHaveText('Delete photo?');
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  expect(await files(page)).toHaveLength(1);

  await viewer.getByRole('button', { name: 'Delete photo' }).click();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(viewer).toBeHidden();
  await expect.poll(() => files(page)).toEqual([]);
  await expect(page.getByRole('button', { name: 'Open photo' })).toBeHidden();
  // The piece is still there, without a photo, after a reload.
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Piece 1');
  await expect(page.getByRole('button', { name: 'Open photo' })).toBeHidden();
});
