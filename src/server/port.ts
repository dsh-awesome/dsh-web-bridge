import { isPort, type PortError, type PortPreference, type PortSettings } from '../shared';
import { blockedPorts, canBind, readPreference, writePreference } from './config/port';

const headers = { 'Cache-Control': 'no-store' };

function failure(error: PortError, status = 400) {
  return Response.json({ error }, { status, headers });
}

async function parseInput(request: Request): Promise<PortPreference | Response> {
  const type = request.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  if (type !== 'application/json' || request.headers.get('x-dsh-web-bridge') !== '1') {
    return new Response(null, { status: 415 });
  }
  try {
    const body = await request.text();
    if (body.length > 512) return new Response(null, { status: 413 });
    const input = JSON.parse(body);
    if (!isPort(input?.port)) return failure('port');
    if (blockedPorts.has(input.port)) return failure('blocked');
    return input;
  } catch {
    return failure('port');
  }
}

export async function createPortSettings(file: string) {
  const initial = await readPreference(file);
  const fallback = initial.port !== 0 && !(await canBind(initial.port));
  const port = fallback ? 0 : initial.port;
  // Serialize the revision check and write across open settings pages.
  let queue: Promise<unknown> = Promise.resolve();

  async function handle(request: Request, activePort: number, configured: number) {
    const overridden = configured !== port;
    let saved = await readPreference(file);
    if (request.method === 'POST') {
      if (overridden) return failure('override', 409);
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
    } else if (request.method !== 'GET') {
      return new Response(null, { status: 405 });
    }

    const settings: PortSettings = {
      port: saved.port,
      revision: saved.revision,
      activePort,
      pending: saved.port !== configured,
      fallback: fallback && saved.port === initial.port && configured === 0,
      issue: overridden ? 'override' : saved.issue,
    };
    return Response.json(settings, { headers });
  }

  return {
    port,
    handle(request: Request, activePort: number, configured: number) {
      const result = queue.then(() => handle(request, activePort, configured));
      queue = result.catch(() => {});
      return result;
    },
  };
}
