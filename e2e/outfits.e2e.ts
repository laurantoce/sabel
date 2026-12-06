import { expect, test } from '@playwright/test';
import { garment, importGarments, outfit, photo, PNG } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const piece = (id: string, name: string, category: string, extra: Record<string, unknown> = {}) =>
  garment(id, { name, category, subType: null, ...extra });

const wardrobe = [
  piece('shirt', 'Linen shirt', 'top', { photo }),
  piece('chinos', 'Chinos', 'bottom', { photo }),
  piece('loafers', 'Loafers', 'shoes'),
  piece('old', 'Old jumper', 'top', { place: 'gone', gone: { on: '2025-05-01', how: 'sold' } }),
  piece('slippers', 'Slippers', 'shoes', { place: 'home' }),
  piece('coat', 'Camel coat', 'outerwear', { place: 'trying' })
];

test('an outfit is built in the picker by category, shown as a flat lay, edited and deleted', async ({
  page
}) => {
  await importGarments(page, wardrobe, { [photo]: new Uint8Array(PNG) });
  await page.goto('/outfits?adding=1');

  const form = page.getByRole('dialog', { name: 'New outfit' });
  await form.getByLabel('Name').fill('Office');
  await form.getByRole('button', { name: /^Garments/ }).click();

  const picker = page.getByRole('dialog', { name: 'Garments', exact: true });
  // Only wardrobe and trying pieces are offered.
  await expect(picker.getByRole('button', { name: 'Old jumper' })).toHaveCount(0);
  await expect(picker.getByRole('button', { name: 'Slippers' })).toHaveCount(0);
  await expect(picker.getByRole('button', { name: 'Camel coat' })).toBeVisible();

  await picker.getByRole('button', { name: 'Linen shirt' }).click();
  await picker.getByRole('button', { name: 'Bottoms', exact: true }).click();
  await expect(picker.getByRole('button', { name: 'Linen shirt' })).toHaveCount(0);
  await picker.getByRole('button', { name: 'Chinos' }).click();
  // The preview keeps every chosen piece, whatever the filter shows.
  await expect(picker.getByTestId('flat-lay').getByRole('img')).toHaveCount(2);
  await expect(picker.getByTestId('flat-lay')).toHaveAttribute('data-layout', 'overlap');
  await picker.getByRole('button', { name: /Done · 2/ }).click();

  await form.getByRole('group', { name: 'Season' }).getByRole('button', { name: 'Summer' }).click();
  await form.getByRole('group', { name: 'Occasion' }).getByRole('button', { name: 'Work' }).click();
  await form.getByRole('button', { name: 'Create outfit' }).click();
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(/\/outfits$/);

  await expect(page.getByText('1 saved outfits')).toBeVisible();
  const card = page.getByRole('button', { name: /Office/ });
  await expect(card).toContainText('Summer · Work');
  await expect(card.getByTestId('flat-lay')).toHaveAttribute('data-layout', 'overlap');

  await card.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Office');
  await expect(page.getByTestId('flat-lay').getByRole('img')).toHaveCount(2);
  await expect(page.getByRole('link', { name: 'Linen shirt' })).toBeVisible();

  // Edit: swap the chinos for the loafers (a piece without a photo makes the lay a grid).
  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit outfit' });
  await expect(edit.getByLabel('Name')).toHaveValue('Office');
  await edit.getByLabel('Name').fill('Office day');
  await edit.getByRole('button', { name: /^Garments/ }).click();
  const again = page.getByRole('dialog', { name: 'Garments', exact: true });
  await again.getByRole('button', { name: 'Chinos' }).click();
  await again.getByRole('button', { name: 'Loafers' }).click();
  await again.getByRole('button', { name: /Done · 2/ }).click();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Office day');
  await expect(page.getByRole('link', { name: 'Loafers' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Chinos' })).toHaveCount(0);
  await expect(page.getByTestId('flat-lay')).toHaveAttribute('data-layout', 'grid');

  // Delete asks first.
  await page.getByRole('button', { name: 'Delete outfit' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Office day');
  await page.getByRole('button', { name: 'Delete outfit' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page).toHaveURL(/\/outfits$/);
  await expect(page.getByText('No outfits yet')).toBeVisible();
});

test('the name is required and unsaved changes ask before closing', async ({ page }) => {
  await importGarments(page, wardrobe);
  await page.goto('/outfits?adding=1');
  const form = page.getByRole('dialog', { name: 'New outfit' });
  await form.getByRole('button', { name: 'Create outfit' }).click();
  await expect(form.getByText('Name is required.')).toBeVisible();

  await form.getByLabel('Name').fill('Draft');
  await form.getByRole('button', { name: 'Close' }).click();
  const confirm = page.getByRole('alertdialog');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toBeVisible();
  await form.getByRole('button', { name: 'Close' }).click();
  await confirm.getByRole('button', { name: 'Discard' }).click();
  await expect(form).toBeHidden();
  await expect(page).toHaveURL(/\/outfits$/);
});

test('an outfit that holds a gone piece keeps it, and a bag counts its outfits', async ({
  page
}) => {
  const bag = piece('bag', 'Tote', 'accessory', { subType: 'bag', brand: 'Furla' });
  await importGarments(page, [...wardrobe, bag], {}, [
    outfit('o1', 'Spring', ['old', 'shirt', 'bag'], { favorite: true })
  ]);
  await page.goto('/outfits/o1');
  await expect(page.getByRole('link', { name: /Old jumper/ })).toContainText('past');

  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit outfit' });
  await edit.getByRole('button', { name: /^Garments/ }).click();
  const picker = page.getByRole('dialog', { name: 'Garments', exact: true });
  await expect(picker.getByRole('button', { name: 'Old jumper' })).toBeVisible();
  await picker.getByRole('button', { name: 'Old jumper' }).click();
  await picker.getByRole('button', { name: /Done · 2/ }).click();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('link', { name: /Old jumper/ })).toHaveCount(0);

  await page.goto('/wardrobe/bag');
  await expect(page.locator('.tag-row').filter({ hasText: 'In outfits' })).toContainText('1');
});
