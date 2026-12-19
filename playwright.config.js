const { defineConfig } = require('@playwright/test');
require('dotenv').config();

// Sem credenciais de teste no ambiente (TEST_EMAIL/TEST_PASSWORD), nenhum spec
// roda: não há senha padrão no repositório (auditoria de segurança 18/12/2026).
const SEM_CREDENCIAIS = !process.env.TEST_EMAIL || !process.env.TEST_PASSWORD;
if (SEM_CREDENCIAIS) {
  // eslint-disable-next-line no-console
  console.warn('[playwright] TEST_EMAIL/TEST_PASSWORD ausentes — testes e2e pulados.');
}

module.exports = defineConfig({
  testDir: './tests',
  // npm run test:e2e passa --pass-with-no-tests: sem credenciais, sai verde sem rodar nada.
  ...(SEM_CREDENCIAIS ? { testIgnore: '**/*' } : {}),
  timeout: 30000,
  retries: 0,
  // globalSetup: loga no Supabase 1× via HTTP API e grava o token em
  // storageState.json. Sem isso o app cai no AuthNavigator e os testes
  // estoura timeout esperando pela Home.
  globalSetup: require.resolve('./tests/globalSetup.js'),
  use: {
    baseURL: 'http://localhost:8083',
    headless: true,
    viewport: { width: 390, height: 844 }, // iPhone 15 Pro
    actionTimeout: 10000,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Bumped: o dev server do Expo Web faz lazy-compile na primeira navegação,
    // então a primeira goto() de cada worker pode estourar 15s.
    navigationTimeout: 30000,
    // Estado pré-autenticado + welcome_tour_done (audit P1-07) — preenchido
    // pelo globalSetup antes da primeira spec rodar.
    storageState: './tests/storageState.json',
  },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npx expo start --web --port 8083',
    port: 8083,
    timeout: 60000,
    reuseExistingServer: true,
  },
});
