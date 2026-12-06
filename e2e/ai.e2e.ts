import { expect, test, type Page, type Request } from '@playwright/test';
import { garment, importGarments, outfit, PNG } from './helpers/backup-zip.ts';

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

const ENDPOINT = 'https://ai.test/v1/chat/completions';
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'POST, OPTIONS'
};

interface Mock {
  /** What the app sent, parsed. */
  bodies: { model: string; messages: { content: unknown }[]; response_format?: unknown }[];
  headers: Record<string, string>[];
}

/** Answers every chat request with the next of `answers` (the last one repeats). */
async function mockProvider(page: Page, answers: (string | number)[]): Promise<Mock> {
  const mock: Mock = { bodies: [], headers: [] };
  await page.route(ENDPOINT, async (route) => {
    const request = route.request();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    mock.bodies.push(request.postDataJSON());
    mock.headers.push(request.headers());
    const answer = answers[Math.min(mock.bodies.length - 1, answers.length - 1)];
    if (typeof answer === 'number') {
      return route.fulfill({ status: answer, headers: CORS, json: { error: { message: 'busy' } } });
    }
    return route.fulfill({
      headers: CORS,
      json: { choices: [{ message: { content: answer } }] }
    });
  });
  return mock;
}

/** Turns AI on for a custom provider, through the settings screen. */
async function configureAi(page: Page, models = 'm1') {
  await page.goto('/profile/settings');
  const section = page.getByRole('region', { name: 'AI' });
  await section.getByRole('button', { name: 'On', exact: true }).click();
  await section.getByRole('button', { name: 'Custom', exact: true }).click();
  await section.getByLabel('Address').fill('https://ai.test/v1');
  await section.getByLabel('Key').fill('sk-test');
  await section.getByLabel('Models').fill(models);
  await section.getByLabel('Models').blur();
  // Every change is stored at once; wait until it is.
  await expect(section.getByRole('status')).toHaveText('Saved');
  await expect(section.getByRole('button', { name: 'Test' })).toBeEnabled();
}

const outsideRequests = (page: Page) => {
  const seen: string[] = [];
  page.on('request', (r: Request) => {
    const url = new URL(r.url());
    if (
      url.hostname !== 'localhost' &&
      // The fonts are the app's own, not AI.
      !url.hostname.startsWith('fonts.g') &&
      !r.url().startsWith('data:') &&
      !r.url().startsWith('blob:')
    )
      seen.push(r.url());
  });
  return seen;
};

const garments = () => [
  garment('g1', { name: 'White shirt', subType: 'shirt' }),
  garment('g2', { name: 'Navy chinos', category: 'bottom', subType: 'trousers' })
];

