import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

async function withServer(extraEnv, port, run) {
  const dir = mkdtempSync(join(tmpdir(), 'contractor-demo-'));
  const child = spawn('node', [join(root, 'src', 'server.mjs')], {
    cwd: root, stdio: 'ignore',
    env: { ...process.env, CONTRACTOR_DEMO: '', PORT: String(port), CONTRACTOR_DATA_DIR: dir, ANTHROPIC_API_KEY: '', CONTRACTOR_OPEN: '0', NODE_ENV: 'test', ...extraEnv },
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    for (let i = 0; ; i++) {
      try { await fetch(`${base}/api/setup-status`); break; } catch (e) { if (i > 150) throw e; await new Promise(r => setTimeout(r, 200)); }
    }
    await run(base);
  } finally { child.kill(); rmSync(dir, { recursive: true, force: true }); }
}

describe('example data', () => {
  it('is refused outside development mode and creates nothing', () => withServer({}, 6897, async (base) => {
    assert.equal((await fetch(`${base}/api/load-demo`, { method: 'POST' })).status, 404);
    assert.equal((await (await fetch(`${base}/api/setup-status`)).json()).demoEnabled, false);
    const { clients } = await (await fetch(`${base}/api/clients`)).json();
    assert.ok(!clients.some(c => c.id === 'demo-client'));
  }));
  it('works with CONTRACTOR_DEMO=1', () => withServer({ CONTRACTOR_DEMO: '1' }, 6898, async (base) => {
    assert.equal((await fetch(`${base}/api/load-demo`, { method: 'POST' })).status, 200);
  }));
});
