import { test, expect } from '@playwright/test';

async function setUp(page, request) {
  await request.put('/api/user-profile', { data: { name: 'Test owner', setupComplete: true } });
  const create = async (name) => (await (await request.post('/api/projects', { data: { name } })).json()).id;
  const [asked, other] = [await create('Chat asked'), await create('Chat other')];
  const history = async (id) => (await (await request.get(`/api/projects/${id}`)).json()).chatHistory;
  const open = async (id) => {
    await page.goto(`/?view=document&project=${id}&doc=quote`);
    await page.waitForFunction(want => window._currentProjectId === want, id);
  };
  return { asked, other, history, open };
}

test('a reply that arrives after switching projects is kept in the project that asked', async ({ page, request }) => {
  const { asked, other, history, open } = await setUp(page, request);
  let reply;
  const replyAllowed = new Promise(resolve => { reply = resolve; });
  await page.route('**/api/chat', async route => {
    await replyAllowed;
    await route.fulfill({
      status: 200,
      headers: { 'Content-Type': 'text/event-stream' },
      body: `data: ${JSON.stringify({ type: 'text', text: 'REPLY FOR ASKED' })}\n\ndata: [DONE]\n\n`,
    });
  });

  await open(asked);
  await page.fill('#userInput', 'question');
  await page.click('#sendBtn');
  await expect(page.locator('.message.user')).toHaveCount(1);
  await page.evaluate(id => window._switchProject(id), other);
  reply();

  await expect.poll(() => history(asked)).toEqual([
    { role: 'user', content: 'question' },
    { role: 'assistant', content: 'REPLY FOR ASKED' },
  ]);
  await expect(page.locator('#messages')).not.toContainText('REPLY FOR ASKED');
  expect(await history(other)).toEqual([]);
});

test('opening a project never saves a partial chat history', async ({ page, request }) => {
  const { asked, history, open } = await setUp(page, request);
  const saved = [
    { role: 'user', content: 'one' }, { role: 'assistant', content: 'two' }, { role: 'user', content: 'three' },
  ];
  await request.put(`/api/projects/${asked}/chat`, { data: { chatHistory: saved } });
  const writes = [];
  page.on('request', req => { if (req.method() === 'PUT' && req.url().endsWith('/chat')) writes.push(req.postDataJSON().chatHistory); });

  await open(asked);
  await expect(page.locator('.message')).toHaveCount(3);
  await expect(page.locator('#messages .welcome')).toHaveCount(0);
  for (const written of writes) expect(written).toEqual(saved);
  expect(await history(asked)).toEqual(saved);
});
