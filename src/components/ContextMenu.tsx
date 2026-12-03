import React, {
  useCallback,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { ContextMenuContext } from './ContextMenuContext';
import type { ContextMenuItem } from './ContextMenuContext';
import './ContextMenu.css';

type MenuState = {
  x: number;
  y: number;
  items: ContextMenuItem[];
};

const preserveNativeContextMenu = (event: React.MouseEvent<HTMLElement>) => {
  if (event.shiftKey || window.getSelection()?.toString().trim()) return true;

  const target = event.target;
  if (!(target instanceof Element)) return false;
  if (target.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], .modal, .app-modal-backdrop, .project-form-backdrop, [role="dialog"], .react-datepicker, .airbnb-calendar')) {
    return true;
  }
  return false;
};

export const ContextMenuProvider: React.FC<React.PropsWithChildren> = ({ children }) => {
  const [menu, setMenu] = useState<MenuState | null>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const closeMenu = useCallback(() => {
    setMenu(null);
    setPosition(null);
  }, []);

  const showContextMenu = useCallback((event: React.MouseEvent<HTMLElement>, items: ContextMenuItem[]) => {
    if (preserveNativeContextMenu(event) || items.length === 0) return;
    event.preventDefault();
    setPosition(null);
    setMenu({ x: event.clientX, y: event.clientY, items });
  }, []);

  useLayoutEffect(() => {
    if (!menu || !menuRef.current) return;
    const rect = menuRef.current.getBoundingClientRect();
    const padding = 12;
    const bottomPadding = 24;
    setPosition({
      left: Math.max(padding, Math.min(menu.x, window.innerWidth - rect.width - padding)),
      top: Math.max(padding, Math.min(menu.y, window.innerHeight - rect.height - bottomPadding)),
    });
  }, [menu]);

  useLayoutEffect(() => {
    if (!menu) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !menuRef.current?.contains(event.target)) closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menuRef.current?.contains(event.target)) return;
      closeMenu();
    };
    const onResize = () => closeMenu();
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [menu, closeMenu]);

  const contextValue = useMemo(() => ({ showContextMenu }), [showContextMenu]);

  return (
    <ContextMenuContext.Provider value={contextValue}>
      {children}
      {menu && createPortal(
        <div
          ref={menuRef}
          className="app-context-menu"
          role="menu"
          style={{
            left: position?.left ?? menu.x,
            top: position?.top ?? menu.y,
            visibility: position ? 'visible' : 'hidden',
          }}
          onPointerDown={(event) => event.stopPropagation()}
        >
          {menu.items.map((item, index) => (
            <React.Fragment key={`${item.label ?? item.sectionTitle ?? 'separator'}-${index}`}>
              {item.sectionTitle && (
                <div className="app-context-menu__section" title={item.sectionTitle}>
                  {item.sectionTitle}
                </div>
              )}
              {item.divider && <div className="app-context-menu__divider" role="separator" />}
              {item.label && (
                <button
                  type="button"
                  role="menuitem"
                  className={`app-context-menu__item${item.variant === 'danger' ? ' is-danger' : ''}`}
                  disabled={item.disabled}
                  onClick={() => {
                    closeMenu();
                    item.onClick?.();
                  }}
                >
                  {item.icon && <span className="app-context-menu__icon" aria-hidden="true">{item.icon}</span>}
                  <span className="app-context-menu__label">{item.label}</span>
                  {item.shortcut && <span className="app-context-menu__shortcut">{item.shortcut}</span>}
                </button>
              )}
            </React.Fragment>
          ))}
        </div>,
        document.body,
      )}
    </ContextMenuContext.Provider>
  );
};
