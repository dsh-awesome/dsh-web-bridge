import { name } from '../../shared';
import type { ClientContext } from '../context';

const marker = '#' + name + '=';

function activeSession(ctx: ClientContext) {
  const { byId } = ctx.sessions.list.getSnapshot();
  return Object.values(byId).find((row) => row.retainedBy?.mainView)?.id;
}

/** `link`: the remote connection gave no sign-in link for this computer. */
export type OpenError = 'network' | 'link';

export async function openBrowser(ctx: ClientContext, signal: AbortSignal): Promise<'done' | OpenError> {
  const id = activeSession(ctx);
  const result = await ctx.remote.remoteConnection.loginUrl();
  if (signal.aborted) return 'network';
  if (!result.ok) return 'link';
  // Electron returns null even when the browser opens, so the result says nothing.
  window.open(id ? result.value + marker + id : result.value, '_blank', 'noopener,noreferrer');
  return 'done';
}

export function followSession(ctx: ClientContext) {
  const { hash, pathname, search } = window.location;
  if (!hash.startsWith(marker)) return;
  const id = hash.slice(marker.length);
  window.history.replaceState(window.history.state, '', pathname + search);

  ctx.effect(() => {
    const sessions = ctx.sessions.list;
    const workspaces = ctx.workspaces.list;
    let stopped = false;

    function stop() {
      if (stopped) return;
      stopped = true;
      unsubscribeSessions();
      unsubscribeWorkspaces();
      clearTimeout(timeout);
    }

    function select() {
      if (stopped) return;
      const list = sessions.getSnapshot();
      const catalog = workspaces.getSnapshot();
      if (list.phase !== 'ready' || catalog.phase !== 'ready') return;
      stop();
      if (!Object.hasOwn(list.byId, id) || catalog.archivedSessionIds.includes(id) || activeSession(ctx) === id) return;
      ctx.layout.beginNavigation();
      ctx.uiWorkspace.openSession(id);
    }

    const check = () => queueMicrotask(select);
    const unsubscribeSessions = sessions.subscribe(check);
    const unsubscribeWorkspaces = workspaces.subscribe(check);
    const timeout = setTimeout(stop, 15000);
    check();
    return stop;
  });
}
