import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';

import { defaultPort, isPort, type PortError, type PortPreference, type PortSettings } from '../shared';

// https://fetch.spec.whatwg.org/#port-blocking
export const blockedPorts = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

const headers = { 'Cache-Control': 'no-store' };

function failure(error: PortError) {
  const status = error === 'busy' || error === 'conflict' ? 409 : error === 'read' || error === 'write' ? 500 : 400;
  return Response.json({ error }, { status, headers });
}

function canBind(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer((socket) => socket.destroy());
    server.once('error', () => resolve(false));
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      server.close((error) => resolve(!error));
    });
  });
}

async function firstFree(from: number) {
  let port = from;
  while (blockedPorts.has(port) || !(await canBind(port))) port++;
  return port;
}

async function readPreference(file: string): Promise<PortPreference & { issue?: 'invalid' | 'read' }> {
  try {
    const data = JSON.parse(await readFile(file, 'utf8'));
    if (isPort(data?.port) && !blockedPorts.has(data.port) && typeof data.revision === 'string') {
      return { port: data.port, revision: data.revision };
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { port: 0, revision: 'new' };
    if (!(error instanceof SyntaxError)) return { port: 0, revision: 'read', issue: 'read' };
  }
  return { port: 0, revision: 'invalid', issue: 'invalid' };
}

async function writePreference(file: string, port: number): Promise<PortPreference> {
  const next = { port, revision: randomUUID() };
  const temp = file + '.' + next.revision + '.tmp';
  try {
    await writeFile(temp, JSON.stringify(next) + '\n', { flag: 'wx', mode: 0o600 });
    await rename(temp, file);
    return next;
  } catch (error) {
    await unlink(temp).catch(() => {});
    throw error;
  }
}

export async function createPortSettings(file: string) {
  const initial = await readPreference(file);
  // The port handed to the webserver configuration for this run: the saved one while it is free,
  // otherwise the first free port from 3080 up.
  const wanted = initial.port || defaultPort;
  const port = initial.port && (await canBind(initial.port)) ? initial.port : await firstFree(defaultPort);
  const fallback = port !== wanted;
  // Serialize the revision check and write across open settings pages.
  let queue: Promise<unknown> = Promise.resolve();

  async function update(activePort: number, input?: PortPreference): Promise<PortSettings | PortError> {
    let saved = await readPreference(file);
    if (input) {
      if (saved.issue === 'read') return 'read';
      if (!isPort(input.port)) return 'port';
      if (blockedPorts.has(input.port)) return 'blocked';
      if (input.revision !== saved.revision) return 'conflict';
      if (input.port && input.port !== activePort && !(await canBind(input.port))) return 'busy';

      try {
        saved = await writePreference(file, input.port);
      } catch {
        return 'write';
      }
    }

    return {
      port: saved.port,
      revision: saved.revision,
      activePort,
      pending: saved.port !== initial.port,
      fallback: fallback && saved.port === initial.port,
      issue: saved.issue,
    };
  }

  function run(activePort: number, input?: PortPreference) {
    const result = queue.then(() => update(activePort, input));
    queue = result.catch(() => {});
    return result;
  }

  return {
    port,
    run,
    async handle(request: Request, activePort: number) {
      let input;
      if (request.method === 'POST') {
        if (request.headers.get('x-dsh-web-bridge') !== '1') return new Response(null, { status: 403 });
        input = await request.json().catch(() => null);
        if (!input) return failure('port');
      }
      const result = await run(activePort, input);
      return typeof result === 'string' ? failure(result) : Response.json(result, { headers });
    },
  };
}

/** DSH chose the port itself, so the settings page can only show it. */
export function fixedPort(port: number) {
  const settings: PortSettings = {
    port,
    revision: 'override',
    activePort: port,
    pending: false,
    fallback: false,
    issue: 'override',
  };
  return Response.json(settings, { headers });
}
