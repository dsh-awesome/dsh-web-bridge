import * as React from 'react';

import { AddressCard } from '../components/AddressCard';
import { KeyCard } from '../components/KeyCard';
import type { ClientContext } from '../context';
import { text } from '../locale';

export function Settings({ ctx }: { ctx: ClientContext }) {
  return (
    <section className="dsh-web-bridge-settings">
      <h2>{text.title}</h2>
      <AddressCard ctx={ctx} />
      <KeyCard ctx={ctx} />
    </section>
  );
}
