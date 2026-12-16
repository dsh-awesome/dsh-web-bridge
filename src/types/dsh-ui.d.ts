// The Desktop module loader supplies these components at runtime.
declare module '@deepseek-ai/dsh-client-ui-primitives/client' {
  import type { ComponentType, ComponentPropsWithRef, ReactElement, ReactNode } from 'react';

  export const Button: ComponentType<
    ComponentPropsWithRef<'button'> & {
      variant?: 'primary' | 'ghost' | 'outline' | 'toolbar';
      size?: 'sm' | 'md';
      icon?: ReactNode;
    }
  >;
  export const Input: ComponentType<ComponentPropsWithRef<'input'>>;
  export const Tooltip: ComponentType<{
    label: string;
    side?: 'top' | 'bottom' | 'left' | 'right';
    delayMs?: number;
    portal?: boolean;
    children: ReactElement;
  }>;
  export const IconGlobeOutlineMedium: ComponentType<{ size?: number }>;
  export const IconEditOutlineRegular: ComponentType<{ size?: number }>;
}
