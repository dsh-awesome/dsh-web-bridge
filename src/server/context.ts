export interface ServerContext {
  inject(services: string[], register: (scope: ToolContext) => void): void;
  // Routes only run after the listener has bound, so the port is always known here.
  webServer: { port: number; host: string; protocol: string };
  connection: {
    fetch: {
      register(route: {
        path: string;
        methods: string[];
        requestBody: 'buffered';
        fetch(request: Request): Promise<Response>;
      }): void;
    };
  };
}

export interface HostContext {
  webStartup: { host?: string; port?: number; tls?: unknown; publicUrl?: string };
  profileContext: { name: string; dir: string };
  provide(service: string, value: { port: number }): void;
  inject(services: string[], register: (scope: ServerContext) => void): void;
}

export interface Execution {
  name: string;
  arguments: unknown;
  signal: AbortSignal;
}

type Decision = {
  kind: 'allow' | 'deny' | 'ask' | 'cancel';
  reason?: string;
  displayReason?: { en: string; zh: string };
};

export interface ToolContext {
  tools: { register(tool: object): void };
  on(
    event: 'tools/pre-execute',
    listener: (exec: Execution, next: () => Promise<Decision>) => Promise<Decision>,
    options: { prepend: boolean },
  ): void;
}
