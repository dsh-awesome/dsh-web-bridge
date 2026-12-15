import { isPort, type PortError, type PortPreference, type PortSettings } from '../shared';
import { blockedPorts, canBind, readPreference, writePreference } from './config/port';

function failure(error: PortError, status = 400) {
  return Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });
}

export async function createPortSettings(file: string) {
  const initial = await readPreference(file);
  const fallback = initial.port !== 0 && !(await canBind(initial.port));
  const port = fallback ? 0 : initial.port;
  let pending = Promise.resolve();

  async function handle(request: Request, activePort: number, configured: number) {
    const overridden = configured !== port;
    let saved = await readPreference(file);
    if (request.method === 'POST') {
      if (overridden) return failure('override', 409);
      if (saved.issue === 'read') return failure('read', 500);
      const contentType = request.headers.get('content-type')?.split(';')[0].trim();
      if (contentType !== 'application/json' || request.headers.get('x-dsh-web-bridge') !== '1') {
        return new Response(null, { status: 415 });
      }

      let input: PortPreference;
      try {
        const body = await request.text();
        if (body.length > 512) return new Response(null, { status: 413 });
        input = JSON.parse(body);
      } catch {
        return failure('port');
      }
      if (!isPort(input?.port)) return failure('port');
      if (blockedPorts.has(input.port)) return failure('blocked');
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
    return Response.json(settings, { headers: { 'Cache-Control': 'no-store' } });
  }

  return {
    port,
    handle(request: Request, activePort: number, configured: number) {
      const result = pending.then(() => handle(request, activePort, configured));
      pending = result.then(
        () => {},
        () => {},
      );
      return result;
    },
  };
}
