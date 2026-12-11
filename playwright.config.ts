import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://localhost:5180' },
  projects: [{ name: 'chromium', use: { ...devices['Pixel 7'] } }],
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:5180/config.json',
    reuseExistingServer: !process.env.CI,
    // Public client (no secret) so the PKCE path is the one under test; Yahoo itself is mocked per test.
    env: { YAHOO_CLIENT_ID: 'e2e-client', YAHOO_CLIENT_SECRET: '', YAHOO_REDIRECT_URI: 'https://nbafantasycompanion.minilab.cyou/auth/callback' },
  },
})
