import React, { useState, useEffect, useMemo } from 'react';

export interface DateRange {
  from?: Date;
  to?: Date;
}

export interface AirbnbCalendarProps {
  mode?: 'range' | 'single';
  startDate?: Date;
  endDate?: Date;
  selectedDate?: Date | null;
  onChange?: (range: DateRange) => void;
  onSelectDate?: (date: Date | null) => void;
  minDate?: Date;
  maxDate?: Date;
  accentColor?: string;
  showFooter?: boolean;
  allowClear?: boolean;
  className?: string;
}

function normalizeDate(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function isSameDay(d1?: Date | null, d2?: Date | null): boolean {
  if (!d1 || !d2) return false;
  return (
    d1.getFullYear() === d2.getFullYear() &&
    d1.getMonth() === d2.getMonth() &&
    d1.getDate() === d2.getDate()
  );
}

function isBeforeDay(d1: Date, d2: Date): boolean {
  return normalizeDate(d1).getTime() < normalizeDate(d2).getTime();
}

function isAfterDay(d1: Date, d2: Date): boolean {
  return normalizeDate(d1).getTime() > normalizeDate(d2).getTime();
}

function isBetweenDays(d: Date, start: Date, end: Date): boolean {
  return isAfterDay(d, start) && isBeforeDay(d, end);
}

const WEEKDAYS = ['DOM', 'SEG', 'TER', 'QUA', 'QUI', 'SEX', 'SÁB'];

export const AirbnbCalendar: React.FC<AirbnbCalendarProps> = ({
  mode = 'range',
  startDate,
  endDate,
  selectedDate,
  onChange,
  onSelectDate,
  minDate,
  maxDate,
  accentColor,
  showFooter,
  allowClear = false,
  className = '',
}) => {
  const isSingleMode = mode === 'single';
  const activeSingleDate = useMemo(
    () => (isSingleMode ? (selectedDate !== undefined ? selectedDate : startDate) ?? null : null),
    [isSingleMode, selectedDate, startDate]
  );

  // Mês exibido começa pela data selecionada ou pelo mês atual
  const [viewDate, setViewDate] = useState<Date>(() => {
    const initial = isSingleMode ? activeSingleDate : startDate;
    return initial ? new Date(initial) : new Date();
  });

  // Data em hover quando o usuário está no meio de uma seleção de intervalo
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  useEffect(() => {
    const target = isSingleMode ? activeSingleDate : startDate;
    if (target) {
      setViewDate(new Date(target));
    }
  }, [isSingleMode, activeSingleDate, startDate]);

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const monthTitle = useMemo(() => {
    const rawMonth = viewDate.toLocaleDateString('pt-BR', { month: 'long' });
    const capitalizedMonth = rawMonth.charAt(0).toUpperCase() + rawMonth.slice(1);
    return `${capitalizedMonth} ${year}`;
  }, [viewDate, year]);

  const goToPrevMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const goToNextMonth = () => {
    setViewDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  // Matriz de semanas (7 dias por linha)
  const weeks = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const startDayOfWeek = firstDayOfMonth.getDay(); // 0 = Domingo
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const weeksArray: (Date | null)[][] = [];
    let currentWeek: (Date | null)[] = [];

    // Preenchimento dos dias vazios antes do dia 1
    for (let i = 0; i < startDayOfWeek; i++) {
      currentWeek.push(null);
    }

    // Dias do mês
    for (let day = 1; day <= totalDaysInMonth; day++) {
      currentWeek.push(new Date(year, month, day));
      if (currentWeek.length === 7) {
        weeksArray.push(currentWeek);
        currentWeek = [];
      }
    }

    // Preenchimento dos dias vazios após o último dia do mês
    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      weeksArray.push(currentWeek);
    }

    return weeksArray;
  }, [year, month]);

  // Determina os limites efetivos considerando modo single vs hover dinâmico (range)
  const { effectiveStart, effectiveEnd, hasRange } = useMemo(() => {
    if (isSingleMode) {
      return {
        effectiveStart: activeSingleDate || undefined,
        effectiveEnd: undefined,
        hasRange: false,
      };
    }

    if (startDate && endDate) {
      const isStartBeforeEnd = isBeforeDay(startDate, endDate);
      const start = isStartBeforeEnd ? startDate : endDate;
      const end = isStartBeforeEnd ? endDate : startDate;
      return {
        effectiveStart: start,
        effectiveEnd: end,
        hasRange: !isSameDay(start, end),
      };
    }

    if (startDate && !endDate && hoverDate) {
      if (isAfterDay(hoverDate, startDate)) {
        return {
          effectiveStart: startDate,
          effectiveEnd: hoverDate,
          hasRange: true,
        };
      }
      if (isBeforeDay(hoverDate, startDate)) {
        return {
          effectiveStart: hoverDate,
          effectiveEnd: startDate,
          hasRange: true,
        };
      }
    }

    return {
      effectiveStart: startDate,
      effectiveEnd: endDate,
      hasRange: false,
    };
  }, [isSingleMode, activeSingleDate, startDate, endDate, hoverDate]);

  const handleDateClick = (date: Date) => {
    if (minDate && isBeforeDay(date, minDate)) return;
    if (maxDate && isAfterDay(date, maxDate)) return;

    if (isSingleMode) {
      setHoverDate(null);
      onSelectDate?.(date);
      onChange?.({ from: date, to: date });
      return;
    }

    // Caso 1: Nenhuma data ou ambas as datas já estão preenchidas -> inicia nova seleção
    if ((!startDate && !endDate) || (startDate && endDate)) {
      onChange?.({ from: date, to: undefined });
      setHoverDate(null);
      return;
    }

    // Caso 2: Apenas data inicial preenchida
    if (startDate && !endDate) {
      if (isBeforeDay(date, startDate)) {
        // Clicou numa data anterior: atualiza a data inicial
        onChange?.({ from: date, to: undefined });
        setHoverDate(null);
      } else if (isSameDay(date, startDate)) {
        // Clicou na mesma data: seleciona exatamente 1 dia
        onChange?.({ from: date, to: date });
        setHoverDate(null);
      } else {
        // Clicou numa data posterior: fecha o intervalo
        onChange?.({ from: startDate, to: date });
        setHoverDate(null);
      }
    }
  };

  const today = useMemo(() => normalizeDate(new Date()), []);
  const resolvedAccent = accentColor || (isSingleMode ? '#4f46e5' : '#0d6efd');
  const resolvedShadow =
    resolvedAccent === '#4f46e5'
      ? '0 4px 12px rgba(79, 70, 229, 0.34)'
      : '0 4px 12px rgba(13, 110, 253, 0.38)';
  const resolvedTodayBorder =
    resolvedAccent === '#4f46e5' ? 'rgba(99, 102, 241, 0.45)' : 'rgba(13, 110, 253, 0.38)';
  const shouldShowFooter = showFooter ?? isSingleMode;
  const isTodayDisabled =
    Boolean(minDate && isBeforeDay(today, minDate)) ||
    Boolean(maxDate && isAfterDay(today, maxDate));

  return (
    <div
      className={`airbnb-calendar-wrapper ${isSingleMode ? 'airbnb-calendar-single' : ''} ${className}`}
      style={
        {
          '--airbnb-accent': resolvedAccent,
          '--airbnb-accent-shadow': resolvedShadow,
          '--airbnb-today-border': resolvedTodayBorder,
        } as React.CSSProperties
      }
    >
      {/* 1. Header com Navegação e Título do Mês */}
      <div className="airbnb-cal-header">
        <button
          type="button"
          onClick={goToPrevMonth}
          className="airbnb-cal-nav-btn"
          title="Mês anterior"
          aria-label="Mês anterior"
        >
          <i className="bi bi-chevron-left"></i>
        </button>

        <span className="airbnb-cal-title">{monthTitle}</span>

        <button
          type="button"
          onClick={goToNextMonth}
          className="airbnb-cal-nav-btn"
          title="Próximo mês"
          aria-label="Próximo mês"
        >
          <i className="bi bi-chevron-right"></i>
        </button>
      </div>

      {/* 2. Cabeçalho dos Dias da Semana (DOM, SEG, TER...) */}
      <div className="airbnb-cal-weekdays">
        {WEEKDAYS.map((weekday, idx) => (
          <div key={idx} className={`airbnb-cal-weekday ${idx === 0 || idx === 6 ? 'airbnb-cal-weekday-weekend' : ''}`}>
            {weekday}
          </div>
        ))}
      </div>

      {/* 3. Grade de Semanas e Dias */}
      <div
        className="airbnb-cal-grid"
        onMouseLeave={() => setHoverDate(null)}
      >
        {weeks.map((week, weekIdx) => (
          <div key={weekIdx} className="airbnb-cal-week">
            {week.map((date, dayColIdx) => {
              if (!date) {
                return (
                  <div
                    key={`empty-${dayColIdx}`}
                    className="airbnb-cal-cell airbnb-cal-cell-empty"
                  />
                );
              }

              const isStart = isSameDay(date, effectiveStart);
              const isEnd = isSameDay(date, effectiveEnd);
              const isInRange =
                Boolean(effectiveStart && effectiveEnd && isBetweenDays(date, effectiveStart, effectiveEnd));
              const isCurrentToday = isSameDay(date, today);
              const dayOfMonth = date.getDate();
              const isLastDay =
                dayOfMonth === new Date(year, month + 1, 0).getDate();
              const isWeekendDay = dayColIdx === 0 || dayColIdx === 6;

              const isDisabled =
                Boolean(minDate && isBeforeDay(date, minDate)) ||
                Boolean(maxDate && isAfterDay(date, maxDate));

              return (
                <div key={date.toISOString()} className="airbnb-cal-cell">
                  {/* Faixa contínua cinza/azul clara (Ribbon Airbnb sem gaps) */}
                  {hasRange && (
                    <>
                      {/* Faixa para a Data Inicial (estende do centro 50% até a borda direita) */}
                      {isStart && (
                        <div
                          className={`airbnb-cal-ribbon airbnb-cal-ribbon-start ${
                            dayColIdx === 6 ? 'rounded-r-full' : ''
                          }`}
                        />
                      )}

                      {/* Faixa para a Data Final (estende da borda esquerda até o centro 50%) */}
                      {isEnd && (
                        <div
                          className={`airbnb-cal-ribbon airbnb-cal-ribbon-end ${
                            dayColIdx === 0 ? 'rounded-l-full' : ''
                          }`}
                        />
                      )}

                      {/* Faixa para os Dias Intermediários */}
                      {isInRange && (
                        <div
                          className={`airbnb-cal-ribbon airbnb-cal-ribbon-mid ${
                            dayColIdx === 0 || dayOfMonth === 1 ? 'rounded-l-full' : ''
                          } ${
                            dayColIdx === 6 || isLastDay ? 'rounded-r-full' : ''
                          }`}
                        />
                      )}
                    </>
                  )}

                  {/* Círculo do Dia (Interativo / Destaque dos Extremos) */}
                  <button
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleDateClick(date)}
                    onMouseEnter={() => {
                      if (!isSingleMode && startDate && !endDate && !isDisabled) {
                        setHoverDate(date);
                      }
                    }}
                    className={`airbnb-cal-btn ${
                      isStart || isEnd
                        ? 'airbnb-cal-btn-selected'
                        : isInRange
                        ? 'airbnb-cal-btn-in-range'
                        : isWeekendDay
                        ? 'airbnb-cal-btn-weekend'
                        : 'airbnb-cal-btn-default'
                    } ${isCurrentToday && !isStart && !isEnd ? 'airbnb-cal-btn-today' : ''} ${
                      isDisabled ? 'airbnb-cal-btn-disabled' : ''
                    }`}
                    aria-label={date.toLocaleDateString('pt-BR')}
                  >
                    <span>{dayOfMonth}</span>

                    {/* Indicador de dia atual quando não selecionado */}
                    {isCurrentToday && !isStart && !isEnd && (
                      <span className="airbnb-cal-today-dot" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {/* 4. Rodapé de Atalhos Rápidos (Hoje / Limpar) */}
      {shouldShowFooter && (
        <div className="airbnb-cal-footer">
          <button
            type="button"
            disabled={isTodayDisabled}
            className="airbnb-cal-footer-btn airbnb-cal-footer-btn-today"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setViewDate(new Date(today));
              handleDateClick(today);
            }}
          >
            <i className="bi bi-calendar-check"></i>
            <span>Hoje</span>
          </button>

          {allowClear && (
            <button
              type="button"
              className="airbnb-cal-footer-btn airbnb-cal-footer-btn-clear"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setHoverDate(null);
                onSelectDate?.(null);
                onChange?.({ from: undefined, to: undefined });
              }}
            >
              Limpar
            </button>
          )}
        </div>
      )}

      <style>{`
        .airbnb-calendar-wrapper {
          width: 100%;
          max-width: 360px;
          margin: 0 auto;
          user-select: none;
          box-sizing: border-box;
        }
        .airbnb-calendar-wrapper *, .airbnb-calendar-wrapper *::before, .airbnb-calendar-wrapper *::after {
          box-sizing: border-box;
        }
        .airbnb-cal-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 0.35rem 0.5rem 0.85rem;
        }
        .airbnb-cal-title {
          font-weight: 700;
          font-size: 1rem;
          color: #0f172a;
          text-transform: capitalize;
          letter-spacing: -0.2px;
        }
        .airbnb-cal-nav-btn {
          width: 32px;
          height: 32px;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          border: 1px solid #e2e8f0;
          background-color: #ffffff;
          color: #475569;
          cursor: pointer;
          transition: all 0.15s ease;
          padding: 0;
          outline: none;
        }
        .airbnb-cal-nav-btn:hover:not(:disabled) {
          background-color: #f1f5f9;
          color: #0f172a;
          border-color: #cbd5e1;
          transform: scale(1.05);
        }
        .airbnb-cal-nav-btn:disabled {
          opacity: 0.3;
          cursor: not-allowed;
        }
        .airbnb-cal-weekdays {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          text-align: center;
          margin-bottom: 0.5rem;
        }
        .airbnb-cal-weekday {
          font-size: 0.72rem;
          font-weight: 700;
          color: #64748b;
          letter-spacing: 0.5px;
          padding: 2px 0;
        }
        .airbnb-cal-weekday-weekend {
          color: #94a3b8;
        }
        .airbnb-cal-grid {
          display: flex;
          flex-direction: column;
          gap: 2px;
        }
        .airbnb-cal-week {
          display: grid;
          grid-template-columns: repeat(7, 1fr);
          position: relative;
        }
        .airbnb-cal-cell {
          position: relative;
          height: 40px;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .airbnb-cal-cell-empty {
          visibility: hidden;
          pointer-events: none;
        }
        .airbnb-cal-ribbon {
          position: absolute;
          top: 2px;
          bottom: 2px;
          background-color: #dbeafe;
          z-index: 1;
          pointer-events: none;
        }
        .airbnb-cal-ribbon-start {
          left: 50%;
          right: 0;
        }
        .airbnb-cal-ribbon-end {
          left: 0;
          right: 50%;
        }
        .airbnb-cal-ribbon-mid {
          left: 0;
          right: 0;
        }
        .rounded-l-full {
          border-top-left-radius: 9999px !important;
          border-bottom-left-radius: 9999px !important;
        }
        .rounded-r-full {
          border-top-right-radius: 9999px !important;
          border-bottom-right-radius: 9999px !important;
        }
        .airbnb-cal-btn {
          position: relative;
          z-index: 2;
          width: 38px;
          height: 38px;
          border-radius: 50%;
          border: 1px solid transparent;
          background: transparent;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          font-size: 0.88rem;
          font-weight: 600;
          color: #0f172a;
          cursor: pointer;
          transition: all 0.15s ease;
          padding: 0;
          outline: none;
        }
        .airbnb-cal-btn:hover:not(:disabled):not(.airbnb-cal-btn-selected) {
          border-color: var(--airbnb-accent, #0d6efd);
          background-color: #ffffff;
          color: var(--airbnb-accent, #0d6efd);
          box-shadow: 0 2px 6px rgba(0,0,0,0.06);
        }
        .airbnb-cal-btn-selected {
          background-color: var(--airbnb-accent, #0d6efd) !important;
          color: #ffffff !important;
          font-weight: 700 !important;
          border-color: var(--airbnb-accent, #0d6efd) !important;
          box-shadow: var(--airbnb-accent-shadow, 0 4px 12px rgba(13, 110, 253, 0.38)) !important;
        }
        .airbnb-cal-btn-today {
          border: 1.5px solid var(--airbnb-today-border, rgba(13, 110, 253, 0.38));
          color: var(--airbnb-accent, #0d6efd);
          font-weight: 700;
        }
        .airbnb-cal-btn-in-range {
          color: #1d4ed8;
          font-weight: 600;
        }
        .airbnb-cal-btn-weekend {
          color: #64748b;
        }
        .airbnb-cal-btn-disabled {
          opacity: 0.25;
          cursor: not-allowed;
          pointer-events: none;
        }
        .airbnb-cal-today-dot {
          width: 4px;
          height: 4px;
          border-radius: 50%;
          background-color: var(--airbnb-accent, #0d6efd);
          position: absolute;
          bottom: 3px;
          left: 50%;
          transform: translateX(-50%);
        }
        .airbnb-calendar-single .airbnb-cal-cell {
          height: 36px;
        }
        .airbnb-calendar-single .airbnb-cal-btn {
          width: 34px;
          height: 34px;
          font-size: 0.84rem;
        }
        .airbnb-cal-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          margin-top: 10px;
          padding-top: 10px;
          border-top: 1px solid #f1f5f9;
        }
        .airbnb-cal-footer-btn {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 5px;
          padding: 5px 11px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 600;
          cursor: pointer;
          transition: all 0.15s ease;
          border: 1px solid transparent;
          background: transparent;
        }
        .airbnb-cal-footer-btn-today {
          color: var(--airbnb-accent, #4f46e5);
          background-color: #eef2ff;
          border-color: #c7d2fe;
        }
        .airbnb-cal-footer-btn-today:hover:not(:disabled) {
          background-color: #e0e7ff;
          border-color: #a5b4fc;
        }
        .airbnb-cal-footer-btn-today:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
        .airbnb-cal-footer-btn-clear {
          color: #64748b;
        }
        .airbnb-cal-footer-btn-clear:hover {
          background-color: #f1f5f9;
          color: #0f172a;
        }
      `}</style>
    </div>
  );
};

export default AirbnbCalendar;
