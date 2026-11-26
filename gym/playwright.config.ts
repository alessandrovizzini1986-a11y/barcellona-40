import { defineConfig, devices } from '@playwright/test';

const BASE = (process.env.BASE_PATH ?? '/barcellona-40/').replace(/\/?$/, '/');
const PORTA = 4174;                                    // 4173 è del sito (qa:londra:ux)
export const URL_GYM = `http://localhost:${PORTA}${BASE}gym/`;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/prepara.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  // exactOptionalPropertyTypes: «workers: undefined» non compila; senza la chiave vale il predefinito di Playwright
  ...(process.env.CI ? { workers: 2 } : {}),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]] : 'list',
  use: {
    baseURL: URL_GYM, locale: 'it-IT', timezoneId: 'Europe/Rome',
    serviceWorkers: 'block', trace: 'retain-on-failure', acceptDownloads: true,
  },
  projects: [
    { name: 'iphone', testIgnore: /\.sw\.spec\.ts$/, use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    { name: 'pixel', testIgnore: /\.sw\.spec\.ts$/, use: { ...devices['Pixel 7'] } },
    { name: 'sw', testMatch: /\.sw\.spec\.ts$/, use: { ...devices['Pixel 7'], serviceWorkers: 'allow' } },
    // C-21: WebKit vero (motore di Safari su Linux, non un iPhone) solo in CI, dove il job `webkit` lo installa;
    // in locale /opt/pw-browsers ha solo chromium-1243 e il progetto non esiste.
    ...(process.env.CI ? [{ name: 'webkit', testMatch: /smoke\.spec\.ts$/, use: { ...devices['iPhone 13'] } }] : []),
  ],
  webServer: {
    command: `npx vite preview --config vite.config.ts --port ${PORTA} --strictPort`,
    url: URL_GYM,
    reuseExistingServer: !process.env.CI,
    env: { BASE_PATH: BASE },
  },
});
