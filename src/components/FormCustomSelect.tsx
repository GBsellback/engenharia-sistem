import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  size,
  useDismiss,
  useInteractions,
} from '@floating-ui/react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface FormCustomSelectProps {
  label?: string;
  options: Array<string | SelectOption>;
  value?: string;
  onChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  id?: string;
}

export const FormCustomSelect: React.FC<FormCustomSelectProps> = ({
  label,
  options = [],
  value,
  onChange,
  placeholder = 'Selecionar...',
  disabled = false,
  className = '',
  id,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [hoveredValue, setHoveredValue] = useState<string | null>(null);

  const normalizedOptions: SelectOption[] = (options || []).map((opt) =>
    typeof opt === 'string' ? { value: opt, label: opt } : opt
  );

  const selectedOption = normalizedOptions.find((opt) => opt.value === String(value ?? ''));
  const selectId = id || (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);

  const { refs, floatingStyles, context, isPositioned } = useFloating({
    open: isOpen,
    onOpenChange: (open) => {
      if (!disabled) setIsOpen(open);
    },
    placement: 'bottom-start',
    strategy: 'fixed',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({
        padding: 16,
        fallbackPlacements: ['top-start', 'top-end', 'bottom-end'],
      }),
      shift({ padding: 16 }),
      size({
        padding: 16,
        apply({ rects, elements, availableHeight }) {
          Object.assign(elements.floating.style, {
            minWidth: `${rects.reference.width}px`,
            maxHeight: `${Math.min(availableHeight, 260)}px`,
          });
        },
      }),
    ],
  });

  const dismiss = useDismiss(context, {
    outsidePress: true,
    escapeKey: true,
  });

  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  // Garante que ESC feche apenas o dropdown aberto, sem fechar o modal pai
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => window.removeEventListener('keydown', handleKeyDown, true);
  }, [isOpen]);

  const handleSelect = (optValue: string) => {
    onChange?.(optValue);
    setIsOpen(false);
  };

  return (
    <div style={{ width: '100%', display: 'flex', flexDirection: 'column' }} className={className}>
      {label && (
        <label htmlFor={selectId} className="form-label fw-bold text-muted small mb-1">
          {label}
        </label>
      )}
      <div
        ref={refs.setReference}
        {...getReferenceProps()}
        style={{ width: '100%' }}
      >
        <button
          id={selectId}
          type="button"
          disabled={disabled}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          onClick={() => {
            if (!disabled) setIsOpen((prev) => !prev);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            width: '100%',
            height: '38px',
            padding: '0 12px',
            borderRadius: '10px',
            backgroundColor: '#ffffff',
            border: isOpen ? '1px solid #3b82f6' : '1px solid #e2e8f0',
            boxShadow: isOpen ? '0 0 0 3px rgba(59, 130, 246, 0.12)' : '0 1px 2px rgba(15, 23, 42, 0.02)',
            fontSize: '13px',
            fontWeight: selectedOption ? 600 : 500,
            color: selectedOption ? '#0f172a' : '#94a3b8',
            cursor: disabled ? 'not-allowed' : 'pointer',
            opacity: disabled ? 0.65 : 1,
            transition: 'border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease',
            outline: 'none',
            textAlign: 'left',
          }}
        >
          <span
            style={{
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {selectedOption ? selectedOption.label : placeholder}
          </span>
          <i
            className="bi bi-chevron-down"
            style={{
              fontSize: '12px',
              color: isOpen ? '#3b82f6' : '#64748b',
              flexShrink: 0,
              display: 'inline-block',
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.15s ease, color 0.15s ease',
            }}
          ></i>
        </button>
      </div>

      {isOpen &&
        createPortal(
          <div
            ref={refs.setFloating}
            style={{
              ...floatingStyles,
              zIndex: 9999,
              visibility: isPositioned ? 'visible' : 'hidden',
              display: 'flex',
              flexDirection: 'column',
            }}
            {...getFloatingProps()}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div
              role="listbox"
              style={{
                width: '100%',
                maxHeight: 'inherit',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '6px',
                boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                overflowY: 'auto',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              {normalizedOptions.map((opt) => {
                const isSelected = opt.value === String(value ?? '');
                const isHovered = hoveredValue === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHoveredValue(opt.value)}
                    onMouseLeave={() => setHoveredValue(null)}
                    onClick={() => handleSelect(opt.value)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      width: '100%',
                      padding: '8px 10px',
                      borderRadius: '8px',
                      border: 'none',
                      fontSize: '13px',
                      fontWeight: isSelected ? 600 : 500,
                      color: isSelected ? '#1d4ed8' : '#0f172a',
                      backgroundColor: isSelected
                        ? '#eff6ff'
                        : isHovered
                          ? '#f1f5f9'
                          : 'transparent',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'background-color 0.12s ease, color 0.12s ease',
                      outline: 'none',
                    }}
                  >
                    <span
                      style={{
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {opt.label}
                    </span>
                    {isSelected && (
                      <i
                        className="bi bi-check-lg"
                        style={{
                          fontSize: '13px',
                          color: '#1d4ed8',
                          flexShrink: 0,
                        }}
                      ></i>
                    )}
                  </button>
                );
              })}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default FormCustomSelect;
