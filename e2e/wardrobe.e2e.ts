import { expect, test } from '@playwright/test';
import { garment, importGarments, photo, PNG } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 } });

const piece = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  garment(id, {
    name,
    subType: 'sweater',
    color: { hex: '#1c1917', name: 'Black' },
    ...extra
  });
const cream = { hex: '#efe8d8', name: 'Cream' };

test('grouped by type, light to dark, filtered by category and color together', async ({
  page
}) => {
  await importGarments(
    page,
    [
      piece('1', 'Worn sweater', { photo }),
      piece('2', 'Old sweater', { color: cream }),
      piece('3', 'Linen shirt', { subType: 'shirt', color: cream }),
      piece('4', 'Socks', { category: 'underwear', subType: 'socks' })
    ],
    { [photo]: new Uint8Array(PNG) }
  );
  await page.goto('/wardrobe');

  const headings = page.getByRole('heading', { level: 2 });
  await expect(headings).toHaveText(
    ['Shirt · 1', 'Sweater · 2', 'Socks · 1'].map((t) => new RegExp(t, 'i'))
  );
  // Light to dark inside a type.
  const sweaters = page.locator('section', {
    has: page.getByRole('heading', { name: /sweater/i })
  });
  await expect(sweaters.getByRole('button')).toHaveText([/Old sweater/, /Worn sweater/]);
  // The photo is read from the device and shown.
  await expect(sweaters.getByRole('img')).toHaveCount(1);

  await page.getByRole('button', { name: 'cream' }).click();
  await expect(page).toHaveURL(/color=Cream/);
  await expect(page.getByText('cream · 2')).toBeVisible();
  await expect(headings).toHaveText([/shirt · 1/i, /sweater · 1/i]);

  await page.getByRole('button', { name: 'Tops', exact: true }).click();
  await expect(headings).toHaveText([/shirt · 1/i, /sweater · 1/i]);
  await page.getByRole('button', { name: 'Show every color' }).click();
  await expect(headings).toHaveText([/shirt · 1/i, /sweater · 2/i]);

  await page.getByRole('button', { name: 'Shoes', exact: true }).click();
  await expect(page.getByText('No garments match this category.')).toBeVisible();
  await page.getByRole('button', { name: 'All', exact: true }).click();
  await expect(headings).toHaveCount(3);
});

test('home and past pieces live apart', async ({ page }) => {
  await importGarments(page, [
    piece('1', 'Day tee', { subType: 't-shirt' }),
    piece('2', 'Sleep tee', { subType: 't-shirt', place: 'home' }),
    piece('3', 'Old coat', {
      subType: 'coat',
      category: 'outerwear',
      place: 'gone',
      gone: { on: '2025-03-01', how: 'donated' },
      purchase: { date: '2021-03-01', price: null }
    }),
    piece('4', 'Older coat', {
      subType: 'coat',
      category: 'outerwear',
      place: 'gone',
      gone: { on: '2024-03-01', how: 'sold' },
      purchase: { date: '2022-03-01', price: null }
    }),
    piece('5', 'Lost scarf', { subType: 'scarf', place: 'gone', gone: null })
  ]);
  await page.goto('/wardrobe');

  const places = page.getByRole('navigation', { name: 'Where' });
  const title = page.getByRole('heading', { level: 1 });
  await expect(title).toHaveText('Wardrobe');
  await expect(places.getByRole('button')).toHaveText([/home\s*1/, /past\s*3/]);
  await expect(page.getByText('Sleep tee')).toBeHidden();

  await places.getByRole('button', { name: /home/ }).click();
  await expect(page).toHaveURL(/place=home/);
  await expect(title).toHaveText('Home');
  await expect(places.getByRole('button')).toHaveText([/wardrobe\s*1/, /past\s*3/]);
  await expect(page.getByText('Sleep tee')).toBeVisible();
  await expect(page.getByText('Day tee')).toBeHidden();
  await expect(page.getByText('Worn at home')).toBeVisible();

  await places.getByRole('button', { name: /past/ }).click();
  await expect(title).toHaveText('Past');
  await expect(page.getByRole('heading', { level: 2 })).toHaveText([
    /2025 · 1/,
    /2024 · 1/,
    /no date · 1/
  ]);
  await expect(page.getByText(/donated · 4 years/)).toBeVisible();
  await expect(page.getByText(/sold · 2 years/)).toBeVisible();
  // count 3, average (4y + 2y), one left in 2025 is not this year.
  const summary = page.locator('dl');
  await expect(summary).toContainText('3');
  await expect(summary).toContainText('kept on average');
  await expect(summary).toContainText('3 years');

  await places.getByRole('button', { name: /wardrobe/ }).click();
  await expect(page).not.toHaveURL(/place=/);
  await expect(page.getByText('Day tee')).toBeVisible();
});

test('a brand opens the wardrobe on that brand until cleared; a card opens its garment', async ({
  page
}) => {
  await importGarments(page, [
    piece('1', 'Tee', { subType: 't-shirt', brand: 'Uniqlo' }),
    piece('2', '', { subType: 'shirt', brand: 'uniqlo' }),
    piece('3', 'Other', { subType: 'shirt', brand: 'Zara' })
  ]);
  await page.goto('/wardrobe?brand=Uniqlo');

  await expect(page.getByText('Uniqlo · 2')).toBeVisible();
  await expect(page.getByRole('group', { name: 'Color' })).toBeHidden();
  await expect(page.locator('section').getByRole('button', { name: 'Other' })).toBeHidden();
  // A nameless piece shows its brand.
  await expect(page.getByRole('button', { name: 'uniqlo' })).toBeVisible();

  await page.getByRole('button', { name: 'Show every brand' }).click();
  await expect(page).not.toHaveURL(/brand=/);
  await expect(page.locator('section').getByRole('button', { name: 'Other' })).toBeVisible();

  await page.locator('section').getByRole('button', { name: 'Other' }).click();
  await expect(page).toHaveURL(/\/wardrobe\/3$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Other');
});

test('an empty wardrobe says so', async ({ page }) => {
  await page.goto('/wardrobe');
  await expect(page.getByText('No garments yet. Add your first one with +.')).toBeVisible();
});
