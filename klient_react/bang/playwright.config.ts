import fs from 'fs';
import { chromium, defineConfig, devices } from '@playwright/test';

const bundledChromiumExists = fs.existsSync(chromium.executablePath());
const systemChromePath = [
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].find((p) => fs.existsSync(p));

const E2E_SERVER_PORT = process.env.E2E_SERVER_PORT || '22208';
const E2E_CLIENT_PORT = process.env.E2E_CLIENT_PORT || '5174';
const E2E_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'heslo123';
const SLOW_MO = Number(process.env.SLOW_MO || '0') || 0;

/**
 * Konfigurace Playwright pro full-stack E2E testování Bang klienta proti živému Java serveru.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${E2E_CLIENT_PORT}`,
    trace: 'on-first-retry',
    launchOptions: {
      ...(!bundledChromiumExists && systemChromePath
        ? { executablePath: systemChromePath }
        : {}),
      ...(SLOW_MO > 0 ? { slowMo: SLOW_MO } : {}),
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'java -jar server/target/server-1.0-SNAPSHOT.jar',
      port: Number(E2E_SERVER_PORT),
      cwd: '../../',
      env: {
        ...process.env,
        SERVER_PORT: E2E_SERVER_PORT,
        ADMIN_PASSWORD: E2E_ADMIN_PASSWORD,
        POSTHOG_DISABLED: 'true',
      },
      reuseExistingServer: false,
      timeout: 30000,
    },
    {
      command: `npm run dev -- --port ${E2E_CLIENT_PORT} --strictPort`,
      url: `http://localhost:${E2E_CLIENT_PORT}`,
      cwd: '.',
      env: {
        ...process.env,
        VITE_SERVER_PROTOCOL: 'ws',
        VITE_SERVER_HOST: '127.0.0.1',
        VITE_SERVER_PORT: E2E_SERVER_PORT,
        VITE_DEBUG: 'true',
        VITE_PUBLIC_POSTHOG_TOKEN: '',
        VITE_PUBLIC_POSTHOG_HOST: '',
        VITE_WORLDQUIZ_AD_ACTIVE: 'false',
        VITE_POSTHOG_RATING_SURVEY_SHOW: 'false',
      },
      reuseExistingServer: false,
      timeout: 30000,
    },
  ],
});
