import { useEffect, useRef, useState } from 'react';

import { defaultPort, isPort, portPath, type PortError, type PortPreference, type PortSettings } from '../../shared';
import { text } from '../locale';

export type AddressError = 'address' | 'port';

async function requestPort(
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

function address(port: number) {
  return prefix + port + '/';
}

function parseAddress(value: string): number | AddressError {
  const input = value.trim();
  const digits = input.startsWith(prefix) ? input.slice(prefix.length).replace(/\/$/, '') : input;
  if (!digits) return 0;
  if (/[:/]/.test(digits)) return 'address';
  const port = Number(digits);
  return /^[1-9]\d{3,4}$/.test(digits) && isPort(port) ? port : 'port';
}

export function usePortSettings() {
  const [settings, setSettings] = useState<PortSettings>();
  const [draft, setDraft] = useState<string>();
  // `network` covers requests that never reach the plugin's route.
  const [error, setError] = useState<PortError | 'network'>();
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const request = useRef<AbortController | null>(null);

  async function load(preference?: PortPreference) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 8000);
    setSaving(Boolean(preference));
    setError(undefined);
    try {
      const result = await requestPort(controller.signal, preference);
      if ('error' in result) {
        setError(result.error);
        return;
      }
      setSettings(result);
      setDraft(undefined);
      setSaved(Boolean(preference));
    } catch {
      if (request.current === controller) setError('network');
    } finally {
      clearTimeout(timer);
      if (request.current === controller) {
        request.current = null;
        setSaving(false);
      }
    }
  }

  useEffect(() => {
    void load();
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, []);

  const current = settings ? address(settings.activePort) : '';
  const initial = settings?.port ? address(settings.port) : current;
  const value = draft ?? initial;
  const editing = draft !== undefined;
  const port = parseAddress(value);
  const issue = error ?? settings?.issue;
  const readOnly = issue === 'override' || issue === 'read';
  const action: 'reload' | 'retry' | undefined =
    issue === 'conflict' ? 'reload' : issue === 'network' || issue === 'read' ? 'retry' : undefined;
  const invalid = typeof port === 'string' || error === 'blocked' || error === 'busy' || error === 'port';
  // Opening the editor must not pin the default port.
  const changed = settings?.issue === 'invalid' || (value !== initial && port !== settings?.port);
  const canSave = editing && changed && !readOnly && !saving && !invalid && !action;

  function edit(value?: string) {
    setDraft(value);
    setSaved(false);
    if (!action) setError(undefined);
  }

  function save() {
    if (!settings || typeof port !== 'number') return;
    void load({ port, revision: settings.revision });
  }

  function failure() {
    if (typeof port === 'string') return text.errors[port];
    if (issue && issue !== 'override' && issue !== 'invalid') return text.errors[issue];
  }

  function status() {
    if (issue === 'override' || issue === 'invalid') return text.port[issue];
    if (!settings || editing) return;
    if (settings.fallback) return text.port.fallback(settings.port || defaultPort, settings.activePort);
    if (settings.pending) return text.port.restart(settings.port);
    if (saved) return text.common.saved;
  }

  const message = failure();
  return {
    current,
    value,
    editing,
    loading: !settings && !error,
    canSave,
    saving,
    readOnly,
    edit,
    save,
    discard: () => edit(),
    canReset: Boolean(settings?.port) && port !== 0,
    invalid,
    error: message,
    status: message ? undefined : status(),
    action: action && { label: action, run: () => void load() },
  };
}
