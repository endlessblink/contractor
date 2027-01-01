import { test, expect } from '@playwright/test';

test('the reset button says what it removes, and keeps clients and projects', async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { name: 'בודק', setupComplete: true } });
  const name = `נשאר ${Date.now()}`;
  await request.post('/api/clients', { data: { name } });
  await request.post('/api/projects', { data: { name } });
  await page.goto('/');
  await page.evaluate(() => { localStorage.setItem('theme', 'dark'); window.openSettings(); });
  await page.locator('.settings-tab-btn', { hasText: 'אודות' }).click();

  let question = '';
  page.once('dialog', (dialog) => { question = dialog.message(); dialog.accept(); });
  const removed = page.waitForResponse((r) => r.url().endsWith('/api/demo-data'));
  const reloaded = page.waitForEvent('load');
  await page.getByRole('button', { name: 'איפוס תצוגה ודוגמאות' }).click();
  expect((await removed).ok()).toBe(true); // the page must not reload before this is done
  await reloaded;

  expect(question).toContain('הלקוחות, הפרויקטים, המסמכים והפרופיל שלך יישארו');
  expect(JSON.stringify(await (await request.get('/api/clients')).json())).toContain(name);
  expect(JSON.stringify(await (await request.get('/api/projects')).json())).toContain(name);
  expect((await (await request.get('/api/user-profile')).json()).name).toBe('בודק');
});
