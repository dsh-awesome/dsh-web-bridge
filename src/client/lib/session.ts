import { name } from '../../shared';
import type { ClientContext } from '../context';

const marker = '#' + name + '=';
const sessionPattern = /^[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,191}$/;

function activeSession(ctx: ClientContext) {
  const { byId } = ctx.sessions.list.getSnapshot();
  const session = Object.values(byId).find((row) => row.retainedBy?.mainView);
  return session && sessionPattern.test(session.id) ? session.id : undefined;
}

function localRoot(value: string) {
  const match = /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/?$/.exec(value);
  if (!match || Number(match[1]) > 65535) return;
  return new URL(value).href;
}

export async function openBrowser(ctx: ClientContext, signal: AbortSignal) {
  const id = activeSession(ctx);
  const remote = ctx.remote.remoteConnection;
  const status = await remote.status(null);
  if (signal.aborted || !status.ok) return 'offline';
  const root = localRoot(status.value.url);
  if (!root) return 'local';
  if (!status.value.loginUrlAllowed) return 'login';

  const result = await remote.loginUrl();
  if (signal.aborted) return 'offline';
  if (!result.ok) return 'login';

  const prefix = root + '?token=';
  const url = result.value;
  if (typeof url !== 'string' || !url.startsWith(prefix) || !/^[A-Za-z0-9_-]{43}$/.test(url.slice(prefix.length))) {
    return 'local';
  }

  // Electron hands the URL to the system browser and returns no window.
  try {
    window.open(id ? url + marker + id : url, '_blank', 'noopener,noreferrer');
    return 'done';
  } catch {
    return 'open';
  }
}

export function followSession(ctx: ClientContext) {
  const { hash, origin, pathname, search } = window.location;
  if (!hash.startsWith(marker) || !localRoot(origin)) return;
  const id = hash.slice(marker.length);
  window.history.replaceState(window.history.state, '', pathname + search);
  if (!sessionPattern.test(id)) return;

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
      try {
        ctx.layout.beginNavigation();
        ctx.uiWorkspace.openSession(id);
      } catch {
        // A session can disappear while the browser restores its workspace.
      }
    }

    const check = () => queueMicrotask(select);
    const unsubscribeSessions = sessions.subscribe(check);
    const unsubscribeWorkspaces = workspaces.subscribe(check);
    const timeout = setTimeout(stop, 15000);
    check();
    return stop;
  });
}
