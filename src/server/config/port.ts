import { randomUUID } from 'node:crypto';
import { readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';

import { isPort, type PortPreference } from '../../shared';

// https://fetch.spec.whatwg.org/#port-blocking
export const blockedPorts = new Set([
  1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

interface Preference extends PortPreference {
  issue?: 'invalid' | 'read';
}

export function canBind(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer((socket) => socket.destroy());
    server.once('error', () => resolve(false));
    server.listen({ host: '127.0.0.1', port, exclusive: true }, () => {
      server.close((error) => resolve(!error));
    });
  });
}

export async function readPreference(file: string): Promise<Preference> {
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

export async function writePreference(file: string, port: number): Promise<PortPreference> {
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
