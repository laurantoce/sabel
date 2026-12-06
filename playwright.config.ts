import { defineConfig } from '@playwright/test';

// PW_PORT lets several worktrees run their e2e suites at the same time.
const port = Number(process.env.PW_PORT ?? 4173);

export default defineConfig({
  testDir: 'e2e',
  testMatch: '**/*.e2e.ts',
  use: { locale: 'en-US', baseURL: `http://localhost:${port}` },
  webServer: { command: `npm run build && npm run preview -- --port ${port} --strictPort`, port }
});
