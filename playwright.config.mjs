import { defineConfig } from '@playwright/test';
import { VIEWPORTS, CHROME } from './tests/states.mjs';

export default defineConfig({
  testDir: 'tests',
  fullyParallel: true,
  workers: 6,
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled', caret: 'hide', stylePath: './tests/screenshot.css' } },
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'test-report' }]],
  timeout: 90000, // the card viewer is slow to draw without a graphics card
  use: { baseURL: 'http://127.0.0.1:4173', launchOptions: CHROME ? { executablePath: CHROME } : {} },
  webServer: { command: 'node scripts/lab.mjs', env: { PORT: '4173' }, url: 'http://127.0.0.1:4173', reuseExistingServer: true },
  projects: Object.entries(VIEWPORTS).map(([name, v]) => ({
    name,
    use: { viewport: { width: v.width, height: v.height }, isMobile: v.isMobile, hasTouch: v.hasTouch, deviceScaleFactor: v.deviceScaleFactor || 1 },
  })),
});
