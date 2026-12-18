import * as React from 'react';
import {
  Button,
  IconCopyOutlineRegular,
  IconEyeOffOutlineRegular,
  IconEyeOutlineRegular,
  StateDot,
  Tooltip,
  useClipboardCopy,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ClientContext } from '../context';
import type { OpenError } from '../lib/session';
import { text } from '../locale';
import { Alert } from './Alert';

const mask = '•'.repeat(24);

/** The launch token from the sign-in link, which the browser sign-in page also accepts on its own. */
export function KeyCard({ ctx }: { ctx: ClientContext }) {
  const [key, setKey] = React.useState<string>();
  const [error, setError] = React.useState<OpenError>();
  const [shown, setShown] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  const { copied, onCopy } = useClipboardCopy(key ?? '');

  React.useEffect(() => {
    let active = true;
    setError(undefined);
    // The remote call rejects when the connection to DSH drops.
    ctx.remote.remoteConnection.loginUrl().then(
      (result) => {
        if (!active) return;
        const token = result.ok ? new URL(result.value).searchParams.get('token') : null;
        if (token) setKey(token);
        else setError('link');
      },
      () => active && setError('network'),
    );
    return () => {
      active = false;
    };
  }, [attempt]);

  const toggle = shown ? text.key.hide : text.key.show;
  return (
    <section className="dsh-web-bridge-card" aria-label={text.key.title}>
      <header className="dsh-web-bridge-head">
        <div>
          <h3>{text.key.title}</h3>
          <p>{text.key.hint}</p>
        </div>
      </header>
      {!error && (
        <div className="dsh-web-bridge-link">
          {key ? (
            <div className="dsh-web-bridge-field dsh-web-bridge-value">
              <code>{shown ? key : mask}</code>
            </div>
          ) : (
            <div className="dsh-web-bridge-field dsh-web-bridge-value" role="status" aria-label={text.common.loading}>
              <StateDot state="ongoing" />
            </div>
          )}
          <div className="dsh-web-bridge-actions">
            <Tooltip label={toggle} side="top" delayMs={300}>
              <Button
                variant="outline"
                size="sm"
                className="dsh-web-bridge-icon"
                aria-label={toggle}
                aria-pressed={shown}
                disabled={!key}
                icon={shown ? <IconEyeOffOutlineRegular size={14} /> : <IconEyeOutlineRegular size={14} />}
                onClick={() => setShown(!shown)}
              />
            </Tooltip>
            <Button
              variant="outline"
              size="sm"
              disabled={!key}
              icon={<IconCopyOutlineRegular size={14} />}
              onClick={onCopy}
            >
              <span aria-live="polite">{copied ? text.key.copied : text.key.copy}</span>
            </Button>
          </div>
        </div>
      )}
      {error && (
        <Alert message={text.errors[error]} action={{ label: text.common.retry, run: () => setAttempt(attempt + 1) }} />
      )}
    </section>
  );
}
