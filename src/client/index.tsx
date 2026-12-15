import * as React from 'react';
import { IconGlobeOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { name } from '../shared';
import { AddressRow } from './components/AddressRow';
import { OpenButton } from './components/OpenButton';
import type { ClientContext } from './context';
import { followSession } from './lib/session';
import { text } from './locale';
import { Settings } from './pages/Settings';

export const inject = ['slots', 'sessions', 'layout', 'workspaces', 'uiWorkspace', 'remote', 'remote.remoteConnection'];

export function apply(ctx: ClientContext) {
  if (!('dshDesktop' in window)) return followSession(ctx);

  function PluginConfig({ view = 'page' }: { view?: 'page' | 'summary' }) {
    return view === 'page' ? <AddressRow ctx={ctx} /> : null;
  }

  ctx.slots.inject('sidebar.footer.action', () =>
    ctx.slots.register(
      { name: 'sidebar.footer.action', id: name, order: 80 },
      ({ wide = true }: { wide?: boolean }) => <OpenButton ctx={ctx} wide={wide} />,
    ),
  );
  ctx.slots.inject('settings.section', () =>
    ctx.slots.register({ name: 'settings.section', id: name, order: 26, label: () => text.title }, () => (
      <Settings>
        <AddressRow ctx={ctx} />
      </Settings>
    )),
  );
  ctx.slots.inject('settings.section.icon', () =>
    ctx.slots.register({ name: 'settings.section.icon', id: name, order: 26 }, ({ size }: { size: number }) => (
      <IconGlobeOutlineMedium size={size} />
    )),
  );
  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register({ name: 'plugins.bundle.config', key: name }, PluginConfig),
  );
  ctx.slots.inject('plugins.row.config', () =>
    ctx.slots.register({ name: 'plugins.row.config', key: name + '#' + name }, PluginConfig),
  );
}
