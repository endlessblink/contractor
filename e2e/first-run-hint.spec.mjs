import { test, expect } from '@playwright/test';

// A new user finishes the setup window, then a hint points at the documents button
async function finishSetup(page) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  // Opened directly, because other specs may already have saved a profile on this server
  await page.evaluate(() => window.showOnboarding());
  await expect(page.locator('#onboardingOverlay')).toBeVisible();
  await page.evaluate(() => window.obFinish());
  await expect(page.locator('.hint-bubble')).toBeVisible();
}

test('the first click after setup reaches the button that was clicked', async ({ page }) => {
  await finishSetup(page);

  await page.locator('.rail-btn[data-view="clients"]').click();

  await expect(page.locator('.rail-btn[data-view="clients"]')).toHaveClass(/active/);
  await expect(page.locator('.hint-bubble')).toHaveCount(0);
});

test('clicking the hint itself opens the documents', async ({ page }) => {
  await finishSetup(page);

  // The bubble pulses forever, so it never counts as "stable"
  await page.locator('.hint-bubble').click({ force: true });

  await expect(page.locator('#docsModalOverlay')).toBeVisible();
  await expect(page.locator('.hint-bubble')).toHaveCount(0);
});
