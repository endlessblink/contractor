import { test, expect } from '@playwright/test';

// Clause edits and choices belong to one document. A new project must start from the
// clause database: original texts, required clauses ticked.
test('a new project does not inherit clause edits from the previous one', async ({ page, request }) => {
  await request.put('/api/user-profile', { data: { name: 'Test owner', setupComplete: true } });
  const createProject = async (name) => (await (await request.post('/api/projects', { data: { name } })).json()).id;
  const first = await createProject('Clauses first');
  const second = await createProject('Clauses second');
  const openProject = async (id) => {
    await page.goto(`/?view=document&project=${id}&doc=quote`);
    await page.waitForFunction(want => window._currentProjectId === want, id);
    await expect(page.locator('.clause-item').first()).toBeAttached();
  };

  await openProject(first);
  const required = page.locator('.clause-item.required');
  const count = await required.count();
  expect(count).toBeGreaterThan(1);
  const text = page.locator('.clause-full-text').first();
  const original = await text.textContent();

  await text.evaluate(el => { el.textContent = 'EDITED IN FIRST'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await required.nth(1).locator('input').evaluate(el => { el.checked = false; el.dispatchEvent(new Event('change', { bubbles: true })); });

  await page.evaluate(id => window._switchProject(id), second);
  await expect(text).toHaveText(original);
  await expect(required.locator('input:checked')).toHaveCount(count);

  await page.evaluate(id => window._switchProject(id), first);
  await expect(text).toHaveText('EDITED IN FIRST');
  await expect(required.locator('input:checked')).toHaveCount(count - 1);
});
