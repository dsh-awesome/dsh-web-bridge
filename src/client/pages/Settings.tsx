import * as React from 'react';

import { text } from '../locale';

export function Settings({ children }: React.PropsWithChildren) {
  return (
    <section className="dsh-web-bridge-settings">
      <h2>{text.title}</h2>
      {children}
    </section>
  );
}
