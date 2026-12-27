import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  outputDir: './test-results/ai-mock',
  testMatch: 'issue50-ai-enabled.spec.ts',
  timeout: 30000,
  fullyParallel: true,
  workers: 1,
  use: { baseURL: 'http://localhost:4482', serviceWorkers: 'block' },
  projects: [
    { name: 'desktop-ai-mock', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'mobile-ai-mock', use: { ...devices['Pixel 5'], viewport: { width: 390, height: 844 } } },
  ],
  webServer: {
    command: 'npm exec astro build -- --outDir dist-ai-mock && node scripts/serve-dist.mjs',
    url: 'http://localhost:4482',
    timeout: 120000,
    reuseExistingServer: false,
    env: {
      PORT: '4482', DIST_DIR: 'dist-ai-mock',
      PUBLIC_LAB_AI_ENABLED: 'true', PUBLIC_LAB_AI_TURNSTILE_SITE_KEY: 'mock-test-site-key-not-for-use',
    },
  },
});
