import { expect, test, type Page } from '@playwright/test';
import { garment, importGarments, PNG } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const upload = (name: string) => ({ name, mimeType: 'image/png', buffer: PNG });

async function chooseFiles(page: Page, form: ReturnType<Page['getByRole']>, files: unknown) {
  const choosing = page.waitForEvent('filechooser');
  await form.getByRole('button', { name: 'Choose photo' }).click();
  await (await choosing).setFiles(files as never);
}

test('adds a garment, with type, color and materials as views of the sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 620 });
  await importGarments(page, []);
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });
  await expect(form).toBeVisible();
  // The flag is dropped, so the + button works again.
  await expect(page).not.toHaveURL(/adding/);
  await expect(form.locator('select')).toHaveCount(0);
  await form.getByLabel('Name', { exact: true }).fill('Coat');
  const panel = await form.elementHandle();
  // No color is preselected.
  await expect(form.getByRole('button', { name: /^Color/ })).toContainText('Add');

  for (const [row, title, choice] of [
    ['Garment', 'What is it?', 'Coat'],
    ['Color', 'Color', 'Navy']
  ]) {
    await form.getByRole('button', { name: new RegExp(`^${row}`) }).click();
    // The same sheet shows the choices.
    const picker = page.getByRole('dialog', { name: title, exact: true });
    await expect(page.getByRole('dialog')).toHaveCount(1);
    expect(await picker.evaluate((el, original) => el === original, panel)).toBe(true);
    await picker.getByRole('button', { name: choice, exact: true }).click();
    await expect(form).toBeVisible();
  }
  await expect(form.getByRole('button', { name: /^Garment/ })).toContainText('Coat');
  await expect(form.getByRole('button', { name: /^Color/ })).toContainText('Navy');

  // Back returns to the form with its scroll and focus; Back does not apply the choices.
  const materialRow = form.getByRole('button', { name: /^Material/ });
  const body = form.locator(':scope > div.overflow-y-auto');
  const scrollTop = await body.evaluate((el) => {
    el.scrollTop = 120;
    return el.scrollTop;
  });
  expect(scrollTop).toBeGreaterThan(0);
  await materialRow.click();
  const materials = page.getByRole('dialog', { name: 'Materials', exact: true });
  const back = materials.getByRole('button', { name: 'Back', exact: true });
  await expect(back).toBeFocused();
  await materials.getByRole('button', { name: 'Wool', exact: true }).click();
  await back.click();
  await expect(materialRow).toBeFocused();
  await expect(body).toHaveJSProperty('scrollTop', scrollTop);
  await expect(form.getByLabel('Name', { exact: true })).toHaveValue('Coat');
  await expect(materialRow).not.toContainText('Wool');

  // Done applies them.
  await materialRow.click();
  await expect(materials.getByRole('button', { name: 'Wool', exact: true })).toHaveAttribute(
    'aria-pressed',
    'false'
  );
  await materials.getByRole('button', { name: 'Wool', exact: true }).click();
  await materials.getByLabel('Wool %').fill('80');
  await materials.getByRole('button', { name: 'Cotton', exact: true }).click();
  await materials.getByLabel('Cotton %').fill('20');
  await expect(materials.getByText('Total: 100%')).toBeVisible();
  await materials.getByRole('button', { name: 'Done' }).click();
  await expect(materialRow).toContainText('Wool 80%, Cotton 20%');

  await form.getByLabel('Purchase date').fill('2026-02-10');
  await form.getByRole('button', { name: 'Add garment' }).click();

  await expect(form).toBeHidden();
  const toast = page.getByText('Garment added');
  await expect(toast).toBeVisible();
  await expect(page.getByRole('heading', { level: 2 })).toHaveText(/Coat · 1/);

  await page.getByRole('button', { name: /Coat/ }).click();
  const rows = page.locator('.tag-row');
  await expect(rows.filter({ hasText: 'Color' })).toContainText('Navy');
  await expect(rows.filter({ hasText: 'Material' })).toContainText('Wool 80%');
  await expect(rows.filter({ hasText: 'Purchase date' })).toContainText('Feb 10, 2026');
});

