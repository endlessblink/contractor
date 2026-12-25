// Starts a private copy of the app for one test file: free port, empty temporary
// data directory, no API key. Tests therefore never touch a running app's data.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const START_TIMEOUT_MS = 30_000;

/** @returns {Promise<{ baseUrl: string, dataDir: string, stop: () => Promise<void> }>} */
export async function startTestServer(extraEnv = {}) {
  const dataDir = mkdtempSync(join(tmpdir(), 'contractor-test-'));
  const child = spawn(process.execPath, [join(root, 'src', 'server.mjs')], {
    cwd: root,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: '0',
      CONTRACTOR_DATA_DIR: dataDir,
      CONTRACTOR_DEMO: '',
      CONTRACTOR_OPEN: '0',
      ANTHROPIC_API_KEY: '',
      NODE_ENV: 'test',
      ...extraEnv,
    },
  });

  // The app picks a free port itself and prints it, so this is always our own copy's port
  let output = '';
  let port = null;
  const collect = (chunk) => {
    output = (output + chunk).slice(-8000);
    port ??= output.match(/Server running on port (\d+)\s/)?.[1] ?? null;
  };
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

  const deadline = Date.now() + START_TIMEOUT_MS;
  while (running() && Date.now() < deadline) {
    if (port) return { baseUrl: `http://127.0.0.1:${port}`, dataDir, stop };
    await new Promise(r => setTimeout(r, 25));
  }
  await stop();
  throw new Error(`The app server did not start.\n${output}`);
}
