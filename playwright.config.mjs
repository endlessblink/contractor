import { defineConfig } from '@playwright/test';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// A port and an empty data folder of its own, so the specs never use a running app's data
const PORT = 16834;
// The config is loaded again in every worker; only the main process needs the folder
if (!process.env.CONTRACTOR_E2E_DATA_DIR) {
  process.env.CONTRACTOR_E2E_DATA_DIR = mkdtempSync(join(tmpdir(), 'contractor-e2e-'));
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '*.spec.mjs',
  timeout: 30000,
  retries: 0,
  workers: 1, // the specs share one server and its data
  use: {
    baseURL: `http://localhost:${PORT}`,
    headless: true,
    launchOptions: {
      // Use an installed Chromium instead of Playwright's own download
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined,
      args: ['--mute-audio'],
    },
  },
  webServer: {
    command: 'node src/server.mjs',
    port: PORT,
    reuseExistingServer: false,
    timeout: 15000,
    env: {
      PORT: String(PORT),
      CONTRACTOR_DATA_DIR: process.env.CONTRACTOR_E2E_DATA_DIR,
      CONTRACTOR_OPEN: '0',
      CONTRACTOR_DEMO: '',
      ANTHROPIC_API_KEY: '',
    },
  },
});
