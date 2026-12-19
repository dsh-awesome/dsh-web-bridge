import type { ComponentType } from 'react';

export const cordisRoot = Symbol.for('cordis.root');

interface Store<T> {
  getSnapshot(): T;
  subscribe(callback: () => void): () => void;
}

interface Session {
  id: string;
  retainedBy?: { mainView?: number };
}

type Result<T> = { ok: true; value: T } | { ok: false };

export interface ClientContext {
  readonly [cordisRoot]: Pick<ClientContext, 'slots'>;
  locale: {
    getSnapshot(): { active: string };
    subscribe(notify: () => void): () => void;
  };
  slots: {
    inject(slot: string, register: () => () => void): void;
    register<P>(
      options: { name: string; id: string; order?: number; registrant?: string; label?: () => string },
      view: ComponentType<P>,
    ): () => void;
  };
  sessions: { list: Store<{ phase: string; byId: Record<string, Session> }> };
  workspaces: { list: Store<{ phase: string; archivedSessionIds: string[] }> };
  layout: { beginNavigation(): void };
  uiWorkspace: { openSession(id: string): void };
  remote: {
    remoteConnection: { loginUrl(): Promise<Result<string>> };
  };
  effect(register: () => () => void): void;
}