test('a garment added from the profile + lands in the wardrobe form, and type is kept', async ({
  page
}) => {
  await importGarments(page, []);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page).toHaveURL(/\/wardrobe/);
  const form = page.getByRole('dialog', { name: 'Add garment' });
  await expect(form).toBeVisible();
  // Selecting a type twice keeps it; the chosen word is marked.
  await form.getByRole('button', { name: /^Garment/ }).click();
  const picker = page.getByRole('dialog', { name: 'What is it?' });
  await picker.getByRole('button', { name: 'Jeans', exact: true }).click();
  await form.getByRole('button', { name: /^Garment/ }).click();
  await expect(picker.getByRole('button', { name: 'Jeans', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
});

test('edits a garment, keeping what was not touched', async ({ page }) => {
  await importGarments(page, [
    garment('1', {
      name: 'Tee',
      subType: 'denim vintage',
      category: 'bottom',
      color: { hex: '#efe8d8', name: 'Cream' },
      purchase: { date: '2026-11-14', price: 20 },
      brand: 'Uniqlo'
    })
  ]);
  await page.goto('/wardrobe/1');
  await page.getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('dialog', { name: 'Edit garment' });
  await expect(form.getByLabel('Name', { exact: true })).toHaveValue('Tee');
  await expect(form.getByLabel('Brand')).toHaveValue('Uniqlo');
  await expect(form.getByLabel('Price (€)')).toHaveValue('20');
  await expect(form.getByRole('button', { name: /^Garment/ })).toContainText('denim vintage');
  await expect(form.getByRole('button', { name: /^Material/ })).toContainText('Cotton 100%');

  await form.getByLabel('Name', { exact: true }).fill('Old tee');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Old tee');
  const rows = page.locator('.tag-row');
  await expect(rows.filter({ hasText: 'Garment' })).toContainText('denim vintage');
  await expect(rows.filter({ hasText: 'Purchase date' })).toContainText('Nov 14, 2026');
  await expect(rows.filter({ hasText: 'Price' })).toContainText('€20.00');
  await expect(page.locator('.tag')).toContainText('Uniqlo');
});

test('a gone piece keeps its place when edited', async ({ page }) => {
  await importGarments(page, [
    garment('1', {
      name: 'Old coat',
      place: 'gone',
      gone: { on: '2026-03-01', how: 'sold' }
    })
  ]);
  await page.goto('/wardrobe/1');
  await page.getByRole('button', { name: 'Edit' }).click();
  const form = page.getByRole('dialog', { name: 'Edit garment' });
  await expect(form.getByRole('group', { name: 'Where' })).toHaveCount(0);
  await form.getByLabel('Notes').fill('Sold in March');
  await form.getByRole('button', { name: 'Save changes' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('Sold in March')).toBeVisible();
  await expect(page.getByRole('button', { name: 'I have it again' })).toBeVisible();
});

test('closing with changes asks first, and the sheet stays while it asks', async ({ page }) => {
  await importGarments(page, []);
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });

  // Nothing typed: it closes at once.
  await form.getByRole('button', { name: 'Close' }).click();
  await expect(form).toBeHidden();

  await page.goto('/wardrobe?adding=1');
  await form.getByLabel('Name', { exact: true }).fill('Draft');
  await form.getByRole('button', { name: 'Close' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('Discard unsaved changes?');
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(form).toBeVisible();
  await expect(form.getByLabel('Name', { exact: true })).toHaveValue('Draft');
  // The confirm closes on the next render; an Escape before that would go to it, not the sheet.
  await expect(confirm).toBeHidden();

  await page.keyboard.press('Escape');
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Discard' }).click();
  await expect(form).toBeHidden();
  await expect(page.getByText('No garments yet')).toBeVisible();
});

test('a picked photo is stored on save and shows in the list; it can be replaced or removed', async ({
  page
}) => {
  await importGarments(page, []);
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });
  await chooseFiles(page, form, upload('a.png'));
  await expect(form.getByRole('img', { name: 'Photo' })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Start' })).toHaveCount(0);
  // Picking changes the form, so closing asks, and nothing is added.
  await form.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Cancel' }).click();
  await expect(form.getByRole('img', { name: 'Photo' })).toBeVisible();

  await form.getByLabel('Name', { exact: true }).fill('Photo tee');
  await form.getByRole('button', { name: 'Add garment' }).click();
  await expect(form).toBeHidden();
  const card = page.getByRole('button', { name: /Photo tee/ });
  await expect(card.getByRole('img')).toBeVisible();

  // Edit: remove the photo, then save.
  await card.click();
  await expect(page.getByRole('img', { name: 'Photo tee' }).first()).toBeVisible();
  await page.getByRole('button', { name: 'Edit' }).click();
  const edit = page.getByRole('dialog', { name: 'Edit garment' });
  await edit.getByRole('button', { name: 'Remove photo' }).click();
  await expect(edit.getByRole('button', { name: 'Choose photo' })).toBeVisible();
  await edit.getByRole('button', { name: 'Save changes' }).click();
  await expect(edit).toBeHidden();
  await expect(page.getByRole('button', { name: 'Open photo' })).toHaveCount(0);
});

test('several photos are reviewed one by one: skip, or save and next', async ({ page }) => {
  await importGarments(page, []);
  await page.goto('/wardrobe?adding=1');
  const sheet = page.getByRole('dialog', { name: 'Add garment' });
  await chooseFiles(page, sheet, [upload('a.png'), upload('b.png'), upload('c.png')]);
  await sheet.getByRole('button', { name: 'Start' }).click();

  await expect(sheet.getByText('1 of 3')).toBeVisible();
  await expect(sheet.getByRole('img', { name: 'Photo' })).toBeVisible();
  await sheet.getByLabel('Name', { exact: true }).fill('First');
  await sheet.getByRole('button', { name: 'Save and next' }).click();

  await expect(sheet.getByText('2 of 3')).toBeVisible();
  // The next form is clean, with its own photo.
  await expect(sheet.getByLabel('Name', { exact: true })).toHaveValue('');
  await expect(sheet.getByRole('img', { name: 'Photo' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Skip' }).click();

  await expect(sheet.getByText('3 of 3')).toBeVisible();
  await sheet.getByLabel('Name', { exact: true }).fill('Third');
  await sheet.getByRole('button', { name: 'Save and next' }).click();

  await expect(sheet).toBeHidden();
  const toast = page.getByText('2 garments added');
  await expect(toast).toBeVisible();
  await expect(page.getByRole('button', { name: /First/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Third/ })).toBeVisible();
});

test('closing a batch asks first, and the toast shows above an open sheet', async ({ page }) => {
  await importGarments(page, []);
  await page.goto('/wardrobe?adding=1');
  const sheet = page.getByRole('dialog', { name: 'Add garment' });
  await chooseFiles(page, sheet, [upload('a.png'), upload('b.png')]);
  await sheet.getByRole('button', { name: 'Start' }).click();
  await expect(sheet.getByText('1 of 2')).toBeVisible();
  await sheet.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('alertdialog')).toContainText('Discard unsaved changes?');
  await page.getByRole('alertdialog').getByRole('button', { name: 'Discard' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('No garments yet')).toBeVisible();

  // Saving the last one of a batch of one flash closes the sheet; the toast is a popover.
  await page.goto('/wardrobe?adding=1');
  await chooseFiles(page, sheet, [upload('a.png'), upload('b.png')]);
  await sheet.getByRole('button', { name: 'Start' }).click();
  await sheet.getByRole('button', { name: 'Skip' }).click();
  await sheet.getByRole('button', { name: 'Save and next' }).click();
  const toast = page.getByText('Garment added');
  await expect(toast).toBeVisible();
  expect(await toast.evaluate((el) => el.matches(':popover-open'))).toBe(true);
});
