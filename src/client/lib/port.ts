import { isPort, portPath, type PortError, type PortPreference, type PortSettings } from '../../shared';

export async function requestPort(
  signal: AbortSignal,
  preference?: PortPreference,
): Promise<PortSettings | { error: PortError }> {
  // Relative to the document so a deployment under a path prefix still reaches DSH.
  const response = await fetch(new URL(portPath.slice(1), document.baseURI), {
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
  const digits = input.startsWith(prefix) ? input.slice(prefix.length).replace(/\/$/, '') : input;
  if (!digits) return 0;
  if (/[:/]/.test(digits)) return 'local';
  const port = Number(digits);
  return /^[1-9]\d{3,4}$/.test(digits) && isPort(port) ? port : 'port';
}
