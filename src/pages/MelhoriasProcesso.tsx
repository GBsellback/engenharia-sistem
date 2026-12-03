import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';
import { FormCustomSelect } from '../components/FormCustomSelect';
import { DatePickerField } from '../components/DatePickerField';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModalWrapper } from '../components/ModalWrapper';
import { SlidingTabs } from '../components/SlidingTabs';
import { useContextMenu, type ContextMenuItem } from '../components/ContextMenuContext';

export interface ProjetoVinculado {
  id: number;
  referencia: string;
  titulo: string;
  status_atual?: string;
  custo_material?: number;
  custo_mao_obra?: number;
  valor_imobilizado?: number;
}

export interface Melhoria {
  id: number;
  setor_recebedor: string;
  setor_responsavel?: string;
  titulo: string;
  descricao: string;
  tem_projeto_vinculado: boolean;
  gabarito_referencia: string | null;
  ativo_vinculado_referencia?: string | null;
  tipo_ativo_vinculado?: string;
  projeto_melhoria_id?: number | null;
  projetos_ids?: number[];
  projetos_vinculados?: ProjetoVinculado[];
  custo_projetos?: number;
  custo_adicional?: number;
  ativo_projeto_referencia?: string | null;
  ativo_projeto_titulo?: string | null;
  custo_implementacao: number;
  ganho_estimado: number;
  tipo_impacto: string;
  status: string;
  data_registro: string;
  periodicidade_ganho: 'Única' | 'Mensal' | 'Anual';
}

export interface ProjetoInfra {
  id: number;
  referencia: string;
  titulo: string;
  status_atual?: string;
  custo_material?: number;
  custo_mao_obra?: number;
  valor_imobilizado?: number;
}

const STATUS_MELHORIA = ['Em Estudo', 'Em Andamento', 'Implementado', 'Cancelado'] as const;

const getStatusMelhoriaHex = (status?: string) => {
  switch (status) {
    case 'Em Estudo': return '#0284c7';
    case 'Em Andamento': return '#d97706';
    case 'Implementado':
    case 'Concluído':
    case 'Finalizado': return '#16a34a';
    case 'Cancelado': return '#dc2626';
    default: return '#475569';
  }
};

const getProximaEtapaMelhoria = (status?: string): { proximo: string; icon: string; title: string; color: string } | null => {
  switch (status) {
    case 'Em Estudo':
      return {
        proximo: 'Em Andamento',
        icon: 'bi-arrow-right-short',
        title: 'Avançar para "Em Andamento"',
        color: '#d97706'
      };
    case 'Em Andamento':
      return {
        proximo: 'Implementado',
        icon: 'bi-check2',
        title: 'Avançar para "Implementado"',
        color: '#16a34a'
      };
    default:
      return null;
  }
};

