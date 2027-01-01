import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startTestServer } from './helpers/test-server.mjs';

describe('project and client data is not lost', () => {
  let server;
  before(async () => { server = await startTestServer(); });
  after(() => server?.stop());

  async function call(method, path, body) {
    const res = await fetch(`${server.baseUrl}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }
  const listIds = async () => (await call('GET', '/api/projects')).body.projects.map(p => p.id);

  it('a second project with the same name leaves the first one intact', async () => {
    const first = (await call('POST', '/api/projects', { name: 'אתר תדמית' })).body;
    await call('PUT', `/api/projects/${encodeURIComponent(first.id)}/form`, {
      docType: 'quote', formState: { clientName: 'לקוח ראשון', projectDescription: 'בניית אתר' },
    });

    const second = await call('POST', '/api/projects', { name: 'אתר תדמית' });
    assert.equal(second.status, 201);
    assert.notEqual(second.body.id, first.id);
    assert.equal(second.body.name, 'אתר תדמית');

    const kept = (await call('GET', `/api/projects/${encodeURIComponent(first.id)}`)).body;
    assert.equal(kept.formStates.quote.projectDescription, 'בניית אתר');
    const ids = await listIds();
    assert.equal(new Set(ids).size, ids.length);
  });

  it('a late save does not bring a deleted project back', async () => {
    const { id } = (await call('POST', '/api/projects', { name: 'Deleted soon' })).body;
    await call('DELETE', `/api/projects/${id}`);
    assert.equal((await call('PUT', `/api/projects/${id}/form`, { docType: 'quote', formState: {} })).status, 404);
    assert.equal((await call('PUT', `/api/projects/${id}/chat`, { chatHistory: [] })).status, 404);
    assert.equal((await call('PUT', `/api/projects/${id}`, { name: 'x' })).status, 404);
    assert.ok(!existsSync(join(server.dataDir, 'projects', id)));
  });

  it('keeps the company number of a client through create and edit', async () => {
    const created = (await call('POST', '/api/clients', { name: 'חברה בדיקה', companyId: '512345678' })).body;
    assert.equal(created.companyId, '512345678');
    const path = `/api/clients/${encodeURIComponent(created.id)}`;
    assert.equal((await call('PUT', path, { phone: '03-1234567' })).body.companyId, '512345678');
    assert.equal((await call('PUT', path, { companyId: '598765432' })).body.companyId, '598765432');
    assert.equal((await call('GET', path)).body.companyId, '598765432');
  });

  it('moving a project to another client survives the next form save', async () => {
    const a = (await call('POST', '/api/clients', { name: 'Alpha' })).body;
    const b = (await call('POST', '/api/clients', { name: 'Bravo' })).body;
    const { id } = (await call('POST', '/api/projects', { name: 'Moves', clientId: a.id })).body;
    await call('PUT', `/api/projects/${id}`, { clientId: b.id });
    await call('PUT', `/api/projects/${id}/form`, { docType: 'quote', formState: { clientName: 'Alpha' } });
    const stored = JSON.parse(readFileSync(join(server.dataDir, 'projects', id, 'project.json'), 'utf-8'));
    assert.equal(stored.clientId, b.id);
    const entry = (await call('GET', '/api/projects')).body.projects.find(p => p.id === id);
    assert.equal(entry.clientId, b.id);
  });
});
