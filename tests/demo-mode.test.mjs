import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/test-server.mjs';

async function withServer(extraEnv, run) {
  const server = await startTestServer(extraEnv);
  try { await run(server.baseUrl); } finally { await server.stop(); }
}

describe('example data', () => {
  it('is refused outside development mode and creates nothing', () => withServer({}, async (base) => {
    assert.equal((await fetch(`${base}/api/load-demo`, { method: 'POST' })).status, 404);
    assert.equal((await (await fetch(`${base}/api/setup-status`)).json()).demoEnabled, false);
    const { clients } = await (await fetch(`${base}/api/clients`)).json();
    assert.ok(!clients.some(c => c.id === 'demo-client'));
  }));
  it('works with CONTRACTOR_DEMO=1', () => withServer({ CONTRACTOR_DEMO: '1' }, async (base) => {
    assert.equal((await fetch(`${base}/api/load-demo`, { method: 'POST' })).status, 200);
  }));
});
