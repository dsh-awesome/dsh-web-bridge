import { useEffect, useRef, useState } from 'react';

import type { ClientContext } from '../context';
import { openBrowser, type OpenError } from '../lib/session';
import { text } from '../locale';

export function useOpenBrowser(ctx: ClientContext) {
  const [state, setState] = useState<'idle' | 'pending' | OpenError>('idle');
  const pending = useRef<AbortController | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(
    () => () => {
      clearTimeout(timer.current);
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );

  async function handleOpen() {
    // A second click can land before React disables the button.
    if (pending.current) return;
    const attempt = new AbortController();
    pending.current = attempt;
    setState('pending');
    timer.current = setTimeout(() => {
      attempt.abort();
      pending.current = null;
      setState('network');
    }, 10000);

    // The remote call rejects when the connection to DSH drops.
    const result = await openBrowser(ctx, attempt.signal).catch(() => 'network' as const);
    if (attempt !== pending.current) return;
    clearTimeout(timer.current);
    pending.current = null;
    setState(result === 'done' ? 'idle' : result);
  }

  const disabled = state === 'pending';
  const error = state === 'idle' || disabled ? undefined : text.errors[state];
  const label = disabled ? text.browser.pending : text.browser.label;
  return { handleOpen, label, disabled, error };
}
