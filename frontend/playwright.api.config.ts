import { defineConfig, devices } from '@playwright/test';

// The existing playwright.config.ts tests the sample-data application.
// This separate server forces the real API-fetching path, using only local mocks.
const baseURL = 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './tests-api',
  use: { baseURL, serviceWorkers: 'block' },
  webServer: {
    command: 'npm run dev -- --hostname 127.0.0.1 --port 3100',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_API_URL: baseURL,
      NEXT_PUBLIC_SUPABASE_URL: baseURL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_mock_test_only',
    },
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  ],
});
