import { test, expect } from '@playwright/test';
import { open, STATES } from './states.mjs';

for (const [name, go] of Object.entries(STATES)) {
  test(name, async ({ page }) => {
    const errors = await open(page, '');
    await go(page);
    await expect(page).toHaveScreenshot(name + '.png');
    expect(errors, 'page errors').toEqual([]);
  });
}
