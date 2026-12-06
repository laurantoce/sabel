import { expect, test } from '@playwright/test';
import { garment, importGarments, photo, PNG } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const piece = (id: string, extra: Record<string, unknown> = {}) =>
  garment(id, { subType: 't-shirt', color: { hex: '#efe8d8', name: 'Cream' }, ...extra });

test('the label leads with the own name, else the brand, else the type', async ({ page }) => {
  await importGarments(page, [
    piece('1', { name: 'Concert tee', brand: 'Uniqlo' }),
    piece('2', { brand: 'Uniqlo' }),
    piece('3'),
    piece('4', { subType: null, category: 'shoes' })
  ]);
  const title = page.getByRole('heading', { level: 1 });

  await page.goto('/wardrobe/1');
  await expect(title).toHaveText('Concert tee');
  // With its own name, the brand moves under it.
  await expect(page.locator('.tag .meta.mt-1')).toHaveText('Uniqlo');

  await page.goto('/wardrobe/2');
  await expect(title).toHaveText('Uniqlo');
  await expect(page.locator('.tag .meta.mt-1')).toBeHidden();

  await page.goto('/wardrobe/3');
  await expect(title).toHaveText('T-shirt');
  const rows = page.locator('.tag-row');
  await expect(rows.filter({ hasText: 'Garment' })).toContainText('T-shirt');
  await expect(rows.filter({ hasText: 'Color' })).toContainText('Cream');
  await expect(rows.filter({ hasText: 'Material' })).toContainText('Cotton 100%');

  await page.goto('/wardrobe/4');
  await expect(title).toHaveText('Shoes');
});

test('details show price, date, notes and the photo, which opens full screen', async ({ page }) => {
  await importGarments(
    page,
    [
      piece('1', {
        name: 'Tee',
        photo,
        purchase: { date: '2025-03-15', price: 19.9 },
        notes: 'Runs small.'
      })
    ],
    { [photo]: new Uint8Array(PNG) }
  );
  await page.goto('/wardrobe/1');
  await expect(page.locator('.tag-row').filter({ hasText: 'Price' })).toContainText('€19.90');
  await expect(page.locator('.tag-row').filter({ hasText: 'Purchase date' })).toContainText(
    'Mar 15, 2025'
  );
  await expect(page.getByText('Runs small.')).toBeVisible();

  await page.getByRole('button', { name: 'Open photo' }).click();
  const viewer = page.getByRole('dialog', { name: 'Tee' });
  await expect(viewer.getByRole('img')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
});

test('a piece leaves with a date and how, shows in the past, and comes back', async ({ page }) => {
  await importGarments(page, [piece('1', { name: 'Day tee' })]);
  await page.goto('/wardrobe');
  await page.getByRole('button', { name: /Day tee/ }).click();
  await expect(page).toHaveURL(/\/wardrobe\/1$/);

  await page.getByRole('button', { name: "I don't have it anymore" }).click();
  const sheet = page.getByRole('dialog', { name: "I don't have it anymore" });
  await sheet.getByRole('button', { name: 'sold' }).click();
  await expect(sheet.getByRole('button', { name: 'sold' })).toHaveAttribute('aria-pressed', 'true');
  await sheet.getByLabel('when').fill('2026-03-15');
  await sheet.getByRole('button', { name: 'Move to past' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: 'I have it again' })).toBeVisible();
  await expect(page.locator('.tag .meta.mt-1')).toHaveText('left March 2026 · sold');

  // It survives a reload and sits in the past, not in the wardrobe.
  await page.goto('/wardrobe');
  await expect(page.getByText('No garments yet.')).toBeHidden();
  await expect(page.getByRole('button', { name: /Day tee/ })).toBeHidden();
  await page.goto('/wardrobe?place=gone');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/2026 · 1/);
  await expect(page.getByText(/sold/)).toBeVisible();

  await page.getByRole('button', { name: /Day tee/ }).click();
  await page.getByRole('button', { name: 'I have it again' }).click();
  await expect(page.getByRole('button', { name: "I don't have it anymore" })).toBeVisible();
  await expect(page.locator('.tag .meta.mt-1')).toBeHidden();
  await page.goto('/wardrobe');
  await expect(page.getByRole('button', { name: /Day tee/ })).toBeVisible();
});

