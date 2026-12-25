import { test, expect } from '@playwright/test';

test('CV workspace keeps typing when switching versions, and generates a DOCX', async ({ page, request }) => {
  await page.route('/api/setup-status', route => route.fulfill({ json: { setupComplete: true, hasProfile: true, version: '0.0.0' } }));
  const ids = async () => (await (await request.get('/api/cv-versions')).json()).versions.map(v => v.id);
  const before = await ids();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));

  await page.goto('/?view=cv');
  await page.click('#cvNewVersionBtn');
  await expect(page.locator('#cvEditorShell')).toBeVisible();
  await page.fill('#cvVersionName', 'גרסה ראשונה');
  await page.fill('#cvFullName', 'דנה "דני" כהן');
  await page.fill('#cvHeadline', 'עורכת וידאו');
  await page.fill('#cvProfile', 'עשר שנות ניסיון.');
  await page.fill('#cvSectionsText', 'ניסיון מקצועי | עורכת | סטודיו | 2020-2024 | ערכה סדרה; ניהלה צוות');
  await page.fill('#cvLinksRows .cv-link-row:first-child [data-part="label"]', 'אתר "שלי"');
  await page.fill('#cvLinksRows .cv-link-row:first-child [data-part="url"]', 'https://example.com');
  await expect(page.locator('#cvGenerateBtn')).toBeEnabled();

  // Not saved explicitly: creating another version must not lose it.
  await page.click('#cvNewVersionBtn');
  await expect(page.locator('.cv-version-card')).toHaveCount(before.length + 2);
  await expect(page.locator('#cvHeadline')).not.toHaveValue('עורכת וידאו');
  await page.click('.cv-version-card:has-text("גרסה ראשונה")');
  await expect(page.locator('#cvFullName')).toHaveValue('דנה "דני" כהן');
  await expect(page.locator('#cvLinksRows [data-part="label"]').first()).toHaveValue('אתר "שלי"');

  const download = page.waitForEvent('download');
  await page.click('#cvGenerateBtn');
  expect((await download).suggestedFilename()).toBe('cv.docx');
  expect(errors).toEqual([]);

  for (const id of await ids()) {
    if (!before.includes(id)) await request.delete(`/api/cv-versions/${id}`);
  }
});
