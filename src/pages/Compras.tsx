import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import toast from 'react-hot-toast';

import { Compra, ModalCompra } from '../components/ModalCompra';
import { OP, ModalOp } from '../components/ModalOp';
import { ConfirmModal } from '../components/ConfirmModal';
import { SlidingTabs } from '../components/SlidingTabs';
import { useContextMenu, type ContextMenuItem } from '../components/ContextMenuContext';

const getStatusCompraHex = (status?: string) => {
  switch (status) {
    case 'Pendente': return '#d97706';
    case 'Em Aprovação': return '#0284c7';
    case 'Aprovada': return '#0d9488';
    case 'Concluída': return '#16a34a';
    case 'Cancelada':
    case 'Cancelado': return '#dc2626';
    default: return '#475569';
  }
};

const getStatusOpHex = (status?: string) => {
  switch (status) {
    case 'Pendente': return '#d97706';
    case 'Em Andamento': return '#0284c7';
    case 'Finalizado':
    case 'Concluído': return '#16a34a';
    case 'Cancelado': return '#dc2626';
    default: return '#475569';
  }
};

const StatusPortalDropdown: React.FC<{
  value: string;
  options: string[];
  getColorHex: (status?: string) => string;
  onSelect: (newStatus: string) => void;
}> = ({ value, options, getColorHex, onSelect }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLDivElement>(null);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number; width: number } | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!dropdownRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  React.useLayoutEffect(() => {
    if (!isOpen || !triggerRef.current) return;

    const updatePosition = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;

      const menuWidth = Math.max(rect.width, 168);
      const menuHeight = options.length * 38 + 10;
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
  }, [isOpen, options.length]);

  const hexColor = getColorHex(value);

  return (
    <div className="d-flex justify-content-center" ref={triggerRef} onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="hc-status-btn"
        style={{ backgroundColor: hexColor }}
        title="Clique para alterar o status rapidamente"
        onClick={() => setIsOpen(open => !open)}
      >
        <span>{value || options[0]}</span>
        <i className="bi bi-chevron-expand" style={{ fontSize: '0.68rem', opacity: 0.9 }}></i>
      </button>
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
          {options.map(opt => {
            const isSelected = value === opt;
            const dotColor = getColorHex(opt);
            return (
              <div
                key={opt}
                className={`hc-status-dropdown-item ${isSelected ? 'hc-status-dropdown-item--active' : ''}`}
                onClick={() => {
                  onSelect(opt);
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

export const Compras = () => {
  const { showContextMenu } = useContextMenu();
  const [abaAtiva, setAbaAtiva] = useState<'compras' | 'ops'>('compras');

  // Estados para as listas
  const [compras, setCompras] = useState<Compra[]>([]);
  const [ops, setOps] = useState<OP[]>([]);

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
    onConfirm: () => {}
  });

  // Estados de filtros
  const [busca, setBusca] = useState('');
  const [filtroStatusCompra, setFiltroStatusCompra] = useState('Todos');
  const [filtroStatusOp, setFiltroStatusOp] = useState('Todos');

  // Estados de modais e edição
  const [isModalCompraOpen, setIsModalCompraOpen] = useState(false);
  const [isModalOpOpen, setIsModalOpOpen] = useState(false);
  const [compraEditando, setCompraEditando] = useState<Compra | null>(null);
  const [opEditando, setOpEditando] = useState<OP | null>(null);

  // Estados de edição inline
  const [editingCell, setEditingCell] = useState<{ id: number; field: string } | null>(null);
  const [editingValue, setEditingValue] = useState('');

  // Formulário Compra
  const [formCompra, setFormCompra] = useState<Partial<Compra>>({
    data_solicitacao: '', oc_enviada: '', descricao: '', setor_destino: '',
    data_envio_aprovacao: '', data_aprovacao: '', data_oc_recebida: '', status: 'Pendente'
  });

  // Formulário OP
  const [formOp, setFormOp] = useState<Partial<OP>>({
    lote: '', descricao: '', referencia: '', data_solicitacao: '', status: 'Pendente'
  });

  useEffect(() => {
    carregarDados();
  }, []);

  const carregarDados = async () => {
    try {
      const resC = await fetch('http://localhost:3000/api/compras');
      if (resC.ok) {
        const dataC = await resC.json();
        setCompras(dataC);
      } else {
        console.error('Falha ao carregar compras', resC.status);
      }

      const resO = await fetch('http://localhost:3000/api/ops');
      if (resO.ok) {
        const dataO = await resO.json();
        setOps(dataO);
      } else {
        console.error('Falha ao carregar ops', resO.status);
      }
    } catch (err) {
      console.error('Erro de conexão ao carregar dados:', err);
    }
  };

  const copiarTexto = (valor?: string | null, rotulo = 'Código') => {
    const limpo = valor?.trim();
    if (!limpo) return;
    navigator.clipboard.writeText(limpo)
      .then(() => toast.success(`${rotulo} "${limpo}" copiado!`))
      .catch(() => toast.error('Não foi possível copiar para a área de transferência.'));
  };

  const formatDate = (dateString?: string) => {
    if (!dateString) return '--/--/----';
    const normalized = dateString.includes('T') ? dateString : `${dateString}T12:00:00`;
    const date = new Date(normalized);
    if (isNaN(date.getTime())) return '--/--/----';
    return date.toLocaleDateString('pt-BR');
  };

  const atualizarStatusCompra = async (c: Compra, novoStatus: string) => {
    const updates: Record<string, unknown> = { status: novoStatus };
    const today = new Date().toISOString().split('T')[0];

    if (novoStatus === 'Em Aprovação' && !c.data_envio_aprovacao) {
      updates.data_envio_aprovacao = today;
    }
    if (novoStatus === 'Aprovada' && !c.data_aprovacao) {
      updates.data_aprovacao = today;
    }
    if (novoStatus === 'Concluída' && !c.data_oc_recebida) {
      updates.data_oc_recebida = today;
    }
    try {
      const res = await fetch(`http://localhost:3000/api/compras/${c.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...c, ...updates })
      });
      if (res.ok) carregarDados();
      else toast.error('Erro ao atualizar status da compra');
    } catch (err) {
      console.error(err);
      toast.error('Erro de conexão ao atualizar status');
    }
  };

  const atualizarStatusOp = async (id: number, novoStatus: string) => {
    try {
      const res = await fetch(`http://localhost:3000/api/ops/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: novoStatus })
      });
      if (res.ok) carregarDados();
      else toast.error('Erro ao atualizar status da OP');
    } catch (err) {
      console.error(err);
      toast.error('Erro de conexão ao atualizar status');
    }
  };

  const salvarEdicaoInlineCompra = async (id: number, campo: string) => {
    const finalValue = editingValue === '' ? null : editingValue;
    try {
      const res = await fetch(`http://localhost:3000/api/compras/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [campo]: finalValue })
      });
      if (res.ok) {
        setEditingCell(null);
        carregarDados();
      } else {
        toast.error('Erro ao salvar edição inline');
      }
    } catch (err) {
      console.error(err);
      toast.error('Erro de rede ao salvar edição inline');
    }
  };

  const renderInlineEdit = (item: Compra, campo: 'data_solicitacao' | 'oc_enviada', isDate = false, isDelayed = false) => {
    const isEditing = editingCell?.id === item.id && editingCell?.field === campo;
    if (isEditing) {
      return (
        <input
          type={isDate ? 'date' : 'text'}
          autoFocus
          className="form-control form-control-sm shadow-sm"
          value={isDate && editingValue ? editingValue.substring(0, 10) : editingValue}
          onChange={e => setEditingValue(e.target.value)}
          onBlur={() => salvarEdicaoInlineCompra(item.id, campo)}
          onKeyDown={e => {
            if (e.key === 'Enter') salvarEdicaoInlineCompra(item.id, campo);
            if (e.key === 'Escape') setEditingCell(null);
          }}
          style={{
            width: '100%',
            maxWidth: isDate ? '124px' : '132px',
            fontSize: '0.8rem',
            fontWeight: 700,
            border: '1.5px solid #2563eb',
            color: '#0f172a',
            borderRadius: '0.45rem',
            padding: '0.2rem 0.45rem',
          }}
        />
      );
    }

    const val = item[campo];
    if (!val) {
      const label = campo === 'oc_enviada' ? '+ Vincular OC' : '+ Informar data';
      return (
        <button
          type="button"
          className="hc-inline-trigger hc-inline-trigger--empty"
          title="Clique para editar rapidamente"
          onClick={() => {
            setEditingCell({ id: item.id, field: campo });
            setEditingValue('');
          }}
        >
          <span>{label}</span>
        </button>
      );
    }

    if (campo === 'oc_enviada') {
      return (
        <div className="d-inline-flex align-items-center gap-1 mw-100">
          <button
            type="button"
            className="hc-ref-pill tabular-nums"
            title="Clique para editar o número da OC"
            onClick={() => {
              setEditingCell({ id: item.id, field: campo });
              setEditingValue(String(val));
            }}
          >
            <i className="bi bi-hash text-primary"></i>
            <span className="text-truncate">{val}</span>
            <i className="bi bi-pencil hc-copy-icon"></i>
          </button>
          <button
            type="button"
            className="btn btn-sm p-0 d-inline-flex align-items-center justify-content-center flex-shrink-0"
            style={{ width: '24px', height: '24px', borderRadius: '6px', border: '1px solid #cbd5e1', backgroundColor: '#f8fafc', color: '#475569' }}
            title="Copiar número da OC"
            onClick={(e) => {
              e.stopPropagation();
              copiarTexto(String(val), 'OC');
            }}
          >
            <i className="bi bi-copy" style={{ fontSize: '0.68rem' }}></i>
          </button>
        </div>
      );
    }

    return (
      <button
        type="button"
        className="hc-inline-trigger tabular-nums"
        style={isDelayed ? { borderColor: '#fca5a5', backgroundColor: '#fef2f2', color: '#dc2626' } : undefined}
        title={isDelayed ? 'Pendente há mais de 5 dias · Clique para alterar a data' : 'Clique para alterar a data'}
        onClick={() => {
          setEditingCell({ id: item.id, field: campo });
          setEditingValue(String(val));
        }}
      >
        <i className={`bi ${isDelayed ? 'bi-exclamation-circle-fill text-danger' : 'bi-calendar-event text-primary'}`}></i>
        <span>{formatDate(val)}</span>
      </button>
    );
  };

  // Filtragem por busca (base para contadores das abas)
  const comprasPorBusca = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return compras;
    return compras.filter(c =>
      String(c.descricao || '').toLowerCase().includes(termo) ||
      String(c.oc_enviada || '').toLowerCase().includes(termo) ||
      String(c.setor_destino || '').toLowerCase().includes(termo) ||
      String(c.status || '').toLowerCase().includes(termo)
    );
  }, [compras, busca]);

  const opsPorBusca = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    if (!termo) return ops;
    return ops.filter(o =>
      String(o.descricao || '').toLowerCase().includes(termo) ||
      String(o.lote || '').toLowerCase().includes(termo) ||
      String(o.referencia || '').toLowerCase().includes(termo) ||
      String(o.status || '').toLowerCase().includes(termo)
    );
  }, [ops, busca]);

  const comprasFiltradas = useMemo(() => {
    if (filtroStatusCompra === 'Todos') return comprasPorBusca;
    return comprasPorBusca.filter(c => (c.status || 'Pendente') === filtroStatusCompra);
  }, [comprasPorBusca, filtroStatusCompra]);

  const opsFiltradas = useMemo(() => {
    if (filtroStatusOp === 'Todos') return opsPorBusca;
    return opsPorBusca.filter(o => (o.status || 'Pendente') === filtroStatusOp);
  }, [opsPorBusca, filtroStatusOp]);

  const opcoesAbaPrincipal = useMemo(() => ([
    {
      value: 'compras' as const,
      label: 'Solicitações de Compra',
      icon: 'bi-cart3',
      badge: <span className="hc-tab-count">{comprasPorBusca.length}</span>,
    },
    {
      value: 'ops' as const,
      label: 'OPs Solicitadas',
      icon: 'bi-clipboard2-check',
      badge: <span className="hc-tab-count">{opsPorBusca.length}</span>,
    },
  ]), [comprasPorBusca.length, opsPorBusca.length]);

  const opcoesFiltroCompra = useMemo(() => ([
    { value: 'Todos', label: 'Todos', badge: <span className="hc-tab-count">{comprasPorBusca.length}</span> },
    { value: 'Pendente', label: 'Pendente', badge: <span className="hc-tab-count">{comprasPorBusca.filter(c => (c.status || 'Pendente') === 'Pendente').length}</span> },
    { value: 'Em Aprovação', label: 'Em Aprovação', badge: <span className="hc-tab-count">{comprasPorBusca.filter(c => c.status === 'Em Aprovação').length}</span> },
    { value: 'Aprovada', label: 'Aprovada', badge: <span className="hc-tab-count">{comprasPorBusca.filter(c => c.status === 'Aprovada').length}</span> },
    { value: 'Concluída', label: 'Concluída', badge: <span className="hc-tab-count">{comprasPorBusca.filter(c => c.status === 'Concluída').length}</span> },
  ]), [comprasPorBusca]);

  const opcoesFiltroOp = useMemo(() => ([
    { value: 'Todos', label: 'Todos', badge: <span className="hc-tab-count">{opsPorBusca.length}</span> },
    { value: 'Pendente', label: 'Pendente', badge: <span className="hc-tab-count">{opsPorBusca.filter(o => (o.status || 'Pendente') === 'Pendente').length}</span> },
    { value: 'Em Andamento', label: 'Em Andamento', badge: <span className="hc-tab-count">{opsPorBusca.filter(o => o.status === 'Em Andamento').length}</span> },
    { value: 'Finalizado', label: 'Finalizado', badge: <span className="hc-tab-count">{opsPorBusca.filter(o => o.status === 'Finalizado').length}</span> },
  ]), [opsPorBusca]);

  // ================= SALVAR COMPRA =================
  const salvarCompra = async (e: React.FormEvent, formVal: Partial<Compra>) => {
    e.preventDefault();
    const url = compraEditando ? `http://localhost:3000/api/compras/${compraEditando.id}` : 'http://localhost:3000/api/compras';
    const method = compraEditando ? 'PUT' : 'POST';

    const payload = { ...formVal };
    (['data_solicitacao', 'data_envio_aprovacao', 'data_aprovacao', 'data_oc_recebida'] as const).forEach(field => {
      if (payload[field] === '') {
        (payload as Record<string, unknown>)[field] = null;
      }
    });

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setIsModalCompraOpen(false);
        carregarDados();
      } else {
        toast.error('Erro ao salvar solicitação de compra.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Erro de rede ao salvar solicitação.');
    }
  };

  const deletarCompra = (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Excluir Solicitação de Compra',
      message: 'Tem certeza que deseja excluir esta solicitação de compra? Esta ação não pode ser desfeita.',
      confirmText: 'Sim, Excluir',
      type: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`http://localhost:3000/api/compras/${id}`, { method: 'DELETE' });
          if (res.ok) {
            toast.success('Solicitação excluída com sucesso.');
            carregarDados();
          } else {
            toast.error('Erro ao deletar compra.');
          }
        } catch (err) {
          console.error(err);
          toast.error('Erro de rede ao deletar compra.');
        }
      }
    });
  };

  const abrirModalCompra = (compra?: Compra) => {
    if (compra) {
      setCompraEditando(compra);
      setFormCompra({
        ...compra,
        data_solicitacao: compra.data_solicitacao ? compra.data_solicitacao.substring(0, 10) : '',
        data_envio_aprovacao: compra.data_envio_aprovacao ? compra.data_envio_aprovacao.substring(0, 10) : '',
        data_aprovacao: compra.data_aprovacao ? compra.data_aprovacao.substring(0, 10) : '',
        data_oc_recebida: compra.data_oc_recebida ? compra.data_oc_recebida.substring(0, 10) : ''
      });
    } else {
      setCompraEditando(null);
      setFormCompra({ data_solicitacao: new Date().toISOString().substring(0, 10), status: 'Pendente' });
    }
    setIsModalCompraOpen(true);
  };

  // ================= SALVAR OP =================
  const salvarOp = async (e: React.FormEvent, formVal: Partial<OP>) => {
    e.preventDefault();
    const url = opEditando ? `http://localhost:3000/api/ops/${opEditando.id}` : 'http://localhost:3000/api/ops';
    const method = opEditando ? 'PUT' : 'POST';

    const payload = { ...formVal };
    if (payload.data_solicitacao === '') (payload as Record<string, unknown>).data_solicitacao = null;

    try {
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (res.ok) {
        setIsModalOpOpen(false);
        carregarDados();
      } else {
        toast.error('Erro ao salvar OP.');
      }
    } catch (err) {
      console.error(err);
      toast.error('Erro de rede ao salvar OP.');
    }
  };

  const deletarOp = (id: number) => {
    setConfirmDialog({
      isOpen: true,
      title: 'Excluir Ordem de Produção (OP)',
      message: 'Tem certeza que deseja excluir esta OP? Esta ação não pode ser desfeita.',
      confirmText: 'Sim, Excluir',
      type: 'danger',
      onConfirm: async () => {
        setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        try {
          const res = await fetch(`http://localhost:3000/api/ops/${id}`, { method: 'DELETE' });
          if (res.ok) {
            toast.success('OP excluída com sucesso.');
            carregarDados();
          } else {
            toast.error('Erro ao deletar OP.');
          }
        } catch (err) {
          console.error(err);
          toast.error('Erro de rede ao deletar OP.');
        }
      }
    });
  };

  const abrirModalOp = (op?: OP) => {
    if (op) {
      setOpEditando(op);
      setFormOp({
        ...op,
        data_solicitacao: op.data_solicitacao ? op.data_solicitacao.substring(0, 10) : ''
      });
    } else {
      setOpEditando(null);
      setFormOp({ data_solicitacao: new Date().toISOString().substring(0, 10), status: 'Pendente' });
    }
    setIsModalOpOpen(true);
  };

  const abrirMenuCompra = (event: React.MouseEvent<HTMLElement>, compra: Compra) => {
    event.stopPropagation();
    const items: ContextMenuItem[] = [
      { sectionTitle: `Solicitação de Compra #${compra.id}` },
      { label: 'Editar Registro', icon: <i className="bi bi-pencil" />, onClick: () => abrirModalCompra(compra) },
      { label: 'Copiar Nº OC', icon: <i className="bi bi-clipboard" />, onClick: () => copiarTexto(compra.oc_enviada, 'Nº OC'), disabled: !compra.oc_enviada?.trim() },
      ...(compra.status === 'Pendente'
        ? [{ label: 'Marcar como Concluída', icon: <i className="bi bi-check2-circle" />, onClick: () => void atualizarStatusCompra(compra, 'Concluída') }]
        : []),
      { divider: true },
      { label: 'Excluir Registro', icon: <i className="bi bi-trash" />, variant: 'danger', onClick: () => deletarCompra(compra.id) },
    ];
    showContextMenu(event, items);
  };

  const abrirMenuOp = (event: React.MouseEvent<HTMLElement>, op: OP) => {
    event.stopPropagation();
    const items: ContextMenuItem[] = [
      { sectionTitle: `OP ${op.lote?.trim() || `#${op.id}`}` },
      { label: 'Editar Registro', icon: <i className="bi bi-pencil" />, onClick: () => abrirModalOp(op) },
      { label: 'Copiar Lote', icon: <i className="bi bi-clipboard" />, onClick: () => copiarTexto(op.lote, 'Lote'), disabled: !op.lote?.trim() },
      ...(op.status === 'Pendente'
        ? [{ label: 'Marcar como Finalizada', icon: <i className="bi bi-check2-circle" />, onClick: () => void atualizarStatusOp(op.id, 'Finalizado') }]
        : []),
      { divider: true },
      { label: 'Excluir Registro', icon: <i className="bi bi-trash" />, variant: 'danger', onClick: () => deletarOp(op.id) },
    ];
    showContextMenu(event, items);
  };

  const filtroStatusAtual = abaAtiva === 'compras' ? filtroStatusCompra : filtroStatusOp;
  const totalExibido = abaAtiva === 'compras' ? comprasFiltradas.length : opsFiltradas.length;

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
        { sectionTitle: 'Compras e OPs' },
        { label: '+ Nova Solicitação de Compra', icon: <i className="bi bi-cart-plus" />, onClick: () => abrirModalCompra() },
        { label: '+ Nova OP', icon: <i className="bi bi-clipboard2-plus" />, onClick: () => abrirModalOp() },
        { divider: true },
        { label: `Alternar para ${abaAtiva === 'compras' ? 'OPs' : 'Compras'}`, icon: <i className="bi bi-arrow-left-right" />, onClick: () => setAbaAtiva(abaAtiva === 'compras' ? 'ops' : 'compras') },
        { label: 'Limpar Filtros', icon: <i className="bi bi-funnel" />, onClick: () => { setBusca(''); setFiltroStatusCompra('Todos'); setFiltroStatusOp('Todos'); } },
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
            <i className={`bi ${abaAtiva === 'compras' ? 'bi-cart3 text-primary' : 'bi-clipboard2-check text-primary'} me-2`}></i>
            Controle de Compras e OPs
          </h4>
          <p className="hc-page-subtitle mb-0">
            {abaAtiva === 'compras'
              ? 'Gerenciamento de solicitações de compra, ordens geradas e ciclo de aprovação'
              : 'Acompanhamento de ordens de produção solicitadas, lotes e referências'}
          </p>
        </div>
        <div className="d-flex gap-3">
          <button
            type="button"
            className="btn bg-white fw-bold shadow-sm d-flex align-items-center gap-2 px-4 transition-all"
            style={{ borderRadius: '10px', border: '1px solid #cbd5e1', color: '#1e293b' }}
            onClick={() => abrirModalOp()}
          >
            <i className="bi bi-clipboard2-plus text-primary"></i> Nova OP
          </button>
          <button
            type="button"
            className="btn btn-primary fw-bold shadow-sm d-flex align-items-center gap-2 px-4 transition-all"
            style={{ borderRadius: '10px' }}
            onClick={() => abrirModalCompra()}
          >
            <i className="bi bi-plus-lg"></i> Nova Solicitação de Compra
          </button>
        </div>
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
            placeholder={
              abaAtiva === 'compras'
                ? 'Pesquisar por descrição, OC gerada, setor destino ou status...'
                : 'Pesquisar por lote, referência, descrição do produto ou status...'
            }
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

        <style>{`
          .compras-tabs-scroll::-webkit-scrollbar {
            display: none;
          }
          .compras-compact-tabs {
            gap: 4px !important;
          }
          .compras-compact-tabs button {
            padding: 4px 10px !important;
            font-size: 12px !important;
            gap: 5px !important;
            white-space: nowrap !important;
            line-height: 1.35 !important;
          }
          .compras-compact-tabs .hc-tab-count {
            font-size: 11px !important;
            padding: 1px 6px !important;
            min-width: 18px !important;
            height: auto !important;
            line-height: 1.3 !important;
          }
        `}</style>

        <div
          style={{
            display: 'flex',
            flexWrap: 'nowrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '10px',
            paddingTop: '10px',
            borderTop: '1px solid #cbd5e1',
          }}
        >
          <div
            className="compras-tabs-scroll"
            style={{
              display: 'flex',
              flexWrap: 'nowrap',
              alignItems: 'center',
              gap: '8px',
              minWidth: 0,
              overflowX: 'auto',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
            }}
          >
            <SlidingTabs
              className="compras-compact-tabs"
              value={abaAtiva}
              onChange={setAbaAtiva}
              options={opcoesAbaPrincipal}
            />
            <SlidingTabs
              className="compras-compact-tabs"
              value={filtroStatusAtual}
              onChange={(val) => abaAtiva === 'compras' ? setFiltroStatusCompra(val) : setFiltroStatusOp(val)}
              options={abaAtiva === 'compras' ? opcoesFiltroCompra : opcoesFiltroOp}
            />
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              flexShrink: 0,
            }}
          >
            {(busca || filtroStatusAtual !== 'Todos') && (
              <button
                type="button"
                className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
                style={{
                  color: '#1d4ed8',
                  fontSize: '12px',
                  whiteSpace: 'nowrap',
                  flexShrink: 0,
                }}
                onClick={() => {
                  setBusca('');
                  setFiltroStatusCompra('Todos');
                  setFiltroStatusOp('Todos');
                }}
              >
                <i className="bi bi-arrow-counterclockwise me-1"></i>Limpar
              </button>
            )}
            <div
              className="tabular-nums"
              style={{
                whiteSpace: 'nowrap',
                flexShrink: 0,
                fontSize: '12px',
                fontWeight: 600,
                color: '#475569',
              }}
            >
              {totalExibido} {totalExibido === 1 ? 'registro' : 'registros'}
            </div>
          </div>
        </div>
      </div>

      {/* Tabelas Proporcionais com Cabeçalho Fixo */}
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
          {abaAtiva === 'compras' ? (
            <div
              className="hc-list-header text-uppercase hc-grid-compras"
              style={{ position: 'static', paddingTop: '2px', paddingBottom: '8px' }}
            >
              <div>Data Solic.</div>
              <div>OC Gerada</div>
              <div>Descrição & Setor</div>
              <div>Ciclo de Aprovação</div>
              <div className="text-center">Status Atual</div>
              <div className="text-center">Ações</div>
            </div>
          ) : (
            <div
              className="hc-list-header text-uppercase hc-grid-ops"
              style={{ position: 'static', paddingTop: '2px', paddingBottom: '8px' }}
            >
              <div>Lote</div>
              <div>Referência</div>
              <div>Descrição do Produto</div>
              <div className="text-center">Data Solic.</div>
              <div className="text-center">Status Atual</div>
              <div className="text-center">Ações</div>
            </div>
          )}
        </div>

        {/* Lista Rolável Aproveitando 100% da Altura Restante */}
        <div
          className="custom-scrollbar"
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            overflowX: 'hidden',
            scrollbarGutter: 'stable',
            gap: '0.65rem',
            paddingTop: '2px',
            paddingRight: '8px',
            paddingBottom: '16px',
            overscrollBehavior: 'contain',
          }}
        >
          {abaAtiva === 'compras' ? (
            <>

              {comprasFiltradas.length === 0 ? (
                <div className="bg-white rounded-4 p-5 text-center shadow-sm" style={{ border: '1px solid #cbd5e1' }}>
                  <i className="bi bi-cart-x fs-1" style={{ color: '#64748b' }}></i>
                  <h6 className="fw-bold mt-3 mb-1" style={{ color: '#0f172a' }}>Nenhuma solicitação de compra encontrada</h6>
                  <p className="small mb-3" style={{ color: '#475569' }}>Tente ajustar a pesquisa, alterar o filtro de etapa ou cadastre uma nova solicitação.</p>
                  <button type="button" className="btn btn-primary btn-sm fw-bold shadow-sm px-3 rounded-3" onClick={() => abrirModalCompra()}>
                    <i className="bi bi-plus-lg me-1"></i> Nova Solicitação
                  </button>
                </div>
              ) : (
                comprasFiltradas.map(c => {
                  const isDelayed = c.status === 'Pendente' && Boolean(c.data_solicitacao) && (Date.now() - new Date(c.data_solicitacao).getTime()) / (1000 * 3600 * 24) > 5;
                  const borderColor = isDelayed ? '#ef4444' : getStatusCompraHex(c.status);

                  return (
                    <div
                      key={c.id}
                      className={`rounded-4 hc-row-card flex-shrink-0 ${isDelayed ? 'hc-row-card--delayed' : ''}`}
                      style={{ '--status-color': borderColor, cursor: 'pointer' } as React.CSSProperties}
                      onClick={() => abrirModalCompra(c)}
                      onContextMenu={(event) => abrirMenuCompra(event, c)}
                    >
                      <div className="hc-grid-compras">
                        {/* Data Solicitação (Inline Edit) */}
                        <div className="d-flex flex-column align-items-start justify-content-center" onClick={(e) => e.stopPropagation()}>
                          {renderInlineEdit(c, 'data_solicitacao', true, isDelayed)}
                          {isDelayed && (
                            <span className="mt-1 fw-bold" style={{ fontSize: '0.68rem', color: '#dc2626' }}>
                              +5 dias pendente
                            </span>
                          )}
                        </div>

                        {/* OC Gerada (Inline Edit + Copiar) */}
                        <div className="d-flex flex-column align-items-start justify-content-center" onClick={(e) => e.stopPropagation()}>
                          {renderInlineEdit(c, 'oc_enviada')}
                          {c.data_oc_recebida && (
                            <span className="tabular-nums mt-1 text-truncate w-100" style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                              <i className="bi bi-box-seam me-1 text-success"></i>Rec.: {formatDate(c.data_oc_recebida)}
                            </span>
                          )}
                        </div>

                        {/* Descrição & Setor */}
                        <div className="d-flex flex-column justify-content-center">
                          <div className="fw-bold text-truncate" style={{ fontSize: '0.93rem', color: '#0f172a' }} title={c.descricao || ''}>
                            {c.descricao || 'Solicitação sem descrição'}
                          </div>
                          <div className="text-truncate" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }} title={c.setor_destino || ''}>
                            <i className="bi bi-building me-1 text-primary"></i>
                            {c.setor_destino?.trim() ? c.setor_destino : 'Setor destino não informado'}
                          </div>
                        </div>

                        {/* Ciclo de Aprovação */}
                        <div className="d-flex flex-column justify-content-center" style={{ gap: '2px' }}>
                          <span className="tabular-nums text-truncate" style={{ fontSize: '0.78rem', color: c.data_envio_aprovacao ? '#1e293b' : '#64748b', fontWeight: 600 }}>
                            <i className="bi bi-send me-1 text-primary"></i>
                            Envio: {c.data_envio_aprovacao ? formatDate(c.data_envio_aprovacao) : 'Pendente'}
                          </span>
                          <span className="tabular-nums text-truncate" style={{ fontSize: '0.78rem', color: c.data_aprovacao ? '#047857' : '#64748b', fontWeight: 700 }}>
                            <i className="bi bi-check2-circle me-1" style={{ color: c.data_aprovacao ? '#059669' : '#94a3b8' }}></i>
                            Aprov.: {c.data_aprovacao ? formatDate(c.data_aprovacao) : 'Aguardando'}
                          </span>
                        </div>

                        {/* Status Atual Interativo */}
                        <SelectStatusCompraDropdown c={c} onChangeStatus={atualizarStatusCompra} />

                        {/* Ações Rápidas */}
                        <div className="d-flex justify-content-center" onClick={(e) => e.stopPropagation()}>
                          <div className="hc-quick-actions">
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--edit"
                              title="Editar solicitação de compra"
                              onClick={() => abrirModalCompra(c)}
                            >
                              <i className="bi bi-pencil-square"></i>
                            </button>
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--delete"
                              title="Excluir solicitação de compra"
                              onClick={() => deletarCompra(c.id)}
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
            </>
          ) : (
            <>
              {opsFiltradas.length === 0 ? (
                <div className="bg-white rounded-4 p-5 text-center shadow-sm" style={{ border: '1px solid #cbd5e1' }}>
                  <i className="bi bi-clipboard2-x fs-1" style={{ color: '#64748b' }}></i>
                  <h6 className="fw-bold mt-3 mb-1" style={{ color: '#0f172a' }}>Nenhuma Ordem de Produção encontrada</h6>
                  <p className="small mb-3" style={{ color: '#475569' }}>Tente ajustar a pesquisa, alterar o filtro de status ou crie uma nova OP.</p>
                  <button type="button" className="btn btn-primary btn-sm fw-bold shadow-sm px-3 rounded-3" onClick={() => abrirModalOp()}>
                    <i className="bi bi-plus-lg me-1"></i> Nova OP
                  </button>
                </div>
              ) : (
                opsFiltradas.map(o => {
                  const isDelayed = o.status === 'Pendente' && Boolean(o.data_solicitacao) && (Date.now() - new Date(o.data_solicitacao).getTime()) / (1000 * 3600 * 24) > 5;
                  const borderColor = isDelayed ? '#ef4444' : getStatusOpHex(o.status);

                  return (
                    <div
                      key={o.id}
                      className={`rounded-4 hc-row-card flex-shrink-0 ${isDelayed ? 'hc-row-card--delayed' : ''}`}
                      style={{ '--status-color': borderColor, cursor: 'pointer' } as React.CSSProperties}
                      onClick={() => abrirModalOp(o)}
                      onContextMenu={(event) => abrirMenuOp(event, o)}
                    >
                      <div className="hc-grid-ops">
                        {/* Lote */}
                        <div className="d-flex flex-column align-items-start justify-content-center">
                          {o.lote?.trim() ? (
                            <button
                              type="button"
                              className="hc-ref-pill tabular-nums"
                              title="Clique para copiar o lote"
                              onClick={(e) => {
                                e.stopPropagation();
                                copiarTexto(o.lote, 'Lote');
                              }}
                            >
                              <i className={`bi ${isDelayed ? 'bi-exclamation-circle-fill text-danger' : 'bi-box-seam text-primary'}`}></i>
                              <span className="text-truncate">{o.lote.trim()}</span>
                              <i className="bi bi-copy hc-copy-icon"></i>
                            </button>
                          ) : (
                            <span
                              className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-2"
                              style={{ backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', fontSize: '0.78rem', fontWeight: 700 }}
                            >
                              <i className="bi bi-box-seam"></i>
                              <span>Sem lote</span>
                            </span>
                          )}
                        </div>

                        {/* Referência */}
                        <div className="d-flex flex-column align-items-start justify-content-center">
                          {o.referencia?.trim() ? (
                            <button
                              type="button"
                              className="hc-ref-pill tabular-nums"
                              title="Clique para copiar a referência"
                              onClick={(e) => {
                                e.stopPropagation();
                                copiarTexto(o.referencia, 'Referência');
                              }}
                            >
                              <i className="bi bi-upc-scan text-primary"></i>
                              <span className="text-truncate">{o.referencia.trim()}</span>
                              <i className="bi bi-copy hc-copy-icon"></i>
                            </button>
                          ) : (
                            <span
                              className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-2"
                              style={{ backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', color: '#475569', fontSize: '0.78rem', fontWeight: 700 }}
                            >
                              <i className="bi bi-upc-scan"></i>
                              <span>Sem ref.</span>
                            </span>
                          )}
                        </div>

                        {/* Descrição do Produto */}
                        <div className="d-flex flex-column justify-content-center">
                          <div className="fw-bold text-truncate" style={{ fontSize: '0.93rem', color: '#0f172a' }} title={o.descricao || ''}>
                            {o.descricao || 'OP sem descrição cadastrada'}
                          </div>
                          <div className="text-truncate tabular-nums" style={{ fontSize: '0.76rem', color: isDelayed ? '#dc2626' : '#475569', fontWeight: 600 }}>
                            OP #{o.id}{isDelayed ? ' · Pendente há mais de 5 dias' : ''}
                          </div>
                        </div>

                        {/* Data Solicitação */}
                        <div className="d-flex justify-content-center">
                          <span
                            className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-2 tabular-nums"
                            style={{
                              backgroundColor: isDelayed ? '#fef2f2' : '#f8fafc',
                              border: `1px solid ${isDelayed ? '#fca5a5' : '#cbd5e1'}`,
                              color: isDelayed ? '#dc2626' : '#334155',
                              fontSize: '0.8rem',
                              fontWeight: 700,
                            }}
                          >
                            <i className={`bi ${isDelayed ? 'bi-exclamation-circle-fill' : 'bi-calendar-event text-primary'}`}></i>
                            <span>{formatDate(o.data_solicitacao)}</span>
                          </span>
                        </div>

                        {/* Status Atual Interativo */}
                        <StatusPortalDropdown
                          value={o.status || 'Pendente'}
                          options={['Pendente', 'Em Andamento', 'Finalizado']}
                          getColorHex={getStatusOpHex}
                          onSelect={(novo) => atualizarStatusOp(o.id, novo)}
                        />

                        {/* Ações Rápidas */}
                        <div className="d-flex justify-content-center" onClick={(e) => e.stopPropagation()}>
                          <div className="hc-quick-actions">
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--edit"
                              title="Editar OP"
                              onClick={() => abrirModalOp(o)}
                            >
                              <i className="bi bi-pencil-square"></i>
                            </button>
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--delete"
                              title="Excluir OP"
                              onClick={() => deletarOp(o.id)}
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
            </>
          )}
        </div>
      </div>

      {/* ================= MODAL COMPRAS ================= */}
      <ModalCompra
        isOpen={isModalCompraOpen}
        onClose={() => setIsModalCompraOpen(false)}
        onSave={salvarCompra}
        compraEditando={compraEditando}
        formCompra={formCompra}
        setFormCompra={setFormCompra}
      />

      {/* ================= MODAL OPS ================= */}
      <ModalOp
        isOpen={isModalOpOpen}
        onClose={() => setIsModalOpOpen(false)}
        onSave={salvarOp}
        opEditando={opEditando}
        formOp={formOp}
        setFormOp={setFormOp}
      />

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

const SelectStatusCompraDropdown: React.FC<{
  c: Compra;
  onChangeStatus: (c: Compra, novoStatus: string) => void;
}> = ({ c, onChangeStatus }) => (
  <StatusPortalDropdown
    value={c.status || 'Pendente'}
    options={['Pendente', 'Em Aprovação', 'Aprovada', 'Concluída']}
    getColorHex={getStatusCompraHex}
    onSelect={(novo) => onChangeStatus(c, novo)}
  />
);
