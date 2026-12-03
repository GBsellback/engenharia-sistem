import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFloating, autoUpdate, offset, flip, shift, size, useDismiss, useInteractions } from '@floating-ui/react';
import toast from 'react-hot-toast';
import { eachDayOfInterval, isWeekend } from 'date-fns';
import { formatCurrencyInput, parseCurrencyInput } from '../utils/currency';
import { SlidingTabs } from '../components/SlidingTabs';
import { AirbnbCalendar } from '../components/AirbnbCalendar';
import { IsolatedTimeInput } from '../components/IsolatedTimeInput';
import { StatusBadge } from '../components/StatusBadge';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModalWrapper } from '../components/ModalWrapper';
import { useContextMenu, type ContextMenuItem } from '../components/ContextMenuContext';
import './ApontamentoHoras.css';

const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const diasSemana = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const getStatusColorHex = (status: string | undefined) => {
  switch (status) {
    case 'Projeto': return '#0ea5e9';
    case 'Fabricação':
    case 'Fabricação/Execução':
    case 'Execução': return '#3b82f6';
    case 'Tryout': return '#f59e0b';
    case 'Concluído': return '#10b981';
    default: return '#0ea5e9';
  }
};

const SmartPopover = ({ isOpen, onClose, trigger, children, matchWidth = false, placement = 'bottom-start' }: { isOpen: boolean, onClose: () => void, trigger: React.ReactNode, children: React.ReactNode, matchWidth?: boolean, placement?: any }) => {
  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: (open) => {
      if (!open) onClose();
    },
    placement: placement,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ fallbackPlacements: ['top-start', 'top-end', 'bottom-end', 'top'], padding: 16 }),
      shift({ padding: 16 }),
      matchWidth ? size({
        apply({ rects, elements }) {
          Object.assign(elements.floating.style, {
            width: `${rects.reference.width}px`,
          });
        },
      }) : undefined,
    ].filter(Boolean) as any,
  });

  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  return (
    <>
      <div ref={refs.setReference} {...getReferenceProps()} className="w-100">
        {trigger}
      </div>
      {isOpen && createPortal(
        <div ref={refs.setFloating} style={{ ...floatingStyles, zIndex: 9999 }} {...getFloatingProps()}>
          {children}
        </div>,
        document.body
      )}
    </>
  );
};

type StatusProjeto = 'Projeto' | 'Fabricação/Execução' | 'Concluído';
type CategoriaHoras = 'Projeto' | 'Cadastro' | 'Montagem';

interface ProjetoMelhoria {
  id: number;
  referencia: string;
  titulo: string;
  descricao: string;
  miniatura_url: string | null;
  status_atual: StatusProjeto;
  custo_material: number;
  horas_projeto: number;
  horas_cadastro: number;
  horas_montagem: number;
  horas_total: number;
  custo_mao_obra: number;
  valor_imobilizado: number;
  data_criacao: string;
  data_conclusao?: string | null;
  created_at?: string;
  updated_at?: string;
}

interface ProjetoForm {
  referencia: string;
  titulo: string;
  descricao: string;
  miniatura_url: string;
  custo_material: string;
}

const API = 'http://localhost:3000/api/projetos-melhoria';
const STATUS: StatusProjeto[] = ['Projeto', 'Fabricação/Execução', 'Concluído'];
export const CATEGORIAS: { id: CategoriaHoras; label: string; icon: string }[] = [
  { id: 'Projeto', label: 'Projeto', icon: 'bi-rulers' },
  { id: 'Cadastro', label: 'Cadastro', icon: 'bi-keyboard' },
  { id: 'Montagem', label: 'Montagem', icon: 'bi-fire' }
];
const FORM_VAZIO: ProjetoForm = { referencia: '', titulo: '', descricao: '', miniatura_url: '', custo_material: '0.00' };
const CUSTO_HORA = 60 * 1.4;

const numero = (value: unknown) => Number(value) || 0;
const totalHorasProjeto = (project: ProjetoMelhoria) =>
  numero(project.horas_total);
