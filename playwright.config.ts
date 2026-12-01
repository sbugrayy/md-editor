import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:1420', viewport: { width: 900, height: 900 } },
  webServer: { command: 'npm run dev', url: 'http://localhost:1420', reuseExistingServer: true },
});
