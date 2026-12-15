import { useEffect, useRef, useState } from 'react';

import type { PortError, PortPreference, PortSettings } from '../../shared';
import { address, parseAddress, requestPort } from '../lib/port';
import { text } from '../locale';

export function usePortSettings() {
  const [settings, setSettings] = useState<PortSettings>();
  const [draft, setDraft] = useState<string>();
  const [error, setError] = useState<PortError>();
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
      controller.signal.throwIfAborted();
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
  const value = draft ?? (settings?.port ? address(settings.port) : current);
  const editing = draft !== undefined;
  const port = parseAddress(value);
  const readOnly = settings?.issue === 'override' || settings?.issue === 'read';
  const reload = error === 'network' || error === 'conflict' || settings?.issue === 'read';
  const fieldError = typeof port === 'string' ? port : error === 'blocked' || error === 'busy' ? error : undefined;
  const dirty = editing && (port !== settings?.port || settings?.issue === 'invalid');

  function edit(value: string) {
    if (saving || readOnly) return;
    setDraft(value);
    setSaved(false);
    if (!reload) setError(undefined);
  }

  function discard() {
    if (saving) return;
    setDraft(undefined);
    if (!reload) setError(undefined);
  }

  function save() {
    if (!settings || typeof port !== 'number' || fieldError || !dirty || readOnly || saving || reload) return;
    void load({ port, revision: settings.revision });
  }

  function notice() {
    if (error && !fieldError) return text[error];
    if (!settings) return text.loading;
    if (settings.issue) return text[settings.issue];
    if (editing) return;
    if (settings.fallback) return text.fallback(settings.port);
    if (settings.pending) return text.restart(settings.port);
    if (saved) return text.saved;
  }

  return {
    current,
    value,
    editing,
    dirty,
    saving,
    readOnly,
    edit,
    save,
    discard,
    canReset: Boolean(settings?.port) && port !== 0,
    invalid: fieldError ? text[fieldError] : undefined,
    failed: Boolean(error || settings?.issue),
    notice: notice(),
    reload: reload ? () => load() : undefined,
  };
}