const moeda = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
const horasHHMM = (value: number) => {
  const minutes = Math.round(numero(value) * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};
const dateInput = () => new Date().toISOString().slice(0, 10);
const dateDisplay = (value: string) => {
  if (!value) return '-';
  const date = new Date(`${value.slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('pt-BR');
};
const calcularHoras = (inicio: string, fim: string) => {
  if (!inicio || !fim) return 0;
  const [ih, im] = inicio.split(':').map(Number);
  const [fh, fm] = fim.split(':').map(Number);
  let minutes = fh * 60 + fm - (ih * 60 + im);
  if (minutes < 0) minutes += 24 * 60;
  return Math.round((minutes / 60) * 100) / 100;
};
const responseError = async (response: Response, fallback: string) => {
  const payload = await response.json().catch(() => null);
  return payload?.error || payload?.erro || fallback;
};

const horaAtual = () => {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
};
const formularioSessaoVazio = () => {
  const hora = horaAtual();
  return { data: dateInput(), inicio: hora, fim: hora, observacao: '' };
};

export const ProjetosMelhoria = () => {
  const { showContextMenu } = useContextMenu();
  const [projetos, setProjetos] = useState<ProjetoMelhoria[]>([]);
  const [selected, setSelected] = useState<ProjetoMelhoria | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProjetoMelhoria | null>(null);
  const [costDetailsOpen, setCostDetailsOpen] = useState(false);
  const [hoursSummaryOpen, setHoursSummaryOpen] = useState(false);
  const [imagePreviewOpen, setImagePreviewOpen] = useState(false);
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
  const [form, setForm] = useState<ProjetoForm>(FORM_VAZIO);
  const [editingEscopo, setEditingEscopo] = useState(false);
  const [escopoTexto, setEscopoTexto] = useState('');
  const [savingEscopo, setSavingEscopo] = useState(false);
  const [timeCategory, setTimeCategory] = useState<CategoriaHoras | null>(null);
  const [sessionForm, setSessionForm] = useState(formularioSessaoVazio);
  const [directHoursInput, setDirectHoursInput] = useState('');
  const [hoursTab, setHoursTab] = useState<'auto' | 'manual' | 'definir'>('auto');
  const [dateRange, setDateRange] = useState<{ from?: Date; to?: Date }>();
  const [savingBatch, setSavingBatch] = useState(false);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('Todos');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ type: 'project'; project: ProjetoMelhoria } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [statusFormData, setStatusFormData] = useState<{ status: StatusProjeto; data: string }>({ status: 'Projeto', data: dateInput() });
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarView, setCalendarView] = useState(new Date());

  const copiarReferencia = (ref: string) => {
    if (!ref) return;
    navigator.clipboard.writeText(ref);
    toast.success('Referência copiada para a área de transferência!');
  };

  const abrirModalStatus = (project: ProjetoMelhoria) => {
    const currentIndex = STATUS.indexOf(project.status_atual);
    const nextStatus = STATUS[Math.min(currentIndex + 1, STATUS.length - 1)];
    setStatusFormData({
      status: nextStatus,
      data: project.data_criacao ? project.data_criacao.slice(0, 10) : dateInput()
    });
    setCalendarView(new Date());
    setShowStatusDropdown(false);
    setShowDatePicker(false);
    setStatusModalOpen(true);
  };

  const salvarStatusModal = async () => {
    if (!selected) return;
    try {
      const response = await fetch(`${API}/${selected.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: statusFormData.status,
          data: statusFormData.data
        })
      });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao atualizar a etapa.'));
      const updated = { ...selected, status_atual: statusFormData.status, data_criacao: statusFormData.data };
      setSelected(updated);
      setProjetos(current => current.map(item => item.id === selected.id ? updated : item));
      setStatusModalOpen(false);
      toast.success(`Etapa atualizada para "${statusFormData.status}".`);
    } catch (error) {
      console.error('Erro ao atualizar status:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao atualizar etapa.');
    }
  };

  const formatarDataVisual = (dataStr: string) => {
    if (!dataStr) return '--/--/----';
    const parts = dataStr.split('T')[0].split('-');
    if (parts.length === 3) return `${parts[2]}/${parts[1]}/${parts[0]}`;
    return dataStr;
  };

  const renderInteractiveCalendar = () => {
    const year = calendarView.getFullYear();
    const month = calendarView.getMonth();
    const daysCount = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();
    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`}></div>);
    }

    for (let d = 1; d <= daysCount; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSelected = statusFormData.data === dateStr;

      days.push(
        <div key={`day-${d}`} className="d-flex justify-content-center align-items-center" style={{ height: '36px' }}>
          <button
            type="button"
            className={`btn btn-sm rounded-circle fw-bold transition-all ${isSelected ? 'bg-primary text-white shadow-sm' : 'bg-transparent text-secondary hover-bg-light'}`}
            onClick={(e) => {
              e.preventDefault(); e.stopPropagation();
              setStatusFormData(prev => ({ ...prev, data: dateStr }));
              setShowDatePicker(false);
            }}
            style={{ width: '32px', height: '32px', padding: 0, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {d}
          </button>
        </div>
      );
    }

    return (
      <div className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3" style={{ width: '300px', animation: 'slideDownControl 0.2s ease-out' }}>
        <div className="d-flex justify-content-between align-items-center mb-3">
          <button type="button" className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" style={{ width: '32px', height: '32px', background: 'transparent' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(year, month - 1, 1)); }}><i className="bi bi-chevron-left small"></i></button>
          <span className="fw-bold fs-6 text-dark text-capitalize">{meses[month]} {year}</span>
          <button type="button" className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" style={{ width: '32px', height: '32px', background: 'transparent' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(year, month + 1, 1)); }}><i className="bi bi-chevron-right small"></i></button>
        </div>
        <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
          {diasSemana.map((d, i) => <div key={`dw-${i}`} className="text-center text-dark fw-bold" style={{ fontSize: '0.8rem' }}>{d}</div>)}
        </div>
        <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
          {days}
        </div>
      </div>
    );
  };

  const carregarProjetos = async () => {
    try {
      const response = await fetch(API);
      if (!response.ok) throw new Error(await responseError(response, 'Não foi possível carregar os projetos.'));
      setProjetos(await response.json());
    } catch (error) {
      console.error('Erro ao carregar projetos de infraestrutura:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao carregar projetos.');
    }
  };

  useEffect(() => { void carregarProjetos(); }, []);

  const searchFilteredProjects = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    if (!term) return projetos;
    return projetos.filter(project =>
      project.referencia.toLocaleLowerCase('pt-BR').includes(term) ||
      project.titulo.toLocaleLowerCase('pt-BR').includes(term) ||
      (project.descricao || '').toLocaleLowerCase('pt-BR').includes(term) ||
      (project.status_atual || '').toLocaleLowerCase('pt-BR').includes(term)
    );
  }, [projetos, search]);

  const statusCounts = useMemo(() => ({
    Todos: searchFilteredProjects.length,
    Projeto: searchFilteredProjects.filter(p => (p.status_atual || 'Projeto') === 'Projeto').length,
    'Fabricação/Execução': searchFilteredProjects.filter(p => p.status_atual === 'Fabricação/Execução').length,
    Concluído: searchFilteredProjects.filter(p => p.status_atual === 'Concluído').length,
  }), [searchFilteredProjects]);

  const statusTabOptions = useMemo(() => ([
    { value: 'Todos', label: 'Todos', badge: <span className="hc-tab-count">{statusCounts.Todos}</span> },
    { value: 'Projeto', label: 'Projeto', badge: <span className="hc-tab-count">{statusCounts.Projeto}</span> },
    { value: 'Fabricação/Execução', label: 'Fabricação/Execução', badge: <span className="hc-tab-count">{statusCounts['Fabricação/Execução']}</span> },
    { value: 'Concluído', label: 'Concluído', badge: <span className="hc-tab-count">{statusCounts.Concluído}</span> },
  ]), [statusCounts]);

  const visibleProjects = useMemo(() => {
    if (statusFilter === 'Todos') return searchFilteredProjects;
    return searchFilteredProjects.filter(project => (project.status_atual || 'Projeto') === statusFilter);
  }, [searchFilteredProjects, statusFilter]);

  useEffect(() => {
    setEditingEscopo(false);
    setEscopoTexto(selected?.descricao || '');
  }, [selected?.id]);

  const salvarEscopo = async () => {
    if (!selected) return;
    setSavingEscopo(true);
    try {
      const response = await fetch(`${API}/${selected.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referencia: selected.referencia,
          titulo: selected.titulo,
          descricao: escopoTexto.trim(),
          miniatura_url: selected.miniatura_url,
          custo_material: selected.custo_material
        })
      });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao salvar o escopo.'));
      const updated = { ...selected, descricao: escopoTexto.trim() };
      setSelected(updated);
      setProjetos(current => current.map(item => item.id === selected.id ? updated : item));
      setEditingEscopo(false);
      toast.success('Escopo atualizado com sucesso.');
    } catch (error) {
      console.error('Erro ao salvar escopo:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar escopo.');
    } finally {
      setSavingEscopo(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(FORM_VAZIO);
    setFormOpen(true);
  };

  const openEdit = (project: ProjetoMelhoria) => {
    setEditing(project);
    setForm({
      referencia: project.referencia,
      titulo: project.titulo,
      descricao: project.descricao || '',
      miniatura_url: project.miniatura_url || '',
      custo_material: numero(project.custo_material).toFixed(2)
    });
    setFormOpen(true);
  };

  const saveProject = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      const response = await fetch(editing ? `${API}/${editing.id}` : API, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          miniatura_url: form.miniatura_url?.trim() ? form.miniatura_url.trim() : null,
          custo_material: Number(form.custo_material) || 0,
          data_criacao: editing?.data_criacao || dateInput()
        })
      });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao salvar o projeto.'));
      setFormOpen(false);
      toast.success(editing ? 'Projeto atualizado.' : 'Projeto criado.');
      await carregarProjetos();
      if (editing) {
        const updated = await fetch(API).then(result => result.json()) as ProjetoMelhoria[];
        setSelected(updated.find(project => project.id === editing.id) || null);
      }
    } catch (error) {
      console.error('Erro ao salvar projeto:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar projeto.');
    } finally {
      setSaving(false);
    }
  };

  const removerFotoProjeto = async (projectId: number) => {
    try {
      const response = await fetch(`${API}/${projectId}/foto`, { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao remover foto do projeto.'));
      toast.success('Foto removida do banco e do servidor.');
      await carregarProjetos();
      if (selected && selected.id === projectId) {
        setSelected(prev => prev ? { ...prev, miniatura_url: null } : null);
      }
      if (editing && editing.id === projectId) {
        setForm(current => ({ ...current, miniatura_url: '' }));
      }
      setImagePreviewOpen(false);
    } catch (error) {
      console.error('Erro ao remover foto do projeto:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao remover foto.');
    }
  };

  const handleRemoverFotoForm = async () => {
    if (editing?.id) {
      await removerFotoProjeto(editing.id);
    } else {
      if (form.miniatura_url) {
        const filename = form.miniatura_url.split('/').pop();
        if (filename) fetch(`http://localhost:3000/api/upload/${filename}`, { method: 'DELETE' }).catch(console.error);
      }
      setForm(current => ({ ...current, miniatura_url: '' }));
      toast.success('Foto removida.');
    }
  };

  const updateStatus = async (project: ProjetoMelhoria, status: StatusProjeto) => {
    try {
      const response = await fetch(`${API}/${project.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status })
      });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao atualizar o status.'));
      const updated = { ...project, status_atual: status };
      setSelected(updated);
      setProjetos(current => current.map(item => item.id === project.id ? updated : item));
      if (status === 'Concluído') toast.success('Projeto marcado como Concluído.');
    } catch (error) {
      console.error('Erro ao atualizar status do projeto:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao atualizar status.');
    }
  };

  const deleteProject = async (project: ProjetoMelhoria): Promise<boolean> => {
    try {
      const response = await fetch(`${API}/${project.id}`, { method: 'DELETE' });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao excluir o projeto.'));
      setSelected(null);
      toast.success('Projeto excluído.');
      await carregarProjetos();
      return true;
    } catch (error) {
      console.error('Erro ao excluir projeto:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao excluir projeto.');
      return false;
    }
  };

  const getHorasCategoriaProjeto = (project: ProjetoMelhoria, category: CategoriaHoras) => {
    if (category === 'Projeto') return numero(project.horas_projeto);
    if (category === 'Cadastro') return numero(project.horas_cadastro);
    return numero(project.horas_montagem);
  };

  const openHours = (category: CategoriaHoras, projectOverride?: ProjetoMelhoria) => {
    const target = projectOverride || selected;
    if (!target) return;
    if (projectOverride) setSelected(projectOverride);
    setTimeCategory(category);
    setSessionForm(formularioSessaoVazio());
    setDirectHoursInput(getHorasCategoriaProjeto(target, category).toFixed(2));
    setHoursTab('auto');
    setDateRange(undefined);
  };

  const abrirMenuProjeto = (event: React.MouseEvent<HTMLElement>, project: ProjetoMelhoria) => {
    event.stopPropagation();
    const items: ContextMenuItem[] = [
      { sectionTitle: `Projeto ${project.referencia || project.titulo}` },
      { label: 'Abrir Gestão do Projeto', icon: <i className="bi bi-box-arrow-up-right" />, onClick: () => setSelected(project) },
      { label: 'Apontar Horas', icon: <i className="bi bi-stopwatch" />, onClick: () => openHours('Projeto', project) },
      { label: 'Editar Cadastro', icon: <i className="bi bi-pencil" />, onClick: () => openEdit(project) },
      { label: 'Ver Custos', icon: <i className="bi bi-currency-dollar" />, onClick: () => { setSelected(project); setCostDetailsOpen(true); } },
      { label: 'Copiar Referência', icon: <i className="bi bi-clipboard" />, onClick: () => copiarReferencia(project.referencia), disabled: !project.referencia?.trim() },
      { divider: true },
      { label: 'Excluir Projeto', icon: <i className="bi bi-trash" />, variant: 'danger', onClick: () => setPendingDelete({ type: 'project', project }) },
    ];
    showContextMenu(event, items);
  };

  const refreshProjectData = async (projectId: number, categoryForInput?: CategoriaHoras | null) => {
    const projectsResponse = await fetch(API);
    if (!projectsResponse.ok) throw new Error(await responseError(projectsResponse, 'Falha ao atualizar os totais do projeto.'));
    const updatedProjects = await projectsResponse.json() as ProjetoMelhoria[];
    setProjetos(updatedProjects);
    const found = updatedProjects.find(projectItem => projectItem.id === projectId) || null;
    setSelected(found);
    if (found && categoryForInput) {
      setDirectHoursInput(getHorasCategoriaProjeto(found, categoryForInput).toFixed(2));
    }
  };

  const atualizarHorasProjetoDireto = async (modo: 'somar' | 'definir', horasValor: number, msgSucesso?: string) => {
    if (!selected || !timeCategory) return;
    setSavingBatch(true);
    try {
      const response = await fetch(`${API}/${selected.id}/horas`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoria: timeCategory,
          horas: horasValor,
          modo,
        }),
      });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao atualizar as horas do projeto.'));
      await refreshProjectData(selected.id, timeCategory);
      toast.success(msgSucesso || (modo === 'definir' ? 'Saldo de horas atualizado!' : 'Horas adicionadas com sucesso!'));
    } catch (error) {
      console.error('Erro ao atualizar horas do projeto:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao salvar horas.');
    } finally {
      setSavingBatch(false);
    }
  };

  const registrarTurnosCompletos = async () => {
    if (!selected || !timeCategory || !dateRange?.from) return;
    const endDate = dateRange.to || dateRange.from;
    const days = eachDayOfInterval({ start: dateRange.from, end: endDate }).filter(day => !isWeekend(day));
    if (days.length === 0) {
      toast.error('O período selecionado não contém dias úteis.');
      return;
    }
    const totalHoras = Math.round(days.length * 8.8 * 100) / 100;
    await atualizarHorasProjetoDireto(
      'somar',
      totalHoras,
      `${totalHoras.toFixed(1)}h (${days.length} ${days.length === 1 ? 'dia útil' : 'dias úteis'}) somadas em ${timeCategory}!`
    );
    setDateRange(undefined);
  };

  const saveSession = async (event?: Pick<React.FormEvent, 'preventDefault'>) => {
    event?.preventDefault();
    if (!selected || !timeCategory) return;
    const hInicioDOM = (document.getElementById('input-hora-inicio-h') as HTMLInputElement)?.value;
    const mInicioDOM = (document.getElementById('input-hora-inicio-m') as HTMLInputElement)?.value;
    const hFimDOM = (document.getElementById('input-hora-fim-h') as HTMLInputElement)?.value;
    const mFimDOM = (document.getElementById('input-hora-fim-m') as HTMLInputElement)?.value;

    const finalInicio = sessionForm.inicio || (hInicioDOM && mInicioDOM ? `${hInicioDOM}:${mInicioDOM}` : '00:00');
    const finalFim = sessionForm.fim || (hFimDOM && mFimDOM ? `${hFimDOM}:${mFimDOM}` : '00:00');

    const hours = calcularHoras(finalInicio, finalFim);
    if (!hours || hours <= 0) {
      toast.error('O tempo informado deve ser maior que 0.', { icon: '⚠️' });
      return;
    }
    await atualizarHorasProjetoDireto('somar', hours, `+${hours.toFixed(2)}h (${horasHHMM(hours)}) somadas em ${timeCategory}!`);
    const hora = horaAtual();
    setSessionForm(current => ({ ...current, inicio: hora, fim: hora, observacao: '' }));
  };

  const salvarSaldoDireto = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!selected || !timeCategory) return;
    const normalizado = Number(String(directHoursInput).replace(',', '.'));
    if (!Number.isFinite(normalizado) || normalizado < 0) {
      toast.error('Informe um valor válido de horas (maior ou igual a zero).');
      return;
    }
    await atualizarHorasProjetoDireto('definir', normalizado, `Saldo de ${timeCategory} definido para ${normalizado.toFixed(2)}h!`);
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    try {
      const deleted = await deleteProject(pendingDelete.project);
      if (deleted) setPendingDelete(null);
    } finally {
      setDeleting(false);
    }
  };

  const uploadImage = async (file: File, projectIdOverride?: number) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Anexe uma imagem no formato JPG, PNG ou outro formato aceito.');
      return;
    }
    const data = new FormData();
    data.append('file', file);
    const targetId = projectIdOverride || editing?.id;

    try {
      const response = await fetch('http://localhost:3000/api/upload', { method: 'POST', body: data });
      if (!response.ok) throw new Error(await responseError(response, 'Falha ao enviar a foto.'));
      const result = await response.json();

      if (targetId) {
        const putResp = await fetch(`${API}/${targetId}/foto`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ url: result.url })
        });
        if (!putResp.ok) throw new Error(await responseError(putResp, 'Falha ao atualizar foto no banco.'));

        setSelected(current => current && current.id === targetId ? { ...current, miniatura_url: result.url } : current);
        setProjetos(current => current.map(p => p.id === targetId ? { ...p, miniatura_url: result.url } : p));
        setForm(current => ({ ...current, miniatura_url: result.url }));
        toast.success('Foto alterada no banco de dados e no servidor com sucesso.');
      } else {
        if (form.miniatura_url) {
          const oldFilename = form.miniatura_url.split('/').pop();
          if (oldFilename) fetch(`http://localhost:3000/api/upload/${oldFilename}`, { method: 'DELETE' }).catch(console.error);
        }
        setForm(current => ({ ...current, miniatura_url: result.url }));
        toast.success('Foto anexada.');
      }
    } catch (error) {
      console.error('Erro ao enviar foto do projeto:', error);
      toast.error(error instanceof Error ? error.message : 'Erro ao enviar a foto.');
    }
  };

  const financeiro = (project: ProjetoMelhoria) => ({
    labor: totalHorasProjeto(project) * CUSTO_HORA,
    total: numero(project.custo_material) + (totalHorasProjeto(project) * CUSTO_HORA)
  });
  const custoMaoDeObraForm = editing ? financeiro(editing).labor : 0;
  const valorLancadoForm = (Number(form.custo_material) || 0) + custoMaoDeObraForm;

  return (
    <main
      className="page-container hc-module-shell"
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
        { sectionTitle: 'Projetos de Infraestrutura' },
        { label: '+ Novo Projeto', icon: <i className="bi bi-plus-lg" />, onClick: openCreate },
        { label: 'Limpar Filtros', icon: <i className="bi bi-funnel" />, onClick: () => { setSearch(''); setStatusFilter('Todos'); } },
      ])}
    >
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
            <i className="bi bi-buildings text-primary me-2"></i>
            Projetos de Infraestrutura
          </h4>
          <p className="hc-page-subtitle mb-0">Ativos imobilizados de infraestrutura, custos e horas investidas.</p>
        </div>
        <button type="button" className="btn btn-primary fw-bold shadow-sm d-flex align-items-center gap-2 rounded-3 px-4" onClick={openCreate}>
          <i className="bi bi-plus-lg"></i> Novo Projeto
        </button>
      </div>

      {/* Barra de Busca e Filtros */}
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
            placeholder="Pesquisar por referência, título, escopo ou status..."
            style={{
              paddingLeft: '42px',
              paddingRight: search ? '105px' : '16px',
              paddingTop: '8px',
              paddingBottom: '8px',
              fontSize: '0.92rem',
            }}
            value={search}
            onChange={event => setSearch(event.target.value)}
          />
          {search && (
            <button
              type="button"
              className="hc-search-clear"
              onClick={() => setSearch('')}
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
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px',
            paddingTop: '10px',
            borderTop: '1px solid #cbd5e1',
          }}
        >
          <SlidingTabs
            value={statusFilter}
            onChange={setStatusFilter}
            options={statusTabOptions}
          />
          <div className="d-flex align-items-center gap-3 ms-auto">
            {(search || statusFilter !== 'Todos') && (
              <button
                type="button"
                className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
                style={{ color: '#1d4ed8', fontSize: '0.8rem' }}
                onClick={() => {
                  setSearch('');
                  setStatusFilter('Todos');
                }}
              >
                <i className="bi bi-arrow-counterclockwise me-1"></i>Limpar filtros
              </button>
            )}
            <div className="small fw-bold tabular-nums" style={{ color: '#334155' }}>
              {visibleProjects.length} projeto(s) encontrado(s)
            </div>
          </div>
        </div>
      </div>

      <section
        className="w-100"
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
            className="hc-list-header text-uppercase hc-grid-projetos"
            style={{ position: 'static', paddingTop: '2px', paddingBottom: '8px' }}
          >
            <div className="text-center">Foto</div>
            <div>Referência</div>
            <div>Título do Projeto / Escopo</div>
            <div>Investimento & Horas</div>
            <div className="text-center">Status Atual</div>
            <div className="text-center">Ações Rápidas</div>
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

          {visibleProjects.length === 0 ? (
            <div className="bg-white rounded-4 p-5 text-center shadow-sm" style={{ border: '1px solid #cbd5e1' }}>
              <i className="bi bi-buildings fs-1" style={{ color: '#64748b' }}></i>
              <h2 className="h6 fw-bold mt-3 mb-1" style={{ color: '#0f172a' }}>Nenhum projeto encontrado nesta categoria</h2>
              <p className="small mb-0" style={{ color: '#475569' }}>Tente ajustar a pesquisa ou selecionar outro filtro de etapa.</p>
            </div>
          ) : visibleProjects.map(project => {
            const hexColor = getStatusColorHex(project.status_atual);
            const fin = financeiro(project);
            const totalH = totalHorasProjeto(project);

            return (
              <div
                key={project.id}
                className="rounded-4 hc-row-card flex-shrink-0"
                style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                onClick={() => setSelected(project)}
                onContextMenu={(event) => abrirMenuProjeto(event, project)}
              >
                <div className="hc-grid-projetos">
                  {/* Foto */}
                  <div className="d-flex justify-content-center">
                    <div
                      className={`hc-thumb-box ${project.miniatura_url ? 'hc-thumb-box--has-img' : ''}`}
                      title={project.miniatura_url ? 'Clique para ampliar a foto' : 'Sem foto cadastrada'}
                      onClick={(e) => {
                        if (project.miniatura_url) {
                          e.stopPropagation();
                          setSelected(project);
                          setImagePreviewOpen(true);
                        }
                      }}
                    >
                      {project.miniatura_url ? (
                        <img src={project.miniatura_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <i className="bi bi-image fs-5" style={{ color: '#64748b' }}></i>
                      )}
                    </div>
                  </div>

                  {/* Referência */}
                  <div className="d-flex flex-column align-items-start justify-content-center">
                    {project.referencia?.trim() ? (
                      <button
                        type="button"
                        className="hc-ref-pill tabular-nums"
                        title="Clique para copiar referência"
                        onClick={(e) => {
                          e.stopPropagation();
                          copiarReferencia(project.referencia);
                        }}
                      >
                        <i className="bi bi-upc-scan text-primary"></i>
                        <span className="text-truncate">{project.referencia.trim()}</span>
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
                    <span className="tabular-nums mt-1 text-truncate w-100" style={{ fontSize: '0.75rem', color: '#475569', fontWeight: 600 }}>
                      <i className="bi bi-calendar-event me-1"></i>{dateDisplay(project.data_criacao)}
                    </span>
                  </div>

                  {/* Título & Escopo */}
                  <div className="d-flex flex-column justify-content-center">
                    <div className="fw-bold text-truncate" style={{ fontSize: '0.93rem', color: '#0f172a' }} title={project.titulo}>
                      {project.titulo}
                    </div>
                    <div className="text-truncate" style={{ fontSize: '0.8rem', color: '#475569', fontWeight: 600 }} title={project.descricao || ''}>
                      {project.descricao || 'Sem descrição cadastrada'}
                    </div>
                  </div>

                  {/* Investimento & Horas */}
                  <div className="d-flex flex-column justify-content-center">
                    <span className="fw-bold tabular-nums text-truncate" style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                      {moeda(fin.total)}
                    </span>
                    <span className="tabular-nums text-truncate" style={{ fontSize: '0.76rem', color: '#334155', fontWeight: 600 }}>
                      <i className="bi bi-clock-history text-primary me-1"></i>
                      {totalH.toFixed(1)}h ({horasHHMM(totalH)})
                    </span>
                  </div>

                  {/* Status Atual Interativo */}
                  <div className="d-flex justify-content-center">
                    <button
                      type="button"
                      className="hc-status-btn"
                      style={{ backgroundColor: hexColor }}
                      title="Clique para avançar ou alterar etapa rapidamente"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelected(project);
                        abrirModalStatus(project);
                      }}
                    >
                      <span>{project.status_atual || 'Projeto'}</span>
                      <i className="bi bi-chevron-expand" style={{ fontSize: '0.68rem', opacity: 0.9 }}></i>
                    </button>
                  </div>

                  {/* Ações Rápidas */}
                  <div className="d-flex justify-content-center" onClick={(e) => e.stopPropagation()}>
                    <div className="hc-quick-actions">
                      <button
                        type="button"
                        className="hc-quick-btn hc-quick-btn--hours"
                        title="Apontar horas de projeto"
                        onClick={() => void openHours('Projeto', project)}
                      >
                        <i className="bi bi-stopwatch"></i>
                      </button>
                      <button
                        type="button"
                        className="hc-quick-btn hc-quick-btn--edit"
                        title="Editar cadastro do projeto"
                        onClick={() => openEdit(project)}
                      >
                        <i className="bi bi-pencil-square"></i>
                      </button>
                      <button
                        type="button"
                        className="hc-quick-btn hc-quick-btn--cost"
                        title="Ver relatório de custos"
                        onClick={() => {
                          setSelected(project);
                          setCostDetailsOpen(true);
                        }}
                      >
                        <i className="bi bi-currency-dollar"></i>
                      </button>
                      <button
                        type="button"
                        className="hc-quick-btn hc-quick-btn--open"
                        title="Abrir Gestão do Projeto"
                        onClick={() => setSelected(project)}
                      >
                        <i className="bi bi-box-arrow-up-right"></i>
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {formOpen && (
        <div className="modal d-block project-form-backdrop" role="presentation" onClick={() => setFormOpen(false)}>
          <div className="modal-dialog modal-dialog-centered project-form-dialog" role="dialog" aria-modal="true" aria-labelledby="project-form-title" onClick={event => event.stopPropagation()}>
            <form className="modal-content border-0 shadow-lg rounded-4 project-edit-form" onSubmit={saveProject}>
              <div className="modal-header bg-white border-bottom px-4 px-md-5 py-3 project-form-header">
                <h2 id="project-form-title" className="modal-title h5 fw-bold text-dark mb-0">
                  <i className={`bi ${editing ? 'bi-pencil-square' : 'bi-building-add'} text-primary me-2`}></i>
                  {editing ? 'Editar Projeto' : 'Novo Projeto de Infraestrutura'}
                </h2>
                <button type="button" className="btn-close project-form-close" onClick={() => setFormOpen(false)} aria-label="Fechar"></button>
              </div>
              <div className="modal-body project-form-body">
                <div className="project-form-grid">
                  <section className="project-form-card project-form-data-card">
                    <h3 className="project-form-card-title"><i className="bi bi-card-list text-primary me-2"></i>Dados do projeto</h3>
                    <div className="row g-3">
                      <div className="col-md-4">
                        <label className="form-label fw-bold small text-secondary">Referência *</label>
                        <input className="form-control" required value={form.referencia} onChange={event => setForm({ ...form, referencia: event.target.value })} />
                      </div>
                      <div className="col-md-8">
                        <label className="form-label fw-bold small text-secondary">Título do projeto *</label>
                        <input className="form-control" required value={form.titulo} onChange={event => setForm({ ...form, titulo: event.target.value })} />
                      </div>
                      <div className="col-12">
                        <label className="form-label fw-bold small text-secondary">Descrição</label>
                        <textarea className="form-control" rows={3} value={form.descricao} onChange={event => setForm({ ...form, descricao: event.target.value })} />
                      </div>
                    </div>
                  </section>

                  <section className="project-form-card project-form-photo-card d-flex flex-column">
                    <h3 className="project-form-card-title mb-2">
                      <i className="bi bi-image text-primary me-2"></i>Foto do ativo
                    </h3>

                    <label
                      htmlFor="upload-foto-projeto"
                      className="project-form-upload flex-grow-1"
                      onDragOver={event => event.preventDefault()}
                      onDrop={event => {
                        event.preventDefault();
                        const arquivo = event.dataTransfer.files?.[0];
                        if (arquivo) void uploadImage(arquivo, editing?.id);
                      }}
                    >
                      <input
                        id="upload-foto-projeto"
                        className="project-form-file"
                        type="file"
                        accept="image/*"
                        aria-label="Escolher foto do ativo"
                        onChange={event => {
                          const arquivo = event.target.files?.[0];
                          if (arquivo) void uploadImage(arquivo, editing?.id);
                        }}
                      />
                      <span className="project-form-file-action">
                        <span className="d-flex align-items-center gap-2">
                          <span className="project-form-file-button">
                            <i className="bi bi-upload"></i>
                            {form.miniatura_url ? 'Trocar imagem' : 'Escolher arquivo'}
                          </span>
                          {form.miniatura_url && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1 rounded-3 px-2 shadow-sm"
                              style={{ height: '38px', fontSize: '0.8rem' }}
                              title="Remover imagem do projeto"
                              onClick={event => {
                                event.preventDefault();
                                event.stopPropagation();
                                setConfirmDialog({
                                  isOpen: true,
                                  title: 'Remover Imagem do Projeto',
                                  message: 'Tem certeza que deseja apagar a imagem deste projeto?',
                                  confirmText: 'Sim, Remover',
                                  type: 'danger',
                                  onConfirm: async () => {
                                    setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                    await handleRemoverFotoForm();
                                  }
                                });
                              }}
                            >
                              <i className="bi bi-trash"></i>
                              Remover
                            </button>
                          )}
                        </span>
                        <small>JPG, PNG ou outro formato de imagem</small>
                      </span>

                      {form.miniatura_url ? (
                        <img src={form.miniatura_url} alt="Prévia do projeto" className="project-form-preview" />
                      ) : (
                        <span className="project-form-upload-empty">
                          <i className="bi bi-image"></i>
                          <span>Escolha uma imagem do dispositivo</span>
                          <small>Formatos de imagem aceitos</small>
                        </span>
                      )}
                    </label>
                  </section>

                  <section className="project-form-card project-form-cost-card">
                    <h3 className="project-form-card-title"><i className="bi bi-calculator text-primary me-2"></i>Especificações e Custos</h3>
                    <div className="project-form-cost-fields">
                      <div>
                        <label className="form-label fw-bold small text-secondary" htmlFor="project-material-cost">MP + Transf.</label>
                        <div className="project-form-money-input">
                          <span aria-hidden="true">R$</span>
                          <input
                            id="project-material-cost"
                            className="form-control"
                            type="text"
                            inputMode="numeric"
                            value={formatCurrencyInput(form.custo_material)}
                            onFocus={event => event.currentTarget.select()}
                            onClick={event => event.currentTarget.select()}
                            onChange={event => {
                              setForm({ ...form, custo_material: parseCurrencyInput(event).toFixed(2) });
                            }}
                            aria-label="Custo de materiais e transformação em reais e centavos"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="form-label fw-bold small text-secondary d-flex align-items-center gap-1" htmlFor="project-labor-cost">
                          Mão de Obra <i className="bi bi-info-circle text-secondary" title="Calculada pelas horas registradas no projeto"></i>
                        </label>
                        <div className="project-form-labor-input">
                          <input id="project-labor-cost" className="form-control" value={moeda(custoMaoDeObraForm)} readOnly aria-readonly="true" />
                          <i className="bi bi-lock-fill" aria-hidden="true"></i>
                        </div>
                      </div>
                    </div>
                    <div className="project-form-value-total" aria-live="polite">
                      <span>VALOR LANÇADO</span>
                      <strong>{moeda(valorLancadoForm)}</strong>
                    </div>
                  </section>
                </div>
              </div>
              <div className="modal-footer bg-white border-top px-4 px-md-5 py-3 project-form-footer">
                <button type="button" className="btn btn-light border fw-semibold project-form-cancel" onClick={() => setFormOpen(false)}>Cancelar</button>
                <button className="btn btn-primary fw-bold project-form-save" disabled={saving}>
                  {saving ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Salvando...</> : <><i className="bi bi-check2 me-2"></i>Salvar Projeto</>}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: APONTAMENTO DIRETO DE HORAS (PROJETO, CADASTRO, MONTAGEM) */}
      {selected && timeCategory && (
        <div
          className="app-modal-backdrop"
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.65)',
            backdropFilter: 'blur(4px)',
            zIndex: 1300,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px',
            boxSizing: 'border-box',
          }}
          onClick={() => { setTimeCategory(null); setDateRange(undefined); }}
        >
          <div
            className="card border-0 shadow-lg d-flex flex-column overflow-hidden app-hours-modal-dialog app-adaptive-modal"
            style={{
              width: 'min(94vw, 940px)',
              maxWidth: '940px',
              height: 'auto',
              maxHeight: 'calc(100dvh - 32px)',
              borderRadius: '20px',
              animation: 'slideDownControl 0.2s ease-out'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="app-modal-header card-header bg-white py-3 px-4 px-md-5 border-bottom d-flex justify-content-between align-items-center flex-shrink-0" style={{ borderTopLeftRadius: '20px', borderTopRightRadius: '20px', flexShrink: 0 }}>
              <div className="d-flex align-items-center">
                <button
                  type="button"
                  className="btn btn-light rounded-circle me-3 d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light horas-modal-header-action"
                  onClick={() => { setTimeCategory(null); setDateRange(undefined); }}
                  style={{ width: '36px', height: '36px' }}
                  title="Voltar para tela anterior"
                >
                  <i className="bi bi-arrow-left fs-5"></i>
                </button>
                <div>
                  <h5 className="fw-bold text-dark mb-0 d-flex align-items-center" style={{ fontSize: '1.2rem' }}>
                    <i className={`bi me-2 ${timeCategory === 'Projeto' ? 'bi-rulers text-primary' : timeCategory === 'Cadastro' ? 'bi-keyboard text-secondary' : 'bi-fire text-danger'}`}></i>
                    Apontamento de Horas ({timeCategory})
                  </h5>
                  <div className="text-muted mt-0.5" style={{ fontSize: '0.84rem' }}>{selected.referencia} - {selected.titulo}</div>
                </div>
              </div>
              <button
                type="button"
                className="btn-close horas-modal-header-action"
                onClick={() => { setTimeCategory(null); setDateRange(undefined); }}
                aria-label="Fechar"
              ></button>
            </div>

            {(() => {
              const diasUteisSelecionados = dateRange?.from
                ? eachDayOfInterval({ start: dateRange.from, end: dateRange.to || dateRange.from }).filter(day => !isWeekend(day)).length
                : 0;
              const horasCategoriaAtual = getHorasCategoriaProjeto(selected, timeCategory);
              const categoriaLabel = timeCategory.toUpperCase();
              const custoMaoObra = numero(selected.custo_mao_obra);
              const custoMaterial = numero(selected.custo_material);
              const valorImobilizado = numero(selected.valor_imobilizado);

              return (
                <div
                  className="app-modal-body app-modal-scroll card-body app-hours-modal-body p-3 p-md-4 bg-light"
                  style={{
                    flex: '1 1 auto',
                    minHeight: 0,
                    overflowY: 'auto'
                  }}
                >
                  <div className="row g-3 g-md-4 align-items-stretch app-hours-grid-row" style={{ minHeight: '400px' }}>
                    {/* Lado Esquerdo: Abas de Lançamento / Ajuste */}
                    <div className="col-12 col-md-7 border-end pe-md-4 d-flex flex-column">
                      <SlidingTabs
                        value={hoursTab}
                        onChange={(val) => {
                          setHoursTab(val);
                          if (val === 'definir') {
                            setDirectHoursInput(horasCategoriaAtual.toFixed(2));
                          }
                        }}
                        fullWidth
                        className="project-hours-tabs horas-modal-tabs mb-3 flex-shrink-0"
                        transitionDuration="0.16s"
                        options={[
                          { value: 'auto', label: 'Turno Completo', icon: 'bi-calendar2-week' },
                          { value: 'manual', label: 'Somar Horas', icon: 'bi-stopwatch' },
                          { value: 'definir', label: 'Ajustar Saldo', icon: 'bi-sliders' },
                        ]}
                      />

                      {hoursTab === 'auto' && (
                        <div className="bg-white border rounded-4 shadow-sm p-3 flex-grow-1 d-flex flex-column justify-content-between overflow-hidden">
                          <div className="d-flex flex-column align-items-center flex-grow-1 justify-content-center py-2">
                            <AirbnbCalendar
                              startDate={dateRange?.from}
                              endDate={dateRange?.to}
                              onChange={setDateRange}
                              className="horas-modal-calendar"
                            />
                          </div>
                          <button
                            type="button"
                            className="btn btn-primary w-100 rounded-pill fw-bold shadow-sm py-2.5 mt-2 flex-shrink-0 d-flex align-items-center justify-content-center gap-2 horas-modal-primary-action"
                            onClick={() => void registrarTurnosCompletos()}
                            disabled={!dateRange?.from || savingBatch}
                            style={{ height: '46px', fontSize: '0.92rem' }}
                          >
                            <i className="bi bi-lightning-charge-fill"></i>
                            {savingBatch
                              ? 'Atualizando horas...'
                              : (diasUteisSelecionados > 0
                                ? `Somar ${diasUteisSelecionados} ${diasUteisSelecionados === 1 ? 'Dia Útil' : 'Dias Úteis'} (+${(diasUteisSelecionados * 8.8).toFixed(1)}h)`
                                : 'Selecione os dias trabalhados')}
                          </button>
                        </div>
                      )}

                      {hoursTab === 'manual' && (
                        <div className="bg-white border rounded-4 shadow-sm p-3 p-md-4 flex-grow-1 d-flex flex-column justify-content-between overflow-y-auto custom-scrollbar">
                          <div>
                            <div className="mb-3">
                              <span className="text-muted fw-bold d-block mb-1.5" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>
                                ATALHOS RÁPIDOS (CLIQUE PARA PREENCHER OU SOMAR)
                              </span>
                              <div className="d-flex gap-2 flex-wrap">
                                <button
                                  type="button"
                                  className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none horas-modal-utility-action"
                                  style={{ fontSize: '0.78rem' }}
                                  onClick={() => setSessionForm(curr => ({ ...curr, inicio: '07:10', fim: '11:40' }))}
                                >
                                  <span>☀️</span> Turno Manhã <span className="text-muted fw-normal">(07:10 às 11:40 · 4,5h)</span>
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none horas-modal-utility-action"
                                  style={{ fontSize: '0.78rem' }}
                                  onClick={() => setSessionForm(curr => ({ ...curr, inicio: '12:50', fim: '17:08' }))}
                                >
                                  <span>⛅</span> Turno Tarde <span className="text-muted fw-normal">(12:50 às 17:08 · 4,3h)</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={savingBatch}
                                  className="btn btn-sm btn-light border rounded-pill text-primary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1 shadow-none horas-modal-utility-action"
                                  style={{ fontSize: '0.78rem' }}
                                  onClick={() => void atualizarHorasProjetoDireto('somar', 8.8, `+8,8h (1 dia útil completo) somadas em ${timeCategory}!`)}
                                >
                                  <span>⚡</span> +1 Dia Útil <span className="text-muted fw-normal">(+8,8h)</span>
                                </button>
                              </div>
                            </div>

                            <div className="row g-3 mb-3 align-items-end">
                              <IsolatedTimeInput
                                label="INÍCIO"
                                inputId="input-hora-inicio"
                                value={sessionForm.inicio}
                                onChange={(val: string) => setSessionForm(current => ({ ...current, inicio: val }))}
                                tabIndex={1}
                                nextFocusId="input-hora-fim-h"
                              />
                              <IsolatedTimeInput
                                label="FIM"
                                inputId="input-hora-fim"
                                value={sessionForm.fim}
                                onChange={(val: string) => setSessionForm(current => ({ ...current, fim: val }))}
                                tabIndex={2}
                                nextFocusId="btn-salvar-apt"
                              />
                              <div className="col-12 col-md-4">
                                <div className="p-2.5 rounded-4 border bg-light text-center d-flex flex-column justify-content-center" style={{ height: '48px' }}>
                                  <span className="text-muted fw-bold" style={{ fontSize: '0.65rem', letterSpacing: '0.04em' }}>DURAÇÃO A SOMAR</span>
                                  <strong className="text-primary tabular-nums" style={{ fontSize: '0.95rem' }}>
                                    +{calcularHoras(sessionForm.inicio, sessionForm.fim).toFixed(2)}h ({horasHHMM(calcularHoras(sessionForm.inicio, sessionForm.fim))})
                                  </strong>
                                </div>
                              </div>
                            </div>
                          </div>

                          <button
                            id="btn-salvar-apt"
                            tabIndex={3}
                            disabled={savingBatch}
                            className="btn btn-primary rounded-pill fw-bold shadow-sm transition-all w-100 flex-shrink-0 mt-3 horas-modal-primary-action"
                            style={{ height: '48px', fontSize: '0.96rem' }}
                            onClick={() => void saveSession()}
                          >
                            <i className="bi bi-plus-circle me-2"></i> Somar ao Acumulado de {timeCategory}
                          </button>
                        </div>
                      )}

                      {hoursTab === 'definir' && (
                        <form
                          onSubmit={(e) => void salvarSaldoDireto(e)}
                          className="bg-white border rounded-4 shadow-sm p-3 p-md-4 flex-grow-1 d-flex flex-column justify-content-between"
                        >
                          <div className="d-flex flex-column gap-3">
                            <div className="p-3 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', fontSize: '0.82rem', color: '#475569' }}>
                              <i className="bi bi-info-circle-fill text-primary me-2"></i>
                              Defina diretamente o saldo total de horas da etapa <strong>{timeCategory}</strong>. Os custos de mão de obra e o valor imobilizado serão recalculados automaticamente.
                            </div>

                            <div>
                              <label className="text-muted fw-bold mb-2 d-block text-uppercase" style={{ fontSize: '0.72rem', letterSpacing: '0.05em' }}>
                                Saldo Total de Horas ({timeCategory})
                              </label>
                              <div className="input-group">
                                <input
                                  type="number"
                                  step="0.01"
                                  min="0"
                                  className="form-control fw-bold tabular-nums horas-modal-focused-input"
                                  style={{ height: '48px', fontSize: '1.1rem', borderTopLeftRadius: '12px', borderBottomLeftRadius: '12px' }}
                                  value={directHoursInput}
                                  onChange={(e) => setDirectHoursInput(e.target.value)}
                                  placeholder="0.00"
                                />
                                <span
                                  className="input-group-text fw-bold bg-light text-secondary"
                                  style={{ borderTopRightRadius: '12px', borderBottomRightRadius: '12px' }}
                                >
                                  horas ({horasHHMM(Number(directHoursInput) || 0)})
                                </span>
                              </div>
                            </div>

                            <div className="d-flex justify-content-start">
                              <button
                                type="button"
                                className="btn btn-sm rounded-pill horas-modal-zero-button"
                                style={{
                                  height: '32px',
                                  padding: '0 12px',
                                  border: '1px solid #e2e8f0',
                                  background: '#f8fafc',
                                  color: '#475569',
                                  fontSize: '0.76rem',
                                  fontWeight: 600,
                                }}
                                onClick={() => setDirectHoursInput('0.00')}
                              >
                                <i className="bi bi-arrow-counterclockwise me-1"></i>
                                Zerar (0h)
                              </button>
                            </div>
                          </div>

                          <button
                            type="submit"
                            disabled={savingBatch}
                            className="btn btn-primary rounded-pill fw-bold shadow-sm transition-all w-100 flex-shrink-0 mt-3 horas-modal-primary-action"
                            style={{ height: '48px', fontSize: '0.96rem' }}
                          >
                            <i className="bi bi-check2-circle me-2"></i> Salvar Saldo de {timeCategory}
                          </button>
                        </form>
                      )}
                    </div>

                    {/* Lado Direito: Resumo Consolidado das 3 Etapas + Custo */}
                    <div className="col-12 col-md-5 ps-md-2 d-flex flex-column gap-3 min-w-0">
                      <div className="bg-white border rounded-4 p-3 d-flex justify-content-between align-items-center shadow-sm flex-shrink-0">
                        <div>
                          <span className="text-muted fw-bold d-block text-uppercase" style={{ fontSize: '0.72rem', letterSpacing: '0.5px' }}>
                              Saldo da Etapa ({categoriaLabel})
                          </span>
                            <div className="d-flex align-items-baseline gap-2 mt-0.5">
                              <span key={`${timeCategory}-${horasCategoriaAtual.toFixed(2)}`} className="text-dark fw-bold fs-4 tabular-nums horas-modal-reactive-value">
                                {horasCategoriaAtual.toFixed(1)}h
                              </span>
                              <span className="text-muted fw-semibold tabular-nums" style={{ fontSize: '0.85rem' }}>
                                ({horasHHMM(horasCategoriaAtual)})
                              </span>
                            </div>
                        </div>
                        <div className="bg-light rounded-circle d-flex align-items-center justify-content-center shadow-sm border border-secondary border-opacity-10" style={{ width: '48px', height: '48px' }}>
                          <i key={`${timeCategory}-${horasCategoriaAtual.toFixed(2)}`} className={`bi fs-4 horas-modal-reactive-icon ${timeCategory === 'Projeto' ? 'bi-rulers text-primary' : timeCategory === 'Cadastro' ? 'bi-keyboard text-secondary' : 'bi-fire text-danger'}`}></i>
                        </div>
                      </div>

                      <div className="bg-white border rounded-4 shadow-sm p-3 flex-grow-1 d-flex flex-column gap-2">
                        <div>
                          <div className="d-flex justify-content-between align-items-center mb-2.5 pb-2 border-bottom">
                            <span className="d-inline-flex align-items-center fw-bold text-secondary text-uppercase" style={{ fontSize: '0.74rem', letterSpacing: '0.04em', gap: '6px' }}>
                              <i className="bi bi-layers text-primary"></i>Distribuição por Etapa
                            </span>
                            <span className={`badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 rounded-pill px-2.5 py-1 fw-bold tabular-nums horas-modal-total-pill${totalHorasProjeto(selected) > 0 ? ' is-positive' : ''}`} style={{ fontSize: '0.72rem' }}>
                              Total: {totalHorasProjeto(selected).toFixed(1)}h ({horasHHMM(totalHorasProjeto(selected))})
                            </span>
                          </div>

                          <div className="d-flex flex-column gap-2">
                            {CATEGORIAS.map((cat) => {
                              const active = timeCategory === cat.id;
                              const valH = getHorasCategoriaProjeto(selected, cat.id);
                              const accent = cat.id === 'Projeto' ? '#2563eb' : cat.id === 'Cadastro' ? '#475569' : '#dc2626';
                              return (
                                <button
                                  key={cat.id}
                                  type="button"
                                  className={`horas-modal-stage-row horas-modal-stage-row--${cat.id.toLowerCase()}${active ? ' is-active' : ''}`}
                                  onClick={() => {
                                    setTimeCategory(cat.id);
                                    setDirectHoursInput(valH.toFixed(2));
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    width: '100%',
                                    padding: '10px 12px',
                                    borderRadius: '10px',
                                    cursor: 'pointer',
                                    textAlign: 'left',
                                  }}
                                >
                                  <span className="d-inline-flex align-items-center gap-2 fw-bold" style={{ fontSize: '0.84rem', color: '#0f172a' }}>
                                    <i className={`bi ${cat.icon}`} style={{ color: accent }}></i>
                                    {cat.label}
                                    {active && (
                                      <span className="horas-modal-stage-badge" style={{ fontSize: '0.66rem', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', backgroundColor: accent, color: '#ffffff' }}>
                                        Ativa
                                      </span>
                                    )}
                                  </span>
                                  <span className="fw-bold tabular-nums" style={{ fontSize: '0.86rem', color: '#0f172a' }}>
                                    {valH.toFixed(1)}h <span className="text-muted fw-normal">({horasHHMM(valH)})</span>
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                            <span>Mão de Obra (R$ 84/h):</span>
                            <span className="tabular-nums fw-bold text-dark">{moeda(custoMaoObra)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                            <span>Custo Material:</span>
                            <span className="tabular-nums fw-bold text-dark">{moeda(custoMaterial)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center pt-2 border-top" style={{ borderColor: '#cbd5e1' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase' }}>
                              Valor Imobilizado:
                            </span>
                            <span key={valorImobilizado.toFixed(2)} className="tabular-nums horas-modal-reactive-cost" style={{ fontSize: '0.96rem', fontWeight: 800, color: '#15803d' }}>
                              {moeda(valorImobilizado)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <style dangerouslySetInnerHTML={{
                      __html: `
                    .project-hours-tabs.sliding-tabs-capsule { background-color: #f8fafc !important; border-color: #e2e8f0 !important; }
                    .cursor-pointer { cursor: pointer; }
                    .hover-border-primary:hover { border-color: #0d6efd !important; }
                    .hover-bg-white:hover { background-color: #ffffff !important; }
                  `}} />
                  </div>
                </div>
              );
            })()}

            <div className="app-modal-footer card-footer bg-white py-3 px-4 px-md-5 border-top flex-shrink-0 d-flex justify-content-between align-items-center app-hours-modal-footer" style={{ borderBottomLeftRadius: '20px', borderBottomRightRadius: '20px', flexShrink: 0, zIndex: 11 }}>
              <div className="d-flex gap-3"></div>
              <button type="button" className="btn btn-primary fw-bold px-5 shadow-sm transition-all horas-modal-footer-action" onClick={() => { setTimeCategory(null); setDateRange(undefined); }}>
                Concluir / Voltar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: ATUALIZAR ETAPA DO PROJETO */}
      {selected && statusModalOpen && (
        <div className="project-management-modal app-modal-backdrop" style={{ zIndex: 1300 }} role="presentation" onClick={() => setStatusModalOpen(false)}>
          <div style={{ width: 'min(94vw, 750px)', maxWidth: '750px' }} role="dialog" aria-modal="true" onClick={event => event.stopPropagation()}>
            <div className="modal-content bg-white border-0 shadow-lg rounded-4 overflow-hidden app-adaptive-modal" style={{ display: 'flex', flexDirection: 'column', maxHeight: 'calc(100dvh - 32px)', overflow: 'hidden' }}>
              <div className="app-modal-header modal-header bg-white px-4 px-md-5 py-3 border-bottom d-flex align-items-center justify-content-between flex-shrink-0" style={{ flexShrink: 0 }}>
                <div className="d-flex align-items-center">
                  <button
                    type="button"
                    className="btn btn-light rounded-circle me-3 d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light flex-shrink-0"
                    onClick={() => setStatusModalOpen(false)}
                    style={{ width: '36px', height: '36px' }}
                    title="Voltar para tela anterior"
                  >
                    <i className="bi bi-arrow-left fs-5"></i>
                  </button>
                  <div>
                    <h5 className="fw-bold text-dark mb-0 d-flex align-items-center" style={{ fontSize: '1.25rem' }}>
                      <i className="bi bi-check2-circle me-2 text-success"></i> Atualizar Etapa do Projeto
                    </h5>
                    <div className="text-muted small mt-1">{selected.referencia} · {selected.titulo}</div>
                  </div>
                </div>
                <button type="button" className="btn-close" onClick={() => setStatusModalOpen(false)} aria-label="Fechar"></button>
              </div>

              <div className="app-modal-body app-modal-scroll modal-body bg-light p-4" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
                <div className="row g-4 justify-content-center">
                  <div className="col-md-6">
                    <SmartPopover
                      isOpen={showStatusDropdown}
                      onClose={() => setShowStatusDropdown(false)}
                      matchWidth={true}
                      trigger={
                        <div
                          className={`bg-white border border-secondary border-opacity-25 rounded-4 d-flex align-items-center p-3 transition-all shadow-sm custom-select-box ${showStatusDropdown ? 'focus-active' : ''}`}
                          tabIndex={0}
                          onClick={() => { setShowDatePicker(false); setShowStatusDropdown(!showStatusDropdown); }}
                          style={{ cursor: 'pointer' }}
                        >
                          <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}>
                            <i className="bi bi-tag-fill fs-5"></i>
                          </div>
                          <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                            <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>
                              Etapa do Projeto
                            </span>
                            <span className="fw-bold text-dark fs-5" style={{ marginTop: '-2px' }}>{statusFormData.status}</span>
                          </div>
                          <div className="me-2 text-muted">
                            <i className={`bi bi-chevron-down fs-5 icon-transition ${showStatusDropdown ? 'open' : ''}`}></i>
                          </div>
                        </div>
                      }
                    >
                      <div className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-2 custom-scrollbar" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                        {STATUS.map(s => {
                          const isSelected = statusFormData.status === s;
                          return (
                            <div
                              key={s}
                              className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                setStatusFormData(prev => ({ ...prev, status: s }));
                                setShowStatusDropdown(false);
                              }}
                            >
                              {s}
                            </div>
                          );
                        })}
                      </div>
                    </SmartPopover>
                  </div>

                  <div className="col-md-6">
                    <SmartPopover
                      isOpen={showDatePicker}
                      onClose={() => setShowDatePicker(false)}
                      matchWidth={false}
                      trigger={
                        <div
                          className={`bg-white border border-secondary border-opacity-25 rounded-4 shadow-sm d-flex align-items-center p-3 custom-select-box ${showDatePicker ? 'focus-active' : ''}`}
                          tabIndex={0}
                          onClick={() => { setShowStatusDropdown(false); setShowDatePicker(!showDatePicker); }}
                          style={{ cursor: 'pointer' }}
                        >
                          <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}>
                            <i className="bi bi-calendar3 fs-5"></i>
                          </div>
                          <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                            <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>
                              Data Efetiva
                            </span>
                            <span className="fw-bold text-dark fs-5" style={{ marginTop: '-2px' }}>{formatarDataVisual(statusFormData.data)}</span>
                          </div>
                          <div className="me-2 text-muted">
                            <i className={`bi bi-chevron-down fs-5 icon-transition ${showDatePicker ? 'open' : ''}`}></i>
                          </div>
                        </div>
                      }
                    >
                      {renderInteractiveCalendar()}
                    </SmartPopover>
                  </div>
                </div>
              </div>

              <div className="app-modal-footer modal-footer bg-white py-3 px-4 px-md-5 border-top d-flex justify-content-between flex-shrink-0" style={{ flexShrink: 0 }}>
                <button type="button" className="btn btn-light rounded-pill px-4 fw-bold" onClick={() => setStatusModalOpen(false)}>
                  Cancelar
                </button>
                <button type="button" className="btn btn-primary rounded-pill px-4 fw-bold shadow-sm" onClick={salvarStatusModal}>
                  <i className="bi bi-check2-circle me-1"></i> Salvar Etapa
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GESTÃO DO PROJETO (PADRONIZADO 100% COM GESTÃO DO GABARITO) */}
      <ModalWrapper
        isOpen={Boolean(selected && !timeCategory && !statusModalOpen)}
        onClose={() => {
          setSelected(null);
          setCostDetailsOpen(false);
          setHoursSummaryOpen(false);
          setImagePreviewOpen(false);
          setStatusModalOpen(false);
        }}
        className="modal-content bg-white border-0 shadow-lg project-management-modal unified-management-modal d-flex flex-column overflow-hidden"
        style={{
          width: 'min(94vw, 1100px)',
          maxWidth: '1100px',
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '16px',
          overflow: 'hidden',
          animation: 'slideDownControl 0.2s ease-out',
        }}
      >
        {selected && (
          <>
            {/* HEADER */}
            <div
              className="app-modal-header"
              style={{
                padding: '14px 20px',
                backgroundColor: '#ffffff',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderTopLeftRadius: '16px',
                borderTopRightRadius: '16px',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1, marginRight: '12px' }}>
                <div
                  style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '12px',
                    backgroundColor: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#2563eb',
                    flexShrink: 0,
                    overflow: 'hidden',
                  }}
                >
                  {selected.miniatura_url ? (
                    <img src={selected.miniatura_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <i className="bi bi-building-gear" style={{ fontSize: '1.2rem', lineHeight: 1 }}></i>
                  )}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '3px' }}>
                    <h2 style={{ fontSize: '1.12rem', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                      Gestão do Projeto de Infraestrutura
                    </h2>
                    {(() => {
                      const st = selected.status_atual || 'Projeto';
                      let softStyle = { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
                      if (st === 'Fabricação/Execução') softStyle = { bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' };
                      else if (st === 'Concluído') softStyle = { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
                      return (
                        <button
                          type="button"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            background: softStyle.bg,
                            color: softStyle.color,
                            border: `1px solid ${softStyle.border}`,
                            borderRadius: '999px',
                            padding: '3px 10px',
                            fontSize: '12px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            lineHeight: 1.2,
                          }}
                          title="Clique para avançar ou alterar etapa"
                          onClick={() => abrirModalStatus(selected)}
                        >
                          <i className="bi bi-circle-fill" style={{ fontSize: '6px' }}></i>
                          <span>{st}</span>
                          <i className="bi bi-chevron-expand" style={{ fontSize: '10px', opacity: 0.85 }}></i>
                        </button>
                      );
                    })()}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    {selected.referencia?.trim() ? (
                      <button
                        type="button"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          color: '#334155',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title="Clique para copiar referência"
                        onClick={() => copiarReferencia(selected.referencia)}
                      >
                        <i className="bi bi-upc-scan" style={{ color: '#2563eb' }}></i>
                        <span className="tabular-nums">{selected.referencia.trim()}</span>
                        <i className="bi bi-copy" style={{ color: '#94a3b8', fontSize: '10px' }}></i>
                      </button>
                    ) : (
                      <span
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 8px',
                          borderRadius: '6px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          color: '#64748b',
                          fontSize: '11.5px',
                          fontWeight: 600,
                        }}
                      >
                        <i className="bi bi-upc-scan" style={{ color: '#94a3b8' }}></i>
                        <span>Sem ref.</span>
                      </span>
                    )}
                    <span style={{ color: '#cbd5e1' }}>·</span>
                    <span
                      style={{
                        fontSize: '12px',
                        fontWeight: 500,
                        color: '#64748b',
                        maxWidth: '420px',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {selected.titulo || 'Projeto sem título cadastrado'}
                    </span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn-close shrink-0"
                onClick={() => {
                  setSelected(null);
                  setCostDetailsOpen(false);
                  setHoursSummaryOpen(false);
                  setStatusModalOpen(false);
                }}
                aria-label="Fechar"
              ></button>
            </div>

            {/* CORPO DO MODAL ADAPTATIVO */}
            <div
              className="app-modal-body app-modal-scroll um-panel-body"
              style={{
                padding: '16px 20px',
                backgroundColor: '#f8fafc',
                flex: '1 1 auto',
                minHeight: 0,
                overflowY: 'auto',
              }}
            >
              <div
                className="um-panel-grid"
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                  gap: '16px',
                  alignItems: 'stretch',
                }}
              >
                {/* COLUNA ESQUERDA */}
                <div
                  className="um-panel-col"
                  style={{
                    gridColumn: 'span 5 / span 5',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px',
                    minWidth: 0,
                  }}
                >
                  {/* Card 1: Referência Cadastrada & Data Registro */}
                  <section
                    className="um-panel-card"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '14px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '12px',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#64748b',
                          marginBottom: '6px',
                        }}
                      >
                        Referência Cadastrada
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        {selected.referencia?.trim() ? (
                          <button
                            type="button"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '3px 9px',
                              borderRadius: '6px',
                              backgroundColor: '#f8fafc',
                              border: '1px solid #cbd5e1',
                              color: '#0f172a',
                              fontSize: '13px',
                              fontWeight: 700,
                              cursor: 'pointer',
                            }}
                            title="Clique para copiar referência"
                            onClick={() => copiarReferencia(selected.referencia)}
                          >
                            <span className="tabular-nums">{selected.referencia.trim()}</span>
                            <i className="bi bi-copy" style={{ color: '#64748b', fontSize: '11px' }}></i>
                          </button>
                        ) : (
                          <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b', fontStyle: 'italic' }}>
                            Sem ref.
                          </span>
                        )}
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            padding: '2px 8px',
                            borderRadius: '999px',
                            backgroundColor: '#f1f5f9',
                            border: '1px solid #e2e8f0',
                            color: '#475569',
                            fontSize: '11px',
                            fontWeight: 600,
                          }}
                        >
                          ID #{selected.id}
                        </span>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0 }}>
                      <div
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#64748b',
                          marginBottom: '6px',
                        }}
                      >
                        Data Registro
                      </div>
                      <span
                        className="tabular-nums"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '4px 10px',
                          borderRadius: '8px',
                          backgroundColor: '#f8fafc',
                          border: '1px solid #e2e8f0',
                          color: '#334155',
                          fontSize: '12px',
                          fontWeight: 600,
                        }}
                      >
                        <i className="bi bi-calendar-event" style={{ color: '#64748b' }}></i>
                        <span>{dateDisplay(selected.data_criacao)}</span>
                      </span>
                    </div>
                  </section>

                  {/* Card 2: Projeto e Escopo + Descrição & Escopo (Conectados sem vão branco) */}
                  <section
                    className="um-panel-card"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '14px 16px',
                      flex: '1 1 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'flex-start',
                    }}
                  >
                    {/* Bloco Superior: Título + Foto em destaque */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        <h3
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            color: '#64748b',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '6px',
                            margin: 0,
                          }}
                        >
                          <i className="bi bi-folder2-open" style={{ color: '#2563eb' }}></i>
                          <span>Projeto e Escopo</span>
                        </h3>
                      </div>

                      <h4
                        style={{
                          fontSize: '15px',
                          fontWeight: 700,
                          color: '#0f172a',
                          margin: 0,
                          lineHeight: 1.3,
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {selected.titulo || 'Projeto sem título cadastrado'}
                      </h4>

                      {selected.miniatura_url ? (
                        <>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <span style={{ fontSize: '10.5px', fontWeight: 700, color: '#64748b', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                              Foto do Projeto
                            </span>
                            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                              <button
                                type="button"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '4px 8px',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '7px',
                                  backgroundColor: '#ffffff',
                                  color: '#475569',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                                onClick={() => setImagePreviewOpen(true)}
                                title="Ampliar foto do projeto"
                              >
                                <i className="bi bi-arrows-fullscreen" style={{ color: '#2563eb' }}></i>
                                Ampliar
                              </button>
                              <label
                                htmlFor={`trocar-foto-detalhes-${selected.id}`}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '4px 8px',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '7px',
                                  backgroundColor: '#ffffff',
                                  color: '#475569',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  margin: 0,
                                }}
                                title="Trocar foto do projeto"
                              >
                                <i className="bi bi-camera text-primary"></i>
                                Trocar
                                <input
                                  type="file"
                                  id={`trocar-foto-detalhes-${selected.id}`}
                                  accept="image/jpeg,image/png,image/webp"
                                  className="d-none"
                                  onChange={(event) => {
                                    const file = event.target.files?.[0];
                                    if (file) void uploadImage(file, selected.id);
                                    event.currentTarget.value = '';
                                  }}
                                />
                              </label>
                              <button
                                type="button"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  padding: '4px 8px',
                                  border: '1px solid #fecaca',
                                  borderRadius: '7px',
                                  backgroundColor: '#fffafa',
                                  color: '#dc2626',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                                onClick={() => {
                                  setConfirmDialog({
                                    isOpen: true,
                                    title: 'Excluir Foto do Projeto',
                                    message: 'Tem certeza que deseja apagar a foto deste projeto do banco e do servidor?',
                                    confirmText: 'Sim, Excluir',
                                    type: 'danger',
                                    onConfirm: async () => {
                                      setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                      await removerFotoProjeto(selected.id);
                                    }
                                  });
                                }}
                                title="Remover foto do projeto"
                              >
                                <i className="bi bi-trash"></i>
                                Remover
                              </button>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="project-photo-wide project-photo-frame"
                            onClick={() => setImagePreviewOpen(true)}
                            title="Clique para ampliar a foto"
                            aria-label={`Ampliar foto do projeto ${selected.titulo}`}
                          >
                            <img
                              src={selected.miniatura_url}
                              alt={`Foto do projeto ${selected.titulo}`}
                              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                            />
                            <span className="project-photo-overlay position-absolute d-flex align-items-center justify-content-center bg-dark bg-opacity-25 text-white opacity-0" style={{ inset: 0 }}>
                              <i className="bi bi-arrows-fullscreen fs-5"></i>
                            </span>
                          </button>
                        </>
                      ) : (
                        <label
                          htmlFor={`adicionar-foto-detalhes-${selected.id}`}
                          className="project-photo-wide project-photo-placeholder"
                          title="Clique para adicionar foto do projeto"
                        >
                          <i className="bi bi-camera-fill" style={{ color: '#2563eb', fontSize: '22px', lineHeight: 1 }}></i>
                          <span style={{ color: '#1d4ed8', fontSize: '13px', fontWeight: 700 }}>
                            Adicionar Foto do Projeto
                          </span>
                          <span style={{ color: '#64748b', fontSize: '11px' }}>
                            Clique para enviar (JPG, PNG ou WEBP)
                          </span>
                          <input
                            type="file"
                            id={`adicionar-foto-detalhes-${selected.id}`}
                            accept="image/jpeg,image/png,image/webp"
                            className="d-none"
                            onChange={(event) => {
                              const file = event.target.files?.[0];
                              if (file) void uploadImage(file, selected.id);
                              event.currentTarget.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>

                    {/* Bloco Inferior: Descrição & Escopo conectado por linha divisória sutil */}
                    <div
                      style={{
                        borderTop: '1px solid #f1f5f9',
                        marginTop: '12px',
                        paddingTop: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        flex: '1 1 auto',
                        minWidth: 0,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                        <span
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            color: '#64748b',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                          }}
                        >
                          <i className="bi bi-text-left" style={{ color: '#2563eb' }}></i>
                          <span>Descrição & Escopo</span>
                        </span>
                        {!editingEscopo && (
                          <button
                            type="button"
                            style={{
                              background: 'transparent',
                              border: 'none',
                              padding: 0,
                              fontSize: '12px',
                              fontWeight: 600,
                              color: '#2563eb',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              cursor: 'pointer',
                            }}
                            onClick={() => {
                              setEscopoTexto(selected.descricao || '');
                              setEditingEscopo(true);
                            }}
                            title="Editar escopo diretamente"
                          >
                            <i className="bi bi-pencil-square" style={{ fontSize: '11px' }}></i>
                            <span>{selected.descricao?.trim() ? 'Editar' : 'Adicionar'}</span>
                          </button>
                        )}
                      </div>

                      {editingEscopo ? (
                        <div
                          style={{
                            padding: '10px 12px',
                            backgroundColor: '#ffffff',
                            border: '1px solid #93c5fd',
                            borderRadius: '10px',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '8px',
                            flex: '1 1 auto',
                          }}
                        >
                          <textarea
                            className="form-control form-control-sm border shadow-none bg-white p-2"
                            style={{
                              fontSize: '0.82rem',
                              resize: 'none',
                              borderRadius: '8px',
                              minHeight: '68px',
                              lineHeight: '1.4',
                            }}
                            placeholder="Escreva a descrição / escopo deste projeto..."
                            value={escopoTexto}
                            onChange={(e) => setEscopoTexto(e.target.value)}
                            autoFocus
                            disabled={savingEscopo}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingEscopo(false);
                              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                                e.preventDefault();
                                void salvarEscopo();
                              }
                            }}
                          />
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <small style={{ fontSize: '0.68rem', color: '#64748b' }}>
                              <kbd className="bg-slate-50 text-slate-600 border border-slate-200 px-1 py-0.5 rounded" style={{ fontSize: '0.65rem' }}>Ctrl+Enter</kbd> salva
                            </small>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                              <button
                                type="button"
                                style={{
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  border: '1px solid #e2e8f0',
                                  backgroundColor: '#ffffff',
                                  color: '#475569',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                                onClick={() => setEditingEscopo(false)}
                                disabled={savingEscopo}
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                style={{
                                  padding: '4px 12px',
                                  borderRadius: '6px',
                                  border: 'none',
                                  backgroundColor: '#2563eb',
                                  color: '#ffffff',
                                  fontSize: '11.5px',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  cursor: 'pointer',
                                }}
                                onClick={salvarEscopo}
                                disabled={savingEscopo}
                              >
                                {savingEscopo ? (
                                  <>
                                    <span className="spinner-border spinner-border-sm" role="status" style={{ width: '0.65rem', height: '0.65rem' }}></span>
                                    <span>Salvando...</span>
                                  </>
                                ) : (
                                  <>
                                    <i className="bi bi-check2"></i>
                                    <span>Salvar</span>
                                  </>
                                )}
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : selected.descricao?.trim() ? (
                        <div
                          className="custom-scrollbar"
                          style={{
                            padding: '10px 12px',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            borderRadius: '10px',
                            overflowY: 'auto',
                            minHeight: '72px',
                            maxHeight: '110px',
                            flex: '1 1 auto',
                            cursor: 'pointer',
                          }}
                          title="Clique para editar o escopo diretamente"
                          onClick={() => {
                            setEscopoTexto(selected.descricao || '');
                            setEditingEscopo(true);
                          }}
                        >
                          <p className="project-description" style={{ fontSize: '12.5px', color: '#334155', margin: 0, lineHeight: 1.5 }}>
                            {selected.descricao}
                          </p>
                        </div>
                      ) : (
                        <div
                          style={{
                            padding: '10px 12px',
                            borderRadius: '10px',
                            background: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '4px',
                            textAlign: 'center',
                            cursor: 'pointer',
                            flex: '1 1 auto',
                            minHeight: '72px',
                            maxHeight: '110px',
                            overflowY: 'auto',
                          }}
                          onClick={() => {
                            setEscopoTexto('');
                            setEditingEscopo(true);
                          }}
                          title="Clique para adicionar o escopo deste projeto"
                        >
                          <i className="bi bi-chat-left-text" style={{ color: '#94a3b8', fontSize: '16px', lineHeight: 1, marginBottom: '2px' }}></i>
                          <span style={{ fontSize: '12px', fontWeight: 500, color: '#64748b' }}>Sem descrição cadastrada.</span>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: '#2563eb' }}>+ Adicionar escopo</span>
                        </div>
                      )}
                    </div>
                  </section>

                  {/* Card 3: Valor Total Imobilizado */}
                  <section
                    className="um-value-card um-panel-card"
                    style={{
                      background: 'linear-gradient(to right, #ecfdf5, #f0fdfa)',
                      border: '1px solid #a7f3d0',
                      borderRadius: '12px',
                      padding: '12px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      flexShrink: 0,
                    }}
                    onClick={() => setCostDetailsOpen(true)}
                    title="Clique para ver o relatório financeiro e composição de custos"
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                      <div
                        style={{
                          width: '38px',
                          height: '38px',
                          borderRadius: '50%',
                          backgroundColor: '#059669',
                          color: '#ffffff',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 700,
                          fontSize: '17px',
                          flexShrink: 0,
                          boxShadow: '0 1px 3px rgba(5, 150, 105, 0.25)',
                        }}
                      >
                        <i className="bi bi-currency-dollar" style={{ lineHeight: 1 }}></i>
                      </div>
                      <div style={{ minWidth: 0 }}>
                        <div
                          style={{
                            fontSize: '10.5px',
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.05em',
                            color: '#065f46',
                            marginBottom: '2px',
                          }}
                        >
                          Valor Total Imobilizado
                        </div>
                        <div
                          className="tabular-nums"
                          style={{
                            fontSize: '1.22rem',
                            fontWeight: 800,
                            color: '#065f46',
                            lineHeight: 1.1,
                          }}
                        >
                          {moeda(financeiro(selected).total)}
                        </div>
                      </div>
                    </div>
                    <span
                      className="um-value-cta"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '5px 12px',
                        borderRadius: '999px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #a7f3d0',
                        color: '#065f46',
                        fontSize: '12px',
                        fontWeight: 600,
                        flexShrink: 0,
                      }}
                    >
                      <span>Ver custos</span>
                      <i className="bi bi-arrow-right"></i>
                    </span>
                  </section>
                </div>

                {/* COLUNA DIREITA */}
                <div
                  className="um-panel-col"
                  style={{
                    gridColumn: 'span 7 / span 7',
                    display: 'flex',
                    flexDirection: 'column',
                    justifyContent: 'space-between',
                    gap: '14px',
                    minWidth: 0,
                  }}
                >
                  {/* Card 1: Progresso do Projeto */}
                  <section
                    className="um-panel-card"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '14px 16px',
                      position: 'relative',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
                      <h3
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#64748b',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          margin: 0,
                        }}
                      >
                        <i className="bi bi-bezier2" style={{ color: '#2563eb' }}></i>
                        <span>Progresso do Projeto</span>
                      </h3>
                      <button
                        type="button"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '3px 10px',
                          borderRadius: '999px',
                          backgroundColor: selected.status_atual === 'Concluído' ? '#ecfdf5' : '#eff6ff',
                          border: `1px solid ${selected.status_atual === 'Concluído' ? '#a7f3d0' : '#bfdbfe'}`,
                          color: selected.status_atual === 'Concluído' ? '#047857' : '#1d4ed8',
                          fontSize: '11.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                        title="Clique para avançar ou alterar etapa e data"
                        onClick={() => abrirModalStatus(selected)}
                      >
                        <span>Fase: {selected.status_atual || 'Projeto'}</span>
                        <i className="bi bi-pencil-square" style={{ fontSize: '10px' }}></i>
                      </button>
                    </div>
                    <div className="relative flex justify-between items-start w-full px-2 mt-1 mb-0.5" style={{ zIndex: 1 }}>
                      <div className="absolute" style={{ top: 15, left: '16%', right: '16%', height: 3, backgroundColor: '#e2e8f0', zIndex: 0, borderRadius: 2 }} />
                      <div className="absolute" style={{ top: 15, left: '16%', width: `${(STATUS.indexOf(selected.status_atual) / (STATUS.length - 1)) * 68}%`, height: 3, backgroundColor: selected.status_atual === 'Concluído' ? '#10b981' : '#3b82f6', zIndex: 0, borderRadius: 2, transition: 'width 0.5s ease' }} />
                      {STATUS.map((status, index) => {
                        const currentIndex = STATUS.indexOf(selected.status_atual);
                        const isFinishedAll = selected.status_atual === 'Concluído';
                        const isPassed = index <= currentIndex;
                        const isCurrent = index === currentIndex && !isFinishedAll;
                        const pulseClass = isCurrent ? 'pulse-active' : '';
                        const iconColor = isPassed ? 'bg-success border-success text-white' : (isCurrent ? `bg-primary border-primary text-white ${pulseClass}` : 'um-step-pending');
                        const stepTextColor = isPassed ? 'text-emerald-600' : (isCurrent ? 'text-blue-600' : 'text-slate-500');

                        return (
                          <button
                            key={status}
                            type="button"
                            className="project-step-button border-0 bg-transparent relative flex flex-col items-center gap-1 px-1"
                            style={{ zIndex: 1, width: '32%', cursor: 'pointer' }}
                            onClick={() => void updateStatus(selected, status)}
                            title={`Definir etapa: ${status} (Atalho Rápido)`}
                            aria-label={`Definir etapa: ${status}`}
                            aria-current={selected.status_atual === status ? 'step' : undefined}
                          >
                            <div
                              className={`rounded-circle d-flex align-items-center justify-content-center border border-3 shadow-sm ${iconColor}`}
                              style={{ width: 32, height: 32, transition: 'all 0.3s ease' }}
                            >
                              {isPassed && !isCurrent ? <i className="bi bi-check-lg fw-bold fs-6"></i> : <span style={{ fontSize: '0.82rem', fontWeight: '900' }}>{index + 1}</span>}
                            </div>
                            <span className={`text-xs font-bold text-center mt-0.5 ${stepTextColor}`}>{status}</span>
                            {index === 0 && selected.data_criacao ? (
                              <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap tabular-nums">
                                <i className="bi bi-calendar-event text-slate-400 me-1"></i>{dateDisplay(selected.data_criacao)}
                              </span>
                            ) : null}
                            {index === STATUS.length - 1 && isPassed ? (
                              <span className="text-[11px] font-semibold text-emerald-600 whitespace-nowrap tabular-nums">
                                <i className="bi bi-calendar-check me-1"></i>Concluído
                              </span>
                            ) : null}
                            {index !== 0 && index !== STATUS.length - 1 && isPassed ? (
                              <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap opacity-40 tabular-nums">--/--/----</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Card 2: Ações e Gerenciamento */}
                  <section
                    className="um-panel-card"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '14px 16px',
                      flexShrink: 0,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
                      <h3
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#64748b',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          margin: 0,
                        }}
                      >
                        <i className="bi bi-lightning-charge-fill" style={{ color: '#f59e0b' }}></i>
                        <span>Ações e Gerenciamento</span>
                      </h3>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '10px' }}>
                      <button
                        type="button"
                        className="um-action-btn um-action-stage"
                        style={{
                          padding: '10px 8px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textAlign: 'center',
                          gap: '3px',
                          cursor: 'pointer',
                          width: '100%',
                        }}
                        onClick={() => abrirModalStatus(selected)}
                        title="Avançar fase ou alterar data manualmente"
                      >
                        <span
                          className="um-action-icon"
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '8px',
                            backgroundColor: '#ecfdf5',
                            color: '#059669',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: '2px',
                          }}
                        >
                          <i className="bi bi-check2-circle" style={{ fontSize: '15px', lineHeight: 1 }}></i>
                        </span>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', lineHeight: 1.2 }}>Etapa</span>
                        <span style={{ fontSize: '11px', fontWeight: 500, color: '#64748b', lineHeight: 1.2 }}>Avançar fase</span>
                      </button>

                      <button
                        type="button"
                        className="um-action-btn um-action-edit"
                        style={{
                          padding: '10px 8px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textAlign: 'center',
                          gap: '3px',
                          cursor: 'pointer',
                          width: '100%',
                        }}
                        onClick={() => openEdit(selected)}
                        title="Editar dados cadastrais"
                      >
                        <span
                          className="um-action-icon"
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '8px',
                            backgroundColor: '#eff6ff',
                            color: '#2563eb',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: '2px',
                          }}
                        >
                          <i className="bi bi-pencil-square" style={{ fontSize: '15px', lineHeight: 1 }}></i>
                        </span>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', lineHeight: 1.2 }}>Editar</span>
                        <span style={{ fontSize: '11px', fontWeight: 500, color: '#64748b', lineHeight: 1.2 }}>Cadastro</span>
                      </button>

                      <button
                        type="button"
                        className="um-action-btn um-action-cost"
                        style={{
                          padding: '10px 8px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#ffffff',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          justifyContent: 'center',
                          textAlign: 'center',
                          gap: '3px',
                          cursor: 'pointer',
                          width: '100%',
                        }}
                        onClick={() => setCostDetailsOpen(true)}
                        title="Ver relatório de composição de custos"
                      >
                        <span
                          className="um-action-icon"
                          style={{
                            width: '30px',
                            height: '30px',
                            borderRadius: '8px',
                            backgroundColor: '#ecfeff',
                            color: '#0891b2',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            marginBottom: '2px',
                          }}
                        >
                          <i className="bi bi-currency-dollar" style={{ fontSize: '15px', lineHeight: 1 }}></i>
                        </span>
                        <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', lineHeight: 1.2 }}>Custos</span>
                        <span style={{ fontSize: '11px', fontWeight: 500, color: '#64748b', lineHeight: 1.2 }}>Financeiro</span>
                      </button>
                    </div>
                  </section>

                  {/* Card 3: Apontamento de Horas (Alinhado na base com Valor Total Imobilizado) */}
                  <section
                    className="um-panel-card"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      padding: '14px 16px',
                      flex: '1 1 auto',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: '12px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                      <h3
                        style={{
                          fontSize: '10.5px',
                          fontWeight: 700,
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em',
                          color: '#64748b',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          margin: 0,
                        }}
                      >
                        <i className="bi bi-stopwatch-fill" style={{ color: '#2563eb' }}></i>
                        <span>Apontamento de Horas</span>
                      </h3>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span
                          className="tabular-nums"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            color: '#334155',
                            fontSize: '11.5px',
                            fontWeight: 600,
                          }}
                        >
                          <span>Total:</span>
                          <strong style={{ color: '#2563eb', fontWeight: 700 }}>{totalHorasProjeto(selected).toFixed(1)}h</strong>
                          <span style={{ color: '#64748b' }}>({horasHHMM(totalHorasProjeto(selected))})</span>
                        </span>
                        <button
                          type="button"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '3px 10px',
                            borderRadius: '999px',
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            color: '#475569',
                            fontSize: '11.5px',
                            fontWeight: 600,
                            cursor: 'pointer',
                          }}
                          onClick={() => setHoursSummaryOpen(true)}
                          title="Ver resumo detalhado das horas"
                        >
                          <i className="bi bi-bar-chart-line"></i>
                          <span>Ver Detalhes</span>
                        </button>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px', flex: '1 1 auto' }}>
                      {/* Projeto */}
                      <div
                        role="button"
                        tabIndex={0}
                        className="um-time-card"
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          border: '1px solid #bfdbfe',
                          backgroundColor: '#eff6ff',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                          cursor: 'pointer',
                        }}
                        onClick={() => void openHours('Projeto')}
                        title="Clique para lançar horas de Projeto"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              backgroundColor: '#dbeafe',
                              color: '#1d4ed8',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <i className="bi bi-rulers" style={{ fontSize: '12px', lineHeight: 1 }}></i>
                          </span>
                          <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#1d4ed8' }}>Projeto</span>
                        </div>
                        <div style={{ borderTop: '1px solid rgba(29, 78, 216, 0.14)', width: '100%' }} />
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '4px' }}>
                          <span className="tabular-nums" style={{ fontSize: '1.18rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                            {Number(selected.horas_projeto || 0).toFixed(1)}h
                          </span>
                          <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                            {horasHHMM(selected.horas_projeto || 0)}
                          </span>
                        </div>
                        <div>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 12px',
                              borderRadius: '8px',
                              fontSize: '12px',
                              fontWeight: 600,
                              background: '#ffffff',
                              color: '#1d4ed8',
                              border: '1px solid #cbd5e1',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                              cursor: 'pointer',
                              lineHeight: 1.2,
                            }}
                          >
                            <i className="bi bi-plus-circle"></i>
                            <span>Apontar</span>
                          </span>
                        </div>
                      </div>

                      {/* Cadastro */}
                      <div
                        role="button"
                        tabIndex={0}
                        className="um-time-card"
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          backgroundColor: '#f8fafc',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                          cursor: 'pointer',
                        }}
                        onClick={() => void openHours('Cadastro')}
                        title="Clique para lançar horas de Cadastro"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              backgroundColor: '#e2e8f0',
                              color: '#334155',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <i className="bi bi-keyboard" style={{ fontSize: '12px', lineHeight: 1 }}></i>
                          </span>
                          <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#334155' }}>Cadastro</span>
                        </div>
                        <div style={{ borderTop: '1px solid #e2e8f0', width: '100%' }} />
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '4px' }}>
                          <span className="tabular-nums" style={{ fontSize: '1.18rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                            {Number(selected.horas_cadastro || 0).toFixed(1)}h
                          </span>
                          <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                            {horasHHMM(selected.horas_cadastro || 0)}
                          </span>
                        </div>
                        <div>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 12px',
                              borderRadius: '8px',
                              fontSize: '12px',
                              fontWeight: 600,
                              background: '#ffffff',
                              color: '#334155',
                              border: '1px solid #cbd5e1',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                              cursor: 'pointer',
                              lineHeight: 1.2,
                            }}
                          >
                            <i className="bi bi-plus-circle"></i>
                            <span>Apontar</span>
                          </span>
                        </div>
                      </div>

                      {/* Montagem */}
                      <div
                        role="button"
                        tabIndex={0}
                        className="um-time-card"
                        style={{
                          padding: '12px 14px',
                          borderRadius: '10px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: '8px',
                          cursor: 'pointer',
                        }}
                        onClick={() => void openHours('Montagem')}
                        title="Clique para lançar horas de Montagem"
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span
                            style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '6px',
                              backgroundColor: '#fee2e2',
                              color: '#dc2626',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <i className="bi bi-fire" style={{ fontSize: '12px', lineHeight: 1 }}></i>
                          </span>
                          <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#dc2626' }}>Montagem</span>
                        </div>
                        <div style={{ borderTop: '1px solid rgba(220, 38, 38, 0.14)', width: '100%' }} />
                        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '4px' }}>
                          <span className="tabular-nums" style={{ fontSize: '1.18rem', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                            {Number(selected.horas_montagem || 0).toFixed(1)}h
                          </span>
                          <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                            {horasHHMM(selected.horas_montagem || 0)}
                          </span>
                        </div>
                        <div>
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              padding: '5px 12px',
                              borderRadius: '8px',
                              fontSize: '12px',
                              fontWeight: 600,
                              background: '#ffffff',
                              color: '#dc2626',
                              border: '1px solid #cbd5e1',
                              boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
                              cursor: 'pointer',
                              lineHeight: 1.2,
                            }}
                          >
                            <i className="bi bi-plus-circle"></i>
                            <span>Apontar</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </section>
                </div>
              </div>
            </div>

            {/* RODAPÉ (IDÊNTICO AO MODAL GESTÃO DO GABARITO) */}
            <div
              className="app-modal-footer"
              style={{
                padding: '12px 20px',
                backgroundColor: '#ffffff',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                borderBottomLeftRadius: '16px',
                borderBottomRightRadius: '16px',
                flexShrink: 0,
              }}
            >
              <button
                type="button"
                style={{
                  padding: '7px 14px',
                  borderRadius: '8px',
                  border: '1px solid #fecaca',
                  backgroundColor: '#ffffff',
                  color: '#dc2626',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  cursor: 'pointer',
                }}
                onClick={() => setPendingDelete({ type: 'project', project: selected })}
              >
                <i className="bi bi-trash"></i>
                <span>Excluir Projeto</span>
              </button>
              <button
                type="button"
                style={{
                  padding: '7px 22px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#2563eb',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: 600,
                  boxShadow: '0 1px 2px rgba(37, 99, 235, 0.2)',
                  cursor: 'pointer',
                }}
                onClick={() => {
                  setSelected(null);
                  setCostDetailsOpen(false);
                  setHoursSummaryOpen(false);
                  setStatusModalOpen(false);
                }}
              >
                Fechar Janela
              </button>
            </div>
          </>
        )}
      </ModalWrapper>
      {selected && hoursSummaryOpen && (
        <div className="project-hours-summary-backdrop" role="presentation" onClick={() => setHoursSummaryOpen(false)}>
          <section
            className="project-hours-summary-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="project-hours-summary-title"
            onClick={event => event.stopPropagation()}
          >
            <header className="project-hours-summary-header">
              <div>
                <h2 id="project-hours-summary-title">
                  <i className="bi bi-bar-chart-line text-primary me-2"></i>Resumo de Horas
                </h2>
                <span>{selected.referencia} · {selected.titulo}</span>
              </div>
              <button type="button" className="project-hours-summary-close" onClick={() => setHoursSummaryOpen(false)} aria-label="Fechar resumo de horas">
                <i className="bi bi-x-lg"></i>
              </button>
            </header>
            <div className="project-hours-summary-body">
              {[
                { label: 'Projeto', hours: selected.horas_projeto, icon: 'bi-rulers', color: 'project' },
                { label: 'Cadastro', hours: selected.horas_cadastro, icon: 'bi-keyboard', color: 'cadastro' },
                { label: 'Montagem', hours: selected.horas_montagem, icon: 'bi-fire', color: 'execucao' }
              ].map(category => (
                <div className={`project-hours-summary-row project-hours-summary-${category.color}`} key={category.label}>
                  <span><i className={`bi ${category.icon}`}></i>{category.label}</span>
                  <strong>{horasHHMM(category.hours)}</strong>
                </div>
              ))}
              <div className="project-hours-summary-total">
                <span>TOTAL GERAL</span>
                <strong>{horasHHMM(totalHorasProjeto(selected))}</strong>
              </div>
            </div>
          </section>
        </div>
      )}
      {selected && costDetailsOpen && (
        <div className="project-cost-modal-backdrop" role="presentation" onClick={() => setCostDetailsOpen(false)}>
          <section className="project-cost-modal rounded-4 shadow-lg app-adaptive-modal" role="dialog" aria-modal="true" aria-labelledby="project-cost-title" onClick={event => event.stopPropagation()}>
            <header className="app-modal-header d-flex justify-content-between align-items-center gap-3 px-4 py-3 border-bottom bg-light flex-shrink-0">
              <h2 id="project-cost-title" className="h6 fw-bold text-secondary text-uppercase mb-0" style={{ letterSpacing: '0.5px' }}>
                <i className="bi bi-bar-chart-steps me-2 text-info"></i>Detalhamento e Relatório de Custos
              </h2>
              <button type="button" className="btn-close" aria-label="Fechar detalhamento de custos" onClick={() => setCostDetailsOpen(false)} />
            </header>
            <div className="app-modal-body app-modal-scroll p-3 p-md-4" style={{ flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <div>
                  <div className="text-muted small text-uppercase fw-bold">Projeto de Infraestrutura</div>
                  <div className="fw-bold text-dark">{selected.referencia} · {selected.titulo}</div>
                </div>
                <StatusBadge status={selected.status_atual} size="sm" />
              </div>

              <div className="row g-2 mb-3">
                <div className="col-6">
                  <div className="project-cost-summary-card rounded-3 p-3 text-center h-100">
                    <span className="d-block text-muted fw-bold text-uppercase mb-1" style={{ fontSize: '0.7rem' }}>Horas Investidas</span>
                    <span className="text-dark fw-bold fs-4">{horasHHMM(totalHorasProjeto(selected))} <span className="fs-6 fw-normal text-muted">h</span></span>
                  </div>
                </div>
                <div className="col-6">
                  <div className="project-cost-summary-card rounded-3 p-3 text-center h-100">
                    <span className="d-block text-muted fw-bold text-uppercase mb-1" style={{ fontSize: '0.7rem' }}>Custo por Hora</span>
                    <span className="text-dark fw-bold fs-4">{moeda(CUSTO_HORA)}</span>
                  </div>
                </div>
              </div>

              <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
                <div className="bg-light p-2 px-4 border-bottom">
                  <h3 className="fw-bold text-secondary mb-0 small text-uppercase" style={{ letterSpacing: '0.5px' }}>
                    <i className="bi bi-cash-coin me-2 text-success"></i>Composição do Valor Imobilizado
                  </h3>
                </div>
                <div className="p-3 d-flex flex-column gap-1">
                  <div className="d-flex justify-content-between align-items-center gap-3 p-2 px-3 rounded-3 project-cost-row">
                    <span className="text-muted fw-bold"><i className="bi bi-box-seam me-2 text-secondary"></i>Custos de materiais</span>
                    <span className="text-dark fw-bold text-nowrap">{moeda(numero(selected.custo_material))}</span>
                  </div>
                  <div className="d-flex justify-content-between align-items-center gap-3 p-2 px-3 rounded-3 project-cost-row">
                    <span className="text-muted fw-bold"><i className="bi bi-person-workspace me-2 text-secondary"></i>Mão de obra e execução ({horasHHMM(totalHorasProjeto(selected))} × {moeda(CUSTO_HORA)}/h)</span>
                    <span className="text-dark fw-bold text-nowrap">{moeda(financeiro(selected).labor)}</span>
                  </div>
                  <div className="project-cost-hours rounded-3 p-2 px-3 mt-2">
                    <div className="text-muted fw-bold small text-uppercase mb-2">Horas por categoria</div>
                    <div className="d-flex flex-wrap justify-content-between gap-2 small">
                      <span><i className="bi bi-rulers text-primary me-1"></i>Projeto: <strong>{horasHHMM(selected.horas_projeto)}</strong></span>
                      <span><i className="bi bi-keyboard text-secondary me-1"></i>Cadastro: <strong>{horasHHMM(selected.horas_cadastro)}</strong></span>
                      <span><i className="bi bi-fire text-danger me-1"></i>Montagem: <strong>{horasHHMM(selected.horas_montagem)}</strong></span>
                    </div>
                  </div>
                </div>
                <div className="project-cost-total px-4 py-3 d-flex justify-content-between align-items-center gap-3">
                  <span className="text-primary fw-bold text-uppercase" style={{ letterSpacing: '0.5px' }}>Valor Total Imobilizado</span>
                  <span className="text-primary fw-bold fs-3 text-nowrap">{moeda(financeiro(selected).total)}</span>
                </div>
              </div>
              <p className="small text-muted mt-3 mb-0"><i className="bi bi-info-circle me-1"></i>O valor é composto pelos materiais e pela mão de obra calculada a {moeda(CUSTO_HORA)} por hora (60 × 1,4 × H).</p>
            </div>
            <footer className="app-modal-footer px-4 py-3 border-top d-flex justify-content-end flex-shrink-0 bg-white">
              <button type="button" className="btn btn-primary rounded-3 px-4" onClick={() => setCostDetailsOpen(false)}>Voltar ao Projeto</button>
            </footer>
          </section>
        </div>
      )}
      {selected?.miniatura_url && imagePreviewOpen && (
        <div className="project-image-overlay" role="presentation" onClick={() => setImagePreviewOpen(false)}>
          <button type="button" className="project-image-close btn-close btn-close-white" aria-label="Fechar imagem" onClick={() => setImagePreviewOpen(false)} />
          <div className="d-flex flex-column align-items-center gap-3" onClick={event => event.stopPropagation()}>
            <img src={selected.miniatura_url} alt={`Foto ampliada do projeto ${selected.titulo}`} />
            <div className="d-flex gap-2">
              <label
                className="btn btn-primary btn-sm rounded-pill px-3 shadow mb-0 cursor-pointer"
                title="Trocar esta foto por outra (atualiza banco e servidor)"
              >
                <i className="bi bi-arrow-repeat me-1"></i> Trocar Foto
                <input
                  type="file"
                  accept="image/*"
                  className="d-none"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void uploadImage(file, selected.id);
                  }}
                />
              </label>
              <button
                type="button"
                className="btn btn-danger btn-sm rounded-pill px-3 shadow"
                onClick={() => {
                  setConfirmDialog({
                    isOpen: true,
                    title: 'Excluir Foto Permanentemente',
                    message: 'Tem certeza que deseja apagar a foto deste projeto do banco e do servidor?',
                    confirmText: 'Sim, Excluir Foto',
                    type: 'danger',
                    onConfirm: async () => {
                      setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                      await removerFotoProjeto(selected.id);
                    }
                  });
                }}
              >
                <i className="bi bi-trash me-1"></i> Excluir Foto Permanentemente
              </button>
            </div>
          </div>
        </div>
      )}
      {pendingDelete && (
        <div
          className="project-delete-backdrop"
          role="presentation"
          onClick={() => { if (!deleting) setPendingDelete(null); }}
        >
          <section
            className="project-delete-dialog bg-white rounded-4 shadow-lg p-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="project-delete-title"
            aria-describedby="project-delete-description"
            onClick={event => event.stopPropagation()}
          >
            <div className="d-flex align-items-start gap-3">
              <div className="project-delete-icon rounded-circle d-flex align-items-center justify-content-center flex-shrink-0">
                <i className="bi bi-trash3-fill"></i>
              </div>
              <div>
                <h2 id="project-delete-title" className="h5 fw-bold text-dark mb-2">Confirmar exclusão</h2>
                <p id="project-delete-description" className="text-secondary mb-0">
                  Deseja excluir o projeto <strong>{pendingDelete.project.referencia}</strong>? Esta ação não pode ser desfeita.
                </p>
              </div>
            </div>
            <div className="d-flex justify-content-end gap-2 mt-4">
              <button type="button" className="btn btn-light rounded-3 px-3" disabled={deleting} onClick={() => setPendingDelete(null)}>Cancelar</button>
              <button type="button" className="btn btn-danger rounded-3 px-3" disabled={deleting} onClick={() => void confirmDelete()}>
                {deleting ? <><span className="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>Excluindo...</> : 'Excluir'}
              </button>
            </div>
          </section>
        </div>
      )}
      <style>{`
        .project-management-modal .project-management-dialog { width: calc(100% - 2rem); max-width: 1100px; }
        .project-management-modal .modal-content { border-radius: 16px !important; }
        .project-management-body { max-height: calc(90vh - 132px); overflow-y: auto; }
        .project-management-grid { align-items: stretch; }
        .project-management-left, .project-management-right { min-width: 0; }
        .project-modal-card { border-color: #e2e8f0 !important; border-radius: 16px !important; position: relative; transition: box-shadow .2s ease, transform .2s ease; }
        .project-modal-card:hover { box-shadow: 0 8px 20px -12px rgba(15, 23, 42, .28) !important; }
        .project-card-heading { position: relative; margin: 0 0 .35rem; color: #9ca3af; font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; }
        .project-card-wash { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(135deg, rgba(59,130,246,.05), transparent 65%); }
        .project-description { white-space: pre-wrap; overflow-wrap: anywhere; }
        .project-photo { padding: 0; color: #64748b; transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease; }
        .project-photo:not(:disabled) { cursor: zoom-in; }
        .project-photo:not(:disabled):hover { transform: translateY(-2px); border-color: #93c5fd !important; box-shadow: 0 8px 18px -10px rgba(37, 99, 235, .5); }
        .project-photo:disabled { opacity: 1; }
        .project-photo-frame { transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease; }
        .project-photo-frame:hover { border-color: #93c5fd !important; box-shadow: 0 8px 18px -10px rgba(37, 99, 235, .5); }
        .project-photo-frame:hover .project-photo-overlay { opacity: 1 !important; }
        .project-photo-overlay { transition: opacity .2s ease; }
        .project-photo-placeholder { transition: border-color .2s ease, background-color .2s ease, transform .2s ease; }
        .project-photo-placeholder:hover { border-color: #93c5fd !important; background-color: #eff6ff !important; transform: none; }
        .project-photo-wide { width: 100%; height: 160px; box-sizing: border-box; border-radius: 12px; overflow: hidden; position: relative; }
        button.project-photo-wide { display: block; padding: 0; border: 1px solid #e2e8f0; background: #f8fafc; cursor: zoom-in; }
        label.project-photo-wide { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; margin: 0; padding: 12px; border: 1.5px dashed #cbd5e1; background: #f8fafc; cursor: pointer; text-align: center; }
        label.project-photo-wide:hover { border-color: #93c5fd !important; background: #eff6ff !important; }
        @media (max-height: 780px) { .project-photo-wide { height: 125px; } }
        .project-desc-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; transition: border-color .2s ease, background-color .2s ease; }
        .project-desc-box:hover { border-color: #cbd5e1; }
        .project-desc-box-editing { display: flex; flex-direction: column; min-height: 140px; }
        .project-scope-editor { min-height: 0; }
        .project-scope-editor > textarea { flex: 1 1 auto; }
        .project-value-card { background: #f0fdf4; border-color: #bbf7d0 !important; }
        .project-value-wash { position: absolute; inset: 0; pointer-events: none; background: linear-gradient(135deg, rgba(34,197,94,.1), transparent 70%); }
        .project-value-heading { color: #15803d; font-size: 10px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; margin: 0 0 .25rem; }
        .project-step-button { cursor: pointer; border-radius: 12px; transition: transform .18s ease, filter .18s ease; }
        .project-step-button:hover { transform: translateY(-3px); filter: brightness(.97); }
        .project-step-button:focus-visible, .project-action-tile:focus-visible, .project-time-tile:focus-visible { outline: 3px solid rgba(59, 130, 246, .38); outline-offset: 3px; }
        .pulse-active { animation: pulse-ring 2s infinite; }
        @keyframes pulse-ring {
          0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.6); }
          70% { box-shadow: 0 0 0 8px rgba(59, 130, 246, 0); }
          100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
        }
        .project-action-tile { min-height: 64px; padding: .45rem .35rem; border: 1px solid #e2e8f0; border-radius: 12px; background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: .25rem; color: #475569; font-size: .78rem; font-weight: 700; transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease, background .2s ease; }
        .project-action-tile:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 8px 16px -6px rgba(0,0,0,.1); }
        .project-action-tile:disabled { opacity: .6; cursor: not-allowed; }
        .project-action-icon { width: 28px; height: 28px; border-radius: 8px; display: grid; place-items: center; font-size: .95rem; transition: transform .2s ease; }
        .project-action-tile:hover:not(:disabled) .project-action-icon { transform: scale(1.08); }
        .project-action-edit .project-action-icon { background: #dbeafe; color: #2563eb; }
        .project-action-edit:hover { border-color: #93c5fd; }
        .project-action-cost .project-action-icon { background: #cffafe; color: #0891b2; }
        .project-action-cost:hover { border-color: #67e8f9; }
        .project-action-stage .project-action-icon { background: #dcfce7; color: #16a34a; }
        .project-action-stage:hover { border-color: #86efac; }
        .project-time-tile {
          min-height: 84px;
          padding: .75rem .85rem;
          border: 1px solid #e2e8f0;
          border-radius: 14px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          cursor: pointer;
          transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease, background .2s ease;
          user-select: none;
        }
        .project-time-tile:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 16px -6px rgba(15, 23, 42, .12);
        }
        .project-time-icon {
          width: 24px;
          height: 24px;
          border-radius: 7px;
          display: grid;
          place-items: center;
          font-size: 0.75rem;
        }
        .project-time-projeto { color: #2563eb; background: #eff6ff; border-color: #bfdbfe; }
        .project-time-projeto .project-time-icon { color: #2563eb; background: #dbeafe; }
        .project-time-projeto:hover { border-color: #60a5fa; }
        .project-time-cadastro { color: #475569; background: #f8fafc; border-color: #cbd5e1; }
        .project-time-cadastro .project-time-icon { color: #475569; background: #e2e8f0; }
        .project-time-cadastro:hover { border-color: #94a3b8; }
        .project-time-execucao { color: #dc2626; background: #fef2f2; border-color: #fecaca; }
        .project-time-execucao .project-time-icon { color: #dc2626; background: #fee2e2; }
        .project-time-execucao:hover { border-color: #f87171; }

        .form-control:focus, .form-select:focus, .custom-select-box.focus-active {
            border-color: #3b82f6 !important;
            box-shadow: 0 0 0 0.25rem rgba(59, 130, 246, 0.15) !important;
            outline: none;
        }
        .custom-select-box { transition: all 0.2s ease; }

        .icon-transition { transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
        .icon-transition.open { transform: rotate(180deg); }

        .dropdown-item-pill {
            margin: 2px 6px;
            padding: 8px 12px;
            border-radius: 6px;
            cursor: pointer;
            transition: all 0.2s ease;
            font-size: 0.9rem;
            font-weight: 500;
            color: #334155;
        }
        .dropdown-item-pill:hover:not(.selected) {
            background-color: #f1f5f9;
            color: #0f172a;
        }
        .dropdown-item-pill.selected {
            background-color: #0d6efd;
            color: #ffffff;
        }

        @keyframes slideDownControl { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
        .project-hours-summary-link { padding: .15rem .25rem; border: 0; background: transparent; color: #2563eb; font-size: .8rem; font-weight: 700; text-decoration: none; }
        .project-hours-summary-link:hover { color: #1d4ed8; text-decoration: underline; }
        .project-hours-summary-link:focus-visible, .project-hours-summary-close:focus-visible { outline: 3px solid rgba(59, 130, 246, .38); outline-offset: 3px; }
        .project-hours-summary-backdrop { position: fixed; inset: 0; z-index: 2200; display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; background: rgba(15, 23, 42, .58); backdrop-filter: blur(4px); animation: project-cost-enter .18s ease-out; }
        .project-hours-summary-dialog { width: min(94vw, 445px); max-height: calc(100dvh - 32px); display: flex; flex-direction: column; overflow: hidden; border: 1px solid #e2e8f0; border-radius: 18px; background: #f8fafc; box-shadow: 0 24px 64px rgba(15, 23, 42, .24); }
        .project-hours-summary-header { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: 1rem 1.25rem; border-bottom: 1px solid #e2e8f0; background: #fff; flex-shrink: 0; }
        .project-hours-summary-header h2 { margin: 0 0 .25rem; color: #1f2937; font-size: 1rem; font-weight: 800; }
        .project-hours-summary-header > div > span { color: #64748b; font-size: .8rem; }
        .project-hours-summary-close { display: grid; width: 36px; height: 36px; flex: 0 0 auto; place-items: center; border: 1px solid #e2e8f0; border-radius: 50%; background: #f8fafc; color: #64748b; transition: background .18s ease, color .18s ease; }
        .project-hours-summary-close:hover { background: #e2e8f0; color: #1f2937; }
        .project-hours-summary-body { display: flex; flex-direction: column; gap: .55rem; padding: 1rem 1.25rem 1.25rem; flex: 1 1 auto; min-height: 0; overflow-y: auto; }
        .project-hours-summary-row { display: flex; align-items: center; justify-content: space-between; gap: 1rem; min-height: 44px; padding: .55rem .8rem; border: 1px solid #e2e8f0; border-radius: 13px; background: #fff; }
        .project-hours-summary-row > span { display: inline-flex; align-items: center; gap: .55rem; font-weight: 600; }
        .project-hours-summary-row > strong { color: #1f2937; font-size: .9rem; }
        .project-hours-summary-project > span { color: #2563eb; }
        .project-hours-summary-cadastro > span { color: #64748b; }
        .project-hours-summary-execucao > span { color: #dc2626; }
        .project-hours-summary-total { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-top: .35rem; padding: .8rem; border: 1px solid #bfdbfe; border-radius: 14px; background: #dbeafe; color: #2563eb; }
        .project-hours-summary-total > span { font-size: .78rem; font-weight: 800; }
        .project-hours-summary-total > strong { font-size: 1.35rem; font-weight: 800; }
        .project-cost-modal-backdrop { position: fixed; inset: 0; z-index: 2150; padding: 16px; box-sizing: border-box; background: rgba(15, 23, 42, .58); backdrop-filter: blur(4px); display: flex; align-items: center; justify-content: center; animation: project-cost-enter .18s ease-out; }
        .project-cost-modal { width: min(94vw, 760px); max-height: calc(100dvh - 32px); display: flex; flex-direction: column; overflow: hidden; background: #f8fafc; border: 1px solid #e2e8f0; }
        .project-cost-summary-card { background: #f8fafc; border: 1px solid rgba(148, 163, 184, .25); transition: transform .2s ease, box-shadow .2s ease; }
        .project-cost-summary-card:hover { transform: translateY(-2px); box-shadow: 0 8px 16px -10px rgba(15, 23, 42, .3); }
        .project-cost-row { transition: background-color .18s ease; }
        .project-cost-row:hover { background-color: #f8fafc; }
        .project-cost-total { position: relative; background: #eff6ff; border-top: 2px dashed #bfdbfe; }
        .project-cost-total::before { content: ''; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(135deg, rgba(59,130,246,.1), transparent 70%); }
        .project-cost-total > * { position: relative; }
        .project-cost-hours { background: #f8fafc; border: 1px solid #e2e8f0; }
        .project-form-backdrop { position: fixed; inset: 0; z-index: 2250 !important; display: flex !important; align-items: center; justify-content: center; overflow: hidden; padding: 16px; box-sizing: border-box; background: rgba(15, 23, 42, .65); backdrop-filter: blur(4px); }
        .project-form-dialog { width: min(94vw, 960px); max-width: 960px; margin: 0; max-height: calc(100dvh - 32px); display: flex; flex-direction: column; }
        .project-form-dialog .modal-content { max-height: calc(100dvh - 32px); border-radius: 20px !important; overflow: hidden; display: flex; flex-direction: column; }
        .project-edit-form { display: flex; flex-direction: column; max-height: calc(100dvh - 32px); overflow: hidden; }
        .project-form-header { border-bottom: 1px solid #e2e8f0 !important; flex-shrink: 0; }
        .project-form-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 1.25rem !important; background: #f8fafc; }
        .project-form-body::-webkit-scrollbar { width: 6px; height: 6px; }
        .project-form-body::-webkit-scrollbar-track { background: transparent; }
        .project-form-body::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 999px; }
        .project-form-footer { border-top: 1px solid #e2e8f0 !important; flex-shrink: 0; }
        .project-form-grid { display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(280px, 1fr); grid-template-areas: "data photo" "cost photo"; gap: 1rem; align-items: stretch; }
        .project-form-card { min-width: 0; padding: 1.25rem; border: 1px solid #e2e8f0; border-radius: 14px; background: #fff; box-shadow: 0 1px 3px rgba(15, 23, 42, .05); }
        .project-form-data-card { grid-area: data; }
        .project-form-photo-card { grid-area: photo; display: flex; flex-direction: column; }
        .project-form-cost-card { grid-area: cost; }
        .project-form-card-title { display: flex; align-items: center; margin: 0 0 1rem; padding-bottom: .75rem; border-bottom: 1px solid #f1f5f9; color: #374151; font-size: .875rem; font-weight: 700; }
        .project-edit-form .form-control { min-height: 42px; border: 1px solid #dbe2ea; border-radius: 12px; }
        .project-edit-form textarea.form-control { min-height: 96px; resize: vertical; }
        .project-edit-form .form-control:focus { border-color: #93c5fd; box-shadow: 0 0 0 .2rem rgba(37, 99, 235, .12); }
        .project-form-cost-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1rem; }
        .project-form-money-input, .project-form-labor-input { display: flex; align-items: center; min-width: 0; min-height: 46px; overflow: hidden; border: 1px solid #cbd5e1; border-radius: 15px; background: #fff; }
        .project-form-money-input > span { display: grid; align-self: stretch; place-items: center; min-width: 54px; padding: 0 .8rem; border-right: 1px solid #cbd5e1; color: #475569; font-weight: 700; }
        .project-form-money-input .form-control, .project-form-labor-input .form-control { min-width: 0; min-height: 44px; border: 0; border-radius: 0; box-shadow: none; }
        .project-form-money-input:focus-within { border-color: #93c5fd; box-shadow: 0 0 0 .2rem rgba(37, 99, 235, .12); }
        .project-form-labor-input { background: #f8fafc; }
        .project-form-labor-input .form-control { padding-right: .35rem; background: transparent; color: #64748b; font-weight: 700; }
        .project-form-labor-input > .bi { margin-right: .85rem; color: #94a3b8; }
        .project-form-value-total { display: flex; align-items: center; justify-content: space-between; gap: 1rem; margin-top: 1rem; padding: .75rem .9rem; border: 1px solid #bbf7d0; border-radius: 15px; background: #f0fdf4; color: #166534; }
        .project-form-value-total > span { color: #1f2937; font-size: .8rem; font-weight: 800; }
        .project-form-value-total > strong { font-size: 1.25rem; font-weight: 800; white-space: nowrap; }
        .project-form-upload { position: relative; flex: 1; display: flex; flex-direction: column; justify-content: center; gap: .9rem; min-height: 220px; padding: 1rem; border: 2px dashed #cbd5e1; border-radius: 12px; background: #f8fafc; cursor: pointer; transition: background .18s ease, border-color .18s ease, box-shadow .18s ease; }
        .project-form-upload:hover { border-color: #93c5fd; background: #f1f5f9; }
        .project-form-upload:focus-within { border-color: #60a5fa; box-shadow: 0 0 0 .2rem rgba(37, 99, 235, .14); }
        .project-edit-form .project-form-file { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
        .project-form-file-action { display: flex; flex-direction: column; align-items: center; gap: .45rem; }
        .project-form-file-button { display: inline-flex; align-items: center; justify-content: center; gap: .55rem; min-height: 42px; padding: .55rem 1rem; border: 1px solid #bfdbfe; border-radius: 12px; background: #eff6ff; color: #1d4ed8; font-size: .875rem; font-weight: 700; box-shadow: 0 1px 2px rgba(15, 23, 42, .05); transition: background .18s ease, border-color .18s ease, transform .18s ease; }
        .project-form-upload:hover .project-form-file-button { border-color: #93c5fd; background: #dbeafe; transform: translateY(-1px); }
        .project-form-file-button > .bi { font-size: 1rem; }
        .project-form-file-action small { color: #94a3b8; font-size: .72rem; }
        .project-form-upload-empty { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: .45rem; min-height: 110px; color: #64748b; text-align: center; }
        .project-form-upload-empty > .bi { color: #94a3b8; font-size: 1.8rem; }
        .project-form-upload-empty span { font-size: 0.85rem; font-weight: 500; color: #475569; }
        .project-form-upload-empty small { color: #94a3b8; font-size: .72rem; }
        .project-form-preview { width: 100%; min-height: 130px; max-height: 220px; border: 1px solid #e2e8f0; border-radius: 10px !important; background: #fff; object-fit: contain; }
        .project-form-footer { border-top: 1px solid #e2e8f0 !important; }
        .project-form-footer .btn { min-height: 40px; padding: .5rem 1rem; border-radius: 10px; }
        .project-form-cancel { color: #475569; }
        .project-form-save { box-shadow: 0 2px 5px rgba(37, 99, 235, .18); }
        @media (max-width: 767.98px) {
          .project-form-backdrop { align-items: flex-start; padding: .5rem; }
          .project-form-dialog { width: 100%; }
          .project-form-dialog .modal-content { max-height: calc(100vh - 1rem); }
          .project-form-body { padding: .75rem !important; }
          .project-form-grid { grid-template-columns: minmax(0, 1fr); grid-template-areas: "data" "photo" "cost"; }
          .project-form-card { padding: 1rem; }
          .project-form-upload { min-height: 190px; }
        }
        @media (max-width: 575.98px) {
          .project-form-cost-fields { grid-template-columns: minmax(0, 1fr); gap: .65rem; }
          .project-form-value-total > strong { font-size: 1.05rem; }
          .project-form-footer .btn { padding-inline: .75rem; }
        }
        .project-image-overlay { position: fixed; inset: 0; z-index: 9999; background: rgba(15, 23, 42, .9); display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; cursor: zoom-out; }
        .project-image-overlay img { max-width: min(94vw, 1200px); max-height: calc(100dvh - 84px); object-fit: contain; border-radius: 16px; box-shadow: 0 20px 60px rgba(0,0,0,.4); }
        .project-image-close { position: absolute; top: 1rem; right: 1rem; z-index: 10000; }
        .project-delete-backdrop { position: fixed; inset: 0; z-index: 2300; display: flex; align-items: center; justify-content: center; padding: 16px; box-sizing: border-box; background: rgba(15, 23, 42, .6); backdrop-filter: blur(4px); }
        .project-delete-dialog { width: min(94vw, 440px); max-height: calc(100dvh - 32px); overflow-y: auto; animation: project-cost-enter .18s ease-out; }
        .project-delete-icon { width: 44px; height: 44px; color: #dc2626; background: #fee2e2; }
        .cursor-pointer { cursor: pointer; }
        .hover-border-primary:hover { border-color: #0d6efd !important; }
        .hover-bg-light:hover { background-color: #f8fafc !important; }
        .app-hours-modal-dialog { width: 100%; max-width: 940px; border-radius: 20px !important; box-shadow: 0 25px 60px -15px rgba(15, 23, 42, 0.35) !important; }
        .app-hours-history-scroll { max-height: 335px; overflow-y: auto; padding-right: 6px; }
        .app-hours-history-scroll::-webkit-scrollbar { width: 6px; }
        .app-hours-history-scroll::-webkit-scrollbar-track { background: #f1f5f9; border-radius: 9999px; }
        .app-hours-history-scroll::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 9999px; }
        .app-hours-history-scroll::-webkit-scrollbar-thumb:hover { background-color: #94a3b8; }
        @media (max-width: 991.98px) {
          .project-management-body { max-height: calc(90vh - 120px); }
          .project-management-left { min-height: auto; }
          .project-management-right { min-height: auto; }
          .app-hours-history-scroll { max-height: 300px; }
        }
        @media (max-width: 575.98px) {
          .project-management-modal .project-management-dialog { width: calc(100% - 1rem); margin: .5rem auto; }
          .project-management-body { padding: .75rem !important; }
        }
        @keyframes project-cost-enter { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: translateY(0); } }
        @media (prefers-reduced-motion: reduce) { .project-management-modal *, .project-image-overlay * { transition: none !important; animation: none !important; scroll-behavior: auto !important; } }
      `}</style>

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
    </main>
  );
};
