import { join } from 'node:path';

import { name, portPath } from '../shared';
import { createPortSettings } from './port';

export { name };
export const inject = ['webStartup', 'profileContext'];

interface ServerContext {
  webServer: {
    port?: number;
    config: { port: number };
    getOrigin(): string;
  };
  connection: {
    fetch: {
      register(route: {
        path: string;
        methods: string[];
        requestBody: 'buffered';
        fetch(request: Request): Promise<Response>;
      }): void;
    };
  };
}

interface HostContext {
  webStartup: { host?: string; port?: number; tls?: unknown; publicUrl?: string };
  profileContext: { name: string; dir: string };
  provide(service: string, value: { port: number }): void;
  inject(services: string[], register: (scope: ServerContext) => void): void;
}

export async function apply(ctx: HostContext) {
  const { webStartup: startup, profileContext: profile } = ctx;
  if (
    profile.name !== 'desktop' ||
    startup.host !== '127.0.0.1' ||
    startup.port !== 0 ||
    startup.tls ||
    startup.publicUrl
  ) {
    ctx.provide('dshWebBridge', { port: startup.port ?? 3080 });
    return;
  }

  const settings = await createPortSettings(join(profile.dir, name + '.json'));
  ctx.provide('dshWebBridge', { port: settings.port });
  ctx.inject(['connection', 'webServer'], ({ connection, webServer }) => {
    // Exact routes registered with Connection require an authenticated owner.
    connection.fetch.register({
      path: portPath,
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(request) {
        const { port, config } = webServer;
        if (!port || webServer.getOrigin() !== 'http://127.0.0.1:' + port) {
          return new Response(null, { status: 403 });
        }
        return settings.handle(request, port, config.port);
      },
    });
  });
}
