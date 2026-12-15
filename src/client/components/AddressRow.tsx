import * as React from 'react';
import { Button, IconEditOutlineRegular, Input, Tag } from '@deepseek-ai/dsh-client-ui-primitives/client';

import type { ClientContext } from '../context';
import { usePortSettings } from '../hooks/use-port-settings';
import { text } from '../locale';
import { OpenButton } from './OpenButton';

export function AddressRow({ ctx }: { ctx: ClientContext }) {
  const port = usePortSettings();
  const edit = React.useRef<HTMLButtonElement>(null);
  const input = React.useRef<HTMLInputElement>(null);
  const wasEditing = React.useRef(false);
  const notice = port.invalid ?? port.notice;
  const failed = Boolean(port.invalid || port.failed);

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
    <div className="dsh-web-bridge-address">
      {port.current &&
        (port.editing ? (
          <form className="row" onSubmit={save} onKeyDown={handleKey}>
            <Input
              ref={input}
              className="address"
              aria-label={text.address}
              aria-invalid={Boolean(port.invalid)}
              autoComplete="off"
              value={port.value}
              disabled={port.saving}
              onChange={(event) => port.edit(event.target.value)}
            />
            <div className="actions">
              {port.canReset && (
                <Button disabled={port.saving} onClick={() => port.edit('')}>
                  {text.reset}
                </Button>
              )}
              <Button onClick={port.discard} disabled={port.saving}>
                {text.cancel}
              </Button>
              <Button
                type="submit"
                variant="primary"
                disabled={port.saving || !port.dirty || !!port.invalid || !!port.reload}
              >
                {port.saving ? text.saving : text.save}
              </Button>
            </div>
          </form>
        ) : (
          <div className="row">
            <Button
              ref={edit}
              variant="outline"
              className="address"
              disabled={port.readOnly}
              title={text.edit}
              onClick={() => port.edit(port.value)}
            >
              {port.current}
              {!port.readOnly && <IconEditOutlineRegular size={16} />}
            </Button>
            <OpenButton ctx={ctx} />
          </div>
        ))}
      {notice && (
        <div role={failed ? 'alert' : 'status'}>
          <Tag tone={failed ? 'danger' : 'quiet'}>{notice}</Tag>
          {port.reload && (
            <Button size="sm" onClick={port.reload}>
              {text.reload}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
