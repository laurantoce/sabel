import { expect, test, type Page, type Route } from '@playwright/test';
import { garment, importGarments, stamp } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 } });

const cors = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, PUT, DELETE'
};

/** A tiny server for docs/sync.md: records pushes, serves `pulls` once. */
async function mockServer(page: Page) {
  const state = {
    pushed: [] as any[],
    pulls: [] as any[],
    revoked: [] as string[],
    paired: 0,
    pulled: false
  };
  const json = (route: Route, body: unknown, status = 200) =>
    route.fulfill({
      status,
      headers: { ...cors, 'content-type': 'application/json' },
      body: JSON.stringify(body)
    });
  await page.route('https://sync.test/**', async (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (path === '/v1/pair') {
      state.paired++;
      expect(req.postDataJSON()).toMatchObject({ code: 'ABCD2345' });
      return json(route, { deviceId: 'dev1', token: 'secret-token' });
    }
    if (req.headers().authorization !== 'Bearer secret-token')
      return json(route, { error: 'no' }, 401);
    if (path === '/v1/push') {
      state.pushed.push(...req.postDataJSON().changes);
      return json(route, { accepted: req.postDataJSON().changes.length, ignored: 0 });
    }
    if (path === '/v1/pull') {
      const changes = state.pulled ? [] : state.pulls;
      state.pulled = state.pulls.length > 0;
      return json(route, { changes, cursor: changes.length ? 7 : 0, more: false });
    }
    if (path === '/v1/photos/missing') return json(route, { missing: [] });
    if (path === '/v1/pair-codes') return json(route, { code: 'WXYZ6789', expiresAt: stamp });
    if (path === '/v1/devices' && req.method() === 'GET')
      return json(route, [
        { id: 'dev1', name: 'Test phone' },
        { id: 'dev2', name: 'Old laptop' }
      ]);
    if (path === '/v1/devices/dev2') {
      state.revoked.push('dev2');
      return route.fulfill({ status: 204, headers: cors });
    }
    return json(route, { error: 'unknown' }, 404);
  });
  return state;
}

test('connect, push a local edit, pull a change, add a device, disconnect', async ({ page }) => {
  const server = await mockServer(page);
  await importGarments(page, [garment('g1', { name: 'Local tee' })]);

  // Off by default.
  await expect(page.getByRole('button', { name: 'Connect' })).toBeDisabled();
  await page.getByLabel('Server').fill('sync.test');
  await page.getByLabel('Pairing code').fill('ABCD2345');
  await page.getByLabel('This device').fill('Test phone');
  await page.getByRole('button', { name: 'Connect' }).click();

  // Connecting queued the garment that was already here.
  await expect(page.getByTestId('sync-status')).toContainText('Synced');
  expect(server.pushed.map((c) => c.id)).toContain('g1');
  expect(server.pushed.find((c) => c.id === 'g1').data.name).toBe('Local tee');

  // A local edit is pushed by itself a moment after the write.
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });
  await form.getByLabel('Name', { exact: true }).fill('Fresh coat');
  await form.getByRole('button', { name: /^Garment/ }).click();
  await page
    .getByRole('dialog', { name: 'What is it?', exact: true })
    .getByRole('button', { name: 'Coat', exact: true })
    .click();
  await form.getByRole('button', { name: 'Add garment' }).click();
  await expect.poll(() => server.pushed.some((c) => c.data?.name === 'Fresh coat')).toBe(true);

  // A change from another device shows in the wardrobe after the next run.
  server.pulls = [
    {
      kind: 'garment',
      id: 'p1',
      updatedAt: '2026-06-01T00:00:00.000Z',
      deleted: false,
      data: garment('p1', { name: 'Pulled parka', updatedAt: '2026-06-01T00:00:00.000Z' })
    }
  ];
  await page.goto('/profile/settings');
  await page.getByRole('button', { name: 'Sync now' }).click();
  await expect.poll(() => server.pulled).toBe(true);
  await page.goto('/wardrobe');
  await expect(page.getByRole('button', { name: /Pulled parka/ })).toBeVisible();

  // Devices.
  await page.goto('/profile/settings');
  await page.getByRole('button', { name: 'Add a device' }).click();
  await expect(page.getByTestId('pair-code')).toHaveText('WXYZ6789');
  await expect(page.getByText('this device', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Remove Old laptop' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove', exact: true }).click();
  await expect.poll(() => server.revoked).toEqual(['dev2']);

  // Disconnect keeps the data.
  await page.getByRole('button', { name: 'Disconnect' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Disconnect', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Connect' })).toBeVisible();
  await page.goto('/wardrobe');
  await expect(page.getByRole('button', { name: /Pulled parka/ })).toBeVisible();
});
