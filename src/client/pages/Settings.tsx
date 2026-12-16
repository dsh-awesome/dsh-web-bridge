import * as React from 'react';

import { AddressRow } from '../components/AddressRow';
import type { ClientContext } from '../context';
import { text } from '../locale';

export function Settings({ ctx }: { ctx: ClientContext }) {
  return (
    <section className="dsh-web-bridge-settings">
      <h2>{text.title}</h2>
      <AddressRow ctx={ctx} />
    </section>
  );
}
