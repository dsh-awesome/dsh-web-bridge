// The Desktop module loader supplies these components at runtime.
declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  import type { ComponentType, ComponentPropsWithRef, ReactNode } from 'react';

  export const Button: ComponentType<
    ComponentPropsWithRef<'button'> & {
      variant?: 'primary' | 'ghost' | 'outline' | 'toolbar';
      size?: 'sm' | 'md';
      icon?: ReactNode;
    }
  >;
  export const Input: ComponentType<ComponentPropsWithRef<'input'>>;
  export const IconGlobeOutlineMedium: ComponentType<{ size?: number }>;
  export const IconEditOutlineRegular: ComponentType<{ size?: number }>;
  export const Tag: ComponentType<{ tone: 'quiet' | 'danger'; children: ReactNode }>;
}
