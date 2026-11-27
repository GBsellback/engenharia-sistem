import React from 'react';

export type StatusProjetoType =
  | 'Projeto'
  | 'Fabricação/Execução'
  | 'Concluído'
  | 'Em Estudo'
  | 'Em Andamento'
  | 'Implementado'
  | 'Cancelado'
  | string;

export interface StatusBadgeProps {
  status: StatusProjetoType;
  size?: 'sm' | 'md' | 'lg';
  showIcon?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

interface StatusConfig {
  label: string;
  className: string;
  icon: string;
}

const getStatusConfig = (status: string): StatusConfig => {
  const normalized = (status || '').trim().toLowerCase();

  if (normalized.includes('projeto')) {
    return {
      label: status || 'Projeto',
      className: 'bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25',
      icon: 'bi bi-rulers',
    };
  }

  if (
    normalized.includes('fabrica') ||
    normalized.includes('execu') ||
    normalized.includes('andamento')
  ) {
    return {
      label: status || 'Fabricação/Execução',
      className: 'bg-warning bg-opacity-15 text-warning-emphasis border border-warning border-opacity-50',
      icon: 'bi bi-gear-fill',
    };
  }

  if (
    normalized.includes('conclu') ||
    normalized.includes('implementado') ||
    normalized.includes('finalizado')
  ) {
    return {
      label: status || 'Concluído',
      className: 'bg-success bg-opacity-10 text-success-emphasis border border-success border-opacity-25',
      icon: 'bi bi-check-circle-fill',
    };
  }

  if (normalized.includes('estudo')) {
    return {
      label: status || 'Em Estudo',
      className: 'bg-info bg-opacity-10 text-info-emphasis border border-info border-opacity-25',
      icon: 'bi bi-search',
    };
  }

  if (normalized.includes('cancel')) {
    return {
      label: status || 'Cancelado',
      className: 'bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25',
      icon: 'bi bi-x-circle-fill',
    };
  }

  return {
    label: status || 'Pendente',
    className: 'bg-light text-secondary border border-secondary border-opacity-25',
    icon: 'bi bi-circle-fill',
  };
};

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  status,
  size = 'md',
  showIcon = false,
  className = '',
  style = {},
}) => {
  const config = getStatusConfig(status);

  const sizeStyles: Record<'sm' | 'md' | 'lg', React.CSSProperties> = {
    sm: { fontSize: '0.72rem', padding: '0.22rem 0.55rem', fontWeight: 600 },
    md: { fontSize: '0.8rem', padding: '0.32rem 0.7rem', fontWeight: 600 },
    lg: { fontSize: '0.88rem', padding: '0.45rem 0.9rem', fontWeight: 600 },
  };

  return (
    <span
      className={`badge rounded-pill d-inline-flex align-items-center gap-1.5 shadow-xs ${config.className} ${className}`}
      style={{
        ...sizeStyles[size],
        lineHeight: 1.2,
        letterSpacing: '0.01em',
        ...style,
      }}
    >
      {showIcon && <i className={`${config.icon} flex-shrink-0`} style={{ fontSize: '0.9em' }}></i>}
      <span>{config.label}</span>
    </span>
  );
};

export default StatusBadge;
