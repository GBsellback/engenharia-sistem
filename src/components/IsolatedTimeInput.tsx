import React, { useRef } from 'react';

export interface IsolatedTimeInputProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  inputId: string;
  tabIndex?: number;
  nextFocusId?: string;
  columnClass?: string;
}

const getHoraAtual = () => {
  const agora = new Date();
  return `${String(agora.getHours()).padStart(2, '0')}:${String(agora.getMinutes()).padStart(2, '0')}`;
};

export const IsolatedTimeInput: React.FC<IsolatedTimeInputProps> = ({
  value,
  onChange,
  label,
  inputId,
  tabIndex,
  nextFocusId,
  columnClass = 'col-12 col-md-4 gabarito-hours-time-field'
}) => {
  const hhStr = value ? (value.split(':')[0] ?? '') : '';
  const mmStr = value ? (value.split(':')[1] ?? '') : '';

  // Marca se o segmento acabou de receber foco: o 1º dígito digitado limpa o valor anterior
  const freshH = useRef(true);
  const freshM = useRef(true);

  const handleWheel = (e: React.WheelEvent<HTMLInputElement>, type: 'h' | 'm') => {
    e.preventDefault(); // Prevents page scrolling while scrolling time
    const [hNow, mNow] = getHoraAtual().split(':');
    let h = hhStr === '' ? parseInt(hNow, 10) : (parseInt(hhStr, 10) || 0);
    let m = mmStr === '' ? parseInt(mNow, 10) : (parseInt(mmStr, 10) || 0);
    if (type === 'h') freshH.current = true; else freshM.current = true;

    if (e.deltaY < 0) {
      if (type === 'h') h = (h + 1) % 24;
      else m = (m + 1) % 60;
    } else if (e.deltaY > 0) {
      if (type === 'h') h = (h - 1 + 24) % 24;
      else m = (m - 1 + 60) % 60;
    }
    onChange(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
  };

  const handleFocus = (e: React.SyntheticEvent<HTMLInputElement>, type: 'h' | 'm') => {
    if (type === 'h') freshH.current = true; else freshM.current = true;
    const el = e.currentTarget;
    setTimeout(() => el.select(), 0);
  };

  const applyH = (raw: string) => {
    let v = raw.replace(/\D/g, '').slice(0, 2);
    if (v.length === 2 && parseInt(v, 10) > 23) v = '23';

    let jump = false;
    if (v.length === 2) {
      jump = true;
    } else if (v.length === 1 && parseInt(v, 10) >= 3) {
      v = '0' + v;
      jump = true;
    }

    onChange(`${v}:${mmStr}`);
    if (jump) setTimeout(() => document.getElementById(`${inputId}-m`)?.focus(), 0);
  };

  const applyM = (raw: string) => {
    let v = raw.replace(/\D/g, '').slice(0, 2);
    if (v.length === 1 && parseInt(v, 10) >= 6) v = '0' + v;
    if (v.length === 2 && parseInt(v, 10) > 59) v = '59';

    onChange(`${hhStr}:${v}`);
    if (v.length === 2 && nextFocusId) {
      setTimeout(() => document.getElementById(nextFocusId)?.focus(), 0);
    }
  };

  const onHChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    freshH.current = false;
    applyH(e.target.value);
  };

  const onMChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    freshM.current = false;
    applyM(e.target.value);
  };

  const onHBlur = () => {
    let h = hhStr;
    if (h.length === 1) h = '0' + h;
    else if (h === '') h = '00';

    let m = mmStr;
    if (m.length === 1) m = '0' + m;
    else if (m === '') m = '00';

    if (h !== hhStr || m !== mmStr) {
      onChange(`${h}:${m}`);
    }
  };

  const onMBlur = () => {
    let m = mmStr;
    if (m.length === 1) m = '0' + m;
    else if (m === '') m = '00';

    let h = hhStr;
    if (h.length === 1) h = '0' + h;
    else if (h === '') h = '00';

    if (h !== hhStr || m !== mmStr) {
      onChange(`${h}:${m}`);
    }
  };

  const onHKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      const base = freshH.current || hhStr.length >= 2 ? '' : hhStr;
      freshH.current = false;
      applyH(base + e.key);
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      const v = freshH.current ? '' : hhStr.slice(0, -1);
      freshH.current = false;
      onChange(`${v}:${mmStr}`);
      return;
    }
    if (e.key === 'Enter' || e.key === ':' || e.key === 'ArrowRight') {
      e.preventDefault();
      document.getElementById(`${inputId}-m`)?.focus();
    }
  };

  const onMKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (/^\d$/.test(e.key)) {
      e.preventDefault();
      const base = freshM.current || mmStr.length >= 2 ? '' : mmStr;
      freshM.current = false;
      applyM(base + e.key);
      return;
    }
    if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      if (!freshM.current && mmStr === '') {
        document.getElementById(`${inputId}-h`)?.focus();
        return;
      }
      const v = freshM.current ? '' : mmStr.slice(0, -1);
      freshM.current = false;
      onChange(`${hhStr}:${v}`);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      document.getElementById(`${inputId}-h`)?.focus();
      return;
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      if (nextFocusId) {
        e.preventDefault();
        document.getElementById(nextFocusId)?.focus();
      }
    }
  };

  return (
    <div className={columnClass}>
      <label className="text-muted fw-bold mb-2 text-truncate gabarito-hours-label" style={{ fontSize: '0.7rem', letterSpacing: '0.5px', display: 'block' }}>{label}</label>
      <div
        className="bg-white border rounded-pill shadow-sm d-flex align-items-center px-2 transition-all hover-border-primary w-100 gabarito-hours-time"
        style={{ height: '48px', overflow: 'hidden' }}
      >
        <div className="d-flex flex-grow-1 align-items-center justify-content-center fw-bold text-dark h-100" style={{ minWidth: '0' }}>
          <input
            id={`${inputId}-h`}
            type="text"
            inputMode="numeric"
            maxLength={2}
            className="border-0 bg-transparent shadow-none outline-none text-center h-100 p-0 m-0"
            style={{ width: '28px', fontSize: '0.85rem' }}
            value={hhStr}
            onChange={onHChange}
            onFocus={(e) => handleFocus(e, 'h')}
            onClick={(e) => handleFocus(e, 'h')}
            onKeyDown={onHKeyDown}
            onBlur={onHBlur}
            onWheel={(e) => handleWheel(e, 'h')}
            tabIndex={tabIndex}
          />
          <span className="fw-bold mb-1">:</span>
          <input
            id={`${inputId}-m`}
            type="text"
            inputMode="numeric"
            maxLength={2}
            className="border-0 bg-transparent shadow-none outline-none text-center h-100 p-0 m-0"
            style={{ width: '28px', fontSize: '0.85rem' }}
            value={mmStr}
            onChange={onMChange}
            onFocus={(e) => handleFocus(e, 'm')}
            onClick={(e) => handleFocus(e, 'm')}
            onBlur={onMBlur}
            onWheel={(e) => handleWheel(e, 'm')}
            tabIndex={tabIndex}
            onKeyDown={onMKeyDown}
          />
        </div>
        <i className="bi bi-clock text-primary ms-1 pointer-events-none"></i>
      </div>
    </div>
  );
};
