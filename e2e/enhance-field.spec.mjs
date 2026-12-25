import { test, expect } from '@playwright/test';

test('✨ expands a field only after approval, and never over newer text', async ({ page, request }) => {
  const created = await (await request.post('/api/projects', { data: { name: `בדיקת הרחבה ${Date.now()}` } })).json();
  await page.route('/api/setup-status', route => route.fulfill({ json: { setupComplete: true, hasProfile: true, version: '0.0.0' } }));
  await page.route('/api/enhance-field', route => route.fulfill({ json: { enhanced: 'טקסט מורחב' } }));
  // Loading the project resets the form, so wait for it before typing
  await page.goto(`/?view=document&project=${created.id}`, { waitUntil: 'networkidle' });

  const field = page.locator('[name="serviceDetails"]');
  const button = page.locator('[data-enhance-field="serviceDetails"]');
  const preview = page.locator('[data-enhance-preview="serviceDetails"]');

  await field.fill('עריכה');
  await button.click();
  await expect(preview).toContainText('טקסט מורחב');
  await expect(field).toHaveValue('עריכה');

  await field.fill('מסמך אחר');
  await preview.getByText('החל').click();
  await expect(field).toHaveValue('מסמך אחר');

  await button.click();
  await preview.getByText('החל').click();
  await expect(field).toHaveValue('טקסט מורחב');

  await request.delete(`/api/projects/${created.id}`);
});
