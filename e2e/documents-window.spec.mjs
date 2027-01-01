import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { setupComplete: true } });
  // Other specs may have left a project open on this server
  await request.put('/api/projects/active', { data: { projectId: null } });
  await page.goto('/');
});

const openDocuments = (page) => page.locator('.rail-btn[data-view="docs"]').click();

test('the documents window loads its lists when it opens', async ({ page }) => {
  await openDocuments(page);

  await expect(page.locator('#generatedFilesList')).toContainText('פתח פרויקט');
  await expect(page.locator('#referenceFilesList')).not.toContainText('טוען');
});

test('a project shows its documents, also after a refresh', async ({ page, request }) => {
  const project = await (await request.post('/api/projects', { data: { name: `מסמכים ${Date.now()}` } })).json();
  const generated = await request.post('/api/generate-document', {
    data: {
      docType: 'quote', projectId: project.id, clientName: 'דנה', projectName: 'אתר',
      pricing: [{ desc: 'עיצוב', quantity: 1, price: 100 }],
    },
  });
  expect(generated.ok()).toBe(true);
  await page.goto(`/?view=document&project=${encodeURIComponent(project.id)}&doc=quote`);
  await expect(page.locator('[name="docType"]')).toHaveValue('quote');

  await openDocuments(page);
  await expect(page.locator('#generatedFilesList .file-name')).toHaveCount(1);

  const reloaded = page.waitForResponse((r) => r.url().includes('/api/documents'));
  await page.locator('#refreshDocs').click();
  expect((await reloaded).url()).toContain(encodeURIComponent(project.id));
  await expect(page.locator('#generatedFilesList .file-name')).toHaveCount(1);
});

test('an uploaded file appears in the reference list right away', async ({ page }) => {
  await openDocuments(page);
  const name = `ref-${Date.now()}.pdf`;

  await page.setInputFiles('#fileInput', { name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') });

  await expect(page.locator('#refList')).toContainText(name);
});
