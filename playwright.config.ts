import { defineConfig } from '@playwright/test'

const site = 'http://localhost:4174'

/** Готова збірка — на 4174, пробна сторінка tests/harness — на 5175. */
export default defineConfig({
  testDir: 'tests/e2e',
  // Чужу або застарілу збірку на 4174 зупиняє ще до тестів.
  globalSetup: './tests/e2e/build.ts',
  fullyParallel: true,
  workers: 4,
  timeout: 30_000,
  reporter: 'list',
  use: {
    baseURL: site,
    // Справжній Chrome із компʼютера: окремий браузер не завантажуємо.
    channel: 'chrome',
    locale: 'uk-UA',
    screenshot: 'only-on-failure',
  },
  webServer: [
    // Уже запущений preview віддає ту саму теку dist, тож другого не треба.
    { command: 'npm run preview', url: site, reuseExistingServer: true },
    {
      command: 'npx vite --config tests/harness/vite.config.ts',
      url: 'http://localhost:5175/tests/harness/index.html',
    },
  ],
})
