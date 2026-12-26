import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { name: 'Test owner', setupComplete: true } });
});

test('choosing a document type without any project creates one and opens that document', async ({ page, request }) => {
  const { projects } = await (await request.get('/api/projects')).json();
  for (const p of projects) await request.delete(`/api/projects/${encodeURIComponent(p.id)}`);

  await page.goto('/');
  await page.waitForFunction(() => Array.isArray(window._allProjects) && window._allProjects.length === 0);
  await page.click('.dash-doc-type[data-doc-type="contract"]');
  await page.fill('#modalProjectName', 'הפרויקט הראשון');
  await page.click('#modalProjectSubmit');
  await expect(page.locator('#docForm')).toBeVisible();
  await expect(page.locator('[name="docType"]')).toHaveValue('contract');
});
