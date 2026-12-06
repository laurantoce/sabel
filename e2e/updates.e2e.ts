import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test('settings shows the version and remembers the update check setting', async ({ page }) => {
  await page.goto('/profile/settings');
  await expect(page.getByTestId('app-version')).toHaveText(/Version \d+\.\d+\.\d+/);
  const on = page
    .getByRole('group', { name: 'Check for updates' })
    .getByRole('button', { name: 'On', exact: true });
  const off = page
    .getByRole('group', { name: 'Check for updates' })
    .getByRole('button', { name: 'Off', exact: true });
  await expect(on).toHaveAttribute('aria-pressed', 'true');
  await off.click();
  await page.waitForTimeout(300); // the write is not awaited by the click
  await page.reload();
  await expect(off).toHaveAttribute('aria-pressed', 'true');
  await on.click();
  await page.waitForTimeout(300);
  await page.reload();
  await expect(on).toHaveAttribute('aria-pressed', 'true');
});

test('the web app never contacts GitHub', async ({ page }) => {
  const calls: string[] = [];
  await page.route('https://api.github.com/**', (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.goto('/wardrobe');
  await page.goto('/profile/settings');
  await page.waitForTimeout(500);
  expect(calls).toEqual([]);
});

// Test seam: a real waiting worker needs two builds, so the browser's register() is replaced
// with a fake registration that already has a waiting worker. Everything after it (banner,
// SKIP_WAITING message, reload on controllerchange) is the real code.
test('a waiting service worker shows the banner; Update activates it and reloads', async ({
  page
}) => {
  await page.addInitScript(() => {
    const sw = navigator.serviceWorker;
    const w = window as unknown as { __skip: number };
    const reloads = Number(sessionStorage.getItem('reloads') ?? 0);
    if (reloads === 0) {
      const waiting = {
        postMessage: (m: { type: string }) => {
          if (m.type !== 'SKIP_WAITING') return;
          sessionStorage.setItem('skipped', '1');
          sw.dispatchEvent(new Event('controllerchange'));
        }
      };
      Object.defineProperty(sw, 'controller', { get: () => ({}) });
      sw.register = async () =>
        Object.assign(new EventTarget(), {
          waiting,
          installing: null,
          update: async () => {}
        }) as never;
    }
    w.__skip = 0;
    // Count reloads: the page after the first reload gets a plain registration (no waiting worker).
    window.addEventListener('pagehide', () => {
      if (sessionStorage.getItem('skipped')) sessionStorage.setItem('reloads', '1');
    });
  });
  await page.goto('/wardrobe');
  const banner = page.getByRole('status').filter({ hasText: 'New version' });
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'Close' }).click();
  await expect(banner).toBeHidden();

  await page.reload();
  await expect(banner).toBeVisible();
  await banner.getByRole('button', { name: 'Update' }).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem('reloads'))).toBe('1');
  await expect(page.getByRole('status').filter({ hasText: 'New version' })).toBeHidden();
});

test.describe('with the real service worker', () => {
  test.use({ serviceWorkers: 'allow' });

  // `vite preview` renders the page with relative asset URLs, so only the root is reloaded
  // offline here; on a static host every route gets the same index.html.
  test('it caches the app so it opens offline', async ({ page, context }) => {
    await page.goto('/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await context.setOffline(true);
    await page.goto('/');
    await page.getByRole('link', { name: 'Profile' }).first().click();
    await expect(page).toHaveURL(/\/profile$/);
  });
});
