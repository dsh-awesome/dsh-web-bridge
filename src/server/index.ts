import { join } from 'node:path';

import type { HostContext } from './context';
import { registerBridge } from './tools';
import { name, portPath } from '../shared';
import { createPortSettings, fixedPort } from './port';

export { name };
export const inject = ['webStartup', 'profileContext'];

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

  ctx.inject(['connection', 'webServer'], (scope) => {
    const { connection, webServer } = scope;
    connection.fetch.register({
      path: portPath,
      // The settings page still asks for a port DSH chose itself, so it can show it read-only.
      methods: settings ? ['GET', 'POST'] : ['GET'],
      requestBody: 'buffered',
      fetch: async (request) => (settings ? settings.handle(request, webServer.port) : fixedPort(webServer.port)),
    });
    registerBridge(scope, settings, startup.publicUrl);
  });
}
