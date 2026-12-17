import type { ComponentType } from 'react';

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
  locale: {
    getSnapshot(): { active: string };
    subscribe(notify: () => void): () => void;
  };
  slots: {
    inject(slot: string, register: () => unknown): void;
    register<P>(
      options: { name: string; id?: string; key?: string; order?: number; label?: () => string },
      view: ComponentType<P>,
    ): unknown;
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
