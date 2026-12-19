import * as React from 'react';
import { IconGlobeOutlineMedium } from '@deepseek-ai/dsh-client-ui-primitives/client';

import { name } from '../shared';
import { OpenButton } from './components/OpenButton';
import { cordisRoot, type ClientContext } from './context';
import { followSession } from './lib/session';
import { bindLocale, localized, text } from './locale';
import { Settings } from './pages/Settings';

const desktop = typeof window !== 'undefined' && 'dshDesktop' in window;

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

  ctx.slots.inject('sidebar.footer.action', () =>
    ctx.slots.register(
      { name: 'sidebar.footer.action', id: name, order: 80 },
      localized(({ wide = true }: { wide?: boolean }) => <OpenButton ctx={ctx} wide={wide} />),
    ),
  );
  // DSH links module-owned sections from Components. Register at the root, but let this plugin dispose the section.
  ctx.slots.inject('settings.section', () =>
    ctx[cordisRoot].slots.register(
      { name: 'settings.section', id: name, registrant: name, order: 26, label: () => text.title },
      localized(() => <Settings ctx={ctx} />),
    ),
  );
  ctx.slots.inject('settings.section.icon', () =>
    ctx.slots.register({ name: 'settings.section.icon', id: name, order: 26 }, ({ size }: { size: number }) => (
      <IconGlobeOutlineMedium size={size} />
    )),
  );
}
