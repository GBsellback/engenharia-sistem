import { createContext, useContext } from 'react';
import type { MouseEvent, ReactNode } from 'react';

export type ContextMenuItem = {
  label?: string;
  icon?: ReactNode;
  onClick?: () => void;
  shortcut?: string;
  variant?: 'default' | 'danger';
  disabled?: boolean;
  divider?: boolean;
  sectionTitle?: string;
};

type ContextMenuContextValue = {
  showContextMenu: (event: MouseEvent<HTMLElement>, items: ContextMenuItem[]) => void;
};

export const ContextMenuContext = createContext<ContextMenuContextValue | null>(null);

export const useContextMenu = () => {
  const context = useContext(ContextMenuContext);
  if (!context) throw new Error('useContextMenu deve ser usado dentro de ContextMenuProvider.');
  return context;
};
