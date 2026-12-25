import { test, expect } from '@playwright/test';

test('a client created beside an unlinked document is linked to it; a linked one is left alone', async ({ page, request }) => {
  const stamp = Date.now();
  const project = await (await request.post('/api/projects', { data: { name: `מסמך ללא לקוח ${stamp}` } })).json();
  const linkedTo = async () => (await (await request.get('/api/projects')).json()).projects.find(p => p.id === project.id).clientId;
  const clientId = async (name) => (await (await request.get('/api/clients')).json()).clients.find(c => c.name === name)?.id;
  const addClient = async (name) => {
    await page.getByText('+ לקוח חדש').click();
    await page.fill('#modalClientName', name);
    await page.click('#modalClientSubmit');
    await expect.poll(() => clientId(name)).toBeTruthy();
  };
  await page.route('/api/setup-status', route => route.fulfill({ json: { setupComplete: true, hasProfile: true, version: '0.0.0' } }));
  await page.goto(`/?view=document&project=${project.id}`);

  const first = `אורנה ${stamp}`;
  const second = `בועז ${stamp}`;
  await addClient(first);
  await expect.poll(linkedTo).toBe(await clientId(first));

  const refreshed = page.waitForResponse(r => r.url().endsWith('/api/projects'));
  await addClient(second);
  await refreshed;
  expect(await linkedTo()).toBe(await clientId(first));

  await request.delete(`/api/projects/${project.id}`);
  for (const name of [first, second]) await request.delete(`/api/clients/${await clientId(name)}`);
});
