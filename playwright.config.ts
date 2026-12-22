import { defineConfig, devices } from '@playwright/test'

const external = process.env.BASE_URL
const port = process.env.PORT ?? '4173'

export default defineConfig({
  testDir: './tests/browser',
  timeout: 20_000,
  fullyParallel: true,
  workers: 4,
  forbidOnly: true,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 768 },
    baseURL: external ?? `http://127.0.0.1:${port}`,
    launchOptions: { args: ['--mute-audio'] },
    trace: 'retain-on-failure',
  },
  webServer: external ? undefined : { command: `npm run preview -- --port ${port} --strictPort`, url: `http://127.0.0.1:${port}`, reuseExistingServer: !process.env.CI },
})
