import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('the app opens on the wardrobe and the bar navigates', async ({ page }) => {
  await page.goto('/');
  const bar = page.getByRole('navigation', { name: 'Main' });
  await expect(bar).toBeVisible();
  await expect(page).toHaveURL(/\/wardrobe$/);
  await expect(page.getByRole('heading', { name: 'Wardrobe' })).toBeVisible();

  await bar.getByRole('link', { name: 'Outfits' }).click();
  await expect(page).toHaveURL(/\/outfits$/);
  await bar.getByRole('link', { name: 'Wardrobe' }).click();

  await bar.getByRole('button', { name: 'Add' }).click();
  // The + opens the add sheet; the wardrobe then drops ?adding=1 so + works again.
  await expect(page.getByRole('dialog', { name: 'Add garment' })).toBeVisible();
});
