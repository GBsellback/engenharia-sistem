import React, { useEffect, useRef, useState, useLayoutEffect } from 'react';

export interface SlidingTabOption<T extends string | number = string> {
  value: T;
  label: React.ReactNode;
  icon?: string;
  badge?: React.ReactNode;
  disabled?: boolean;
}

export interface SlidingTabsProps<T extends string | number = string> {
  options: (SlidingTabOption<T> | T)[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  style?: React.CSSProperties;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
  activeColorClass?: string; // default: 'bg-primary'
  transitionDuration?: string; // default: '0.5s'
  gap?: string; // default: 'gap-1.5'
  itemPadding?: string; // e.g. 'px-3 py-1'
}

export function SlidingTabs<T extends string | number = string>({
  options,
  value,
  onChange,
  className = '',
  style = {},
  size = 'sm',
  fullWidth = false,
  activeColorClass = 'bg-primary',
  transitionDuration = '0.5s',
  gap = 'gap-1.5',
  itemPadding,
}: SlidingTabsProps<T>) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [indicatorStyle, setIndicatorStyle] = useState({ left: 0, width: 0, ready: false });
  const isMountedRef = useRef(false);

  const normalizedOptions: SlidingTabOption<T>[] = options.map((opt) => {
    if (typeof opt === 'object' && opt !== null && 'value' in opt) {
      return opt as SlidingTabOption<T>;
    }
    return {
      value: opt as T,
      label: String(opt),
    };
  });

  const updateIndicator = () => {
    if (!containerRef.current) return;
    const activeBtn = containerRef.current.querySelector<HTMLElement>('.active-filter-btn');
    if (activeBtn && activeBtn.offsetWidth > 0) {
      setIndicatorStyle({
        left: activeBtn.offsetLeft,
        width: activeBtn.offsetWidth,
        ready: true,
      });
    }
  };

  useLayoutEffect(() => {
    updateIndicator();
    const frame = requestAnimationFrame(updateIndicator);
    const timer = setTimeout(updateIndicator, 50);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [value, options]);

  useEffect(() => {
    // Initial mount opening animation
    const timer = setTimeout(() => {
      updateIndicator();
      isMountedRef.current = true;
    }, 40);

    const timer2 = setTimeout(() => {
      updateIndicator();
    }, 160);

    if (typeof document !== 'undefined' && 'fonts' in document) {
      document.fonts.ready.then(() => {
        updateIndicator();
      });
    }

    let resizeObserver: ResizeObserver | null = null;
    if (containerRef.current && typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        updateIndicator();
      });
      resizeObserver.observe(containerRef.current);
      const buttons = containerRef.current.querySelectorAll('button');
      buttons.forEach(btn => resizeObserver?.observe(btn));
    }

    const handleResize = () => updateIndicator();
    window.addEventListener('resize', handleResize);

    return () => {
      clearTimeout(timer);
      clearTimeout(timer2);
      if (resizeObserver) resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className={`d-flex position-relative align-items-center bg-light p-1 rounded-pill border text-nowrap sliding-tabs-capsule flex-shrink-0 ${className}`}
      style={{
        zIndex: 0,
        gap: gap && !gap.startsWith('gap-') ? gap : '6px',
        msOverflowStyle: 'none',
        scrollbarWidth: 'none',
        flexShrink: 0,
        ...style,
      }}
    >
      <style>{`
        .overflow-x-auto::-webkit-scrollbar {
          display: none;
        }
      `}</style>

      {/* Sliding Capsule Indicator with refined 0.5s easing curve */}
      <div
        className={`position-absolute ${activeColorClass} rounded-pill shadow-sm`}
        style={{
          top: '4px',
          bottom: '4px',
          left: `${indicatorStyle.left}px`,
          width: `${indicatorStyle.width}px`,
          zIndex: 0,
          pointerEvents: 'none',
          opacity: indicatorStyle.ready && indicatorStyle.width > 0 ? 1 : 0,
          transition: indicatorStyle.ready
            ? `left ${transitionDuration} cubic-bezier(0.16, 1, 0.3, 1), width ${transitionDuration} cubic-bezier(0.16, 1, 0.3, 1), opacity 0.4s ease-out`
            : 'none',
        }}
      />

      {normalizedOptions.map((opt) => {
        const isActive = opt.value === value;
        return (
          <button
            key={String(opt.value)}
            type="button"
            disabled={opt.disabled}
            className={`btn btn-sm rounded-pill fw-bold flex-shrink-0 d-inline-flex align-items-center justify-content-center ${fullWidth ? 'flex-grow-1' : ''
              } ${itemPadding ? itemPadding : size === 'md' ? 'px-4 py-2' : 'px-3 py-1.5'} ${isActive ? 'active-filter-btn' : 'border-0'
              }`}
            style={{
              background: 'transparent',
              gap: '6px',
              color: isActive
                ? indicatorStyle.ready
                  ? '#ffffff'
                  : 'var(--bs-primary, #0d6efd)'
                : '#64748b',
              border: 'none',
              zIndex: 1,
              position: 'relative',
              fontSize: size === 'md' ? '0.9rem' : '0.82rem',
              transition: `color ${transitionDuration} cubic-bezier(0.16, 1, 0.3, 1)`,
            }}
            onClick={() => !opt.disabled && onChange(opt.value)}
          >
            {opt.icon && <i className={`bi ${opt.icon}`} style={{ fontSize: '0.82rem' }}></i>}
            <span>{opt.label}</span>
            {opt.badge && <span className="ms-1.5 d-inline-flex align-items-center">{opt.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}
