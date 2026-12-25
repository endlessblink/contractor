import { test, expect } from '@playwright/test';

test('the preview button shows the document as it is filled in, and saves nothing', async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { name: 'Test owner', setupComplete: true } });
  const project = await (await request.post('/api/projects', { data: { name: 'Preview project' } })).json();
  await page.goto(`/?view=document&project=${project.id}&doc=quote`);
  await page.waitForFunction(id => window._currentProjectId === id, project.id);
  await expect(page.locator('.clause-item').first()).toBeAttached();

  await page.fill('[name="clientName"]', 'לקוח לתצוגה');
  await page.fill('[name="projectDescription"]', 'סרטון <b>תדמית</b>');
  await page.fill('#documentDate', '2027-02-03');
  await page.click('#togglePreview');

  const document = page.frameLocator('#docPreviewFrame').locator('.doc-preview');
  await expect(document).toContainText('לקוח לתצוגה');
  await expect(document).toContainText('סרטון <b>תדמית</b>');
  await expect(document).toContainText('3.2.27');
  expect((await (await request.get(`/api/documents?projectId=${project.id}`)).json()).generated).toEqual([]);

  await page.click('#docPreviewModal .hub-modal-close');
  await expect(page.locator('#docPreviewModal')).toBeHidden();
});
