import { test, expect } from '@playwright/test';

const chat = [{ role: 'user', content: 'saved question' }, { role: 'assistant', content: 'saved answer' }];

async function savedProject(request, name, description) {
  const { id } = await (await request.post('/api/projects', { data: { name } })).json();
  await request.put(`/api/projects/${id}/form`, {
    data: { docType: 'quote', formState: { docType: 'quote', clientName: 'Client', projectDescription: description } },
  });
  await request.put(`/api/projects/${id}/chat`, { data: { chatHistory: chat } });
  return id;
}
async function stored(request, id) {
  const project = await (await request.get(`/api/projects/${id}`)).json();
  return { description: project.formStates.quote.projectDescription, chat: project.chatHistory };
}

test.beforeEach(async ({ request }) => {
  await request.put('/api/user-profile', { data: { name: 'Test owner', setupComplete: true } });
});

test('reloading the page while a project is loading does not erase it', async ({ page, request }) => {
  const id = await savedProject(request, 'Slow project', 'real content');
  await request.put('/api/projects/active', { data: { projectId: id } });
  await page.route(`**/api/projects/${id}`, async route => {
    await new Promise(resolve => setTimeout(resolve, 800));
    await route.continue().catch(() => {}); // the page may be gone by now
  });
  await page.goto(`/?view=document&project=${id}&doc=quote`);
  await page.waitForFunction(want => window._currentProjectId === want, id);
  await page.reload();
  await expect(page.locator('[name="projectDescription"]')).toHaveValue('real content');
  await expect(page.locator('.message')).toHaveCount(2);
  expect(await stored(request, id)).toEqual({ description: 'real content', chat });
});

test('a project that fails to load is not overwritten', async ({ page, request }) => {
  const id = await savedProject(request, 'Failing project', 'real content');
  await page.route(`**/api/projects/${id}`, route => route.fulfill({ status: 500, json: { error: 'x' } }));
  await page.goto(`/?view=document&project=${id}&doc=quote`);
  await expect(page.locator('#errorToast')).toBeVisible();
  await page.fill('[name="projectDescription"]', 'typed over it');
  await page.waitForTimeout(2500); // longer than the autosave delay
  await page.reload();
  expect(await stored(request, id)).toEqual({ description: 'real content', chat });
});

test('switching away before a project has loaded mixes nothing', async ({ page, request }) => {
  const slow = await savedProject(request, 'Slow to load', 'content of slow');
  const fast = await savedProject(request, 'Fast to load', 'content of fast');
  await page.goto('/');
  await page.waitForFunction(() => typeof window._switchProject === 'function');
  await page.route(`**/api/projects/${slow}`, async route => {
    const response = await route.fetch();
    await new Promise(resolve => setTimeout(resolve, 600));
    await route.fulfill({ response });
  });

  await page.evaluate(async ([a, b]) => {
    const first = window._switchProject(a);
    await new Promise(resolve => setTimeout(resolve, 100));
    await Promise.all([first, window._switchProject(b)]);
  }, [slow, fast]);

  await expect(page.locator('[name="projectDescription"]')).toHaveValue('content of fast');
  await page.goto('about:blank');
  await page.waitForTimeout(300);
  expect(await stored(request, slow)).toEqual({ description: 'content of slow', chat });
  expect(await stored(request, fast)).toEqual({ description: 'content of fast', chat });
});

test('the save button does not say "saved" when the server refuses the save', async ({ page, request }) => {
  const id = await savedProject(request, 'Refused save', 'real content');
  await page.goto(`/?view=document&project=${id}&doc=quote`);
  await expect(page.locator('[name="projectDescription"]')).toHaveValue('real content');
  await page.route(`**/api/projects/${id}/form`, route => route.fulfill({ status: 500, json: { error: 'x' } }));
  await page.locator('#saveFormBtn').click();
  await expect(page.locator('#saveFormBtn')).toContainText('שגיאה');
});
