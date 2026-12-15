import { isPort, portPath, type PortError, type PortPreference, type PortSettings } from '../../shared';

export async function requestPort(
  signal: AbortSignal,
  preference?: PortPreference,
): Promise<PortSettings | { error: PortError }> {
  const response = await fetch(portPath, {
    method: preference ? 'POST' : 'GET',
    headers: preference ? { 'Content-Type': 'application/json', 'X-DSH-Web-Bridge': '1' } : undefined,
    body: preference ? JSON.stringify(preference) : undefined,
    cache: 'no-store',
    redirect: 'error',
    signal,
  });
  const result = await response.json();
  if (!response.ok && !result.error) throw new Error('network');
  return result;
}

const prefix = 'http://127.0.0.1:';

export function address(port: number) {
  return prefix + port + '/';
}

export function parseAddress(value: string) {
  const input = value.trim();
  const local = input.startsWith(prefix);
  const digits = local ? input.slice(prefix.length).replace(/\/$/, '') : input;
  if (!digits) return 0;
  if (!/^\d+$/.test(digits)) return 'local';
  const port = Number(digits);
  return /^[1-9]\d{3,4}$/.test(digits) && isPort(port) ? port : 'port';
}
