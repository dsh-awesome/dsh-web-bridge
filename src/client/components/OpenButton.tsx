import * as React from 'react';
import { Button, IconGlobeOutlineMedium, Tag } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ClientContext } from '../context';
import { useOpenBrowser } from '../hooks/use-open-browser';
import { text } from '../locale';

export function OpenButton({ ctx, wide }: { ctx: ClientContext; wide?: boolean }) {
  const { handleOpen, label, disabled, error } = useOpenBrowser(ctx);
  const sidebar = wide !== undefined;
  return (
    <div className="dsh-web-bridge-action" data-wide={wide}>
      <Button
        variant={sidebar ? 'ghost' : 'primary'}
        icon={<IconGlobeOutlineMedium size={wide === false ? 18 : 16} />}
        title={error ?? text.hint}
        aria-label={label}
        disabled={disabled}
        onClick={handleOpen}
      >
        {wide !== false && <span aria-live="polite">{label}</span>}
      </Button>
      {error && wide !== false && (
        <div role="alert">
          <Tag tone="danger">{error}</Tag>
        </div>
      )}
    </div>
  );
}
