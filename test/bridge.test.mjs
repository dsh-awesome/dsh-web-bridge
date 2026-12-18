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
  const ctx = {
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
      inject: (_, register) => register(),
      register: (options, view) => env.slots.push({ ...options, view }),
    },
    effect: (register) => (env.stop = register()),
  };
  env.plugin.apply(ctx);
  env.view = (slot) => env.slots.find((entry) => entry.name === slot).view;
  env.mount = (slot, props) => () => react.render(env.view(slot), props);
  return env;
}

test('Desktop registers the footer action, the settings section and the plugins page config; the browser none', () => {
  const env = setup();
  assert.deepEqual(
    env.slots.map(({ name, id, key, order }) => [name, id ?? key, order]),
    [
      ['sidebar.footer.action', 'dsh-web-bridge', 80],
      ['settings.section', 'dsh-web-bridge', 26],
      ['settings.section.icon', 'dsh-web-bridge', 26],
      ['plugins.bundle.config', '@dsh-awesome/dsh-web-bridge', undefined],
      ['plugins.row.config', '@dsh-awesome/dsh-web-bridge#dsh-web-bridge', undefined],
    ],
  );
  assert.ok(env.plugin.inject.includes('remote.remoteConnection'));
  const page = env.react.render(env.view('plugins.bundle.config'), { view: 'page' });
  assert.equal(page.type, 'section');
  assert.equal(page.props.className, 'dsh-web-bridge-card');
  assert.equal(env.react.render(env.view('plugins.bundle.config'), { view: 'summary' }), null);

  const browser = setup({ desktop: false });
  assert.deepEqual(browser.slots, []);
  assert.ok(!browser.plugin.inject.includes('remote.remoteConnection'));
});

test('the settings section carries its own heading and its label follows the host language', () => {
  const env = setup();
  const section = env.react.render(env.view('settings.section'));
  assert.equal(section.props.className, 'dsh-web-bridge-settings');
  assert.equal(textOf(find(section, (node) => node.type === 'h2')), '网页桥接');
  const label = env.slots.find((entry) => entry.name === 'settings.section').label;
  env.locale.patch({ active: 'en-US' });
  assert.equal(label(), 'Web Bridge');
});

test('the footer action opens the active session in the browser, or the workspace without one', async () => {
  const env = setup();
  const render = env.mount('sidebar.footer.action', {});
  const tooltip = render();
  assert.equal(tooltip.props.label, '在浏览器中打开\n默认浏览器将获得 DSH 的完整访问权限');
  assert.equal(tooltip.props.children.props['data-wide'], true);
  await tooltip.props.children.props.onClick();
  assert.deepEqual(env.opened, [[loginURL + '#dsh-web-bridge=main', '_blank', 'noopener,noreferrer']]);
  assert.equal(env.timers.size, 0);
  const after = render().props.children.props;
  assert.equal(after.disabled, false);
  assert.equal(after['aria-label'], '在浏览器中打开');
  env.sessions.patch({ byId: {} });
  await render().props.children.props.onClick();
  assert.equal(env.opened[1][0], loginURL);
});

test('a refused or failed sign-in opens nothing and names the problem next to the action', async () => {
  const env = setup();
  const render = env.mount('sidebar.footer.action', { wide: false });
  env.loginUrl = async () => ({ ok: false });
  await render().props.children.props.onClick();
  const failure = '在浏览器中打开\n无法生成本机登录链接，请检查“设置 → 远程连接”';
  assert.equal(render().props.label, failure);
  assert.equal(render().props.children.props['aria-label'], failure);
  env.loginUrl = async () => {
    throw new Error('disconnected');
  };
  await render().props.children.props.onClick();
  assert.equal(render().props.label, '在浏览器中打开\n无法连接 DSH，请重试');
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
    assert.equal(pending.props.children.props['aria-label'], '打开中…');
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
  const render = env.mount('plugins.bundle.config', { view: 'page' });
  render();
  await settle();
  assert.equal(textOf(find(render(), (node) => node.type === 'code')), 'http://127.0.0.1:49152/');
  const edit = find(render(), button('编辑端口'));
  assert.equal(edit.props['aria-label'], '编辑端口，当前为 http://127.0.0.1:49152/');
  edit.props.onClick();
  const type = (value) => find(render(), (node) => node.type === 'Input').props.onChange({ target: { value } });
  assert.equal(find(render(), button('保存')).props.disabled, true);
  type('localhost:5000');
  assert.equal(textOf(find(render(), byRole('alert'))), '只能修改端口号');
  type('80');
  assert.equal(textOf(find(render(), byRole('alert'))), '请输入 1024 到 65535 之间的端口');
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
  assert.equal(textOf(find(render(), byRole('status'))), '重启 DSH 后使用端口 5000');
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
  assert.equal(eye().props['aria-label'], '显示密钥');
  eye().props.onClick();
  assert.equal(code(), 'secret');
  assert.equal(eye().props['aria-label'], '隐藏密钥');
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
  assert.equal(textOf(find(card(), byRole('alert'))), '无法生成本机登录链接，请检查“设置 → 远程连接”');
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
  const render = env.mount('plugins.bundle.config', { view: 'page' });
  render();
  await settle();
  const tree = render();
  assert.equal(find(tree, button('编辑端口')), undefined);
  assert.equal(textOf(find(tree, byRole('status'))), '端口由 DSH 配置指定');
  assert.equal(find(tree, byRole('alert')), undefined);
  assert.ok(find(tree, button('在浏览器中打开')));
});

test('the browser action stays available while the port loads and after loading fails', async () => {
  let fail;
  const env = setup({ fetch: () => new Promise((_, reject) => (fail = reject)) });
  const render = env.mount('plugins.bundle.config', { view: 'page' });
  const loading = render();
  assert.equal(find(loading, byRole('status')).props['aria-label'], '加载中');
  assert.ok(find(loading, button('在浏览器中打开')));
  fail(new TypeError('offline'));
  await settle();
  const tree = render();
  const alert = find(tree, (node) => node.props.className === 'dsh-web-bridge-alert');
  assert.equal(textOf(find(alert, byRole('alert'))), '无法连接 DSH，请重试');
  assert.ok(find(alert, button('重试')));
  assert.ok(find(tree, button('在浏览器中打开')));
});

test('a save that lost a race asks for a reload and keeps the last address', async () => {
  const env = setup({
    fetch: async (_, init) =>
      init.method === 'POST' ? Response.json({ error: 'conflict' }, { status: 409 }) : Response.json(settings()),
  });
  const render = env.mount('plugins.bundle.config', { view: 'page' });
  render();
  await settle();
  find(render(), button('编辑端口')).props.onClick();
  find(render(), (node) => node.type === 'Input').props.onChange({ target: { value: '5000' } });
  find(render(), (node) => node.type === 'form').props.onSubmit({ preventDefault() {} });
  await settle();
  const tree = render();
  assert.equal(textOf(find(tree, byRole('alert'))), '端口设置已更改，请重新加载');
  assert.ok(find(tree, button('重新加载')));
  assert.equal(find(tree, button('保存')).props.disabled, true);
});
