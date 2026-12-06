import { defineConfig } from '@playwright/test';

// PW_PORT lets several worktrees run their e2e suites at the same time.
const port = Number(process.env.PW_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  // Workers are blocked unless a test opts in (e2e/updates.e2e.ts): a cache would hide reloads.
  use: {
    locale: 'en-US',
    serviceWorkers: 'block',
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure'
  },
  webServer: { command: `npm run build && npm run preview -- --port ${port} --strictPort`, port }
});
