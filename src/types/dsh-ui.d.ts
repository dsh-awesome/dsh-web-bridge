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
  export const StateDot: ComponentType<{ state: 'ongoing' }>;
  export const Tooltip: ComponentType<{
    label: string;
    side?: 'top';
    delayMs?: number;
    portal?: boolean;
    children: ReactElement;
  }>;
  type Icon = ComponentType<{ size?: number }>;
  export const IconGlobeOutlineMedium: Icon;
  export const IconGlobeOutlineRegular: Icon;
  export const IconWarningOutlineRegular: Icon;
  export const IconCopyOutlineRegular: Icon;
  export const IconEyeOutlineRegular: Icon;
  export const IconEyeOffOutlineRegular: Icon;
  export function useClipboardCopy(text: string): { copied: boolean; onCopy: () => void };
}
