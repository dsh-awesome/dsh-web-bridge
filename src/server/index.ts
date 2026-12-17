import { join } from 'node:path';

import { name, portPath } from '../shared';
import { createPortSettings, fixedPort } from './port';

export { name };
export const inject = ['webStartup', 'profileContext'];

interface ServerContext {
  // Routes only run after the listener has bound, so the port is always known here.
  webServer: { port: number };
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
  const editable =
    profile.name === 'desktop' &&
    startup.host === '127.0.0.1' &&
    startup.port === 0 &&
    !startup.tls &&
    !startup.publicUrl;
  const settings = editable ? await createPortSettings(join(profile.dir, name + '.json')) : undefined;
  ctx.provide('dshWebBridge', { port: settings ? settings.port : (startup.port ?? 3080) });

  ctx.inject(['connection', 'webServer'], ({ connection, webServer }) => {
    connection.fetch.register({
      path: portPath,
      // The settings page still asks for a port DSH chose itself, so it can show it read-only.
      methods: settings ? ['GET', 'POST'] : ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => (settings ? settings.handle(request, webServer.port) : fixedPort(webServer.port)),
    });
  });
}
