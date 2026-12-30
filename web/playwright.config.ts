import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  timeout: 120000,
  retries: 0,
  workers: 1,
  reporter: 'list',
  outputDir: 'reports',
  use: {
    baseURL: process.env.CATA_WEB_TEST || 'http://127.0.0.1:4640',
    headless: true,
    channel: process.env.CATA_BROWSER || 'chrome',
    viewport: { width: 1440, height: 915 },
    locale: 'zh-CN',
    acceptDownloads: true,
    screenshot: 'only-on-failure',
  },
  webServer: process.env.CATA_WEB_TEST
    ? undefined
    : { command: 'npm run preview', url: 'http://127.0.0.1:4640', reuseExistingServer: false, timeout: 25000 },
})
