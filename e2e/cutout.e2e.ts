import { expect, test, type Locator, type Page } from '@playwright/test';
import { importGarments } from './helpers/backup-zip.ts';
import { rectPng, stubCutoutAssets } from './helpers/cutout-stub.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

// 200x300 white, with a red rectangle (the "garment") at 60..140 x 100..220.
const upload = (name: string) => ({
  name,
  mimeType: 'image/png',
  buffer: rectPng(200, 300, [60, 100, 140, 220])
});

async function open(page: Page, files = [upload('a.png')]) {
  await importGarments(page, []);
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });
  const choosing = page.waitForEvent('filechooser');
  await form.getByRole('button', { name: 'Choose photo' }).click();
  await (await choosing).setFiles(files);
  return form;
}

/** Natural size and the alpha of the corner and the middle of the shown photo. */
const look = (img: Locator) =>
  img.evaluate(async (el: HTMLImageElement) => {
    await el.decode();
    const c = document.createElement('canvas');
    c.width = el.naturalWidth;
    c.height = el.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(el, 0, 0);
    const at = (x: number, y: number) => [...ctx.getImageData(x, y, 1, 1).data];
    return {
      width: el.naturalWidth,
      height: el.naturalHeight,
      corner: at(0, 0),
      middle: at(Math.floor(c.width / 2), Math.floor(c.height / 2))
    };
  });

test('removes the background on the device, can go back, and saves the cut-out', async ({
  page
}) => {
  const hits = await stubCutoutAssets(page);
  const form = await open(page);
  const img = form.getByRole('img', { name: 'Photo' });
  expect((await look(img)).width).toBe(200);
  // Nothing is downloaded or run until it is tapped.
  expect(hits).toEqual({ subject: 0, garments: 0, wasm: 0 });

  await form.getByRole('button', { name: 'Remove background' }).click();
  await expect(form.getByRole('button', { name: 'Back to original' })).toBeVisible();
  const cut = await look(img);
  // Cropped to the garment plus a small margin, transparent around it, the red piece inside.
  expect(cut.width).toBeLessThan(120);
  expect(cut.height).toBeLessThan(160);
  expect(cut.corner[3]).toBe(0);
  // (WebP is lossy: red, give or take a little.)
  expect(cut.middle[0]).toBeGreaterThan(240);
  expect(cut.middle[1]).toBeLessThan(15);
  expect(cut.middle[3]).toBe(255);
  expect(hits).toEqual({ subject: 1, garments: 0, wasm: 1 });

  await form.getByRole('button', { name: 'Back to original' }).click();
  expect((await look(img)).width).toBe(200);
  await expect(form.getByRole('button', { name: 'Back to original' })).toHaveCount(0);

  // Switching to Garment only downloads the garment model lazily and reuses the cached runtime.
  await form.getByRole('button', { name: 'Garment only' }).click();
  await form.getByRole('button', { name: 'Remove background' }).click();
  await expect(form.getByRole('button', { name: 'Back to original' })).toBeVisible();
  expect((await look(img)).corner[3]).toBe(0);
  expect(hits).toEqual({ subject: 1, garments: 1, wasm: 1 });

  // Repeating uses the cached model, not the network.
  await form.getByRole('button', { name: 'Back to original' }).click();
  await form.getByRole('button', { name: 'Remove background' }).click();
  await expect(form.getByRole('button', { name: 'Back to original' })).toBeVisible();
  expect(hits).toEqual({ subject: 1, garments: 1, wasm: 1 });

  await form.getByLabel('Name', { exact: true }).fill('Red tee');
  await form.getByRole('button', { name: 'Add garment' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('button', { name: /Red tee/ })).toBeVisible();
});

test('a part that is not in the photo says so and keeps the photo', async ({ page }) => {
  await stubCutoutAssets(page);
  const form = await open(page);
  await form.getByRole('button', { name: 'Garment only' }).click();
  await form.getByRole('button', { name: 'Lower', exact: true }).click();
  await form.getByRole('button', { name: 'Remove background' }).click();
  await expect(form.getByRole('alert')).toContainText("Couldn't find that garment");
  expect((await look(form.getByRole('img', { name: 'Photo' }))).width).toBe(200);
  await expect(form.getByRole('button', { name: 'Back to original' })).toHaveCount(0);
});

test('offline on first use: clear message, photo unchanged, works again later', async ({
  page
}) => {
  await stubCutoutAssets(page, { fail: true });
  const form = await open(page);
  await form.getByRole('button', { name: 'Remove background' }).click();
  await expect(form.getByRole('alert')).toContainText("Couldn't download the cut-out model");
  expect((await look(form.getByRole('img', { name: 'Photo' }))).width).toBe(200);

  await page.unrouteAll();
  await stubCutoutAssets(page);
  await form.getByRole('button', { name: 'Remove background' }).click();
  await expect(form.getByRole('button', { name: 'Back to original' })).toBeVisible();
  await expect(form.getByRole('alert')).toHaveCount(0);
});

test('a batch chooses the background once, then each photo is cut out', async ({ page }) => {
  await stubCutoutAssets(page);
  const sheet = await open(page, [upload('a.png'), upload('b.png')]);
  // The choice comes first; the form has not started.
  await expect(sheet.getByText('2 photos')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Keep background' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await sheet.getByRole('button', { name: 'No background' }).click();
  await sheet.getByRole('button', { name: 'Start' }).click();

  await expect(sheet.getByText('1 of 2')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Back to original' })).toBeVisible();
  const img = sheet.getByRole('img', { name: 'Photo' });
  expect((await look(img)).corner[3]).toBe(0);
  await sheet.getByRole('button', { name: 'Back to original' }).click();
  expect((await look(img)).width).toBe(200);

  await sheet.getByRole('button', { name: 'Skip' }).click();
  await expect(sheet.getByText('2 of 2')).toBeVisible();
  await expect(sheet.getByRole('button', { name: 'Back to original' })).toBeVisible();
});
