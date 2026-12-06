import { expect, test, type Page } from '@playwright/test';
import { garment, importGarments } from './helpers/backup-zip.ts';

// Two devices against a real sync server. Runs only when SYNC_SERVER_URL is set, e.g.
//   SABEL_PAIR_CODE=TESTCODE PORT=8799 node server/dist/src/main.js   (empty SABEL_DATA)
//   SYNC_SERVER_URL=http://localhost:8799 SYNC_PAIR_CODE=TESTCODE npx playwright test sync-real
const url = process.env.SYNC_SERVER_URL;
const firstCode = process.env.SYNC_PAIR_CODE ?? 'TESTCODE';

test.skip(!url, 'needs a real sync server (SYNC_SERVER_URL)');
test.use({ viewport: { width: 390, height: 844 } });

async function connect(page: Page, code: string, name: string) {
  await page.goto('/profile/settings');
  await page.getByLabel('Server').fill(url!);
  await page.getByLabel('Pairing code').fill(code);
  await page.getByLabel('This device').fill(name);
  await page.getByRole('button', { name: 'Connect' }).click();
  await expect(page.getByTestId('sync-status')).toContainText('Synced', { timeout: 15_000 });
}

test('two devices converge through the real server', async ({ browser }) => {
  const a = await (await browser.newContext()).newPage();
  const b = await (await browser.newContext()).newPage();

  // Device A has a wardrobe and connects with the server's first code.
  await importGarments(a, [garment('g1', { name: 'From A' }), garment('g2', { name: 'Doomed' })]);
  await connect(a, firstCode, 'Device A');

  // A makes a code for B; B connects and receives A's garments.
  await a.getByRole('button', { name: 'Add a device' }).click();
  const code = (await a.getByTestId('pair-code').textContent())!.trim();
  await connect(b, code, 'Device B');
  await b.goto('/wardrobe');
  await expect(b.getByText('From A')).toBeVisible({ timeout: 15_000 });
  await expect(b.getByText('Doomed')).toBeVisible();

  // B deletes a garment; A loses it on its next run.
  await b.goto('/wardrobe/g2');
  await b.getByRole('button', { name: 'Delete' }).first().click();
  await b.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(b).toHaveURL(/\/wardrobe$/);
  await expect(b.getByText('Doomed')).toHaveCount(0);
  await b.goto('/profile/settings');
  await b.getByRole('button', { name: 'Sync now' }).click();
  await expect(b.getByTestId('sync-status')).toContainText('Synced');

  await a.goto('/profile/settings');
  await a.getByRole('button', { name: 'Sync now' }).click();
  await expect(a.getByTestId('sync-status')).toContainText('Synced');
  await a.goto('/wardrobe');
  await expect(a.getByText('From A')).toBeVisible();
  await expect(a.getByText('Doomed')).toHaveCount(0);
});
