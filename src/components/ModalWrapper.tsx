import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export interface ModalWrapperProps {
  isOpen: boolean;
  onClose: () => void;
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
}

export const ModalWrapper: React.FC<ModalWrapperProps> = ({
  isOpen,
  onClose,
  children,
  className = '',
  style,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    document.body.style.overflow = 'hidden';
    const rootEl = document.getElementById('root');
    if (rootEl) {
      rootEl.style.overflow = 'hidden';
    }

    return () => {
      document.body.style.overflow = 'unset';
      if (rootEl) {
        rootEl.style.overflow = '';
      }
    };
  }, [isOpen]);

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-900/50 backdrop-blur-sm transition-opacity"
      style={{ zIndex: 1200 }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        className={`modal-wrapper-card ${className}`.trim()}
        style={style}
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>,
    document.body
  );
};

export default ModalWrapper;

