import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startTestServer } from './helpers/test-server.mjs';

describe('backup and restore', () => {
  let server, scratch;
  before(async () => {
    server = await startTestServer();
    scratch = mkdtempSync(join(tmpdir(), 'contractor-backup-test-'));
  });
  after(async () => {
    await server?.stop();
    rmSync(scratch, { recursive: true, force: true });
  });

  const json = async (method, path, body) => (await fetch(`${server.baseUrl}${path}`, {
    method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  })).json();
  const exportBackup = async () => Buffer.from(await (await fetch(`${server.baseUrl}/api/export`)).arrayBuffer());
  const importBackup = async (bytes) => {
    const form = new FormData();
    form.append('backup', new Blob([bytes]), 'backup.tar.gz');
    const res = await fetch(`${server.baseUrl}/api/import`, { method: 'POST', body: form });
    return { status: res.status, body: await res.json() };
  };
  const archive = (name, build) => {
    const dir = join(scratch, name);
    mkdirSync(join(dir, 'data'), { recursive: true });
    build(join(dir, 'data'));
    return execFileSync('tar', ['-cz', '-C', dir, 'data']);
  };

  it('brings back the profile, clients and project documents of this data folder', async () => {
    await json('PUT', '/api/user-profile', { name: 'שם מקורי' });
    await json('POST', '/api/clients', { name: 'לקוח שמור' });
    const { id } = await json('POST', '/api/projects', { name: 'Saved project' });
    await json('PUT', `/api/projects/${id}/form`, { docType: 'quote', formState: { projectDescription: 'תוכן שמור' } });
    const backup = await exportBackup();

    await json('PUT', '/api/user-profile', { name: 'שם אחר' });
    await json('DELETE', `/api/projects/${id}`);
    await json('DELETE', `/api/clients/${encodeURIComponent('לקוח-שמור')}`);

    const { status, body } = await importBackup(backup);
    assert.equal(status, 200);
    assert.equal((await json('GET', '/api/user-profile')).name, 'שם מקורי');
    assert.equal((await json('GET', `/api/projects/${id}`)).formStates.quote.projectDescription, 'תוכן שמור');
    assert.ok((await json('GET', '/api/projects')).projects.some(p => p.id === id));
    assert.ok((await json('GET', '/api/clients')).clients.some(c => c.name === 'לקוח שמור'));
    assert.ok(existsSync(body.safetyBackup), 'the data from before the restore should be kept');
  });

  it('refuses a file that is not a backup and changes nothing', async () => {
    await json('PUT', '/api/user-profile', { name: 'לא משתנה' });
    const other = archive('other', dir => writeFileSync(join(dir, 'clients.json'), '{"clients":[]}'));
    const link = archive('link', dir => {
      writeFileSync(join(dir, 'user-profile.json'), '{"name":"link"}');
      symlinkSync('user-profile.json', join(dir, 'clients.json'));
    });
    const fileAsFolder = archive('file-as-folder', dir => {
      writeFileSync(join(dir, 'user-profile.json'), '{"name":"file"}');
      writeFileSync(join(dir, 'projects'), 'not a folder');
    });
    for (const bytes of [Buffer.from('not an archive'), other, link, fileAsFolder]) {
      assert.equal((await importBackup(bytes)).status, 400);
    }
    assert.equal((await json('GET', '/api/user-profile')).name, 'לא משתנה');
  });
});
