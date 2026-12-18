import * as React from 'react';
import { Button, IconWarningOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';

export function Alert({ message, action }: { message: string; action?: { label: string; run: () => void } }) {
  return (
    <div className="dsh-web-bridge-alert">
      <IconWarningOutlineRegular size={16} />
      <p role="alert">{message}</p>
      {action && (
        <Button variant="outline" size="sm" onClick={action.run}>
          {action.label}
        </Button>
      )}
    </div>
  );
}
