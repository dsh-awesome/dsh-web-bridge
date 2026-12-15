import * as React from 'react';

import type { ClientContext } from '../context';
import { openBrowser } from '../lib/session';
import { text } from '../locale';

type ActionState = 'idle' | 'pending' | Awaited<ReturnType<typeof openBrowser>>;

export function useOpenBrowser(ctx: ClientContext) {
  const [state, setState] = React.useState<ActionState>('idle');
  const pending = React.useRef<AbortController | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  React.useEffect(
    () => () => {
      clearTimeout(timer.current);
      pending.current?.abort();
      pending.current = null;
    },
    [],
  );

  async function handleOpen(event: React.MouseEvent<HTMLButtonElement>) {
    if (!event.isTrusted || pending.current || state === 'done') return;
    const attempt = new AbortController();
    pending.current = attempt;
    setState('pending');
    timer.current = setTimeout(() => {
      attempt.abort();
      pending.current = null;
      setState('offline');
    }, 10000);

    const result = await openBrowser(ctx, attempt.signal).catch(() => 'offline' as const);
    if (attempt !== pending.current) return;
    clearTimeout(timer.current);
    pending.current = null;
    setState(result);
    if (result === 'done') timer.current = setTimeout(() => setState('idle'), 1500);
  }

  const failed = state !== 'idle' && state !== 'pending' && state !== 'done';
  const label = failed ? text.retry : state === 'idle' ? text.label : text[state];
  return {
    handleOpen,
    label,
    disabled: state === 'pending' || state === 'done',
    error: failed ? text[state] : undefined,
  };
}
