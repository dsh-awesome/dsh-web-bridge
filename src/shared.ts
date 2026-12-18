export const name = 'dsh-web-bridge';
export const portPath = '/api/dsh-web-bridge/port';
// DSH Web's own port. A saved port of 0 means this one, or the first free port above it.
export const defaultPort = 3080;

export interface PortPreference {
  port: number;
  revision: string;
}

export interface PortSettings extends PortPreference {
  activePort: number;
  pending: boolean;
  fallback: boolean;
  issue?: 'invalid' | 'read' | 'override';
}

export type PortError = 'port' | 'blocked' | 'busy' | 'conflict' | 'write' | 'read';

export function isPort(port: unknown): port is number {
  return typeof port === 'number' && Number.isInteger(port) && (port === 0 || (port >= 1024 && port <= 65535));
}
