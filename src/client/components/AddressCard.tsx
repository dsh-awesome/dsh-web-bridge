import * as React from 'react';
import {
  Button,
  IconGlobeOutlineRegular,
  IconWarningOutlineRegular,
  Input,
  StateDot,
} from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ClientContext } from '../context';
import { useOpenBrowser } from '../hooks/use-open-browser';
import { usePortSettings } from '../hooks/use-port-settings';
import { text } from '../locale';

function Alert({ message, action }: { message: string; action?: { label: string; run: () => void } }) {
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

export function AddressCard({ ctx }: { ctx: ClientContext }) {
  const port = usePortSettings();
  const open = useOpenBrowser(ctx);
  const edit = React.useRef<HTMLButtonElement>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const wasEditing = React.useRef(false);

  React.useEffect(() => {
    if (port.editing && input.current) {
      const field = input.current;
      field.focus();
      field.setSelectionRange(field.value.lastIndexOf(':') + 1, field.value.length - 1);
    } else if (wasEditing.current) {
      edit.current?.focus();
    }
    wasEditing.current = port.editing;
  }, [port.editing]);

  function save(event: React.FormEvent) {
    event.preventDefault();
    port.save();
  }

  function handleKey(event: React.KeyboardEvent) {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return;
    event.preventDefault();
    event.stopPropagation();
    port.discard();
  }

  return (
    <section className="dsh-web-bridge-card" aria-label={text.port.address}>
      <header className="dsh-web-bridge-head">
        <div>
          <h3>{text.port.address}</h3>
          <p>{text.browser.hint}</p>
        </div>
        <Button
          variant="primary"
          size="sm"
          icon={<IconGlobeOutlineRegular size={13} />}
          disabled={open.disabled}
          onClick={open.handleOpen}
        >
          <span aria-live="polite">{open.label}</span>
        </Button>
      </header>
      {port.editing ? (
        <form className="dsh-web-bridge-link" onSubmit={save} onKeyDown={handleKey}>
          <Input
            ref={input}
            className="dsh-web-bridge-field"
            aria-label={text.port.address}
            aria-invalid={port.invalid}
            autoComplete="off"
            spellCheck={false}
            value={port.value}
            disabled={port.saving}
            onChange={(event) => port.edit(event.target.value)}
          />
          <div className="dsh-web-bridge-actions">
            {port.canReset && (
              <Button variant="outline" size="sm" disabled={port.saving} onClick={() => port.edit('')}>
                {text.port.reset}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={port.discard} disabled={port.saving}>
              {text.common.cancel}
            </Button>
            <Button type="submit" variant="primary" size="sm" disabled={!port.canSave}>
              {port.saving ? text.common.saving : text.common.save}
            </Button>
          </div>
        </form>
      ) : (
        (port.loading || port.current) && (
          <div className="dsh-web-bridge-link">
            {port.loading ? (
              <div className="dsh-web-bridge-field dsh-web-bridge-value" role="status" aria-label={text.common.loading}>
                <StateDot state="ongoing" />
              </div>
            ) : (
              <div className="dsh-web-bridge-field dsh-web-bridge-value">
                <code>{port.current}</code>
              </div>
            )}
            {port.current && !port.readOnly && (
              <div className="dsh-web-bridge-actions">
                <Button
                  ref={edit}
                  variant="outline"
                  size="sm"
                  aria-label={text.port.editAddress(port.current)}
                  onClick={() => port.edit(port.value)}
                >
                  {text.port.edit}
                </Button>
              </div>
            )}
          </div>
        )
      )}
      {port.error && port.invalid && (
        <p className="dsh-web-bridge-invalid" role="alert">
          {port.error}
        </p>
      )}
      {port.error && !port.invalid && (
        <Alert
          message={port.error}
          action={port.action && { label: text.common[port.action.label], run: port.action.run }}
        />
      )}
      {open.error && <Alert message={open.error} action={{ label: text.common.retry, run: open.handleOpen }} />}
      {port.status && (
        <p className="dsh-web-bridge-status" role="status">
          {port.status}
        </p>
      )}
    </section>
  );
}
