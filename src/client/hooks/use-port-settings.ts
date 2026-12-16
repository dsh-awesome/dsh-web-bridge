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
  const initial = settings?.port ? address(settings.port) : current;
  const value = draft ?? initial;
  const editing = draft !== undefined;
  const port = parseAddress(value);
  const issue = error ?? settings?.issue;
  const readOnly = issue === 'override' || issue === 'read';
  const reload = issue === 'network' || issue === 'conflict' || issue === 'read';
  const invalid = typeof port === 'string' || error === 'blocked' || error === 'busy' || error === 'port';
  // Opening the editor must not pin an automatically assigned port.
  const changed = settings?.issue === 'invalid' || (value !== initial && port !== settings?.port);
  const canSave = editing && changed && !readOnly && !saving && !invalid && !reload;

  function edit(value?: string) {
    if (saving || (readOnly && value !== undefined)) return;
    setDraft(value);
    setSaved(false);
    if (!reload) setError(undefined);
  }

  function save() {
    if (!canSave || !settings || typeof port !== 'number') return;
    void load({ port, revision: settings.revision });
  }

  function notice() {
    if (typeof port === 'string') return text[port];
    if (issue) return text[issue];
    if (!settings) return text.loading;
    if (editing) return;
    if (settings.fallback) return text.fallback(settings.port);
    if (settings.pending) return text.restart(settings.port);
    if (saved) return text.saved;
  }

  return {
    current,
    value,
    editing,
    canSave,
    saving,
    readOnly,
    edit,
    save,
    discard: () => edit(),
    canReset: Boolean(settings?.port) && port !== 0,
    invalid,
    failed: invalid || Boolean(issue),
    notice: notice(),
    reload: reload ? () => load() : undefined,
  };
}
