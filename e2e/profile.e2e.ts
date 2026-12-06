import { expect, test } from '@playwright/test';
import { garment, importGarments, outfit } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 } });

const piece = (id: string, name: string, extra: Record<string, unknown> = {}) =>
  garment(id, {
    name,
    subType: 'sweater',
    color: { hex: '#1c1917', name: 'Black' },
    ...extra
  });
const bag = (id: string, name: string, brand: string | null, extra: Record<string, unknown> = {}) =>
  garment(id, {
    name,
    category: 'accessory',
    subType: 'bag',
    brand,
    color: { hex: '#efe8d8', name: 'Cream' },
    ...extra
  });

test('the hub shows who you are, with no passport until the first bag', async ({ page }) => {
  await importGarments(
    page,
    [piece('1', 'Sweater'), piece('2', 'Other sweater'), piece('3', 'Tried', { place: 'trying' })],
    {},
    { outfits: [outfit('o1', 'o1', ['1', '2'])], profile: { name: 'Ada Lovelace' } }
  );
  await page.goto('/profile');

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ada Lovelace');
  await expect(page.getByText('AL', { exact: true })).toBeVisible();
  // Only pieces in the wardrobe count, not the one being tried on.
  await expect(page.getByText('Garments')).toBeVisible();
  await expect(page.locator('dl')).toContainText('2');
  await expect(page.locator('dl div').nth(1)).toContainText('1');
  await expect(page.getByRole('region', { name: 'The passport' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Your numbers' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Export/ })).toHaveCount(0);
});

test('numbers count what is in a saved outfit and open a brand in the wardrobe', async ({
  page
}) => {
  await importGarments(
    page,
    [
      piece('1', 'Worn sweater', { brand: 'Uniqlo', purchase: { date: '2025-03-15', price: 40 } }),
      piece('2', 'Second sweater', { brand: 'uniqlo' }),
      piece('3', 'Forgotten sweater', { brand: 'Zara' }),
      piece('4', 'Socks', { category: 'underwear', subType: 'socks' }),
      piece('5', 'Old coat', {
        brand: 'Zara',
        place: 'gone',
        gone: { on: '2026-01-01', how: 'sold' }
      })
    ],
    {},
    { outfits: [outfit('o1', 'o1', ['1', '2']), outfit('o2', 'o2', ['1'])] }
  );
  await page.goto('/profile/numbers');

  // Underwear is not counted; used = in a saved outfit.
  await expect(page.getByText('2', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('of 3')).toBeVisible();
  await expect(page.getByText('pieces are in at least one outfit')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Worn sweater' })).toContainText('2 outfits');
  // Same type and color.
  await expect(page.getByRole('button', { name: /Sweater · black/i })).toContainText('3');
  // The only unused piece.
  await expect(page.getByRole('link', { name: 'Forgotten sweater' })).toBeVisible();

  await page.getByRole('link', { name: /^Zara/ }).click();
  await expect(page).toHaveURL(/\/wardrobe\?brand=Zara$/);
  await expect(page.getByText('Zara · 1', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Forgotten sweater/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Worn sweater/ })).toHaveCount(0);

  await page.goBack();
  await page.getByRole('link', { name: /^Uniqlo/ }).click();
  await expect(page.getByText('Uniqlo · 2', { exact: true })).toBeVisible();
});

test('without outfits the numbers invite you to create one, and the brands remain', async ({
  page
}) => {
  await importGarments(page, [piece('1', 'Sweater', { brand: 'Uniqlo' })]);
  await page.goto('/profile/numbers');
  await expect(
    page.getByRole('link', { name: 'Create your first outfit to see what you use' })
  ).toBeVisible();
  await expect(page.getByRole('link', { name: /^Uniqlo/ })).toBeVisible();
});

test('charts group the wardrobe and switch between pie and bars', async ({ page }) => {
  await importGarments(page, [
    piece('1', 'A', {
      purchase: { date: '2026-03-02', price: 30 },
      materials: [{ name: 'wool', pct: 100 }]
    }),
    piece('2', 'B', { color: { hex: '#efe8d8', name: 'Cream' } }),
    piece('3', 'C', {
      category: 'bottom',
      subType: 'jeans',
      purchase: { date: '2026-04-02', price: 50 }
    }),
    piece('4', 'Home', { place: 'home' })
  ]);
  await page.goto('/profile/numbers/charts');

  await expect(
    page.getByRole('heading', { name: 'Colors, categories and spending' })
  ).toBeVisible();
  // The piece worn at home is not counted.
  await expect(page.locator('dl').first()).toContainText('3');
  await expect(page.getByRole('button', { name: 'Tops: 2 (67%)' }).first()).toBeVisible();
  await expect(page.getByText('€80.00').first()).toBeVisible();

  await page.getByRole('button', { name: 'Bar', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Tops: 2 (67%)' })).toHaveCount(0);
  await expect(page.getByText('Black').first()).toBeVisible();

  await page.getByRole('button', { name: 'Week', exact: true }).click();
  await expect(page.getByText('No purchases in this period.')).toBeVisible();
});

test('a bag without a brand opens the passport, still without a stamp', async ({ page }) => {
  await importGarments(page, [bag('b1', 'Plain bag', null), piece('1', 'Sweater')]);
  await page.goto('/profile');
  await expect(page.getByRole('region', { name: 'The passport' })).toBeVisible();
  await expect(page.getByText('Your first stamp appears')).toBeVisible();
});

test('the passport stamps owned brands and leads to the collection', async ({ page }) => {
  await importGarments(page, [
    bag('b1', 'C-Me Small', 'Coccinelle', { purchase: { date: '2024-03-12', price: null } }),
    bag('b2', 'Sibilla Maxi', 'Tramontano'),
    bag('b3', 'Second Coccinelle', 'Coccinelle'),
    bag('b4', 'Borrowed', 'Zanellato', { place: 'trying' }),
    garment('belt', { name: 'Belt', category: 'accessory', subType: 'belt' })
  ]);
  await page.goto('/profile');
  const passport = page.getByRole('region', { name: 'The passport' });
  await expect(passport.getByRole('listitem')).toHaveCount(2);
  await expect(
    passport.getByRole('img', { name: /^Coccinelle, Sala Baganza, Italy, .*2024$/ })
  ).toBeVisible();
  await expect(
    passport.getByRole('img', { name: 'Tramontano, Naples, Italy, Since 1865' })
  ).toBeVisible();

  await passport.getByRole('link', { name: 'The collection' }).click();
  await expect(page).toHaveURL(/\/profile\/bags$/);
  await expect(page.getByRole('heading', { name: 'The collection' })).toBeVisible();
  // Only owned bags count; the one being tried is shown but not counted.
  await expect(page.getByText('3 bags · 2 brands')).toBeVisible();
  await expect(page.getByRole('link', { name: /Borrowed/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /Belt/ })).toHaveCount(0);

  await page.getByRole('button', { name: 'Tramontano', exact: true }).click();
  await expect(page).toHaveURL(/brand=tramontano/);
  await expect(page.getByRole('link', { name: /C-Me Small/ })).toHaveCount(0);
  await page.getByRole('link', { name: /Sibilla Maxi/ }).click();
  await expect(page.locator('.bag-hangtag')).toContainText('Sibilla Maxi');
});

test('settings keep the profile, language and appearance after a reload', async ({ page }) => {
  await page.goto('/profile/settings');
  const save = page.getByRole('button', { name: 'Save', exact: true });
  await expect(save).toBeHidden();

  await page.getByLabel('Name', { exact: true }).fill('Ada Lovelace');
  await page.getByLabel('Age', { exact: true }).fill('36');
  await page.getByRole('button', { name: 'Female', exact: true }).click();
  await page.getByRole('button', { name: 'Skin tone 4/10' }).click();
  await save.click();
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.getByRole('button', { name: 'Blue', exact: true }).click();
  await page.getByRole('button', { name: 'Italiano', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Impostazioni');

  await page.reload();
  await expect(page.getByLabel('Nome', { exact: true })).toHaveValue('Ada Lovelace');
  await expect(page.getByLabel('Età', { exact: true })).toHaveValue('36');
  await expect(page.getByRole('button', { name: 'Donna', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByRole('button', { name: 'Carnagione 4/10' })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.getByRole('button', { name: 'Italiano', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'blue');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(18, 18, 17)');

  // The hub shows the saved name.
  await page.goto('/profile');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ada Lovelace');
});

test('leaving settings with unsaved edits asks first', async ({ page }) => {
  await page.goto('/profile/settings');
  await page.getByLabel('Name', { exact: true }).fill('Ada');
  await page.getByRole('button', { name: 'Back' }).click();
  const dialog = page.getByRole('alertdialog', { name: 'Discard unsaved changes?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/profile\/settings$/);

  await page.getByRole('button', { name: 'Back' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await expect(page).toHaveURL(/\/profile$/);
});

test('an invalid age is not saved', async ({ page }) => {
  await page.goto('/profile/settings');
  await page.getByLabel('Age', { exact: true }).fill('200');
  await page.getByLabel('Age', { exact: true }).blur();
  await expect(page.getByText('Enter an age between 0 and 150.')).toBeVisible();
});
