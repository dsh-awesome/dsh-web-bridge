import { isPort, type PortPreference, type PortSettings } from '../shared';
import type { Execution, ServerContext } from './context';
import { mcp } from './mcp';
import { blockedPorts, type createPortSettings } from './port';

const tool = {
  name: 'web_bridge',
  description: 'Read the DSH address and ports. Port changes take effect on restart.',
  inputSchema: {
    type: 'object',
    additionalProperties: false,
    required: ['action'],
    properties: {
      action: { type: 'string', enum: ['status', 'set_port'] },
      port: { type: 'integer', description: 'set_port only. 1024–65535 or 0 for automatic.' },
    },
  },
};

export function registerBridge(
  ctx: ServerContext,
  settings: Awaited<ReturnType<typeof createPortSettings>> | undefined,
  publicUrl?: string,
) {
  const { webServer } = ctx;

  // Only the origin is safe to return, even when publicUrl includes credentials.
  function status(value?: PortSettings) {
    const { protocol, host, port } = webServer;
    const local = protocol + '//' + (host.includes(':') ? '[' + host + ']' : host) + ':' + port;
    const url = new URL(publicUrl || local);
    return {
      address: url.origin + '/',
      activePort: port,
      savedPort: value?.port ?? null,
      editable: !!settings,
      restartRequired: value?.pending ?? false,
      fallback: value?.fallback ?? false,
      issue: settings ? value?.issue : 'override',
    };
  }

  async function prepare(input: unknown) {
    if (!input || typeof input !== 'object' || Array.isArray(input)) return 'invalid';
    const { action, port, ...rest } = input as Record<string, unknown>;
    if (Object.keys(rest).length) return 'invalid';
    if (action === 'status' && port === undefined) return;
    if (action !== 'set_port' || !isPort(port)) return 'invalid';
    if (blockedPorts.has(port)) return 'blocked';
    if (!settings) return 'override';
    const value = await settings.run(webServer.port);
    if (typeof value === 'string' || value.issue === 'read') return 'read';
    return { port, revision: value.revision };
  }

  async function run(change?: PortPreference) {
    if (!settings) return status();
    const value = await settings.run(webServer.port, change);
    return typeof value === 'string' ? { error: value } : status(value);
  }

  ctx.connection.fetch.register({
    path: '/api/dsh-web-bridge/mcp',
    methods: ['GET', 'POST'],
    requestBody: 'buffered',
    fetch: (request) =>
      mcp(request, tool, async (args) => {
        const change = await prepare(args);
        return typeof change === 'string' ? { error: change } : run(change);
      }),
  });

  ctx.inject(['tools'], (scope) => {
    const pending = new WeakMap<Execution, PortPreference | undefined>();
    scope.on(
      'tools/pre-execute',
      async (exec, next) => {
        const prior = await next();
        if (exec.name !== tool.name || prior.kind === 'deny' || prior.kind === 'cancel') return prior;
        const change = await prepare(exec.arguments);
        exec.signal.throwIfAborted();
        if (typeof change === 'string') return { kind: 'deny', reason: change };
        pending.set(exec, change);
        if (!change) return prior;
        const { port } = change;
        const en = port
          ? `Set Web Bridge to port ${port} on the next restart?`
          : 'Use an automatic Web Bridge port on the next restart?';
        const zh = port ? `重启后将网页桥接端口改为 ${port}？` : '重启后自动选择网页桥接端口？';
        return { kind: 'ask', reason: en, displayReason: { en, zh } };
      },
      { prepend: true },
    );
    scope.tools.register({
      name: tool.name,
      description: tool.description,
      parameters: tool.inputSchema,
      host: 'independent',
      output: { schema: { type: 'string' }, render: (_args: unknown, text: string) => [{ type: 'text', text }] },
      async execute(input: unknown, exec: Execution) {
        if (!pending.has(exec) || exec.name !== tool.name || input !== exec.arguments)
          return JSON.stringify({ error: 'permission' });
        const change = pending.get(exec);
        pending.delete(exec);
        exec.signal.throwIfAborted();
        try {
          return JSON.stringify(await run(change));
        } catch {
          return JSON.stringify({ error: 'unavailable' });
        }
      },
    });
  });
}
