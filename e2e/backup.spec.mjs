import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

test('a backup downloaded in the settings can be restored there', async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { name: 'Before backup', setupComplete: true } });
  page.on('dialog', dialog => dialog.accept());
  const openAbout = async () => {
    await page.goto('/');
    await page.evaluate(async () => { await window.openSettings(); switchSettingsTab('about'); });
  };

  await openAbout();
  const [download] = await Promise.all([page.waitForEvent('download'), page.click('#backupDownloadBtn')]);
  const backup = readFileSync(await download.path());

  await request.put('/api/user-profile', { data: { name: 'After backup' } });
  await openAbout();
  await page.setInputFiles('#backupRestoreInput', { name: 'notes.tar.gz', mimeType: 'application/gzip', buffer: Buffer.from('no') });
  await expect(page.locator('#errorToast')).toBeVisible();
  expect((await (await request.get('/api/user-profile')).json()).name).toBe('After backup');

  const restored = page.waitForResponse(res => res.url().endsWith('/api/import') && res.ok());
  await page.setInputFiles('#backupRestoreInput', { name: 'backup.tar.gz', mimeType: 'application/gzip', buffer: backup });
  await restored;
  expect((await (await request.get('/api/user-profile')).json()).name).toBe('Before backup');
});
