import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { apply } from '../dist/index.js';

const header = { 'Content-Type': 'application/json', 'X-DSH-Web-Bridge': '1' };

function canBind(port) {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

// The port DSH should get without a usable saved one: the first free port from `from` up.
async function firstFree(from = 3080) {
  for (let port = from; ; port++) if (await canBind(port)) return port;
}

async function occupy(t, port) {
  const server = createServer().listen(port, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return server.address().port;
}

async function start(t, { startup = { host: '127.0.0.1', port: 0 }, profile = 'desktop', dir } = {}) {
  if (!dir) {
    dir = await mkdtemp(join(tmpdir(), 'dsh-web-bridge-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
  }
  const env = { dir, webServer: { port: 49152 } };
  await apply({
    webStartup: startup,
    profileContext: { name: profile, dir },
    provide: (_, value) => (env.provided = value),
    inject: (_, register) =>
      register({ webServer: env.webServer, connection: { fetch: { register: (route) => (env.route = route) } } }),
  });
  env.request = (init) => env.route.fetch(new Request('http://127.0.0.1:49152' + env.route.path, init));
  env.read = async () => (await env.request()).json();
  env.save = (port, revision, headers = header) =>
    env.request({ method: 'POST', headers, body: JSON.stringify({ port, revision }) });
  return env;
}

test('a save needs the plugin header and a port the browser allows', async (t) => {
  const { request, read, save, route } = await start(t);
  assert.equal(route.path, '/api/dsh-web-bridge/port');
  assert.deepEqual(route.methods, ['GET', 'POST']);
  const response = await request();
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const initial = await response.json();
  const fallback = !(await canBind(3080));
  assert.deepEqual(initial, { port: 0, revision: 'new', activePort: 49152, pending: false, fallback });
  assert.equal((await save(5000, initial.revision, { 'Content-Type': 'application/json' })).status, 403);
  for (const port of [1023, 65536, 4321.5, '4070', null, 6000]) {
    const result = await save(port, initial.revision);
    assert.equal(result.status, 400);
    assert.equal((await result.json()).error, port === 6000 ? 'blocked' : 'port');
  }
  assert.deepEqual(await read(), initial);
});

test('the second of two saves from the same revision is a conflict and reset returns to the default', async (t) => {
  const { read, save, dir } = await start(t);
  const { revision } = await read();
  const [first, second] = await Promise.all([save(49152, revision), save(0, revision)]);
  assert.equal(first.status, 200);
  assert.equal(second.status, 409);
  assert.equal((await second.json()).error, 'conflict');
  const current = await read();
  assert.equal(current.port, 49152);
  assert.equal(current.pending, true);
  assert.notEqual(current.revision, revision);
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'dsh-web-bridge.json'), 'utf8')), {
    port: 49152,
    revision: current.revision,
  });
  assert.equal((await (await save(0, current.revision)).json()).pending, false);
  assert.equal((await read()).port, 0);
});

test('a busy port is refused on save and replaced by the default on the next start', async (t) => {
  const env = await start(t);
  const port = await occupy(t, 0);
  if (port === env.webServer.port) env.webServer.port++;
  const { revision } = await env.read();
  assert.equal((await (await env.save(port, revision)).json()).error, 'busy');
  // The port DSH is listening on right now is taken by DSH itself, not by someone else.
  env.webServer.port = port;
  assert.equal((await env.save(port, revision)).status, 200);
  const next = await start(t, { dir: env.dir });
  assert.equal(next.provided.port, await firstFree());
  const settings = await next.read();
  assert.equal(settings.fallback, true);
  assert.equal(settings.pending, false);
});

test('without a saved port DSH gets 3080, or the next free port above it', async (t) => {
  if (!(await canBind(3080))) return t.skip('3080 is in use on this machine');
  assert.equal((await start(t)).provided.port, 3080);
  await occupy(t, 3080);
  const second = await firstFree(3081);
  await occupy(t, second);
  const env = await start(t);
  assert.equal(env.provided.port, await firstFree(second + 1));
  assert.equal((await env.read()).fallback, true);
});

test('a malformed settings file is reported and the next save replaces it', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'dsh-web-bridge-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'dsh-web-bridge.json'), '{');
  const env = await start(t, { dir });
  const invalid = await env.read();
  assert.equal(invalid.issue, 'invalid');
  assert.equal((await env.save(5000, invalid.revision)).status, 200);
  assert.equal((await env.read()).issue, undefined);
});

test('a port DSH chose itself is reported read-only and the saved port is left alone', async (t) => {
  for (const [startup, profile] of [
    [{ host: '127.0.0.1', port: 5000 }, 'desktop'],
    [{ host: '127.0.0.1', port: 0, publicUrl: 'https://dsh.invalid/' }, 'desktop'],
    [{ host: '127.0.0.1', port: 0, tls: {} }, 'desktop'],
    [{ host: '127.0.0.1', port: 0 }, 'web'],
  ]) {
    const dir = await mkdtemp(join(tmpdir(), 'dsh-web-bridge-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const saved = JSON.stringify({ port: 49153, revision: 'saved' });
    await writeFile(join(dir, 'dsh-web-bridge.json'), saved);
    const env = await start(t, { startup, profile, dir });
    env.webServer.port = 5000;
    assert.equal(env.provided.port, startup.port);
    assert.deepEqual(env.route.methods, ['GET']);
    const response = await env.request();
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await response.json(), {
      port: 5000,
      revision: 'override',
      activePort: 5000,
      pending: false,
      fallback: false,
      issue: 'override',
    });
    assert.equal(await readFile(join(dir, 'dsh-web-bridge.json'), 'utf8'), saved);
  }
});
