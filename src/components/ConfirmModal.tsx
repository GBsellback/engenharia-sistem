import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  type?: 'danger' | 'warning' | 'info';
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
  isLoading?: boolean;
}

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  message,
  confirmText = 'Confirmar',
  cancelText = 'Cancelar',
  type = 'danger',
  onConfirm,
  onCancel,
  isLoading = false
}) => {
  // Fechar com a tecla ESC
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        onCancel();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const iconConfig = {
    danger: {
      bg: '#fee2e2',
      color: '#dc2626',
      icon: 'bi-trash3-fill',
      btnClass: 'btn-danger'
    },
    warning: {
      bg: '#fef3c7',
      color: '#d97706',
      icon: 'bi-exclamation-triangle-fill',
      btnClass: 'btn-warning text-dark'
    },
    info: {
      bg: '#e0f2fe',
      color: '#0284c7',
      icon: 'bi-info-circle-fill',
      btnClass: 'btn-primary'
    }
  }[type];

  return createPortal(
    <div
      className="confirm-modal-backdrop app-modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(6px)',
        WebkitBackdropFilter: 'blur(6px)',
        zIndex: 10050,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        boxSizing: 'border-box',
        animation: 'fadeInBackdrop 0.18s ease-out'
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) {
          onCancel();
        }
      }}
    >
      <div
        className="card border-0 shadow-lg rounded-4 overflow-hidden app-adaptive-modal"
        style={{
          width: 'min(94vw, 430px)',
          maxWidth: '430px',
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          backgroundColor: '#ffffff',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          animation: 'scaleInDialog 0.2s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 app-modal-body app-modal-scroll" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
          <div className="d-flex align-items-start gap-3">
            {/* Ícone */}
            <div
              className="d-flex align-items-center justify-content-center rounded-circle flex-shrink-0"
              style={{
                width: '46px',
                height: '46px',
                backgroundColor: iconConfig.bg,
                color: iconConfig.color
              }}
            >
              <i className={`bi ${iconConfig.icon} fs-5`}></i>
            </div>

            {/* Conteúdo */}
            <div className="flex-grow-1">
              <h5 className="fw-bold mb-1 text-dark" style={{ fontSize: '1.05rem', letterSpacing: '-0.01em' }}>
                {title}
              </h5>
              <p className="mb-0 text-muted" style={{ fontSize: '0.88rem', lineHeight: '1.45', whiteSpace: 'pre-line' }}>
                {message}
              </p>
            </div>
          </div>
        </div>

        {/* Rodapé de Ações */}
        <div
          className="px-4 py-3 bg-light border-top d-flex justify-content-end align-items-center gap-2 app-modal-footer flex-shrink-0"
          style={{ borderColor: '#f1f5f9', flexShrink: 0 }}
        >
          <button
            type="button"
            className="btn btn-light bg-white border text-secondary fw-semibold px-3 py-2 rounded-3 shadow-2xs hover-bg-light transition-all"
            style={{ fontSize: '0.85rem' }}
            onClick={onCancel}
            disabled={isLoading}
          >
            {cancelText}
          </button>

          <button
            type="button"
            className={`btn ${iconConfig.btnClass} fw-semibold px-4 py-2 rounded-3 shadow-sm transition-all d-flex align-items-center gap-2`}
            style={{ fontSize: '0.85rem' }}
            onClick={onConfirm}
            disabled={isLoading}
          >
            {isLoading && <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>}
            {confirmText}
          </button>
        </div>
      </div>

      <style>{`
        @keyframes fadeInBackdrop {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes scaleInDialog {
          from { opacity: 0; transform: scale(0.95) translateY(-8px); }
          to { opacity: 1; transform: scale(1) translateY(0); }
        }
      `}</style>
    </div>,
    document.body
  );
};
