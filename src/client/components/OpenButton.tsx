import * as React from 'react';
import { Button, IconGlobeOutlineMedium, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ClientContext } from '../context';
import { useOpenBrowser } from '../hooks/use-open-browser';
import { text } from '../locale';

/** The sidebar footer action next to the account row. */
export function OpenButton({ ctx, wide }: { ctx: ClientContext; wide: boolean }) {
  const { handleOpen, label, disabled, error } = useOpenBrowser(ctx);
  // A failure must not replace the icon's only name.
  const name = error ? `${text.browser.label}\n${error}` : label;
  return (
    <Tooltip label={error ? name : `${label}\n${text.browser.hint}`} side="top" delayMs={300} portal>
      <Button
        className="dsh-web-bridge-action"
        data-wide={wide}
        icon={<IconGlobeOutlineMedium size={18} />}
        aria-label={name}
        disabled={disabled}
        onClick={handleOpen}
      />
    </Tooltip>
  );
}
