import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';

import { defaultPort, isPort, type PortError, type PortPreference, type PortSettings } from '../shared';

// https://fetch.spec.whatwg.org/#port-blocking
const blockedPorts = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

const headers = { 'Cache-Control': 'no-store' };

function failure(error: PortError, status = 400) {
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

async function parseInput(request: Request): Promise<PortPreference | Response> {
  if (request.headers.get('x-dsh-web-bridge') !== '1') return new Response(null, { status: 403 });
  try {
    const input = JSON.parse(await request.text());
    if (!isPort(input?.port)) return failure('port');
    if (blockedPorts.has(input.port)) return failure('blocked');
    return input;
  } catch {
    return failure('port');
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

  async function handle(request: Request, activePort: number) {
    let saved = await readPreference(file);
    if (request.method === 'POST') {
      if (saved.issue === 'read') return failure('read', 500);
      const input = await parseInput(request);
      if (input instanceof Response) return input;
      if (input.revision !== saved.revision) return failure('conflict', 409);
      if (input.port && input.port !== activePort && !(await canBind(input.port))) return failure('busy', 409);

      try {
        saved = await writePreference(file, input.port);
      } catch {
        return failure('write', 500);
      }
    }

    const settings: PortSettings = {
      port: saved.port,
      revision: saved.revision,
      activePort,
      pending: saved.port !== initial.port,
      fallback: fallback && saved.port === initial.port,
      issue: saved.issue,
    };
    return Response.json(settings, { headers });
  }

  return {
    port,
    handle(request: Request, activePort: number) {
      const result = queue.then(() => handle(request, activePort));
      queue = result.catch(() => {});
      return result;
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
