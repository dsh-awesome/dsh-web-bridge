import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const code = readFileSync(new URL('../dist/client.js', import.meta.url), 'utf8');
const loginURL = 'http://127.0.0.1:49152/?token=secret';
const portURL = 'http://localhost/dsh/api/dsh-web-bridge/port';
const settle = () => new Promise((resolve) => setImmediate(resolve));
const settings = (values) => ({
  port: 0,
  revision: 'r1',
  activePort: 49152,
  pending: false,
  fallback: false,
  ...values,
});

function store(snapshot) {
  const watchers = new Set();
  return {
    watchers,
    getSnapshot: () => snapshot,
    subscribe(watch) {
      watchers.add(watch);
      return () => watchers.delete(watch);
    },
    patch(values) {
      Object.assign(snapshot, values);
      watchers.forEach((watch) => watch());
    },
  };
}

// Just enough React to run hooks: components keep their cells by position in the tree and
// effects run during render. Host primitives come back as their names.
function createReact() {
  const cells = new Map();
  let hooks, cursor;
  const cell = (create) => (cursor in hooks ? hooks[cursor++] : (hooks[cursor++] = create()));
  const react = {
    createElement: (type, props, ...children) => ({
      type,
      props: { ...props, children: children.length > 1 ? children : children[0] },
    }),
    useState(initial) {
      const state = cell(() => ({ value: initial }));
      return [state.value, (value) => (state.value = value)];
    },
    useRef: (current) => cell(() => ({ current })),
    useEffect(effect, deps) {
      const state = cell(() => ({}));
      if (state.deps && deps.every((value, index) => Object.is(value, state.deps[index]))) return;
      state.deps = deps;
      state.cleanup?.();
      state.cleanup = effect();
    },
    useSyncExternalStore: (_, read) => read(),
    unmount() {
      for (const list of cells.values()) for (const state of list) state?.cleanup?.();
    },
  };
  function expand(node, path) {
    if (Array.isArray(node)) return node.map((child, index) => expand(child, path + '.' + index));
    if (!node || typeof node !== 'object') return node;
    const { type, props } = node;
    if (typeof type !== 'function') return { type, props: { ...props, children: expand(props.children, path) } };
    const key = path + '>' + type.name;
    if (!cells.has(key)) cells.set(key, []);
    const outer = [hooks, cursor];
    [hooks, cursor] = [cells.get(key), 0];
    const output = type(props);
    [hooks, cursor] = outer;
    return expand(output, key);
  }
  react.render = (view, props = {}) => expand(react.createElement(view, props), '');
  return react;
}

function find(node, match) {
  if (Array.isArray(node)) return node.map((child) => find(child, match)).find(Boolean);
  if (!node || typeof node !== 'object') return;
  return match(node) ? node : find(node.props.children, match);
}

const textOf = (node) =>
  Array.isArray(node) ? node.map(textOf).join('') : node?.props ? textOf(node.props.children) : (node ?? '') + '';
const byRole = (role) => (node) => node.props.role === role;
const button = (label) => (node) => node.type === 'Button' && textOf(node) === label;

function setup({
  desktop = true,
  hash = '',
  phase = 'ready',
  archived = [],
  fetch = () => new Promise(() => {}),
} = {}) {
  const react = createReact();
  const timers = new Map();
  const env = {
    react,
    timers,
    opened: [],
    replaced: [],
    selected: [],
    navigations: 0,
    logins: 0,
    slots: [],
    copies: [],
  };
  env.clipboard = (text) => ({ copied: false, onCopy: () => env.copies.push(text) });
  const window = {
    location: { hash, pathname: '/', search: '' },
    history: { state: null, replaceState: (_, __, url) => env.replaced.push(url) },
    open: (...args) => env.opened.push(args),
    __ModuleLoader__: {
      load(definition) {
        const host = new Proxy({}, { get: (_, name) => (name === 'useClipboardCopy' ? env.clipboard : name) });
        env.plugin = definition.factory((id) => (id === 'react' ? react : host));
      },
    },
  };
  if (desktop) window.dshDesktop = {};
  let timer = 0;
  vm.runInNewContext(code, {
    window,
    // A path prefix makes requests that ignore the document base miss.
    document: { documentElement: { lang: 'zh' }, baseURI: 'http://localhost/dsh/' },
    fetch,
    URL,
    AbortController,
    queueMicrotask,
    setTimeout: (run, ms) => (timers.set(++timer, { run, ms }), timer),
    clearTimeout: (id) => timers.delete(id),
  });
  env.locale = store({ active: 'zh-CN' });
  env.sessions = store({
    phase,
    byId: { main: { id: 'main', retainedBy: { mainView: 1 } }, other: { id: 'other', retainedBy: { preview: 1 } } },
  });
  env.workspaces = store({ phase, archivedSessionIds: archived });
  env.loginUrl = async () => ({ ok: true, value: loginURL });
  const register = (options, view) => {
    const entry = { ...options, view };
    env.slots.push(entry);
    return () => env.slots.splice(env.slots.indexOf(entry), 1);
  };
  const ctx = {
    [Symbol.for('cordis.root')]: { slots: { register } },
    locale: env.locale,
    sessions: { list: env.sessions },
    workspaces: { list: env.workspaces },
    layout: { beginNavigation: () => env.navigations++ },
    uiWorkspace: { openSession: (id) => env.selected.push(id) },
    remote: {
      remoteConnection: {
        loginUrl: () => {
          env.logins++;
          return env.loginUrl();
        },
      },
    },
    slots: {
      inject: (slot, mount) => {
        const dispose = mount();
        if (slot === 'settings.section') env.removeSection = dispose;
      },
      register: (options, view) => register({ ...options, module: '@dsh-awesome/dsh-web-bridge' }, view),
    },
    effect: (register) => (env.stop = register()),
  };
  env.plugin.apply(ctx);
  env.view = (slot) => env.slots.find((entry) => entry.name === slot).view;
  env.mount = (slot, props) => () => react.render(env.view(slot), props);
  return env;
}

