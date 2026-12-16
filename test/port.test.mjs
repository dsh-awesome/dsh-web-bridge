import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { apply } from '../dist/index.js';

async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-web-bridge-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const webServer = {
    port: 49152,
    config: {},
    getOrigin: () => 'http://127.0.0.1:' + webServer.port,
  };
  let route;
  async function start() {
    await apply({
      webStartup: { host: '127.0.0.1', port: 0 },
      profileContext: { name: 'desktop', dir },
      provide: (_, config) => (webServer.config = config),
      inject: (_, register) =>
        register({
          webServer,
          connection: { fetch: { register: (value) => (route = value) } },
        }),
    });
  }
  await start();
  const headers = { 'Content-Type': 'application/json', 'X-DSH-Web-Bridge': '1' };
  const request = (init) => route.fetch(new Request(webServer.getOrigin() + route.path, init));
  const read = async () => (await request()).json();
  const save = (port, revision, custom = headers) =>
    request({ method: 'POST', headers: custom, body: JSON.stringify({ port, revision }) });
  return { start, webServer, request, read, save };
}

test('port changes require a local address, the plugin header and a valid port', async (t) => {
  const { webServer, read, save, request } = await setup(t);
  const response = await request();
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const initial = await response.json();
  assert.equal((await save(49152, initial.revision, { 'Content-Type': 'application/json' })).status, 415);
  for (const port of [1023, 65536, 4321.5, '4070', null, 6000]) {
    const result = await save(port, initial.revision);
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error, port === 6000 ? 'blocked' : 'port');
  }
  assert.deepEqual(await read(), initial);
  webServer.config.port = 49152;
  assert.equal((await save(0, initial.revision)).status, 409);
  webServer.getOrigin = () => 'https://example.invalid';
  assert.equal((await request()).status, 403);
});

test('concurrent saves preserve the first change and reset restores automatic assignment', async (t) => {
  const { read, save, webServer } = await setup(t);
  const { revision } = await read();
  const [saved, stale] = await Promise.all([save(webServer.port, revision), save(0, revision)]);
  assert.equal(saved.status, 200);
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).error, 'conflict');
  const current = await read();
  assert.equal(current.port, webServer.port);
  assert.equal(current.pending, true);
  assert.notEqual(current.revision, revision);
  const reset = await save(0, current.revision);
  assert.equal((await reset.json()).pending, false);
  assert.equal((await read()).port, 0);
});

test('a busy port is rejected on save and falls back to automatic on startup', async (t) => {
  const { read, save, start, webServer } = await setup(t);
  const server = createServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const { port } = server.address();
  webServer.port = port === 49152 ? 49153 : 49152;
  const { revision } = await read();
  const busy = await save(port, revision);
  assert.equal((await busy.json()).error, 'busy');
  webServer.port = port;
  assert.equal((await save(port, revision)).status, 200);
  await start();
  assert.equal(webServer.config.port, 0);
  assert.equal((await read()).fallback, true);
});
