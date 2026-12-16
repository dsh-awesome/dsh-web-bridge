import * as React from 'react';
import { Button, IconGlobeOutlineMedium, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ClientContext } from '../context';
import { useOpenBrowser } from '../hooks/use-open-browser';
import { text } from '../locale';

export function OpenButton({ ctx, wide }: { ctx: ClientContext; wide?: boolean }) {
  const { handleOpen, label, disabled, error } = useOpenBrowser(ctx);
  const sidebar = wide !== undefined;
  const button = (
    <Button
      className={sidebar ? 'dsh-web-bridge-action' : undefined}
      data-wide={wide}
      variant={sidebar ? 'ghost' : 'primary'}
      icon={<IconGlobeOutlineMedium size={sidebar ? 18 : 16} />}
      title={sidebar ? undefined : (error ?? text.hint)}
      aria-label={label}
      disabled={disabled}
      onClick={handleOpen}
    >
      {!sidebar && <span aria-live="polite">{label}</span>}
    </Button>
  );

  if (sidebar) {
    return (
      <Tooltip label={error ?? `${label}\n${text.hint}`} side="top" delayMs={300} portal>
        {button}
      </Tooltip>
    );
  }

  return (
    <div>
      {button}
      {error && (
        <div className="dsh-web-bridge-notice" data-failed role="alert">
          {error}
        </div>
      )}
    </div>
  );
}
