// Configuración de Playwright para el CI del repositorio (y para correr las pruebas en local desde .github/).
// Sirve la raíz del repositorio (el sitio) con servidor.mjs y prueba en Chromium con idioma y zona de Costa Rica.
import { defineConfig } from '@playwright/test';
import { join } from 'node:path';

const sitio = join(import.meta.dirname, '..', '..');
const puerto = Number(process.env.PUERTO ?? 4173);
process.env.SITIO ??= sitio; // comunes.mjs lee los archivos del sitio desde aquí

export default defineConfig({
  testDir: import.meta.dirname,
  testMatch: '**/*.spec.mjs',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['github'], ['list']] : [['list']],
  use: {
    baseURL: `http://localhost:${puerto}/`,
    browserName: 'chromium',
    locale: 'es-CR',
    timezoneId: 'America/Costa_Rica',
  },
  webServer: {
    command: `node "${join(import.meta.dirname, 'servidor.mjs')}" "${sitio}" ${puerto}`,
    url: `http://localhost:${puerto}/`,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
  },
});
