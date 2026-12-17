import * as React from 'react';
import { IconGlobeOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { name } from '../shared';
import { AddressCard } from './components/AddressCard';
import { OpenButton } from './components/OpenButton';
import type { ClientContext } from './context';
import { followSession } from './lib/session';
import { bindLocale, localized, text } from './locale';
import { Settings } from './pages/Settings';

const desktop = typeof window !== 'undefined' && 'dshDesktop' in window;
const packageName = '@dsh-awesome/' + name;

// Web profiles can replace remote pairing with another login provider.
export const inject = [
  'slots',
  'locale',
  'sessions',
  'layout',
  'workspaces',
  'uiWorkspace',
  'remote',
  ...(desktop ? ['remote.remoteConnection'] : []),
];

export function apply(ctx: ClientContext) {
  bindLocale(ctx.locale);
  if (!desktop) return followSession(ctx);

  // The plugins page draws its own title, so it gets the settings without the section heading.
  const PluginConfig = localized(({ view }: { view: 'page' | 'summary' }) =>
    view === 'page' ? <AddressCard ctx={ctx} /> : null,
  );

  ctx.slots.inject('sidebar.footer.action', () =>
    ctx.slots.register(
      { name: 'sidebar.footer.action', id: name, order: 80 },
      localized(({ wide = true }: { wide?: boolean }) => <OpenButton ctx={ctx} wide={wide} />),
    ),
  );
  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      { name: 'settings.section', id: name, order: 26, label: () => text.title },
      localized(() => <Settings ctx={ctx} />),
    ),
  );
  ctx.slots.inject('settings.section.icon', () =>
    ctx.slots.register({ name: 'settings.section.icon', id: name, order: 26 }, ({ size }: { size: number }) => (
      <IconGlobeOutlineMedium size={size} />
    )),
  );
  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register({ name: 'plugins.bundle.config', key: packageName }, PluginConfig),
  );
  ctx.slots.inject('plugins.row.config', () =>
    ctx.slots.register({ name: 'plugins.row.config', key: packageName + '#' + name }, PluginConfig),
  );
}
