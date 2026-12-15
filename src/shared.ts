export const name = 'dsh-web-bridge';
export const portPath = '/api/dsh-web-bridge/port';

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

export type PortError = 'port' | 'blocked' | 'busy' | 'conflict' | 'write' | 'read' | 'override' | 'network';

export function isPort(port: unknown): port is number {
  return typeof port === 'number' && Number.isInteger(port) && (port === 0 || (port >= 1024 && port <= 65535));
}
