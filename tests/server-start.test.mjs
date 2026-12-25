import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { startTestServer } from './helpers/test-server.mjs';

describe('starting the app', () => {
  it('stops with a clear message when the port is already in use', async () => {
    const first = await startTestServer();
    try {
      const { port } = new URL(first.baseUrl);
      await assert.rejects(startTestServer({ PORT: port }), /already in use/);
      assert.equal((await fetch(`${first.baseUrl}/api/setup-status`)).status, 200);
    } finally {
      await first.stop();
    }
  });

  it('gives servers started together a port each', async () => {
    const servers = await Promise.all([startTestServer(), startTestServer(), startTestServer()]);
    try {
      assert.equal(new Set(servers.map(s => s.baseUrl)).size, 3);
    } finally {
      await Promise.all(servers.map(s => s.stop()));
    }
  });
});
