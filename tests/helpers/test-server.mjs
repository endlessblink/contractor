// Starts a private copy of the app for one test file: free port, empty temporary
// data directory, no API key. Tests therefore never touch a running app's data.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const START_TIMEOUT_MS = 30_000;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address();
      probe.close(() => resolve(port));
    });
  });
}

/** @returns {Promise<{ baseUrl: string, dataDir: string, stop: () => Promise<void> }>} */
export async function startTestServer(extraEnv = {}) {
  const port = await freePort();
  const dataDir = mkdtempSync(join(tmpdir(), 'contractor-test-'));
  const child = spawn(process.execPath, [join(root, 'src', 'server.mjs')], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(port),
      CONTRACTOR_DATA_DIR: dataDir,
      CONTRACTOR_DEMO: '',
      CONTRACTOR_OPEN: '0',
      ANTHROPIC_API_KEY: '',
      NODE_ENV: 'test',
      ...extraEnv,
    },
  });

  let output = '';
  const collect = (chunk) => { output = (output + chunk).slice(-8000); };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const exited = new Promise(resolve => child.once('exit', resolve));
  const running = () => child.exitCode === null && child.signalCode === null;

  const killOnExit = () => child.kill('SIGKILL');
  process.once('exit', killOnExit);

  async function stop() {
    process.off('exit', killOnExit);
    if (running()) child.kill();
    await exited;
    rmSync(dataDir, { recursive: true, force: true });
  }

  const baseUrl = `http://127.0.0.1:${port}`;
  const deadline = Date.now() + START_TIMEOUT_MS;
  while (running() && Date.now() < deadline) {
    try {
      if ((await fetch(`${baseUrl}/api/setup-status`)).ok) return { baseUrl, dataDir, stop };
    } catch { /* not listening yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  await stop();
  throw new Error(`The app server did not start.\n${output}`);
}