test('Desktop offers Web Bridge in the footer and Settings without a plugin form or component link', () => {
  const env = setup();
  assert.deepEqual(
    env.slots.map(({ name, id }) => [name, id]),
    [
      ['sidebar.footer.action', 'dsh-web-bridge'],
      ['settings.section', 'dsh-web-bridge'],
      ['settings.section.icon', 'dsh-web-bridge'],
    ],
  );
  assert.ok(env.plugin.inject.includes('remote.remoteConnection'));
  const section = env.slots.find((entry) => entry.name === 'settings.section');
  assert.equal(section.module, undefined);
  const zhLabel = section.label();
  env.locale.patch({ active: 'en-US' });
  assert.notEqual(section.label(), zhLabel);
  env.removeSection();
  assert.ok(!env.slots.some((entry) => entry.name === 'settings.section'));

  const browser = setup({ desktop: false });
  assert.deepEqual(browser.slots, []);
  assert.ok(!browser.plugin.inject.includes('remote.remoteConnection'));
});

test('the footer action opens the active session in the browser, or the workspace without one', async () => {
  const env = setup();
  const render = env.mount('sidebar.footer.action', {});
  const tooltip = render();
  await tooltip.props.children.props.onClick();
  assert.deepEqual(env.opened, [[loginURL + '#dsh-web-bridge=main', '_blank', 'noopener,noreferrer']]);
  assert.equal(env.timers.size, 0);
  assert.equal(render().props.children.props.disabled, false);
  env.sessions.patch({ byId: {} });
  await render().props.children.props.onClick();
  assert.equal(env.opened[1][0], loginURL);
});

test('a refused or failed sign-in opens nothing and names the problem next to the action', async () => {
  const env = setup();
  const render = env.mount('sidebar.footer.action', { wide: false });
  env.loginUrl = async () => ({ ok: false });
  await render().props.children.props.onClick();
  assert.ok(render().props.label.includes('\n'));
  env.loginUrl = async () => {
    throw new Error('disconnected');
  };
  await render().props.children.props.onClick();
  assert.ok(render().props.label.includes('\n'));
  assert.equal(env.opened.length, 0);
});

test('a second click is ignored while signing in, and a late answer after a timeout or unmount opens nothing', async () => {
  for (const ending of ['timeout', 'unmount', 'answer']) {
    const env = setup();
    const answer = Promise.withResolvers();
    env.loginUrl = () => answer.promise;
    const render = env.mount('sidebar.footer.action', {});
    const first = render().props.children.props.onClick();
    const pending = render();
    assert.equal(pending.props.children.props.disabled, true);
    await pending.props.children.props.onClick();
    assert.equal(env.logins, 1);
    if (ending === 'timeout') [...env.timers.values()].find((entry) => entry.ms === 10000).run();
    if (ending === 'unmount') env.react.unmount();
    answer.resolve({ ok: true, value: loginURL });
    await first;
    assert.equal(env.opened.length, ending === 'answer' ? 1 : 0);
  }
});

test('the browser opens the requested session once both lists are ready, then stops listening', async () => {
  const env = setup({ desktop: false, hash: '#dsh-web-bridge=other', phase: 'loading' });
  assert.deepEqual(env.replaced, ['/']);
  env.sessions.patch({ phase: 'ready' });
  await settle();
  assert.deepEqual(env.selected, []);
  env.workspaces.patch({ phase: 'ready' });
  await settle();
  assert.deepEqual(env.selected, ['other']);
  assert.equal(env.navigations, 1);
  assert.equal(env.sessions.watchers.size + env.workspaces.watchers.size + env.timers.size, 0);
  assert.equal(env.logins, 0);
});

test('unknown, archived, inherited and already open sessions and unrelated hashes are left alone', async () => {
  for (const id of ['unknown', 'other', 'main', 'constructor']) {
    const env = setup({ desktop: false, hash: '#dsh-web-bridge=' + id, archived: ['other'] });
    await settle();
    assert.deepEqual(env.selected, []);
  }
  const env = setup({ desktop: false, hash: '#tab' });
  await settle();
  assert.deepEqual([env.replaced, env.selected], [[], []]);
});

