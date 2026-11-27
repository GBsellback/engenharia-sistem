import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  useDismiss,
  useInteractions,
} from '@floating-ui/react';
import { AirbnbCalendar } from './AirbnbCalendar';

export interface DatePickerFieldProps {
  value?: string | null;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  allowClear?: boolean;
  required?: boolean;
  accentColor?: string;
  placement?: 'bottom-start' | 'bottom-end' | 'top-start' | 'top-end';
}

function parseIsoDateLocal(raw?: string | null): Date | null {
  if (!raw) return null;
  const clean = String(raw).split('T')[0];
  const parts = clean.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatDateToIsoLocal(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

function formatIsoToDisplay(raw?: string | null): string {
  if (!raw) return '';
  const clean = String(raw).split('T')[0];
  const parts = clean.split('-');
  if (parts.length !== 3) return '';
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export const DatePickerField: React.FC<DatePickerFieldProps> = ({
  value,
  onChange,
  placeholder = 'dd/mm/aaaa',
  allowClear = true,
  required = false,
  accentColor = '#2563eb',
  placement = 'bottom-start',
}) => {
  const [isOpen, setIsOpen] = useState(false);

  const { refs, floatingStyles, context, isPositioned } = useFloating({
    open: isOpen,
    onOpenChange: setIsOpen,
    placement,
    strategy: 'fixed',
    transform: false,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({
        padding: 16,
        fallbackPlacements: ['top-start', 'top-end', 'bottom-end', 'bottom-start'],
      }),
      shift({ padding: 16 }),
    ],
  });

  const dismiss = useDismiss(context, {
    outsidePress: true,
    escapeKey: true,
  });

  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  // Garante que ESC feche apenas o calendário aberto, sem fechar o modal pai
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

  const selectedDate = parseIsoDateLocal(value);
  const displayValue = formatIsoToDisplay(value);
  const canClear = allowClear && !required;

  return (
    <div style={{ width: '100%', position: 'relative' }}>
      <div
        ref={refs.setReference}
        {...getReferenceProps()}
        style={{ width: '100%' }}
      >
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
            height: '38px',
            padding: '0 12px',
            borderRadius: '10px',
            backgroundColor: isOpen ? '#ffffff' : '#f8fafc',
            border: isOpen ? `1px solid ${accentColor}` : '1px solid #e2e8f0',
            boxShadow: isOpen ? '0 0 0 3px rgba(37, 99, 235, 0.14)' : 'none',
            cursor: 'pointer',
            fontSize: '0.92rem',
            fontWeight: displayValue ? 600 : 500,
            color: displayValue ? '#0f172a' : '#94a3b8',
            transition: 'border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease',
            outline: 'none',
          }}
        >
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
            {displayValue || placeholder}
          </span>
          <i
            className="bi bi-calendar3"
            style={{
              color: isOpen ? accentColor : '#64748b',
              fontSize: '14px',
              flexShrink: 0,
              marginLeft: '8px',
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
            }}
            {...getFloatingProps()}
          >
            <div
              className="bg-white rounded-4"
              style={{
                width: '296px',
                padding: '14px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 18px 40px -12px rgba(15, 23, 42, 0.24)',
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
            >
              <AirbnbCalendar
                mode="single"
                selectedDate={selectedDate}
                accentColor={accentColor}
                showFooter={true}
                allowClear={canClear}
                onSelectDate={(date) => {
                  if (!date && !canClear) return;
                  onChange(date ? formatDateToIsoLocal(date) : '');
                  setIsOpen(false);
                }}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default DatePickerField;