test('AI is off by default: the outfits entry asks to set it up and nothing is requested', async ({
  page
}) => {
  const outside = outsideRequests(page);
  await importGarments(page, garments());
  await page.goto('/outfits');
  await expect(page.getByText('The stylist needs an AI provider.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ask the stylist' })).toHaveCount(0);
  await page.getByRole('link', { name: 'Set up AI' }).click();
  await expect(page).toHaveURL(/\/profile\/settings/);
  const section = page.getByRole('region', { name: 'AI' });
  await expect(section.getByRole('button', { name: 'Off', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true'
  );
  await expect(section.getByLabel('Address')).toHaveCount(0);

  // The stylist screen says the same, and the garment form offers no AI.
  await page.goto('/ai');
  await expect(page.getByRole('link', { name: 'Set up AI' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Suggest' })).toHaveCount(0);
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });
  const choosing = page.waitForEvent('filechooser');
  await form.getByRole('button', { name: 'Choose photo' }).click();
  await (await choosing).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await expect(form.getByRole('img', { name: 'Photo' })).toBeVisible();
  await expect(form.getByRole('button', { name: /Fill with AI/ })).toHaveCount(0);
  expect(outside).toEqual([]);
});

test('settings: choose a provider, keep it, and test the connection', async ({ page }) => {
  const mock = await mockProvider(page, [503, 'ok']);
  await configureAi(page, 'm1, m2');
  const section = page.getByRole('region', { name: 'AI' });
  await expect(section).toContainText('sent to the provider you choose');

  await section.getByRole('button', { name: 'Test' }).click();
  // m1 is busy (503): m2 answers.
  await expect(section.getByRole('status')).toHaveText('Working: m2 answered.');
  expect(mock.bodies.map((b) => b.model)).toEqual(['m1', 'm2']);
  expect(mock.headers[0].authorization).toBe('Bearer sk-test');

  // Stored on the device: still there after a reload; the key field hides its text.
  await page.reload();
  await expect(section.getByLabel('Address')).toHaveValue('https://ai.test/v1');
  await expect(section.getByLabel('Models')).toHaveValue('m1, m2');
  await expect(section.getByLabel('Key')).toHaveAttribute('type', 'password');

  // A preset fills the address and models.
  await section.getByRole('button', { name: 'Ollama' }).click();
  await expect(section.getByLabel('Address')).toHaveValue('http://localhost:11434/v1');
  await expect(section.getByText(/OLLAMA_ORIGINS/)).toBeVisible();

  await section.getByRole('button', { name: 'Custom' }).click();
  await section.getByLabel('Address').fill('https://ai.test/v1');
  await section.getByLabel('Address').blur();
  const failing = await mockProvider(page, [401]);
  await section.getByRole('button', { name: 'Test' }).click();
  await expect(section.getByRole('status')).toContainText("Didn't work: busy");
  expect(failing.bodies.length).toBeGreaterThan(0);
});

test('the stylist asks one question and saves a suggestion as an outfit', async ({ page }) => {
  await importGarments(page, garments(), {}, { profile: { name: 'Zed Private', age: 30 } });
  const answer = JSON.stringify({
    suggestions: [
      {
        title: 'Office layers',
        garment_ids: ['g1', 'g2', 'ghost'],
        reasoning: 'Easy.',
        season: 'autumn',
        occasion: 'work'
      },
      { title: 'Broken', garment_ids: ['g1'], reasoning: 'x' }
    ]
  });
  const mock = await mockProvider(page, [answer]);
  await configureAi(page);

  await page.goto('/outfits');
  await page.getByRole('link', { name: /Ask the stylist/ }).click();
  await expect(page).toHaveURL(/\/ai$/);
  await expect(page.getByRole('textbox')).toHaveCount(1);
  await page.getByRole('button', { name: 'a long day at the office' }).click();
  // An example only fills the field; nothing is sent yet.
  await expect(page.getByRole('textbox')).toHaveValue('a long day at the office');
  expect(mock.bodies).toHaveLength(0);
  await expect(page.getByText(/online · Sent to ai\.test/)).toBeVisible();
  await page.getByRole('button', { name: 'Suggest', exact: true }).click();

  await expect(page.getByText('Office layers')).toBeVisible();
  await expect(page.getByText('Broken')).toHaveCount(0);
  expect(mock.bodies).toHaveLength(1);
  const prompt = String(mock.bodies[0].messages[0].content);
  expect(prompt).toContain('request=a long day at the office');
  expect(prompt).toMatch(/Today is \d{4}-\d{2}-\d{2}\./);
  expect(prompt).toContain('"id": "g1"');
  expect(prompt).toContain('age=30');
  expect(prompt).not.toContain('Zed Private');

  await page.getByRole('button', { name: /Office layers/ }).click();
  const detail = page.getByRole('dialog', { name: 'Suggestion' });
  await expect(detail.getByText('Autumn · Work')).toBeVisible();
  await detail.getByRole('button', { name: 'Save as outfit' }).click();
  await expect(detail.getByRole('link', { name: 'View outfit' })).toBeVisible();

  // The outfit has the proposed season and occasion; the suggestion is kept as history.
  await page.goto('/outfits');
  await expect(page.getByRole('button', { name: /Office layers/ })).toContainText('Autumn · Work');
  await page.goto('/ai');
  await expect(page.locator('p', { hasText: 'a long day at the office' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Office layers/ })).toContainText('Saved');
  await page.getByRole('button', { name: 'Delete history entry' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.locator('p', { hasText: 'a long day at the office' })).toHaveCount(0);
});

test('the stylist says when the answer cannot be read', async ({ page }) => {
  await importGarments(page, garments());
  await mockProvider(page, ['sorry, no JSON here']);
  await configureAi(page);
  await page.goto('/ai');
  await page.getByRole('textbox').fill('anything');
  await page.getByRole('button', { name: 'Suggest', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('could not read');
});

test('AI fills the garment form from a photo', async ({ page }) => {
  await importGarments(page, []);
  const mock = await mockProvider(page, [
    JSON.stringify({
      name: null,
      category: 'bottom',
      sub_type: 'jeans',
      brand: 'Levi',
      color_name: 'Navy',
      material: [{ material: 'denim', pct: 100 }],
      purchase_price: 59.9,
      notes: 'Straight cut'
    })
  ]);
  await configureAi(page);
  await page.goto('/wardrobe?adding=1');
  const form = page.getByRole('dialog', { name: 'Add garment' });
  await expect(form.getByRole('button', { name: /Fill with AI/ })).toHaveCount(0);
  const choosing = page.waitForEvent('filechooser');
  await form.getByRole('button', { name: 'Choose photo' }).click();
  await (await choosing).setFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });

  // Picking a photo sends nothing; the button does, and says it is online.
  await expect(form.getByRole('img', { name: 'Photo' })).toBeVisible();
  expect(mock.bodies).toHaveLength(0);
  const fill = form.getByRole('button', { name: /Fill with AI/ });
  await expect(fill).toContainText('online');
  await fill.click();
  await expect(form.getByText('AI filled 6 fields')).toBeVisible();

  const content = mock.bodies[0].messages[0].content as {
    type: string;
    image_url?: { url: string };
  }[];
  expect(content[1].image_url!.url).toMatch(/^data:image\/jpeg;base64,/);
  await expect(form.getByLabel('Brand')).toHaveValue('Levi');
  await expect(form.getByLabel('Name', { exact: true })).toHaveValue('');
  await expect(form.getByLabel('Price (€)')).toHaveValue('59.9');
  await expect(form.getByRole('button', { name: /^Garment (?!only)/ })).toContainText('Jeans');
  await expect(form.getByRole('button', { name: /^Color/ })).toContainText('Navy');
  await expect(form.getByRole('button', { name: /^Material/ })).toContainText('Denim 100%');
});

test('a batch asks once whether to use AI, then fills each photo', async ({ page }) => {
  await importGarments(page, []);
  const mock = await mockProvider(page, [
    JSON.stringify({ brand: 'First', sub_type: 'shirt' }),
    JSON.stringify({ brand: 'Second', sub_type: 'shirt' })
  ]);
  await configureAi(page);
  await page.goto('/wardrobe?adding=1');
  const sheet = page.getByRole('dialog', { name: 'Add garment' });
  const choosing = page.waitForEvent('filechooser');
  await sheet.getByRole('button', { name: 'Choose photo' }).click();
  const file = { name: 'a.png', mimeType: 'image/png', buffer: PNG };
  await (await choosing).setFiles([file, { ...file, name: 'b.png' }]);

  // Nothing is sent before Start.
  await expect(sheet.getByText('Fill with AI · online')).toBeVisible();
  expect(mock.bodies).toHaveLength(0);
  await sheet.getByRole('button', { name: 'Start' }).click();
  await expect(sheet.getByText('1 of 2')).toBeVisible();
  await expect(sheet.getByLabel('Brand')).toHaveValue('First');
  await sheet.getByRole('button', { name: 'Save and next' }).click();
  await expect(sheet.getByText('2 of 2')).toBeVisible();
  await expect(sheet.getByLabel('Brand')).toHaveValue('Second');
  expect(mock.bodies).toHaveLength(2);
  await sheet.getByRole('button', { name: 'Save and next' }).click();
  await expect(sheet).toBeHidden();
  await expect(page.getByText('2 garments added')).toBeVisible();
});

test('a batch without AI starts at once, and a batch can choose No', async ({ page }) => {
  await importGarments(page, []);
  const mock = await mockProvider(page, ['{}']);
  await configureAi(page);
  await page.goto('/wardrobe?adding=1');
  const sheet = page.getByRole('dialog', { name: 'Add garment' });
  const choosing = page.waitForEvent('filechooser');
  await sheet.getByRole('button', { name: 'Choose photo' }).click();
  const file = { name: 'a.png', mimeType: 'image/png', buffer: PNG };
  await (await choosing).setFiles([file, { ...file, name: 'b.png' }]);
  await sheet.getByRole('button', { name: 'No', exact: true }).click();
  await sheet.getByRole('button', { name: 'Start' }).click();
  await expect(sheet.getByText('1 of 2')).toBeVisible();
  await expect(sheet.getByRole('img', { name: 'Photo' })).toBeVisible();
  expect(mock.bodies).toHaveLength(0);
});

test('an outfit can start from a photo: AI picks the garments it recognises', async ({ page }) => {
  await importGarments(page, garments(), {}, [outfit('o1', 'Existing', ['g1', 'g2'])]);
  const mock = await mockProvider(page, [
    JSON.stringify({ matched_garment_ids: ['g2', 'nope'], unmatched_descriptions: ['red scarf'] })
  ]);
  await configureAi(page);
  await page.goto('/outfits?adding=1');
  const sheet = page.getByRole('dialog', { name: 'New outfit' });
  await expect(sheet.getByRole('button', { name: /Find garments from a photo/ })).toContainText(
    'online'
  );
  await sheet.getByTestId('ai-outfit-photo').setInputFiles({
    name: 'look.png',
    mimeType: 'image/png',
    buffer: PNG
  });
  await expect(sheet.getByText('AI matched 1 garment.')).toBeVisible();
  await expect(sheet.getByText(/red scarf/)).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Garments/ })).toContainText('1 selected');
  expect(mock.bodies).toHaveLength(1);
});
