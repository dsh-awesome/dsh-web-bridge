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
  slots: {
    inject(slot: string, register: () => unknown): void;
    register<P>(
      options:
        | { name: string; id: string; order: number; label?: () => string }
        | { name: 'plugins.bundle.config' | 'plugins.row.config'; key: string },
      view: ComponentType<P>,
    ): unknown;
  };
  sessions: { list: Store<{ phase: string; byId: Record<string, Session> }> };
  workspaces: { list: Store<{ phase: string; archivedSessionIds: string[] }> };
  layout: { beginNavigation(): void };
  uiWorkspace: { openSession(id: string): void };
  remote: {
    remoteConnection: {
      status(id: null): Promise<Result<{ url: string; loginUrlAllowed: boolean }>>;
      loginUrl(): Promise<Result<string>>;
    };
  };
  effect(register: () => () => void): void;
}
