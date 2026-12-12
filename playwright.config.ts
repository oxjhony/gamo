import { defineConfig } from '@playwright/test';

const PORT = 4300;

/**
 * Pruebas E2E sobre la app real servida por `ng serve`.
 * Usan el Chrome instalado (channel: 'chrome') con emulación táctil móvil,
 * así que no hace falta descargar navegadores.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    viewport: { width: 412, height: 860 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
    locale: 'es-CO',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx ng serve --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 180_000,
  },
});
