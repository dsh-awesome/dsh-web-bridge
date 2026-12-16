import { useEffect, useRef, useState, type MouseEvent } from 'react';

import type { ClientContext } from '../context';
import { openBrowser } from '../lib/session';
import { text } from '../locale';

type ActionState = 'idle' | 'pending' | Awaited<ReturnType<typeof openBrowser>>;

export function useOpenBrowser(ctx: ClientContext) {
  const [state, setState] = useState<ActionState>('idle');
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

  async function handleOpen(event: MouseEvent<HTMLButtonElement>) {
    if (!event.isTrusted || pending.current || state === 'done') return;
    const attempt = new AbortController();
    pending.current = attempt;
    setState('pending');
    timer.current = setTimeout(() => {
      attempt.abort();
      pending.current = null;
      setState('network');
    }, 10000);

    const result = await openBrowser(ctx, attempt.signal).catch(() => 'network' as const);
    if (attempt !== pending.current) return;
    clearTimeout(timer.current);
    pending.current = null;
    setState(result);
    if (result === 'done') timer.current = setTimeout(() => setState('idle'), 1500);
  }

  const disabled = state === 'pending' || state === 'done';
  const error = state === 'idle' || disabled ? undefined : text[state];
  const label = error ? text.retry : disabled ? text.pending : text.label;
  return { handleOpen, label, disabled, error };
}