test('favorite toggles and sticks; delete asks first and removes the piece', async ({ page }) => {
  await importGarments(page, [piece('1', { name: 'Tee' }), piece('2', { name: 'Other' })]);
  await page.goto('/wardrobe/1');

  await page.getByRole('button', { name: 'Favorite garment' }).click();
  await expect(page.getByRole('button', { name: 'Unfavorite garment' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Unfavorite garment' })).toBeVisible();

  await page.getByRole('button', { name: 'Delete garment' }).click();
  const confirmation = page.getByRole('alertdialog');
  await expect(confirmation.getByRole('heading')).toHaveText('Delete garment?');
  await confirmation.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirmation).toBeHidden();
  await expect(page).toHaveURL(/\/wardrobe\/1$/);

  await page.getByRole('button', { name: 'Delete garment' }).click();
  await confirmation.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect(page.getByRole('button', { name: /Tee/ })).toBeHidden();
  await expect(page.getByRole('button', { name: /No photo Other/ })).toBeVisible();
});

test('a bag hangs on a leather tag with its maker and outfit count', async ({ page }) => {
  await importGarments(page, [
    piece('1', {
      name: 'Sibilla',
      subType: 'bag',
      category: 'accessory',
      brand: 'Coccinelle',
      color: { hex: '#8a4b2a', name: 'Brown' }
    })
  ]);
  await page.goto('/wardrobe/1');

  const tag = page.locator('.bag-hangtag');
  await expect(tag).toContainText('Sibilla');
  await expect(tag).toContainText('Sala Baganza · 1978');
  await expect(tag).toContainText('Coccinelle');
  await expect(tag.locator('.tag-row').filter({ hasText: 'In outfits' })).toContainText('0');
  // A bag has no "Garment" row, and a piece that is not a bag has no hang tag.
  await expect(tag.getByText('Garment', { exact: true })).toBeHidden();

  await importGarments(page, [piece('2', { name: 'Tee' })]);
  await page.goto('/wardrobe/2');
  await expect(page.locator('.bag-hangtag')).toBeHidden();
  await expect(page.locator('.tag')).toBeVisible();
});

test('the sheet follows a touch drag, snaps back when short, closes when long; Escape closes', async ({
  page
}) => {
  await importGarments(page, [piece('1', { name: 'Day tee' })]);
  await page.goto('/wardrobe/1');
  const open = () => page.getByRole('button', { name: "I don't have it anymore" }).click();
  await open();
  const sheet = page.getByRole('dialog', { name: "I don't have it anymore" });
  const touch = await page.context().newCDPSession(page);

  await expect(sheet).toHaveCSS('translate', 'none');
  const bounds = (await sheet.boundingBox())!;
  const handle = { x: bounds.x + bounds.width / 2, y: bounds.y + 15 };

  let moveTime = 0;
  async function dragTo(distance: number, duration = 0.2) {
    moveTime = Date.now() / 1000 - 0.02;
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [handle],
      timestamp: moveTime - duration
    });
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: handle.x, y: handle.y + distance }],
      timestamp: moveTime
    });
  }
  const release = () =>
    touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
      timestamp: moveTime + 0.01
    });

  await dragTo(16);
  await expect(sheet).toHaveCSS('translate', '0px 16px');
  await release();
  await expect(sheet).toHaveCSS('translate', 'none');
  await expect(sheet).toBeVisible();

  await dragTo(150);
  await release();
  await expect(sheet).toBeHidden();

  await open();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();

  // The Close button asks the same way, and the page behind is usable again.
  await open();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole('button', { name: "I don't have it anymore" })).toBeVisible();
});
