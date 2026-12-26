import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { startTestServer } from './helpers/test-server.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

describe('CONTRACTOR_DATA_DIR', () => {
  let server;
  before(async () => { server = await startTestServer(); });
  after(() => server?.stop());

  const send = (method, path, body) => fetch(`${server.baseUrl}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  it('keeps projects in that directory and out of the repository', async () => {
    const res = await send('POST', '/api/projects', { name: `Isolation check ${Date.now()}` });
    assert.equal(res.status, 201);
    const { id } = await res.json();
    assert.ok(existsSync(join(server.dataDir, 'projects', id, 'project.json')));
    assert.ok(!existsSync(join(root, 'projects', id)));
    assert.ok(!existsSync(join(root, 'data', 'projects', id)));
  });

  it('keeps the clause database in that directory', () => {
    const db = JSON.parse(readFileSync(join(server.dataDir, 'knowledge', 'clauses-db.json'), 'utf-8'));
    assert.ok(Object.keys(db.clauses).length > 0);
  });

  it('reads the AI settings that were saved there', async () => {
    const save = await send('PUT', '/api/user-profile', { aiProvider: 'openrouter', aiModel: 'test/model' });
    assert.ok(save.ok);
    const status = await (await fetch(`${server.baseUrl}/api/ai-status`)).json();
    assert.equal(status.provider, 'openrouter');
  });
});