const SelectStatusMelhoria: React.FC<{
  m: Melhoria;
  onChangeStatus: (id: number, novoStatus: string) => void;
}> = ({ m, onChangeStatus }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!dropdownRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  React.useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const menuWidth = Math.max(rect.width, 168);
      const menuHeight = STATUS_MELHORIA.length * 38 + 10;
      const showAbove = rect.bottom + menuHeight + 6 > window.innerHeight;
      const centeredLeft = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.left + rect.width / 2 - menuWidth / 2));

      setDropdownPosition({
        top: showAbove ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 6,
        left: centeredLeft,
        width: menuWidth,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  const hexColor = getStatusMelhoriaHex(m.status);
  const proximaEtapa = getProximaEtapaMelhoria(m.status);

  return (
    <div
      className="d-flex align-items-center justify-content-center"
      style={{ gap: '0.65rem' }}
      onClick={(e) => e.stopPropagation()}
    >
      <button
        ref={triggerRef}
        type="button"
        className="hc-status-btn"
        style={{ backgroundColor: hexColor }}
        title="Clique para alterar status manualmente"
        onClick={() => setIsOpen(open => !open)}
      >
        <span>{m.status || 'Em Estudo'}</span>
        <i className="bi bi-chevron-expand" style={{ fontSize: '0.68rem', opacity: 0.9 }}></i>
      </button>

      {proximaEtapa && (
        <button
          type="button"
          className="hc-status-advance-btn"
          style={{ '--advance-color': proximaEtapa.color } as React.CSSProperties}
          title={proximaEtapa.title}
          onClick={() => onChangeStatus(m.id, proximaEtapa.proximo)}
        >
          <i
            className={`bi ${proximaEtapa.icon}`}
            style={{
              fontSize: proximaEtapa.icon === 'bi-arrow-right-short' ? '1.35rem' : '1rem',
              lineHeight: 1,
              marginTop: proximaEtapa.icon === 'bi-arrow-right-short' ? '-1px' : '0'
            }}
          ></i>
        </button>
      )}

      {isOpen && dropdownPosition && createPortal(
        <div
          ref={dropdownRef}
          className="hc-status-dropdown"
          style={{
            position: 'fixed',
            top: dropdownPosition.top,
            left: dropdownPosition.left,
            width: dropdownPosition.width,
            zIndex: 9999,
            animation: 'slideDownControl 0.15s ease-out',
          }}
          onClick={(e) => e.stopPropagation()}
        >
          {STATUS_MELHORIA.map(opt => {
            const isSelected = m.status === opt;
            const dotColor = getStatusMelhoriaHex(opt);
            return (
              <div
                key={opt}
                className={`hc-status-dropdown-item ${isSelected ? 'hc-status-dropdown-item--active' : ''}`}
                onClick={() => {
                  onChangeStatus(m.id, opt);
                  setIsOpen(false);
                }}
              >
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: dotColor, flexShrink: 0 }} />
                <span className="flex-grow-1">{opt}</span>
                {isSelected && <i className="bi bi-check2 fw-bold"></i>}
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </div>
  );
};

const SelectProjetosMelhoria: React.FC<{
  projetos: ProjetoInfra[];
  selectedIds: number[];
  onChange: (ids: number[]) => void;
}> = ({ projetos, selectedIds, onChange }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [busca, setBusca] = useState('');
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const searchInputRef = React.useRef<HTMLInputElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!dropdownRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen]);

  React.useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const menuWidth = Math.max(rect.width, 360);
      const menuHeight = 280;
      const showAbove = rect.bottom + menuHeight + 6 > window.innerHeight;
      const centeredLeft = Math.max(8, Math.min(window.innerWidth - menuWidth - 8, rect.left));

      setDropdownPosition({
        top: showAbove ? Math.max(8, rect.top - menuHeight - 6) : rect.bottom + 4,
        left: centeredLeft,
        width: menuWidth,
      });
    };

    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    } else {
      setBusca('');
    }
  }, [isOpen]);

  const formatBRL = (val?: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);
  };

  const projetosFiltrados = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return projetos;
    return projetos.filter(p =>
      String(p.referencia || '').toLowerCase().includes(termo) ||
      String(p.titulo || '').toLowerCase().includes(termo)
    );
  }, [projetos, busca]);

  const toggleProjeto = (id: number) => {
    if (selectedIds.includes(id)) {
      onChange(selectedIds.filter(item => item !== id));
    } else {
      onChange([...selectedIds, id]);
    }
  };

  const selectedProjects = useMemo(() => {
    return projetos.filter(p => selectedIds.includes(p.id));
  }, [projetos, selectedIds]);

  const totalInvestido = useMemo(() => {
    return selectedProjects.reduce((acc, p) => acc + (Number(p.valor_imobilizado) || 0), 0);
  }, [selectedProjects]);

  return (
    <div className="w-100">
      {/* Botão de Ação Secundária para Selecionar Projetos */}
      <div className="position-relative w-100" ref={triggerRef}>
        <button
          type="button"
          className="w-100 d-flex align-items-center justify-content-between text-start"
          style={{
            height: '42px',
            padding: '0 12px',
            backgroundColor: '#ffffff',
            border: isOpen ? '1px solid #3b82f6' : '1px solid #e2e8f0',
            borderRadius: '10px',
            cursor: projetos.length === 0 ? 'not-allowed' : 'pointer',
            boxShadow: isOpen ? '0 0 0 3px rgba(59, 130, 246, 0.12)' : '0 1px 2px rgba(15, 23, 42, 0.03)',
            transition: 'border-color 0.15s ease, box-shadow 0.15s ease, background-color 0.15s ease',
            outline: 'none',
          }}
          onClick={() => {
            if (projetos.length > 0) {
              setIsOpen(open => !open);
            }
          }}
        >
          <div className="d-flex align-items-center gap-2 text-truncate me-2">
            <span
              className="d-inline-flex align-items-center justify-content-center rounded-2 flex-shrink-0"
              style={{ width: '24px', height: '24px', backgroundColor: '#eff6ff', color: '#2563eb', border: '1px solid #dbeafe' }}
            >
              <i className="bi bi-plus-lg" style={{ fontSize: '0.8rem', fontWeight: 700 }}></i>
            </span>
            <span style={{ fontSize: '13px', fontWeight: 600, color: projetos.length === 0 ? '#94a3b8' : '#1e293b' }}>
              {projetos.length === 0
                ? 'Nenhum projeto de infraestrutura cadastrado'
                : 'Adicionar / selecionar projetos de infraestrutura...'}
            </span>
          </div>
          <div className="d-flex align-items-center gap-2 ms-auto flex-shrink-0">
            {selectedIds.length > 0 && (
              <span
                className="badge rounded-pill"
                style={{
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  border: '1px solid #bfdbfe',
                  fontSize: '11px',
                  fontWeight: 700,
                  padding: '3px 8px',
                }}
              >
                {selectedIds.length} selecionado(s)
              </span>
            )}
            <i
              className="bi bi-chevron-down"
              style={{
                fontSize: '12px',
                color: isOpen ? '#3b82f6' : '#64748b',
                display: 'inline-block',
                transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                transition: 'transform 0.15s ease, color 0.15s ease',
              }}
            ></i>
          </div>
        </button>

        {isOpen && dropdownPosition && createPortal(
          <div
            ref={dropdownRef}
            className="bg-white"
            style={{
              position: 'fixed',
              top: dropdownPosition.top,
              left: dropdownPosition.left,
              width: dropdownPosition.width,
              zIndex: 9999,
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '8px',
              boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
              maxHeight: '300px',
              display: 'flex',
              flexDirection: 'column',
              animation: 'slideDownControl 0.15s ease-out',
            }}
            onClick={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <div className="position-relative mb-2">
              <i
                className="bi bi-search position-absolute top-50 start-0 translate-middle-y ms-2 text-muted"
                style={{ fontSize: '0.8rem' }}
              ></i>
              <input
                ref={searchInputRef}
                type="text"
                className="form-control form-control-sm ps-4"
                style={{ borderRadius: '8px', borderColor: '#e2e8f0', fontSize: '13px', height: '34px' }}
                placeholder="Buscar por referência ou título..."
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>

            <div className="overflow-auto custom-scrollbar flex-grow-1" style={{ maxHeight: '210px', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              {projetos.length === 0 ? (
                <div className="p-3 text-center text-muted small">
                  Nenhum projeto de infraestrutura cadastrado
                </div>
              ) : projetosFiltrados.length === 0 ? (
                <div className="p-3 text-center text-muted small">
                  Nenhum projeto encontrado para "{busca}"
                </div>
              ) : (
                projetosFiltrados.map((p) => {
                  const isSelected = selectedIds.includes(p.id);
                  const valor = Number(p.valor_imobilizado) || 0;
                  return (
                    <div
                      key={p.id}
                      className="d-flex align-items-center justify-content-between"
                      style={{
                        cursor: 'pointer',
                        fontSize: '13px',
                        padding: '8px 10px',
                        borderRadius: '8px',
                        backgroundColor: isSelected ? '#eff6ff' : 'transparent',
                        transition: 'background-color 0.12s ease',
                        border: 'none',
                      }}
                      onClick={() => toggleProjeto(p.id)}
                      onMouseEnter={(e) => {
                        if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = '#f1f5f9';
                      }}
                      onMouseLeave={(e) => {
                        if (!isSelected) (e.currentTarget as HTMLElement).style.backgroundColor = 'transparent';
                      }}
                    >
                      <div className="d-flex align-items-center gap-2 text-truncate me-2">
                        <input
                          type="checkbox"
                          className="form-check-input mt-0 cursor-pointer flex-shrink-0"
                          checked={isSelected}
                          onChange={() => { }}
                        />
                        <span
                          className="badge tabular-nums"
                          style={{
                            fontSize: '11px',
                            backgroundColor: isSelected ? '#dbeafe' : '#f1f5f9',
                            color: isSelected ? '#1d4ed8' : '#475569',
                            border: `1px solid ${isSelected ? '#bfdbfe' : '#e2e8f0'}`,
                          }}
                        >
                          {p.referencia}
                        </span>
                        <span className="text-truncate" title={p.titulo} style={{ fontWeight: isSelected ? 600 : 500, color: isSelected ? '#1d4ed8' : '#0f172a' }}>
                          {p.titulo}
                        </span>
                      </div>
                      <div className="d-flex align-items-center gap-2 flex-shrink-0">
                        <span className="badge bg-success bg-opacity-10 text-success fw-bold tabular-nums" style={{ fontSize: '11px' }}>
                          {formatBRL(valor)}
                        </span>
                        {isSelected && <i className="bi bi-check-lg" style={{ fontSize: '13px', color: '#1d4ed8' }}></i>}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
      </div>

      {/* Lista de Projetos Selecionados (Mini-Cards / Pílulas Modernas) */}
      <div style={{ marginTop: '12px' }}>
        {selectedProjects.length === 0 ? (
          <div
            className="rounded-3 text-center d-flex align-items-center justify-content-center gap-2"
            style={{
              padding: '12px 16px',
              backgroundColor: '#ffffff',
              border: '1px dashed #cbd5e1',
              color: '#64748b',
              fontSize: '0.8rem'
            }}
          >
            <i className="bi bi-info-circle text-primary"></i>
            <span>Nenhum projeto vinculado. O investimento pode ser lançado manualmente na Análise Financeira abaixo.</span>
          </div>
        ) : (
          <div className="d-flex flex-column" style={{ gap: '10px' }}>
            <div className="d-flex flex-column overflow-y-auto custom-scrollbar pe-1" style={{ gap: '8px', maxHeight: '145px' }}>
              {selectedProjects.map((p) => {
                const valor = Number(p.valor_imobilizado) || 0;
                return (
                  <div
                    key={p.id}
                    className="d-flex align-items-center justify-content-between rounded-3 bg-white"
                    style={{
                      padding: '10px 14px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div className="d-flex align-items-center gap-2 text-truncate me-3">
                      <span
                        className="badge tabular-nums fw-bold"
                        style={{
                          backgroundColor: '#eff6ff',
                          color: '#1d4ed8',
                          border: '1px solid #bfdbfe',
                          fontSize: '0.74rem',
                          padding: '0.3rem 0.55rem',
                        }}
                      >
                        {p.referencia}
                      </span>
                      <span className="text-truncate fw-semibold" style={{ fontSize: '0.85rem', color: '#0f172a' }} title={p.titulo}>
                        {p.titulo}
                      </span>
                      {p.status_atual && (
                        <span
                          className="badge rounded-pill"
                          style={{
                            backgroundColor: '#f1f5f9',
                            color: '#475569',
                            border: '1px solid #e2e8f0',
                            fontSize: '0.68rem',
                            fontWeight: 600,
                          }}
                        >
                          {p.status_atual}
                        </span>
                      )}
                    </div>
                    <div className="d-flex align-items-center gap-3 flex-shrink-0">
                      <span className="fw-bold tabular-nums" style={{ fontSize: '0.85rem', color: '#047857' }}>
                        {formatBRL(valor)}
                      </span>
                      <button
                        type="button"
                        className="btn btn-sm p-0 d-inline-flex align-items-center justify-content-center transition-all"
                        style={{
                          width: '26px',
                          height: '26px',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          color: '#64748b',
                        }}
                        title={`Remover projeto ${p.referencia}`}
                        onClick={() => toggleProjeto(p.id)}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = '#fef2f2';
                          e.currentTarget.style.borderColor = '#fecaca';
                          e.currentTarget.style.color = '#dc2626';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = '#f8fafc';
                          e.currentTarget.style.borderColor = '#e2e8f0';
                          e.currentTarget.style.color = '#64748b';
                        }}
                      >
                        <i className="bi bi-x-lg" style={{ fontSize: '0.7rem' }}></i>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Rodapé Elegante do Card Interno: Total Investido nos Projetos */}
            <div
              className="d-flex align-items-center justify-content-between rounded-3"
              style={{
                padding: '10px 14px',
                backgroundColor: '#f0fdf4',
                border: '1px solid #bbf7d0',
              }}
            >
              <div className="d-flex align-items-center gap-2">
                <i className="bi bi-calculator text-success" style={{ fontSize: '0.9rem' }}></i>
                <span className="fw-semibold" style={{ fontSize: '0.8rem', color: '#166534' }}>
                  Total Investido nos Projetos ({selectedProjects.length}):
                </span>
              </div>
              <span className="fw-bold tabular-nums" style={{ fontSize: '0.92rem', color: '#15803d' }}>
                {formatBRL(totalInvestido)}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export const MelhoriasProcesso = () => {
  const { showContextMenu } = useContextMenu();
  const [melhorias, setMelhorias] = useState<Melhoria[]>([]);
  const [projetosInfra, setProjetosInfra] = useState<ProjetoInfra[]>([]);
  const [busca, setBusca] = useState('');
  const [filtroStatus, setFiltroStatus] = useState('Todos');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: 'danger' | 'warning' | 'info';
    onConfirm: () => void | Promise<void>;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => { }
  });
  const [melhoriaEditando, setMelhoriaEditando] = useState<Melhoria | null>(null);

  // Form state
  const [form, setForm] = useState<{
    setor_recebedor: string;
    titulo: string;
    descricao: string;
    tem_projeto_vinculado: boolean;
    gabarito_referencia: string;
    projetos_ids: number[];
    custo_adicional: number;
    custo_implementacao: number;
    ganho_estimado: number;
    tipo_impacto: string;
    status: string;
    data_registro: string;
    periodicidade_ganho: 'Única' | 'Mensal' | 'Anual';
  }>({
    setor_recebedor: '',
    titulo: '',
    descricao: '',
    tem_projeto_vinculado: false,
    gabarito_referencia: '',
    projetos_ids: [],
    custo_adicional: 0,
    custo_implementacao: 0,
    ganho_estimado: 0,
    tipo_impacto: 'Redução de Custo',
    status: 'Em Estudo',
    data_registro: new Date().toISOString().split('T')[0],
    periodicidade_ganho: 'Anual'
  });

  const todosProjetosDisponiveis = useMemo(() => {
    const mapa = new Map<number, ProjetoInfra>();
    projetosInfra.forEach(p => mapa.set(Number(p.id), p));
    if (melhoriaEditando?.projetos_vinculados) {
      melhoriaEditando.projetos_vinculados.forEach(pv => {
        const idNum = Number(pv.id);
        if (!mapa.has(idNum)) {
          mapa.set(idNum, {
            id: idNum,
            referencia: pv.referencia,
            titulo: pv.titulo,
            status_atual: pv.status_atual,
            valor_imobilizado: pv.valor_imobilizado,
            custo_material: pv.custo_material,
            custo_mao_obra: pv.custo_mao_obra
          });
        }
      });
    }
    return Array.from(mapa.values());
  }, [projetosInfra, melhoriaEditando]);

  const projetosSelecionados = useMemo(() => {
    return todosProjetosDisponiveis.filter(p => form.projetos_ids.map(Number).includes(Number(p.id)));
  }, [todosProjetosDisponiveis, form.projetos_ids]);

  // Enriquecimento de todas as melhorias com seus respectivos projetos vinculados e custos calculados
  const melhoriasResolvidas = useMemo(() => {
    const mapaProjetos = new Map<number, ProjetoInfra>();
    projetosInfra.forEach(p => mapaProjetos.set(Number(p.id), p));

    return melhorias.map(m => {
      let links: ProjetoVinculado[] = [];

      if (Array.isArray(m.projetos_vinculados) && m.projetos_vinculados.length > 0) {
        links = m.projetos_vinculados.map(pv => {
          const atualizado = mapaProjetos.get(Number(pv.id));
          return atualizado
            ? {
              id: Number(atualizado.id),
              referencia: atualizado.referencia,
              titulo: atualizado.titulo,
              status_atual: atualizado.status_atual,
              custo_material: Number(atualizado.custo_material) || 0,
              custo_mao_obra: Number(atualizado.custo_mao_obra) || 0,
              valor_imobilizado: Number(atualizado.valor_imobilizado) || 0,
            }
            : {
              ...pv,
              id: Number(pv.id),
              valor_imobilizado: Number(pv.valor_imobilizado) || 0,
            };
        });
      } else if (Array.isArray(m.projetos_ids) && m.projetos_ids.length > 0) {
        links = m.projetos_ids
          .map(id => mapaProjetos.get(Number(id)))
          .filter((p): p is ProjetoInfra => Boolean(p))
          .map(p => ({
            id: Number(p.id),
            referencia: p.referencia,
            titulo: p.titulo,
            status_atual: p.status_atual,
            custo_material: Number(p.custo_material) || 0,
            custo_mao_obra: Number(p.custo_mao_obra) || 0,
            valor_imobilizado: Number(p.valor_imobilizado) || 0,
          }));
      } else if (m.projeto_melhoria_id && mapaProjetos.has(Number(m.projeto_melhoria_id))) {
        const p = mapaProjetos.get(Number(m.projeto_melhoria_id))!;
        links = [{
          id: Number(p.id),
          referencia: p.referencia,
          titulo: p.titulo,
          status_atual: p.status_atual,
          custo_material: Number(p.custo_material) || 0,
          custo_mao_obra: Number(p.custo_mao_obra) || 0,
          valor_imobilizado: Number(p.valor_imobilizado) || 0,
        }];
      } else {
        const refTexto = String(m.gabarito_referencia || m.ativo_projeto_referencia || m.ativo_vinculado_referencia || '').trim();
        if (refTexto) {
          const refs = refTexto.split(',').map(r => r.trim().toLowerCase()).filter(Boolean);
          const encontrados = projetosInfra.filter(p =>
            refs.includes(String(p.referencia || '').trim().toLowerCase()) ||
            refs.includes(String(p.titulo || '').trim().toLowerCase())
          );
          links = encontrados.map(p => ({
            id: Number(p.id),
            referencia: p.referencia,
            titulo: p.titulo,
            status_atual: p.status_atual,
            custo_material: Number(p.custo_material) || 0,
            custo_mao_obra: Number(p.custo_mao_obra) || 0,
            valor_imobilizado: Number(p.valor_imobilizado) || 0,
          }));
        }
      }

      const somaProjetos = links.reduce((acc, p) => acc + (Number(p.valor_imobilizado) || 0), 0);
      const custoBanco = Number(m.custo_implementacao) || 0;
      let custoAdic = Number(m.custo_adicional) || 0;
      if (links.length > 0 && m.custo_adicional === undefined && custoBanco > somaProjetos) {
        custoAdic = Math.max(0, Number((custoBanco - somaProjetos).toFixed(2)));
      }

      const custoEfetivo = links.length > 0
        ? ((somaProjetos + custoAdic) > 0 ? (somaProjetos + custoAdic) : custoBanco)
        : custoBanco;

      return {
        ...m,
        projetos_vinculados: links,
        projetos_ids: links.map(p => Number(p.id)),
        custo_projetos: somaProjetos,
        custo_adicional: custoAdic,
        custo_implementacao: custoEfetivo,
        ganho_estimado: Number(m.ganho_estimado) || 0,
        tem_projeto_vinculado: links.length > 0 || Boolean(m.tem_projeto_vinculado),
      };
    });
  }, [melhorias, projetosInfra]);

  const custoTotalProjetos = useMemo(() => {
    return projetosSelecionados.reduce((sum, p) => sum + (Number(p.valor_imobilizado) || 0), 0);
  }, [projetosSelecionados]);

  const custoInvestimentoEfetivo = useMemo(() => {
    if (form.projetos_ids.length > 0) {
      return custoTotalProjetos + (Number(form.custo_adicional) || 0);
    }
    return Number(form.custo_implementacao) || 0;
  }, [form.projetos_ids.length, custoTotalProjetos, form.custo_adicional, form.custo_implementacao]);

  const ganhoAnualProjetado = useMemo(() => {
    const ganho = Number(form.ganho_estimado) || 0;
    if (form.periodicidade_ganho === 'Mensal') return ganho * 12;
    return ganho;
  }, [form.ganho_estimado, form.periodicidade_ganho]);

  const saldoLiquidoAnual = useMemo(() => {
    return ganhoAnualProjetado - custoInvestimentoEfetivo;
  }, [ganhoAnualProjetado, custoInvestimentoEfetivo]);

  const multiplicadorRoi = useMemo(() => {
    if (custoInvestimentoEfetivo <= 0) return null;
    return ganhoAnualProjetado / custoInvestimentoEfetivo;
  }, [ganhoAnualProjetado, custoInvestimentoEfetivo]);

  useEffect(() => {
    carregarDados();
  }, []);

  // Bloqueio do Scroll do Fundo (Scroll Bleeding) quando o Modal está aberto
  useEffect(() => {
    if (isModalOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }
    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [isModalOpen]);

  const carregarDados = async () => {
    try {
      const [resMelhorias, resProjetos] = await Promise.all([
        fetch('http://localhost:3000/api/melhorias'),
        fetch('http://localhost:3000/api/projetos-melhoria')
      ]);

      if (resMelhorias.ok) {
        const data = await resMelhorias.json();
        setMelhorias(data);
      }
      if (resProjetos.ok) {
        const dataProjetos = await resProjetos.json();
        setProjetosInfra(dataProjetos);
      }
    } catch (err) {
      console.error('Erro ao carregar dados:', err);
    }
  };

  const copiarReferencia = (ref?: string | null) => {
    const limpo = ref?.trim();
    if (!limpo) return;
    navigator.clipboard.writeText(limpo)
      .then(() => toast.success(`Referência "${limpo}" copiada!`))
      .catch(() => toast.error('Não foi possível copiar a referência.'));
  };

  const abrirModal = (m?: Melhoria) => {
    if (m) {
      setMelhoriaEditando(m);
      let pIds: number[] = [];
      if (Array.isArray(m.projetos_vinculados) && m.projetos_vinculados.length > 0) {
        pIds = m.projetos_vinculados.map(p => Number(p.id));
      } else if (Array.isArray(m.projetos_ids) && m.projetos_ids.length > 0) {
        pIds = m.projetos_ids.map(Number);
      } else if (m.projeto_melhoria_id) {
        pIds = [Number(m.projeto_melhoria_id)];
      } else if (m.gabarito_referencia) {
        const refs = m.gabarito_referencia.split(',').map(r => r.trim().toLowerCase());
        const matches = todosProjetosDisponiveis.filter(p =>
          refs.includes(p.referencia.toLowerCase()) ||
          refs.includes(p.titulo.toLowerCase())
        );
        if (matches.length > 0) pIds = matches.map(p => Number(p.id));
      }

      setForm({
        setor_recebedor: m.setor_recebedor || '',
        titulo: m.titulo || '',
        descricao: m.descricao || '',
        tem_projeto_vinculado: pIds.length > 0 || Boolean(m.tem_projeto_vinculado),
        gabarito_referencia: m.gabarito_referencia || '',
        projetos_ids: pIds,
        custo_adicional: Number(m.custo_adicional) || 0,
        custo_implementacao: Number(m.custo_implementacao) || 0,
        ganho_estimado: Number(m.ganho_estimado) || 0,
        tipo_impacto: m.tipo_impacto || 'Redução de Custo',
        status: m.status || 'Em Estudo',
        data_registro: m.data_registro ? m.data_registro.substring(0, 10) : new Date().toISOString().split('T')[0],
        periodicidade_ganho: m.periodicidade_ganho || 'Anual'
      });
    } else {
      setMelhoriaEditando(null);
      setForm({
        setor_recebedor: '',
        titulo: '',
        descricao: '',
        tem_projeto_vinculado: false,
        gabarito_referencia: '',
        projetos_ids: [],
        custo_adicional: 0,
        custo_implementacao: 0,
        ganho_estimado: 0,
        tipo_impacto: 'Redução de Custo',
        status: 'Em Estudo',
        data_registro: new Date().toISOString().split('T')[0],
        periodicidade_ganho: 'Anual'
      });
    }
    setIsModalOpen(true);
  };

  const salvarMelhoria = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!form.setor_recebedor?.trim()) {
      toast.error('Por favor, informe o setor recebedor.');
      return;
    }
    if (!form.titulo?.trim()) {
      toast.error('Por favor, informe o título da melhoria.');
      return;
    }
    if (!form.descricao?.trim()) {
      toast.error('Por favor, informe a descrição detalhada.');
      return;
    }

    const url = melhoriaEditando ? `http://localhost:3000/api/melhorias/${melhoriaEditando.id}` : 'http://localhost:3000/api/melhorias';
    const method = melhoriaEditando ? 'PUT' : 'POST';

    try {
      const refsSelecionadas = projetosSelecionados.map(p => p.referencia).join(', ');
      const payload: any = {
        ...form,
        projetos_ids: form.projetos_ids,
        projeto_melhoria_id: form.projetos_ids.length > 0 ? form.projetos_ids[0] : null,
        gabarito_referencia: form.projetos_ids.length > 0 ? refsSelecionadas : null,
        custo_adicional: Number(form.custo_adicional) || 0,
        custo_implementacao: custoInvestimentoEfetivo,
        tem_projeto_vinculado: form.projetos_ids.length > 0,
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (res.ok) {
        setIsModalOpen(false);
        await carregarDados();
        toast.success(melhoriaEditando ? 'Melhoria atualizada com sucesso!' : 'Melhoria cadastrada com sucesso!');
      } else {
        const errorData = await res.json();
        toast.error(`Erro: ${errorData.error || 'Falha ao salvar'}`);
      }
    } catch (err) {
      console.error(err);
      toast.error('Erro de conexão ao salvar melhoria.');
    }
  };

  const deletarMelhoria = (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Excluir Melhoria de Processo',
      message: 'Tem certeza que deseja excluir esta melhoria? Esta ação não poderá ser desfeita.',
      confirmText: 'Sim, Excluir',
      type: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`http://localhost:3000/api/melhorias/${id}`, { method: 'DELETE' });
          if (res.ok) {
            toast.success('Melhoria excluída com sucesso.');
            carregarDados();
          } else {
            toast.error('Erro ao excluir.');
          }
        } catch (err) {
          console.error(err);
          toast.error('Erro de conexão ao excluir.');
        }
      }
    });
  };

  const atualizarStatus = async (id: number, novoStatus: string) => {
    try {
      const res = await fetch(`http://localhost:3000/api/melhorias/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: novoStatus })
      });
      if (res.ok) {
        toast.success(`Status atualizado para "${novoStatus}"!`);
        carregarDados();
      } else {
        toast.error('Erro ao atualizar status.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Erro de conexão ao atualizar status.');
    }
  };

  const abrirMenuMelhoria = (event: React.MouseEvent<HTMLElement>, melhoria: Melhoria) => {
    event.stopPropagation();
    const nextStatus = getProximaEtapaMelhoria(melhoria.status);
    const refs = (melhoria.projetos_vinculados || []).map(project => project.referencia).filter(Boolean);
    const items: ContextMenuItem[] = [
      { sectionTitle: melhoria.titulo || 'Melhoria de Processo' },
      { label: 'Editar Melhoria', icon: <i className="bi bi-pencil" />, onClick: () => abrirModal(melhoria) },
      { label: nextStatus ? `Avançar para ${nextStatus.proximo}` : 'Avançar Status', icon: <i className="bi bi-arrow-right" />, disabled: !nextStatus, onClick: () => nextStatus && void atualizarStatus(melhoria.id, nextStatus.proximo) },
      ...(refs.length ? [{ label: 'Copiar Projeto Vinculado', icon: <i className="bi bi-clipboard" />, onClick: () => copiarReferencia(refs.join(', ')) }] : []),
      { divider: true },
      { label: 'Excluir Melhoria', icon: <i className="bi bi-trash" />, variant: 'danger', onClick: () => deletarMelhoria(melhoria.id) },
    ];
    showContextMenu(event, items);
  };

  // Filtragem por busca (base para contadores das abas)
  const melhoriasPorBusca = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return melhoriasResolvidas;
    return melhoriasResolvidas.filter(m => {
      const matchProjetos = (m.projetos_vinculados || []).some(p =>
        String(p.referencia || '').toLowerCase().includes(termo) ||
        String(p.titulo || '').toLowerCase().includes(termo)
      );
      return (
        String(m.titulo || '').toLowerCase().includes(termo) ||
        String(m.descricao || '').toLowerCase().includes(termo) ||
        String(m.setor_recebedor || '').toLowerCase().includes(termo) ||
        String(m.setor_responsavel || '').toLowerCase().includes(termo) ||
        String(m.tipo_impacto || '').toLowerCase().includes(termo) ||
        String(m.gabarito_referencia || '').toLowerCase().includes(termo) ||
        String(m.status || '').toLowerCase().includes(termo) ||
        matchProjetos
      );
    });
  }, [melhoriasResolvidas, busca]);

  const melhoriasFiltradas = useMemo(() => {
    if (filtroStatus === 'Todos') return melhoriasPorBusca;
    if (filtroStatus === 'Implementado') {
      return melhoriasPorBusca.filter(m => m.status === 'Implementado' || m.status === 'Concluído' || m.status === 'Finalizado');
    }
    return melhoriasPorBusca.filter(m => m.status === filtroStatus);
  }, [melhoriasPorBusca, filtroStatus]);

  const opcoesFiltroStatus = useMemo(() => ([
    { value: 'Todos', label: 'Todos', badge: <span className="hc-tab-count">{melhoriasPorBusca.length}</span> },
    { value: 'Em Estudo', label: 'Em Estudo', badge: <span className="hc-tab-count">{melhoriasPorBusca.filter(m => m.status === 'Em Estudo').length}</span> },
    { value: 'Em Andamento', label: 'Em Andamento', badge: <span className="hc-tab-count">{melhoriasPorBusca.filter(m => m.status === 'Em Andamento').length}</span> },
    { value: 'Implementado', label: 'Implementado', badge: <span className="hc-tab-count">{melhoriasPorBusca.filter(m => m.status === 'Implementado' || m.status === 'Concluído' || m.status === 'Finalizado').length}</span> },
    { value: 'Cancelado', label: 'Cancelado', badge: <span className="hc-tab-count">{melhoriasPorBusca.filter(m => m.status === 'Cancelado').length}</span> },
  ]), [melhoriasPorBusca]);

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
  };

  const formatDateDisplay = (dString?: string) => {
    if (!dString) return '--/--/----';
    return new Date(dString.split('T')[0] + 'T12:00:00').toLocaleDateString('pt-BR');
  };

  const getImpactIcon = (tipo: string) => {
    switch (tipo) {
      case 'Redução de Custo': return <i className="bi bi-graph-down-arrow flex-shrink-0" style={{ color: '#059669' }}></i>;
      case 'Aumento de Produtividade': return <i className="bi bi-lightning-fill flex-shrink-0" style={{ color: '#d97706' }}></i>;
      case 'Segurança / Ergonomia': return <i className="bi bi-shield-fill-check flex-shrink-0" style={{ color: '#2563eb' }}></i>;
      case 'Qualidade': return <i className="bi bi-star-fill flex-shrink-0" style={{ color: '#0284c7' }}></i>;
      default: return <i className="bi bi-bar-chart-fill flex-shrink-0" style={{ color: '#475569' }}></i>;
    }
  };

  const handleCustoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/\D/g, '');
    const numericValue = parseInt(rawValue, 10) / 100;
    setForm(prev => ({
      ...prev,
      custo_implementacao: isNaN(numericValue) ? 0 : numericValue
    }));
  };

  const handleCustoAdicionalChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/\D/g, '');
    const numericValue = parseInt(rawValue, 10) / 100;
    setForm(prev => ({
      ...prev,
      custo_adicional: isNaN(numericValue) ? 0 : numericValue
    }));
  };

  const handleGanhoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value.replace(/\D/g, '');
    const numericValue = parseInt(rawValue, 10) / 100;
    if (isNaN(numericValue)) {
      setForm({ ...form, ganho_estimado: 0 });
    } else {
      setForm({ ...form, ganho_estimado: numericValue });
    }
  };

  return (
    <div
      className="container-fluid hc-module-shell"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        minHeight: 0,
        overflow: 'hidden',
        paddingTop: '16px',
        paddingRight: '24px',
        paddingBottom: 0,
        paddingLeft: '28px',
        gap: '12px',
        boxSizing: 'border-box',
      }}
      onContextMenu={(event) => showContextMenu(event, [
        { sectionTitle: 'Melhorias de Processo' },
        { label: '+ Nova Melhoria', icon: <i className="bi bi-plus-lg" />, onClick: () => abrirModal() },
        { label: 'Limpar Filtros', icon: <i className="bi bi-funnel" />, onClick: () => { setBusca(''); setFiltroStatus('Todos'); } },
      ])}
    >
      {/* Cabeçalho */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '12px',
          flexWrap: 'wrap',
          flexShrink: 0,
        }}
      >
        <div>
          <h4 className="fw-bold mb-1" style={{ color: '#0f172a' }}>
            <i className="bi bi-lightbulb-fill me-2" style={{ color: '#d97706' }}></i>
            Melhorias de Processo
          </h4>
          <p className="hc-page-subtitle mb-0">Gestão e acompanhamento de melhorias contínuas, impacto operacional e ROI.</p>
        </div>
        <button
          type="button"
          className="btn btn-primary fw-bold shadow-sm d-flex align-items-center gap-2 px-4 transition-all"
          style={{ borderRadius: '10px' }}
          onClick={() => abrirModal()}
        >
          <i className="bi bi-plus-lg"></i> Nova Melhoria
        </button>
      </div>

      {/* Barra de Busca e Filtros Interativos */}
      <div
        className="hc-filter-card rounded-4"
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          padding: '12px 16px',
          flexShrink: 0,
        }}
      >
        <div className="position-relative">
          <i className="bi bi-search position-absolute" style={{ top: '50%', left: '14px', transform: 'translateY(-50%)', color: '#475569' }}></i>
          <input
            type="text"
            className="form-control hc-search-input shadow-none rounded-3"
            placeholder="Pesquisar por título, setor alvo, categoria de impacto ou projeto de infraestrutura vinculado..."
            style={{
              paddingLeft: '42px',
              paddingRight: busca ? '105px' : '16px',
              paddingTop: '8px',
              paddingBottom: '8px',
              fontSize: '0.92rem',
            }}
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
          {busca && (
            <button
              type="button"
              className="hc-search-clear"
              onClick={() => setBusca('')}
              title="Limpar pesquisa"
            >
              <i className="bi bi-x-lg"></i>
              <span>Limpar</span>
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
            paddingTop: '10px',
            borderTop: '1px solid #cbd5e1',
          }}
        >
          <SlidingTabs
            value={filtroStatus}
            onChange={setFiltroStatus}
            options={opcoesFiltroStatus}
          />

          <div className="d-flex align-items-center gap-3 ms-auto">
            {(busca || filtroStatus !== 'Todos') && (
              <button
                type="button"
                className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
                style={{ color: '#1d4ed8', fontSize: '0.8rem' }}
                onClick={() => {
                  setBusca('');
                  setFiltroStatus('Todos');
                }}
              >
                <i className="bi bi-arrow-counterclockwise me-1"></i>Limpar filtros
              </button>
            )}
            <div className="small fw-bold tabular-nums" style={{ color: '#334155' }}>
              {melhoriasFiltradas.length} melhoria(s) encontrada(s)
            </div>
          </div>
        </div>
      </div>

      {/* Tabela Principal Proporcional */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* Cabeçalho da Tabela Fixo Acima da Lista Rolável */}
        <div style={{ flexShrink: 0, paddingRight: '14px' }}>
          <div
            className="hc-list-header text-uppercase hc-grid-melhorias"
            style={{ position: 'static', paddingTop: '2px', paddingBottom: '8px' }}
          >
            <div>Título & Data</div>
            <div>Setor Alvo</div>
            <div>Categoria</div>
            <div>Vínculo</div>
            <div>Financeiro (ROI)</div>
            <div className="text-center">Status Atual</div>
            <div className="text-center">Ações</div>
          </div>
        </div>

        {/* Lista Rolável Aproveitando 100% da Altura Restante */}
        <div
          className="custom-scrollbar"
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            overflowY: isModalOpen ? 'hidden' : 'auto',
            overflowX: 'hidden',
            scrollbarGutter: 'stable',
            gap: '0.65rem',
            paddingTop: '2px',
            paddingRight: '8px',
            paddingBottom: '16px',
            overscrollBehavior: 'contain',
          }}
        >

          {melhoriasFiltradas.length === 0 ? (
            <div className="bg-white rounded-4 p-5 text-center shadow-sm" style={{ border: '1px solid #cbd5e1' }}>
              <i className="bi bi-lightbulb fs-1" style={{ color: '#64748b' }}></i>
              <h6 className="fw-bold mt-3 mb-1" style={{ color: '#0f172a' }}>Nenhuma melhoria encontrada nesta categoria</h6>
              <p className="small mb-3" style={{ color: '#475569' }}>Tente ajustar a pesquisa, selecionar outro status ou cadastre uma nova melhoria.</p>
              <button type="button" className="btn btn-primary btn-sm fw-bold shadow-sm px-3 rounded-3" onClick={() => abrirModal()}>
                <i className="bi bi-plus-lg me-1"></i> Nova Melhoria
              </button>
            </div>
          ) : (
            melhoriasFiltradas.map(m => {
              const hexColor = getStatusMelhoriaHex(m.status);
              const freqLabel = m.periodicidade_ganho === 'Única' ? 'única' : (m.periodicidade_ganho === 'Mensal' ? 'mês' : 'ano');

              return (
                <div
                  key={m.id}
                  className="rounded-4 hc-row-card flex-shrink-0"
                  style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                  onClick={() => abrirModal(m)}
                  onContextMenu={(event) => abrirMenuMelhoria(event, m)}
                >
                  <div className="hc-grid-melhorias">
                    {/* Título & Data */}
                    <div className="d-flex flex-column justify-content-center">
                      <div className="fw-bold text-truncate" style={{ fontSize: '0.93rem', color: '#0f172a' }} title={m.titulo || ''}>
                        {m.titulo || 'Melhoria sem título'}
                      </div>
                      <span className="tabular-nums text-truncate mt-1" style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                        <i className="bi bi-calendar-event me-1 text-primary"></i>
                        {formatDateDisplay(m.data_registro)}
                      </span>
                    </div>

                    {/* Setor Alvo */}
                    <div className="d-flex flex-column justify-content-center">
                      <span className="fw-bold text-truncate" style={{ fontSize: '0.88rem', color: '#1e293b' }} title={m.setor_recebedor || ''}>
                        {m.setor_recebedor || 'Não informado'}
                      </span>
                      <span className="text-truncate" style={{ fontSize: '0.74rem', color: '#475569', fontWeight: 600 }}>
                        Setor beneficiado
                      </span>
                    </div>

                    {/* Categoria */}
                    <div className="d-flex align-items-center">
                      <span
                        className="d-inline-flex align-items-center gap-1 px-2.5 py-1 rounded-pill mw-100"
                        style={{
                          backgroundColor: '#f8fafc',
                          border: '1px solid #cbd5e1',
                          color: '#1e293b',
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          padding: '0.28rem 0.65rem',
                        }}
                        title={m.tipo_impacto || ''}
                      >
                        {getImpactIcon(m.tipo_impacto)}
                        <span className="text-truncate">{m.tipo_impacto || 'Geral'}</span>
                      </span>
                    </div>

                    {/* Vínculo */}
                    <div className="d-flex align-items-center">
                      {(() => {
                        const links = m.projetos_vinculados || [];
                        if (links.length === 1) {
                          const p = links[0];
                          const tooltipTitle = `Projeto vinculado: ${p.referencia} - ${p.titulo} | Investimento: ${formatCurrency(p.valor_imobilizado || 0)}`;
                          return (
                            <button
                              type="button"
                              className="hc-ref-pill tabular-nums"
                              title={tooltipTitle}
                              onClick={(e) => {
                                e.stopPropagation();
                                copiarReferencia(p.referencia);
                              }}
                            >
                              <i className="bi bi-diagram-3-fill text-primary"></i>
                              <span className="text-truncate">{p.referencia}</span>
                              <i className="bi bi-copy hc-copy-icon"></i>
                            </button>
                          );
                        }

                        if (links.length > 1) {
                          const tooltipList = `${links.length} projetos vinculados:\n` + links.map(p => `• ${p.referencia}: ${p.titulo} (${formatCurrency(p.valor_imobilizado || 0)})`).join('\n');
                          return (
                            <div className="d-flex align-items-center gap-1 flex-wrap" title={tooltipList}>
                              <span
                                className="badge rounded-pill bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 d-inline-flex align-items-center gap-1"
                                style={{ fontSize: '0.74rem', fontWeight: 700, padding: '0.24rem 0.55rem' }}
                              >
                                <i className="bi bi-diagram-3-fill"></i>
                                <span>{links.length} projetos</span>
                              </span>
                              {links.slice(0, 2).map(p => (
                                <button
                                  key={p.id}
                                  type="button"
                                  className="hc-ref-pill tabular-nums"
                                  style={{ padding: '0.18rem 0.42rem', fontSize: '0.72rem' }}
                                  title={`Copiar referência ${p.referencia}`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    copiarReferencia(p.referencia);
                                  }}
                                >
                                  <span>{p.referencia}</span>
                                  <i className="bi bi-copy hc-copy-icon"></i>
                                </button>
                              ))}
                              {links.length > 2 && (
                                <span className="text-muted fw-bold" style={{ fontSize: '0.68rem' }}>
                                  +{links.length - 2}
                                </span>
                              )}
                            </div>
                          );
                        }

                        // Fallback para caso legado com gabarito_referencia ou ativo_projeto_referencia
                        const refFallback = (m.gabarito_referencia || m.ativo_projeto_referencia || '').trim();
                        if (m.tem_projeto_vinculado && refFallback) {
                          return (
                            <button
                              type="button"
                              className="hc-ref-pill tabular-nums"
                              title={`Referência vinculada: ${refFallback}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                copiarReferencia(refFallback);
                              }}
                            >
                              <i className="bi bi-link-45deg text-primary"></i>
                              <span className="text-truncate">{refFallback}</span>
                              <i className="bi bi-copy hc-copy-icon"></i>
                            </button>
                          );
                        }

                        return (
                          <span
                            className="d-inline-flex align-items-center gap-1.5 px-2.5 py-1 rounded-2"
                            style={{ backgroundColor: '#f8fafc', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.74rem', fontWeight: 600 }}
                            title="Melhoria sem projetos vinculados (investimento lançado diretamente)"
                          >
                            <i className="bi bi-dash-circle text-muted"></i>
                            <span>Sem projeto</span>
                          </span>
                        );
                      })()}
                    </div>

                    {/* Financeiro (ROI) */}
                    <div className="d-flex flex-column justify-content-center" style={{ gap: '2px' }}>
                      {m.ganho_estimado > 0 ? (
                        <span className="tabular-nums text-truncate fw-bold" style={{ fontSize: '0.84rem', color: '#047857' }} title={`Economia: ${formatCurrency(m.ganho_estimado)} / ${freqLabel}`}>
                          <i className="bi bi-arrow-up-right-circle-fill me-1" style={{ color: '#059669' }}></i>
                          Eco: {formatCurrency(m.ganho_estimado)} <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#334155' }}>/ {freqLabel}</span>
                        </span>
                      ) : (m.custo_implementacao > 0 || (m.projetos_vinculados && m.projetos_vinculados.length > 0)) ? (
                        <span className="tabular-nums text-truncate fw-medium" style={{ fontSize: '0.75rem', color: '#64748b' }} title="Economia estimada ainda não informada">
                          <i className="bi bi-arrow-up-right-circle me-1 text-muted"></i>
                          Eco: R$ 0,00 <span style={{ fontSize: '0.7rem' }}>/ {freqLabel}</span>
                        </span>
                      ) : null}

                      {m.custo_implementacao > 0 ? (
                        <span
                          className="tabular-nums text-truncate fw-bold"
                          style={{ fontSize: '0.78rem', color: '#b91c1c' }}
                          title={
                            m.projetos_vinculados && m.projetos_vinculados.length > 0
                              ? `Investimento total: ${formatCurrency(m.custo_implementacao)} (Composto por ${m.projetos_vinculados.length} projeto(s): ${m.projetos_vinculados.map(p => `${p.referencia}: ${formatCurrency(p.valor_imobilizado || 0)}`).join(', ')}${m.custo_adicional ? ` + ${formatCurrency(m.custo_adicional)} adicionais` : ''})`
                              : `Investimento direto: ${formatCurrency(m.custo_implementacao)}`
                          }
                        >
                          <i className="bi bi-arrow-down-right-circle-fill me-1" style={{ color: '#dc2626' }}></i>
                          Inv: {formatCurrency(m.custo_implementacao)}
                          {m.projetos_vinculados && m.projetos_vinculados.length > 0 && (
                            <span className="badge bg-light text-secondary border ms-1" style={{ fontSize: '0.64rem', padding: '0.12rem 0.35rem' }}>
                              {m.projetos_vinculados.length} {m.projetos_vinculados.length === 1 ? 'proj.' : 'projs.'}
                            </span>
                          )}
                        </span>
                      ) : (m.ganho_estimado > 0 || (m.projetos_vinculados && m.projetos_vinculados.length > 0)) ? (
                        <span
                          className="tabular-nums text-truncate fw-semibold"
                          style={{ fontSize: '0.76rem', color: '#64748b' }}
                          title={
                            m.projetos_vinculados && m.projetos_vinculados.length > 0
                              ? `Investimento dos projetos: R$ 0,00 (${m.projetos_vinculados.length} projeto(s) vinculado(s) sem custos lançados)`
                              : 'Sem investimento / custo de implementação lançado'
                          }
                        >
                          <i className="bi bi-arrow-down-right-circle me-1 text-muted"></i>
                          Inv: R$ 0,00
                          {m.projetos_vinculados && m.projetos_vinculados.length > 0 && (
                            <span className="badge bg-light text-secondary border ms-1" style={{ fontSize: '0.64rem', padding: '0.12rem 0.35rem' }}>
                              {m.projetos_vinculados.length} proj.
                            </span>
                          )}
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.78rem', color: '#64748b', fontWeight: 600 }}>
                          Inv: R$ 0,00
                        </span>
                      )}
                    </div>

                    {/* Status Atual Interativo */}
                    <SelectStatusMelhoria m={m} onChangeStatus={atualizarStatus} />

                    {/* Ações Rápidas */}
                    <div className="d-flex justify-content-center" onClick={(e) => e.stopPropagation()}>
                      <div className="hc-quick-actions">
                        <button
                          type="button"
                          className="hc-quick-btn hc-quick-btn--edit"
                          title="Editar melhoria"
                          onClick={() => abrirModal(m)}
                        >
                          <i className="bi bi-pencil-square"></i>
                        </button>
                        <button
                          type="button"
                          className="hc-quick-btn hc-quick-btn--delete"
                          title="Excluir melhoria"
                          onClick={() => deletarMelhoria(m.id)}
                        >
                          <i className="bi bi-trash"></i>
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* MODAL DE CADASTRO / EDIÇÃO (MODERN SAAS DESIGN) */}
      <ModalWrapper
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        className="modal-content bg-white border-0 shadow-lg rounded-4 hc-form-modal d-flex flex-column overflow-hidden"
        style={{
          width: 'min(94vw, 860px)',
          maxWidth: '860px',
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'slideDownControl 0.2s ease-out',
        }}
      >
        {/* Cabeçalho Fixo do Modal */}
        <div
          className="app-modal-header d-flex align-items-center justify-content-between bg-white flex-shrink-0"
          style={{ padding: '18px 28px', borderBottom: '1px solid #e2e8f0', flexShrink: 0 }}
        >
          <div className="d-flex align-items-center gap-3">
            <div
              className="d-flex align-items-center justify-content-center flex-shrink-0"
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                backgroundColor: '#fef3c7',
                border: '1px solid #fde68a',
                color: '#d97706',
              }}
            >
              <i className="bi bi-lightbulb-fill fs-5"></i>
            </div>
            <div>
              <h5 className="mb-0 fw-bold" style={{ color: '#0f172a', fontSize: '1.1rem', letterSpacing: '-0.01em' }}>
                {melhoriaEditando ? 'Editar Melhoria' : 'Nova Melhoria de Processo'}
              </h5>
              <span style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 500 }}>
                {melhoriaEditando
                  ? `Registro #${melhoriaEditando.id} · Análise de impacto operacional e retorno financeiro`
                  : 'Cadastre os dados básicos, projetos vinculados e retorno sobre o investimento (ROI)'}
              </span>
            </div>
          </div>
          <button
            type="button"
            className="btn-close shadow-none"
            onClick={() => setIsModalOpen(false)}
            aria-label="Fechar"
          ></button>
        </div>

        {/* Corpo do Modal com Scroll Interno */}
        <div
          className="modal-body app-modal-body app-modal-scroll custom-scrollbar"
          style={{
            padding: '24px 28px',
            overflowY: 'auto',
            flex: '1 1 auto',
            minHeight: 0,
            backgroundColor: '#ffffff',
          }}
        >
          <form id="formMelhoria" onSubmit={salvarMelhoria}>
            <div className="d-flex flex-column" style={{ gap: '20px' }}>
              {/* 1. SEÇÃO SUPERIOR: DADOS BÁSICOS */}
              <div>
                <div className="row g-3">
                  <div className="col-md-3">
                    <label
                      className="form-label text-uppercase fw-bold mb-1"
                      style={{ fontSize: '0.75rem', letterSpacing: '0.04em', color: '#475569' }}
                    >
                      Setor Alvo *
                    </label>
                    <input
                      type="text"
                      className="form-control rounded-3"
                      style={{ height: '38px', minHeight: '38px', borderRadius: '10px', borderColor: '#e2e8f0', fontSize: '13px' }}
                      required
                      value={form.setor_recebedor}
                      onChange={e => setForm({ ...form, setor_recebedor: e.target.value })}
                      placeholder="Ex: Solda, Montagem..."
                    />
                  </div>

                  <div className="col-md-6">
                    <label
                      className="form-label text-uppercase fw-bold mb-1"
                      style={{ fontSize: '0.75rem', letterSpacing: '0.04em', color: '#475569' }}
                    >
                      Título da Melhoria *
                    </label>
                    <input
                      type="text"
                      className="form-control rounded-3"
                      style={{ height: '38px', minHeight: '38px', borderRadius: '10px', borderColor: '#e2e8f0', fontSize: '13px' }}
                      required
                      value={form.titulo}
                      onChange={e => setForm({ ...form, titulo: e.target.value })}
                      placeholder="Resumo objetivo da melhoria..."
                    />
                  </div>

                  <div className="col-md-3">
                    <label
                      className="form-label text-uppercase fw-bold mb-1"
                      style={{ fontSize: '0.75rem', letterSpacing: '0.04em', color: '#475569' }}
                    >
                      Data do Registro *
                    </label>
                    <DatePickerField
                      value={form.data_registro}
                      onChange={(isoDate) => setForm({ ...form, data_registro: isoDate })}
                      required={true}
                      allowClear={false}
                      placeholder="dd/mm/aaaa"
                      accentColor="#2563eb"
                      placement="bottom-end"
                    />
                  </div>

                  <div className="col-md-8">
                    <label
                      className="form-label text-uppercase fw-bold mb-1"
                      style={{ fontSize: '0.75rem', letterSpacing: '0.04em', color: '#475569' }}
                    >
                      Descrição Detalhada *
                    </label>
                    <textarea
                      className="form-control rounded-3"
                      rows={2}
                      required
                      style={{ minHeight: '84px', borderColor: '#cbd5e1', fontSize: '0.9rem', resize: 'vertical' }}
                      value={form.descricao}
                      onChange={e => setForm({ ...form, descricao: e.target.value })}
                      placeholder="Descreva o cenário anterior, a solução aplicada e os ganhos operacionais..."
                    ></textarea>
                  </div>

                  <div className="col-md-4 d-flex flex-column">
                    <label
                      className="form-label text-uppercase fw-bold mb-1"
                      style={{ fontSize: '0.75rem', letterSpacing: '0.04em', color: '#475569' }}
                    >
                      Tipo de Impacto
                    </label>
                    <div className="d-flex flex-column justify-content-between flex-grow-1" style={{ gap: '8px' }}>
                      <FormCustomSelect
                        value={form.tipo_impacto || 'Redução de Custo'}
                        options={['Redução de Custo', 'Aumento de Produtividade', 'Segurança / Ergonomia', 'Qualidade']}
                        onChange={val => setForm({ ...form, tipo_impacto: String(val) })}
                      />
                      <div
                        className="d-flex align-items-center gap-2 rounded-3 px-3 py-1"
                        style={{
                          minHeight: '34px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          fontSize: '0.75rem',
                          color: '#64748b',
                        }}
                      >
                        {getImpactIcon(form.tipo_impacto || 'Redução de Custo')}
                        <span className="text-truncate">Classificação principal para consolidação no BI</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* 2. SEÇÃO: PROJETOS DE MELHORIA / INFRAESTRUTURA VINCULADOS */}
              <div
                className="rounded-4"
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  padding: '18px 20px',
                }}
              >
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div className="d-flex align-items-center gap-2">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-2"
                      style={{ width: '28px', height: '28px', backgroundColor: '#eff6ff', color: '#2563eb' }}
                    >
                      <i className="bi bi-diagram-3-fill" style={{ fontSize: '0.88rem' }}></i>
                    </span>
                    <div>
                      <h6
                        className="mb-0 fw-bold text-uppercase"
                        style={{ color: '#0f172a', fontSize: '0.76rem', letterSpacing: '0.04em' }}
                      >
                        Projetos de Melhoria / Infraestrutura Vinculados
                      </h6>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Vincule 0, 1 ou múltiplos projetos para somar o investimento automaticamente
                      </span>
                    </div>
                  </div>
                  <span
                    className="badge rounded-pill"
                    style={{
                      backgroundColor: form.projetos_ids.length > 0 ? '#eff6ff' : '#ffffff',
                      color: form.projetos_ids.length > 0 ? '#1d4ed8' : '#64748b',
                      border: `1px solid ${form.projetos_ids.length > 0 ? '#bfdbfe' : '#cbd5e1'}`,
                      fontSize: '0.74rem',
                      fontWeight: 700,
                      padding: '0.35rem 0.7rem',
                    }}
                  >
                    {form.projetos_ids.length === 0
                      ? '0 projetos vinculados'
                      : `${form.projetos_ids.length} projeto(s) vinculado(s)`}
                  </span>
                </div>

                <SelectProjetosMelhoria
                  projetos={todosProjetosDisponiveis}
                  selectedIds={form.projetos_ids}
                  onChange={(ids) => setForm(prev => ({
                    ...prev,
                    projetos_ids: ids,
                    tem_projeto_vinculado: ids.length > 0
                  }))}
                />
              </div>

              {/* 3. SEÇÃO: ANÁLISE FINANCEIRA & RETORNO (ROI) */}
              <div
                className="rounded-4"
                style={{
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  padding: '18px 20px',
                }}
              >
                <div className="d-flex align-items-center justify-content-between mb-3">
                  <div className="d-flex align-items-center gap-2">
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-2"
                      style={{ width: '28px', height: '28px', backgroundColor: '#ecfdf5', color: '#059669' }}
                    >
                      <i className="bi bi-currency-dollar" style={{ fontSize: '0.92rem' }}></i>
                    </span>
                    <div>
                      <h6
                        className="mb-0 fw-bold text-uppercase"
                        style={{ color: '#0f172a', fontSize: '0.76rem', letterSpacing: '0.04em' }}
                      >
                        Análise Financeira & Retorno sobre o Investimento (ROI)
                      </h6>
                      <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                        Entradas de custos e economia projetada vs. consolidação anualizada de retorno
                      </span>
                    </div>
                  </div>
                </div>

                {/* Grid de 4 Colunas Alinhadas para as Entradas (Inputs) */}
                <div className="row g-3 align-items-end">
                  {/* Coluna 1: Custo dos Projetos (Read-only) */}
                  <div className="col-md-3">
                    <label
                      className="form-label text-uppercase fw-bold mb-1 d-flex align-items-center text-nowrap"
                      style={{ fontSize: '0.7rem', letterSpacing: '0.03em', color: '#475569', height: '20px', lineHeight: '20px' }}
                    >
                      <span>Custo Projetos ({form.projetos_ids.length})</span>
                    </label>
                    <div className="position-relative">
                      <span
                        className="position-absolute top-50 translate-middle-y ms-3 fw-bold"
                        style={{ zIndex: 10, color: '#64748b', fontSize: '0.82rem' }}
                      >
                        R$
                      </span>
                      <input
                        type="text"
                        disabled
                        className="form-control rounded-3 fw-bold tabular-nums text-end pe-3"
                        style={{
                          height: '38px',
                          minHeight: '38px',
                          paddingLeft: '2.4rem',
                          backgroundColor: '#f1f5f9',
                          borderColor: '#cbd5e1',
                          color: '#0f172a',
                          fontSize: '0.88rem',
                        }}
                        value={custoTotalProjetos.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                      />
                    </div>
                  </div>

                  {/* Coluna 2: Outros Custos / Custo Direto (Input Editável) */}
                  <div className="col-md-3">
                    <label
                      className="form-label text-uppercase fw-bold mb-1 d-flex align-items-center text-nowrap"
                      style={{ fontSize: '0.7rem', letterSpacing: '0.03em', color: '#475569', height: '20px', lineHeight: '20px' }}
                    >
                      {form.projetos_ids.length > 0 ? 'Outros Custos (R$)' : 'Custo Direto (R$)'}
                    </label>
                    <div className="position-relative">
                      <span
                        className="position-absolute top-50 translate-middle-y ms-3 fw-bold"
                        style={{ zIndex: 10, color: '#475569', fontSize: '0.82rem' }}
                      >
                        R$
                      </span>
                      <input
                        type="text"
                        className="form-control rounded-3 tabular-nums text-end pe-3 fw-semibold"
                        style={{
                          height: '38px',
                          minHeight: '38px',
                          paddingLeft: '2.4rem',
                          borderColor: '#cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#0f172a',
                          fontSize: '0.88rem',
                        }}
                        value={
                          form.projetos_ids.length > 0
                            ? (form.custo_adicional || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
                            : (form.custo_implementacao || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })
                        }
                        onChange={form.projetos_ids.length > 0 ? handleCustoAdicionalChange : handleCustoChange}
                        onFocus={(e) => { const len = e.target.value.length; e.target.setSelectionRange(len, len); }}
                        onClick={(e) => { const len = (e.target as HTMLInputElement).value.length; (e.target as HTMLInputElement).setSelectionRange(len, len); }}
                      />
                    </div>
                  </div>

                  {/* Coluna 3: Ganho Gerado (R$) */}
                  <div className="col-md-3">
                    <label
                      className="form-label text-uppercase fw-bold mb-1 d-flex align-items-center text-nowrap"
                      style={{ fontSize: '0.7rem', letterSpacing: '0.03em', color: '#475569', height: '20px', lineHeight: '20px' }}
                    >
                      <span>Ganho Gerado (R$)</span>
                    </label>
                    <div className="position-relative">
                      <span
                        className="position-absolute top-50 translate-middle-y ms-3 fw-bold"
                        style={{ zIndex: 10, color: '#059669', fontSize: '0.82rem' }}
                      >
                        R$
                      </span>
                      <input
                        type="text"
                        className="form-control rounded-3 tabular-nums text-end pe-3 fw-bold"
                        style={{
                          height: '38px',
                          minHeight: '38px',
                          paddingLeft: '2.4rem',
                          borderColor: '#cbd5e1',
                          backgroundColor: '#ffffff',
                          color: '#047857',
                          fontSize: '0.88rem',
                        }}
                        value={(form.ganho_estimado || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        onChange={handleGanhoChange}
                        onFocus={(e) => { const len = e.target.value.length; e.target.setSelectionRange(len, len); }}
                        onClick={(e) => { const len = (e.target as HTMLInputElement).value.length; (e.target as HTMLInputElement).setSelectionRange(len, len); }}
                      />
                    </div>
                  </div>

                  {/* Coluna 4: Período / Frequência do Ganho */}
                  <div className="col-md-3">
                    <label
                      className="form-label text-uppercase fw-bold mb-1 d-flex align-items-center text-nowrap"
                      style={{ fontSize: '0.7rem', letterSpacing: '0.03em', color: '#475569', height: '20px', lineHeight: '20px' }}
                    >
                      <span>Período do Ganho</span>
                    </label>
                    <FormCustomSelect
                      value={form.periodicidade_ganho || 'Anual'}
                      options={['Única', 'Mensal', 'Anual']}
                      onChange={val => setForm(prev => ({ ...prev, periodicidade_ganho: String(val) as Melhoria['periodicidade_ganho'] }))}
                    />
                  </div>
                </div>

                {/* Painel Inferior de RESULTADO (Dashboard KPI Card) */}
                <div
                  className="rounded-3 mt-3"
                  style={{
                    padding: '14px 18px',
                    backgroundColor: saldoLiquidoAnual >= 0 ? '#f0fdf4' : '#fef2f2',
                    border: `1px solid ${saldoLiquidoAnual >= 0 ? '#bbf7d0' : '#fecaca'}`,
                  }}
                >
                  <div className="row g-3 align-items-center">
                    {/* KPI 1: Total Investido */}
                    <div className="col-md-4" style={{ borderRight: '1px solid rgba(15, 23, 42, 0.08)' }}>
                      <div className="d-flex align-items-center" style={{ height: '18px' }}>
                        <span
                          className="text-uppercase fw-bold text-nowrap"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em', color: '#64748b' }}
                        >
                          Total Investido (Custo)
                        </span>
                      </div>
                      <div className="d-flex align-items-center gap-2 mt-1" style={{ height: '26px' }}>
                        <span className="fw-bold tabular-nums" style={{ fontSize: '1.08rem', color: '#0f172a', lineHeight: 1 }}>
                          {formatCurrency(custoInvestimentoEfetivo)}
                        </span>
                      </div>
                    </div>

                    {/* KPI 2: Retorno Anual Projetado */}
                    <div className="col-md-4" style={{ borderRight: '1px solid rgba(15, 23, 42, 0.08)' }}>
                      <div className="d-flex align-items-center" style={{ height: '18px' }}>
                        <span
                          className="text-uppercase fw-bold text-nowrap"
                          style={{ fontSize: '0.68rem', letterSpacing: '0.04em', color: '#64748b' }}
                        >
                          Retorno Projetado (Anual)
                        </span>
                      </div>
                      <div className="d-flex align-items-center gap-2 mt-1" style={{ height: '26px' }}>
                        <span className="fw-bold tabular-nums" style={{ fontSize: '1.08rem', color: '#047857', lineHeight: 1 }}>
                          {formatCurrency(ganhoAnualProjetado)}
                        </span>
                      </div>
                    </div>

                    {/* KPI 3: Saldo Líquido Anual & Multiplicador ROI */}
                    <div className="col-md-4">
                      <div className="d-flex align-items-center" style={{ height: '18px' }}>
                        <span
                          className="text-uppercase fw-bold text-nowrap"
                          style={{
                            fontSize: '0.68rem',
                            letterSpacing: '0.04em',
                            color: saldoLiquidoAnual >= 0 ? '#166534' : '#991b1b',
                          }}
                        >
                          Saldo Líquido Anual
                        </span>
                      </div>
                      <div className="d-flex align-items-center justify-content-between gap-2 mt-1" style={{ height: '26px' }}>
                        <span
                          className={`fw-bold tabular-nums ${saldoLiquidoAnual >= 0 ? 'text-success' : 'text-danger'}`}
                          style={{ fontSize: '1.08rem', lineHeight: 1 }}
                        >
                          {formatCurrency(saldoLiquidoAnual)}
                        </span>
                        <span
                          className="badge rounded-pill tabular-nums"
                          style={{
                            backgroundColor: saldoLiquidoAnual >= 0 ? '#dcfce7' : '#fee2e2',
                            color: saldoLiquidoAnual >= 0 ? '#15803d' : '#b91c1c',
                            border: `1px solid ${saldoLiquidoAnual >= 0 ? '#86efac' : '#fca5a5'}`,
                            fontSize: '0.68rem',
                            fontWeight: 700,
                            padding: '0.25rem 0.55rem',
                          }}
                        >
                          {multiplicadorRoi !== null ? `${multiplicadorRoi.toFixed(1)}x ROI` : 'Sem custo'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </form>
        </div>

        {/* Rodapé Fixo do Modal */}
        <div
          className="app-modal-footer d-flex align-items-center justify-content-end gap-2 flex-shrink-0"
          style={{
            padding: '16px 28px',
            backgroundColor: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="btn bg-white px-4 py-2 rounded-3 fw-bold"
            onClick={() => setIsModalOpen(false)}
            style={{ border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.86rem' }}
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="formMelhoria"
            className="btn btn-primary px-4 py-2 rounded-3 fw-bold shadow-sm d-inline-flex align-items-center gap-2"
            style={{ fontSize: '0.86rem' }}
          >
            <i className="bi bi-floppy-fill"></i>
            {melhoriaEditando ? 'Salvar Alterações' : 'Cadastrar Melhoria'}
          </button>
        </div>
      </ModalWrapper>

      <ConfirmModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmText={confirmDialog.confirmText}
        cancelText={confirmDialog.cancelText}
        type={confirmDialog.type}
        onConfirm={confirmDialog.onConfirm}
        onCancel={() => setConfirmDialog(prev => ({ ...prev, isOpen: false }))}
      />
    </div>
  );
};