test('the address is edited and saved through the document base with the plugin header', async () => {
  const requests = [];
  const env = setup({
    fetch: async (url, init) => {
      requests.push({ url: String(url), ...init });
      return Response.json(
        init.method === 'POST' ? settings({ port: 5000, revision: 'r2', pending: true }) : settings(),
      );
    },
  });
  const render = env.mount('settings.section');
  render();
  await settle();
  assert.equal(textOf(find(render(), (node) => node.type === 'code')), 'http://127.0.0.1:49152/');
  const edit = find(render(), button('编辑端口'));
  edit.props.onClick();
  const type = (value) => find(render(), (node) => node.type === 'Input').props.onChange({ target: { value } });
  assert.equal(find(render(), button('保存')).props.disabled, true);
  type('localhost:5000');
  assert.ok(find(render(), byRole('alert')));
  type('80');
  assert.ok(find(render(), byRole('alert')));
  type('http://127.0.0.1:5000/');
  assert.equal(find(render(), byRole('alert')), undefined);
  assert.equal(find(render(), button('保存')).props.disabled, false);
  find(render(), (node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await settle();
  assert.deepEqual(
    requests.map(({ url, method }) => [url, method]),
    [
      [portURL, 'GET'],
      [portURL, 'POST'],
    ],
  );
  assert.equal(requests[0].headers, undefined);
  assert.equal(requests[1].headers['X-DSH-Web-Bridge'], '1');
  assert.deepEqual(JSON.parse(requests[1].body), { port: 5000, revision: 'r1' });
  assert.ok(textOf(find(render(), byRole('status'))).includes('5000'));
});

test('the settings key card hides the key until asked and copies it', async () => {
  const env = setup();
  const render = env.mount('settings.section');
  const card = () => find(render(), (node) => node.props['aria-label'] === '登录密钥');
  card();
  await settle();
  const code = () => textOf(find(card(), (node) => node.type === 'code'));
  assert.equal(code(), '•'.repeat(24));
  const eye = () => find(card(), (node) => node.type === 'Button' && node.props['aria-pressed'] !== undefined);
  eye().props.onClick();
  assert.equal(code(), 'secret');
  find(card(), button('复制')).props.onClick();
  assert.deepEqual(env.copies, ['secret']);
});

test('the key card reports a missing sign-in link and retries', async () => {
  const env = setup();
  env.loginUrl = async () => ({ ok: false });
  const render = env.mount('settings.section');
  const card = () => find(render(), (node) => node.props['aria-label'] === '登录密钥');
  card();
  await settle();
  assert.ok(find(card(), byRole('alert')));
  assert.equal(find(card(), button('复制')), undefined);
  env.loginUrl = async () => ({ ok: true, value: loginURL });
  find(card(), button('重试')).props.onClick();
  card();
  await settle();
  assert.equal(find(card(), byRole('alert')), undefined);
  assert.equal(find(card(), button('复制')).props.disabled, false);
});

test('a port DSH chose itself is shown read-only with the reason', async () => {
  const env = setup({
    fetch: async () => Response.json(settings({ port: 5000, activePort: 5000, issue: 'override' })),
  });
  const render = env.mount('settings.section');
  render();
  await settle();
  const tree = render();
  assert.equal(find(tree, button('编辑端口')), undefined);
  assert.ok(find(tree, byRole('status')));
  assert.equal(find(tree, byRole('alert')), undefined);
  assert.ok(find(tree, button('在浏览器中打开')));
});

test('the browser action stays available while the port loads and after loading fails', async () => {
  let fail;
  const env = setup({ fetch: () => new Promise((_, reject) => (fail = reject)) });
  const render = env.mount('settings.section');
  const loading = render();
  assert.ok(find(loading, byRole('status')));
  assert.ok(find(loading, button('在浏览器中打开')));
  fail(new TypeError('offline'));
  await settle();
  const tree = render();
  assert.ok(find(tree, byRole('alert')));
  assert.ok(find(tree, button('重试')));
  assert.ok(find(tree, button('在浏览器中打开')));
});

test('a save that lost a race asks for a reload and keeps the last address', async () => {
  const env = setup({
    fetch: async (_, init) =>
      init.method === 'POST' ? Response.json({ error: 'conflict' }, { status: 409 }) : Response.json(settings()),
  });
  const render = env.mount('settings.section');
  render();
  await settle();
  find(render(), button('编辑端口')).props.onClick();
  find(render(), (node) => node.type === 'Input').props.onChange({ target: { value: '5000' } });
  find(render(), (node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await settle();
  const tree = render();
  assert.ok(find(tree, byRole('alert')));
  assert.ok(find(tree, button('重新加载')));
  assert.equal(find(tree, button('保存')).props.disabled, true);
});
