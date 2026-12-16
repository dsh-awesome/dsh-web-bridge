import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8');
const origin = 'http://127.0.0.1:49152';
const root = origin + '/';
const fakeURL = root + '?token=' + 'a'.repeat(43);
const marker = '#dsh-web-bridge=';
const flush = () => new Promise((resolve) => queueMicrotask(resolve));

function store(snapshot) {
  const watchers = new Set();
  return {
    getSnapshot: () => snapshot,
    subscribe: (cb) => {
      watchers.add(cb);
      return () => watchers.delete(cb);
    },
    patch(values) {
      Object.assign(snapshot, values);
      watchers.forEach((cb) => cb());
    },
    watchers,
  };
}

function setup({ desktop = true, hash = '', phase = 'ready', archived = [], url = origin } = {}) {
  const opened = [];
  const selected = [];
  const replaced = [];
  const timers = new Map();
  const calls = { login: 0, status: 0, begin: 0 };
  const sessions = store({
    phase,
    byId: {
      main: { id: 'main', retainedBy: { mainView: 1 } },
      other: { id: 'other', retainedBy: { preview: 1 } },
    },
  });
  const workspaces = store({ phase, archivedSessionIds: archived });
  const api = {
    async status() {
      calls.status++;
      return { ok: true, value: { url, loginUrlAllowed: true } };
    },
    async loginUrl() {
      calls.login++;
      return { ok: true, value: fakeURL };
    },
  };
  let plugin, button, state, dispose;
  const react = {
    createElement: (tag, props, ...children) => ({ tag, props, children }),
    useEffect(fn) {
      dispose = fn();
    },
    useState: (value) => [value, (next) => (state = next)],
    useRef: (current) => ({ current }),
  };
  const window = {
    location: { origin: url, hash, pathname: '/', search: '' },
    history: { replaceState: (...args) => replaced.push(args[2]) },
    open: (...args) => opened.push(args),
    __ModuleLoader__: {
      load(def) {
        plugin = def.factory((id) => (id === 'react' ? react : {}));
      },
    },
  };
  if (desktop) window.dshDesktop = {};
  vm.runInNewContext(code, {
    window,
    document: { documentElement: { lang: 'zh' } },
    URL,
    AbortController,
    queueMicrotask,
    setTimeout: (f, ms) => {
      timers.set(ms, f);
      return ms;
    },
    clearTimeout: (ms) => timers.delete(ms),
  });
  const ctx = {
    sessions: { list: sessions },
    workspaces: { list: workspaces },
    remote: { remoteConnection: api },
    layout: {
      beginNavigation() {
        calls.begin++;
      },
    },
    uiWorkspace: { openSession: (id) => selected.push(id) },
    slots: {
      inject: (_, register) => register(),
      register({ name }, Component) {
        if (name !== 'sidebar.footer.action') return;
        const action = Component({ wide: true });
        button = action.tag(action.props).children[0];
      },
    },
    effect: (fn) => {
      dispose = fn();
    },
  };
  plugin.apply(ctx);
  return {
    click: (isTrusted = true) => button.props.onClick({ isTrusted }),
    get state() {
      return state;
    },
    dispose: () => dispose?.(),
    button,
    calls,
    api,
    timers,
    sessions,
    workspaces,
    opened,
    selected,
    replaced,
  };
}

test('a trusted click opens the active session in the browser', async () => {
  const env = setup();
  assert.equal(env.opened.length, 0);
  await env.click();
  assert.deepEqual(env.opened, [[fakeURL + marker + 'main', '_blank', 'noopener,noreferrer']]);
  assert.equal(env.state, 'done');
  env.dispose();
  assert.equal(env.timers.size, 0);
});

test('the desktop action requires a real user gesture', async () => {
  const env = setup();
  await env.click(false);
  assert.equal(env.calls.status, 0);
  assert.equal(env.opened.length, 0);
});

test('without an active session it opens the regular workspace', async () => {
  const env = setup();
  env.sessions.patch({ byId: {} });
  await env.click();
  assert.equal(env.opened[0][0], fakeURL);
});

test('reject nonlocal, malformed or path-based URLs before requesting sign-in', async () => {
  for (const url of [
    'http://localhost:49152',
    'http://127.0.0.1:65536',
    root + 'redirect',
    'http://127.0.0.1:49152@remote.invalid',
    'https://remote.invalid',
    'http://192.168.0.2:49152',
  ]) {
    const env = setup({ url });
    await env.click();
    assert.equal(env.calls.login, 0);
    assert.equal(env.opened.length, 0);
  }
});

test('reject a changed port or unrecognized login URL', async () => {
  for (const value of [
    fakeURL.replace('49152', '49153'),
    fakeURL + '&next=/',
    fakeURL + '#other',
    root,
    undefined,
    'javascript:void(0)',
  ]) {
    const env = setup();
    env.api.loginUrl = async () => ({ ok: true, value });
    await env.click();
    assert.equal(env.opened.length, 0);
    assert.equal(env.state, 'local');
  }
});

test('denied or failed sign-in never opens a browser', async () => {
  const env = setup();
  env.api.status = async () => ({ ok: true, value: { url: root, loginUrlAllowed: false } });
  await env.click();
  assert.equal(env.state, 'login');
  assert.equal(env.calls.login, 0);
  env.api.status = async () => {
    throw Error(fakeURL);
  };
  await env.click();
  assert.equal(env.state, 'network');
  assert.equal(env.opened.length, 0);
});

test('suppress concurrent clicks and ignore results after timeout or unmount', async () => {
  for (const condition of ['timeout', 'unmount', 'normal']) {
    const env = setup();
    const deferred = Promise.withResolvers();
    env.api.loginUrl = () => deferred.promise;
    const running = env.click();
    await flush();
    await env.click();
    assert.equal(env.calls.status, 1);
    if (condition === 'timeout') env.timers.get(10000)();
    if (condition === 'unmount') env.dispose();
    deferred.resolve({ ok: true, value: fakeURL });
    await running;
    assert.equal(env.opened.length, condition === 'normal' ? 1 : 0);
  }
});

test('browser follows the requested session once after both catalogs load', async () => {
  const env = setup({ desktop: false, hash: marker + 'other', phase: 'loading' });
  assert.equal(env.button, undefined);
  assert.deepEqual(env.replaced, ['/']);
  env.sessions.patch({ phase: 'ready' });
  await flush();
  assert.deepEqual(env.selected, []);
  env.workspaces.patch({ phase: 'ready' });
  await flush();
  assert.deepEqual(env.selected, ['other']);
  assert.equal(env.calls.begin, 1);
  assert.equal(env.sessions.watchers.size + env.workspaces.watchers.size + env.timers.size, 0);
  assert.equal(env.calls.login, 0);
});

test('ignore missing, archived, malformed and already active sessions', async () => {
  for (const id of ['unknown', 'other', 'main', 'constructor', 'other&extra']) {
    const env = setup({ desktop: false, hash: marker + id, archived: ['other'] });
    await flush();
    assert.equal(env.selected.length, 0);
  }
});

test('unrelated browser URLs stay untouched', async () => {
  for (const options of [{ hash: '#tab' }, { url: 'http://example.invalid', hash: marker + 'other' }]) {
    const env = setup({ ...options, desktop: false });
    await flush();
    assert.equal(env.replaced.length, 0);
    assert.equal(env.selected.length, 0);
  }
});
