import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useFloating, autoUpdate, offset, flip, shift, size, useDismiss, useInteractions } from '@floating-ui/react';
import DatePicker from 'react-datepicker';
import 'react-datepicker/dist/react-datepicker.css';
import { ptBR } from 'date-fns/locale';
import { AirbnbCalendar, DateRange } from '../components/AirbnbCalendar';
import { SlidingTabs } from '../components/SlidingTabs';
import { IsolatedTimeInput } from '../components/IsolatedTimeInput';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModalWrapper } from '../components/ModalWrapper';
import { eachDayOfInterval, isWeekend } from 'date-fns';
import toast from 'react-hot-toast';

// =========================================================================
// 🚀 ARQUITETURA DE UI: SMART POPOVER (PORTAL + DISMISS + FLOATING UI)
// =========================================================================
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
        <div ref={refs.setFloating} style={{ ...floatingStyles, zIndex: 1060 }} {...getFloatingProps()}>
          {children}
        </div>,
        document.body
      )}
    </>
  );
};

interface HistoricoGabarito {
  status: string;
  data: string;
}

interface AlteracaoItem {
  revisao: string;
  motivo: string;
  data: string;
  status: string;
  horas?: number;
  mp_custo_transformacao?: number;
  custo_total_alteracao?: number;
  tipo_classificacao?: string;
}

interface GabaritoItem {
  id: string;
  referencia: string;
  nome: string;
  conjunto: string;
  refConjunto: string;
  refMaquina?: string;
  descMaquina?: string;
  data: string;
  status: string;
  revisao?: string;
  motivo?: string;
  historico?: HistoricoGabarito[];
  listaAlteracoes?: AlteracaoItem[];
  tamanho?: string;
  qtd?: number;
  custoTransformacao?: number;
  horas?: number;
  horasProjeto?: number;
  horasCadastro?: number;
  horasExecucao?: number;
  custoExecucao?: number;
  valorTotal?: number;
  valorConsolidado?: number;
  custo_base_total?: number;
  custo_alteracoes_total?: number;
  custo_manutencoes_total?: number;
  tipoCadastro?: string;
  miniatura_disp?: string;
  miniatura_conj?: string;
}

export const Gabaritos = () => {
  const [gabaritos, setGabaritos] = useState<GabaritoItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState<'base' | 'alteracoes'>('base');
  const [termoBusca, setTermoBusca] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<string>('Todos');
  const [statusFiltroAlt, setStatusFiltroAlt] = useState<string>('Todos');

  const [buscaGabaritoModal, setBuscaGabaritoModal] = useState('');
  const [dropdownAberto, setDropdownAberto] = useState(false);

  const [dropdownTamanhoAberto, setDropdownTamanhoAberto] = useState(false);

  const [modalAcao, setModalAcao] = useState<'painel' | 'editar' | 'historico_alteracoes' | 'status' | 'detalhes' | 'detalhes_alteracao' | 'novo' | 'painel_alteracao' | 'editar_alteracao' | 'excluir_alteracao' | 'nova_alteracao_global' | 'excluir_gabarito' | 'relatorios' | 'horas_projeto' | 'horas_cadastro' | 'horas_execucao' | null>(null);
  const [itemSelecionado, setItemSelecionado] = useState<GabaritoItem | null>(null);
  const [alteracaoSelecionada, setAlteracaoSelecionada] = useState<AlteracaoItem | null>(null);
  const [sprints, setSprints] = useState<any[]>([]);
  const [editingSprintId, setEditingSprintId] = useState<number | string | null>(null);
  const [editingSprintData, setEditingSprintData] = useState<{ horaInicio: string; horaFim: string; observacao: string }>({ horaInicio: '', horaFim: '', observacao: '' });
  const [hoursTab, setHoursTab] = useState<'auto' | 'manual'>('auto');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [savingBatch, setSavingBatch] = useState(false);

  // Bloquear o scroll do body e da página quando qualquer modal de ação estiver aberto (evita scroll bleeding)
  useEffect(() => {
    if (modalAcao) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = 'auto';
    }

    return () => {
      document.body.style.overflow = 'auto';
    };
  }, [modalAcao]);

  const [formData, setFormData] = useState<any>({});
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarView, setCalendarView] = useState(new Date());

  const [tituloRelatorio, setTituloRelatorio] = useState('Relatório AGROSS');
  const [filtroRel, setFiltroRel] = useState({
    fonteDados: 'gabaritos',
    gabaritoId: '',
    status: '',
    dataInicio: '',
    dataFim: ''
  });

  const [imagemPreviewFullScreen, setImagemPreviewFullScreen] = useState<string | null>(null);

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

  const [colunasBase, setColunasBase] = useState({
    referencia: true, nome: true, conjunto: true, refConjunto: true,
    refMaquina: true, descMaquina: true,
    tamanho: true, qtd: true, horas: true, custo: true, valor: true,
    status: true, data: true
  });

  const [colunasAlt, setColunasAlt] = useState({
    gabarito: true, nome: true, revisao: true, motivo: true, status: true, data: true
  });

  const statusList = ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
  const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const diasSemana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  const rastrearErro = (contexto: string, erro: any) => {
    const timestamp = new Date().toLocaleTimeString('pt-BR');
    console.group(`%c🚨 ALERTA CRÍTICO: Falha em [${contexto}] às ${timestamp}`, 'color: #ef4444; font-weight: bold; font-size: 14px;');
    console.log("%c1️⃣ DESCRIÇÃO DO ERRO:", "color: #f59e0b; font-weight: bold;");
    console.error(erro.message || erro);
    console.log("%c2️⃣ MAPA DE EXECUÇÃO (STACK TRACE):", "color: #3b82f6; font-weight: bold;");
    if (erro.stack) { console.log(erro.stack); } else { console.trace("Rastro da chamada:"); }
    console.log("%c3️⃣ ESTADO ATUAL DO SISTEMA:", "color: #10b981; font-weight: bold;");
    console.table({
      'Aba Ativa': abaAtiva,
      'Modal Aberto': modalAcao || 'Nenhum',
      'Item Selecionado': itemSelecionado?.referencia || 'Nenhum',
      'Alteração Selecionada': alteracaoSelecionada?.revisao || 'Nenhuma'
    });
    console.groupEnd();
    toast.error(`Falha em ${contexto}: ${erro.message || erro}`, {
      duration: 5000,
      icon: '⚠️'
    });
  };

  const horasHHMM = (value: number | string) => {
    const minutes = Math.round((Number(value) || 0) * 60);
    return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
  };

  const horaAtual = () => {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  };

  const renderAirbnbCalendarHeader = ({
    date,
    decreaseMonth,
    increaseMonth,
    prevMonthButtonDisabled,
    nextMonthButtonDisabled,
  }: {
    date: Date;
    decreaseMonth: () => void;
    increaseMonth: () => void;
    prevMonthButtonDisabled: boolean;
    nextMonthButtonDisabled: boolean;
  }) => {
    const monthName = date.toLocaleDateString('pt-BR', { month: 'long' });
    const year = date.getFullYear();
    return (
      <div className="airbnb-header">
        <button
          type="button"
          onClick={decreaseMonth}
          disabled={prevMonthButtonDisabled}
          className="airbnb-header-btn"
          title="Mês anterior"
          aria-label="Mês anterior"
        >
          <i className="bi bi-chevron-left" style={{ fontSize: '0.8rem' }}></i>
        </button>
        <span className="airbnb-header-title text-capitalize">
          {monthName} {year}
        </span>
        <button
          type="button"
          onClick={increaseMonth}
          disabled={nextMonthButtonDisabled}
          className="airbnb-header-btn"
          title="Próximo mês"
          aria-label="Próximo mês"
        >
          <i className="bi bi-chevron-right" style={{ fontSize: '0.8rem' }}></i>
        </button>
      </div>
    );
  };

  const carregarSprints = async (idGabarito: string, categoria: string) => {
    try {
      const res = await fetch(`http://localhost:3000/api/gabaritos/${idGabarito}/apontamentos?categoria=${encodeURIComponent(categoria)}`);
      if (res.ok) {
        const data = await res.json();
        setSprints(data);
      }
    } catch (e) {
      console.error('Erro ao carregar apontamentos:', e);
    }
  };

  const calcularHoras = (inicio: string, fim: string) => {
    if (!inicio || !fim) return 0;
    const [ih, im] = inicio.split(':').map(Number);
    const [fh, fm] = fim.split(':').map(Number);
    let minutes = fh * 60 + fm - (ih * 60 + im);
    if (minutes < 0) minutes += 24 * 60;
    return Math.round((minutes / 60) * 100) / 100;
  };

  const handleSalvarEdicaoSprint = async () => {
    if (!editingSprintId || !itemSelecionado || !modalAcao) return;
    try {
      const calcH = calcularHoras(editingSprintData.horaInicio, editingSprintData.horaFim);
      if (!calcH || calcH <= 0) {
        toast.error('O tempo de sessão deve ser maior que 0.');
        return;
      }
      const cat = modalAcao === 'horas_projeto' ? 'Projeto' : modalAcao === 'horas_cadastro' ? 'Cadastro' : 'Execucao';
      const response = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/apontamentos/${editingSprintId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hora_inicio: editingSprintData.horaInicio,
          hora_fim: editingSprintData.horaFim,
          horas: calcH,
          observacao: editingSprintData.observacao
        })
      });
      if (!response.ok) throw new Error('Falha ao editar o apontamento.');
      toast.success('Sessão atualizada!');
      setEditingSprintId(null);
      await carregarSprints(String(itemSelecionado.id), cat);
      await carregarGabaritos();
    } catch (error) {
      console.error('Erro ao editar apontamento:', error);
      toast.error('Erro ao editar apontamento.');
    }
  };

  const handleExcluirSprint = async (sprintId: string | number) => {
    if (!itemSelecionado || !modalAcao) return;
    try {
      const cat = modalAcao === 'horas_projeto' ? 'Projeto' : modalAcao === 'horas_cadastro' ? 'Cadastro' : 'Execucao';
      const res = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/apontamentos/${sprintId}`, { method: 'DELETE' });
      if (res.ok) {
        if (editingSprintId === sprintId) setEditingSprintId(null);
        const sp = sprints.find(s => s.id === sprintId);
        const hSub = sp ? (parseFloat(sp.horas) || 0) : 0;

        setItemSelecionado(prev => {
          if (!prev) return prev;
          if (cat === 'Projeto') return { ...prev, horasProjeto: Math.max(0, (prev.horasProjeto || 0) - hSub) };
          if (cat === 'Cadastro') return { ...prev, horasCadastro: Math.max(0, (prev.horasCadastro || 0) - hSub) };
          return { ...prev, horasExecucao: Math.max(0, (prev.horasExecucao || 0) - hSub) };
        });

        toast.success('Sessão excluída!');
        await carregarSprints(String(itemSelecionado.id), cat);
        await carregarGabaritos();
      }
    } catch (e) {
      console.error('Erro ao excluir sprint:', e);
      toast.error('Erro ao excluir apontamento.');
    }
  };

  const saveSession = async (event?: Pick<React.FormEvent, 'preventDefault'>) => {
    event?.preventDefault();
    if (!itemSelecionado || !modalAcao) return;
    if (!formData.dataApt) {
      toast.error('Informe a data da sessão.');
      return;
    }
    const hInicioDOM = (document.getElementById('input-hora-inicio-h') as HTMLInputElement)?.value;
    const mInicioDOM = (document.getElementById('input-hora-inicio-m') as HTMLInputElement)?.value;
    const hFimDOM = (document.getElementById('input-hora-fim-h') as HTMLInputElement)?.value;
    const mFimDOM = (document.getElementById('input-hora-fim-m') as HTMLInputElement)?.value;

    const finalInicio = formData.horaInicio || (hInicioDOM && mInicioDOM ? `${hInicioDOM}:${mInicioDOM}` : '00:00');
    const finalFim = formData.horaFim || (hFimDOM && mFimDOM ? `${hFimDOM}:${mFimDOM}` : '00:00');

    const hours = calcularHoras(finalInicio, finalFim);
    if (!hours || hours <= 0) {
      toast.error('O tempo de sessão deve ser maior que 0.', { icon: '⚠️' });
      return;
    }
    try {
      const cat = modalAcao === 'horas_projeto' ? 'Projeto' : modalAcao === 'horas_cadastro' ? 'Cadastro' : 'Execucao';
      const response = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/apontamentos`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoria: cat,
          data_apontamento: formData.dataApt,
          hora_inicio: finalInicio,
          hora_fim: finalFim,
          horas: hours,
          observacao: formData.obsApt || ''
        })
      });
      if (!response.ok) throw new Error();

      setItemSelecionado(prev => {
        if (!prev) return prev;
        if (cat === 'Projeto') return { ...prev, horasProjeto: (prev.horasProjeto || 0) + hours };
        if (cat === 'Cadastro') return { ...prev, horasCadastro: (prev.horasCadastro || 0) + hours };
        return { ...prev, horasExecucao: (prev.horasExecucao || 0) + hours };
      });

      toast.success('Sessão registrada!');
      const hora = horaAtual();
      setFormData((current: any) => ({ ...current, horaInicio: hora, horaFim: hora, obsApt: '' }));
      localStorage.removeItem(`draft_sprint_${itemSelecionado.id}_${modalAcao}`);
      await carregarSprints(String(itemSelecionado.id), cat);
      await carregarGabaritos();
      setTimeout(() => document.getElementById('input-hora-inicio-h')?.focus(), 100);
    } catch (error) {
      console.error('Erro ao salvar apontamento:', error);
      toast.error('Erro ao salvar apontamento.');
    }
  };

  const registrarTurnosCompletosGabarito = async () => {
    if (!itemSelecionado || !modalAcao || !dateRange?.from) return;
    const cat = modalAcao === 'horas_projeto' ? 'Projeto' : modalAcao === 'horas_cadastro' ? 'Cadastro' : 'Execucao';
    const endDate = dateRange.to || dateRange.from;
    setSavingBatch(true);
    const toastId = toast.loading('Gerando sessões de turno completo...');
    let insertedSessions = 0;
    let totalHorasAdicionadas = 0;
    try {
      const days = eachDayOfInterval({ start: dateRange.from, end: endDate }).filter(day => !isWeekend(day));
      for (const day of days) {
        const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
        const shifts = [
          { inicio: '07:10', fim: '11:40', horas: 4.5, observacao: 'Turno Manhã' },
          { inicio: '12:50', fim: '17:08', horas: 4.3, observacao: 'Turno Tarde' }
        ];
        for (const shift of shifts) {
          const response = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/apontamentos`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              categoria: cat,
              data_apontamento: date,
              hora_inicio: shift.inicio,
              hora_fim: shift.fim,
              horas: shift.horas,
              observacao: shift.observacao
            })
          });
          if (!response.ok) throw new Error(`Falha ao registrar ${shift.observacao}`);
          insertedSessions += 1;
          totalHorasAdicionadas += shift.horas;
        }
      }
      if (insertedSessions === 0) {
        toast.error('O período selecionado não contém dias úteis (segunda a sexta).', { id: toastId });
        return;
      }
      setDateRange(undefined);
      setItemSelecionado(prev => {
        if (!prev) return prev;
        if (cat === 'Projeto') return { ...prev, horasProjeto: (prev.horasProjeto || 0) + totalHorasAdicionadas };
        if (cat === 'Cadastro') return { ...prev, horasCadastro: (prev.horasCadastro || 0) + totalHorasAdicionadas };
        return { ...prev, horasExecucao: (prev.horasExecucao || 0) + totalHorasAdicionadas };
      });
      await carregarGabaritos();
      await carregarSprints(String(itemSelecionado.id), cat);
      toast.success(`${insertedSessions} sessões registradas com sucesso (${totalHorasAdicionadas.toFixed(1)}h)!`, { id: toastId });
    } catch (err: any) {
      console.error('Erro ao gerar turnos completos:', err);
      toast.error('Erro ao registrar turnos completos.', { id: toastId });
    } finally {
      setSavingBatch(false);
    }
  };

  useEffect(() => {
    if ((modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_execucao') && itemSelecionado) {
      localStorage.setItem(`draft_sprint_${itemSelecionado.id}_${modalAcao}`, JSON.stringify(formData));
    }
  }, [formData, modalAcao, itemSelecionado]);

  const carregarGabaritos = () => {
    fetch('http://localhost:3000/api/gabaritos')
      .then((res) => {
        if (!res.ok) throw new Error(`Falha HTTP: ${res.status} ${res.statusText}`);
        return res.json();
      })
      .then((data) => {
        try {
          const arraySeguro = Array.isArray(data) ? data : [];
          const dadosReais = arraySeguro.map((gab: any) => {
            const h = Number(gab.horas) || 0;
            const hProj = Number(gab.horas_projeto) || 0;
            const hCad = Number(gab.horas_cadastro) || 0;
            const hMont = Number(gab.horas_execucao) || 0;
            const transf = Number(gab.mp_custo_transformacao) || 0;
            const custoExecucaoCalc = Number(gab.media_projeto_execucao) || (60 * 1.4 * h);
            const valorTotalCalc = Number(gab.valor_total) || (transf + custoExecucaoCalc);
            const valorConsolidadoCalc = Number(gab.valor_consolidado) || valorTotalCalc;

            return {
              id: gab.id,
              referencia: gab.referencia || '',
              nome: gab.nome || '',
              conjunto: gab.conjunto || '',
              refConjunto: gab.ref_conjunto || '',
              refMaquina: gab.ref_maquina || '',
              descMaquina: gab.desc_maquina || '',
              data: gab.data_criacao || '',
              status: gab.status_atual || 'Projeto',
              revisao: gab.revisao || 'Rev 00',
              motivo: gab.motivo || '',
              listaAlteracoes: gab.lista_alteracoes || [],
              tamanho: gab.tamanho || 'M',
              qtd: Number(gab.qtd) || 1,
              custoTransformacao: transf,
              horas: h,
              horasProjeto: hProj,
              horasCadastro: hCad,
              horasExecucao: hMont,
              custoExecucao: custoExecucaoCalc,
              valorTotal: valorTotalCalc,
              valorConsolidado: valorConsolidadoCalc,
              custo_base_total: gab.custo_base_total || 0,
              custo_alteracoes_total: gab.custo_alteracoes_total || 0,
              custo_manutencoes_total: gab.custo_manutencoes_total || 0,
              historico: gab.historico || [],
              miniatura_disp: gab.miniatura_disp || '',
              miniatura_conj: gab.miniatura_conj || ''
            };
          });
          setGabaritos(dadosReais);
          setItemSelecionado(current => {
            if (!current) return null;
            const updated = dadosReais.find(g => String(g.id) === String(current.id));
            return updated || current;
          });
          setCarregando(false);
        } catch (errorMap) {
          rastrearErro('Mapeamento dos Dados do Inventário', errorMap);
          setCarregando(false);
        }
      })
      .catch((err) => {
        rastrearErro('Conexão com a API de Gabaritos', err);
        setCarregando(false);
      });
  };

  useEffect(() => {
    carregarGabaritos();
  }, []);

  const termo = termoBusca.trim().toLowerCase();

  const gabaritosBusca = useMemo(() => {
    return gabaritos.filter((gab) => {
      if (!termo) return true;
      return Boolean(
        (gab.referencia && gab.referencia.toLowerCase().includes(termo)) ||
        (gab.nome && gab.nome.toLowerCase().includes(termo)) ||
        (gab.conjunto && gab.conjunto.toLowerCase().includes(termo)) ||
        (gab.refConjunto && gab.refConjunto.toLowerCase().includes(termo)) ||
        (gab.refMaquina && gab.refMaquina.toLowerCase().includes(termo)) ||
        (gab.descMaquina && gab.descMaquina.toLowerCase().includes(termo)) ||
        (gab.status && gab.status.toLowerCase().includes(termo))
      );
    });
  }, [gabaritos, termo]);

  const contagemStatusBase = useMemo(() => ({
    Todos: gabaritosBusca.length,
    Projeto: gabaritosBusca.filter(g => (g.status || 'Projeto') === 'Projeto').length,
    Fabricação: gabaritosBusca.filter(g => g.status === 'Fabricação').length,
    Tryout: gabaritosBusca.filter(g => g.status === 'Tryout').length,
    Concluído: gabaritosBusca.filter(g => g.status === 'Concluído').length,
  }), [gabaritosBusca]);

  const gabaritosFiltrados = useMemo(() => {
    if (statusFiltro === 'Todos') return gabaritosBusca;
    return gabaritosBusca.filter(gab => (gab.status || 'Projeto') === statusFiltro);
  }, [gabaritosBusca, statusFiltro]);

  const todasAlteracoesBusca = useMemo(() => {
    return gabaritos.flatMap(gab =>
      (gab.listaAlteracoes || []).map(alt => ({
        gabaritoOriginal: gab,
        ...alt
      }))
    ).filter(alt => {
      if (!termo) return true;
      return Boolean(
        (alt.gabaritoOriginal.referencia && alt.gabaritoOriginal.referencia.toLowerCase().includes(termo)) ||
        (alt.gabaritoOriginal.nome && alt.gabaritoOriginal.nome.toLowerCase().includes(termo)) ||
        (alt.gabaritoOriginal.conjunto && alt.gabaritoOriginal.conjunto.toLowerCase().includes(termo)) ||
        (alt.gabaritoOriginal.refMaquina && alt.gabaritoOriginal.refMaquina.toLowerCase().includes(termo)) ||
        (alt.gabaritoOriginal.descMaquina && alt.gabaritoOriginal.descMaquina.toLowerCase().includes(termo)) ||
        (alt.motivo && alt.motivo.toLowerCase().includes(termo)) ||
        (alt.status && alt.status.toLowerCase().includes(termo)) ||
        (alt.revisao && alt.revisao.toLowerCase().includes(termo))
      );
    });
  }, [gabaritos, termo]);

  const contagemStatusAlt = useMemo(() => ({
    Todos: todasAlteracoesBusca.length,
    'Em Andamento': todasAlteracoesBusca.filter(a => (a.status || 'Projeto') !== 'Concluído').length,
    Concluído: todasAlteracoesBusca.filter(a => a.status === 'Concluído').length,
  }), [todasAlteracoesBusca]);

  const todasAlteracoes = useMemo(() => {
    if (statusFiltroAlt === 'Todos') return todasAlteracoesBusca;
    if (statusFiltroAlt === 'Em Andamento') {
      return todasAlteracoesBusca.filter(a => (a.status || 'Projeto') !== 'Concluído');
    }
    return todasAlteracoesBusca.filter(a => a.status === 'Concluído');
  }, [todasAlteracoesBusca, statusFiltroAlt]);

  const opcoesAbaPrincipal = useMemo(() => ([
    {
      value: 'base' as const,
      label: 'Projetos',
      icon: 'bi-grid-1x2-fill',
      badge: <span className="hc-tab-count">{gabaritosBusca.length}</span>,
    },
    {
      value: 'alteracoes' as const,
      label: 'Alterações / Melhorias',
      icon: 'bi-tools',
      badge: <span className="hc-tab-count">{todasAlteracoesBusca.length}</span>,
    },
  ]), [gabaritosBusca.length, todasAlteracoesBusca.length]);

  const opcoesFiltroStatusBase = useMemo(() => ([
    { value: 'Todos', label: 'Todos', badge: <span className="hc-tab-count">{contagemStatusBase.Todos}</span> },
    { value: 'Projeto', label: 'Projeto', badge: <span className="hc-tab-count">{contagemStatusBase.Projeto}</span> },
    { value: 'Fabricação', label: 'Fabricação', badge: <span className="hc-tab-count">{contagemStatusBase.Fabricação}</span> },
    { value: 'Tryout', label: 'Tryout', badge: <span className="hc-tab-count">{contagemStatusBase.Tryout}</span> },
    { value: 'Concluído', label: 'Concluído', badge: <span className="hc-tab-count">{contagemStatusBase.Concluído}</span> },
  ]), [contagemStatusBase]);

  const opcoesFiltroStatusAlt = useMemo(() => ([
    { value: 'Todos', label: 'Todas', badge: <span className="hc-tab-count">{contagemStatusAlt.Todos}</span> },
    { value: 'Em Andamento', label: 'Em Andamento', badge: <span className="hc-tab-count">{contagemStatusAlt['Em Andamento']}</span> },
    { value: 'Concluído', label: 'Concluídas', badge: <span className="hc-tab-count">{contagemStatusAlt.Concluído}</span> },
  ]), [contagemStatusAlt]);

  const groupedAlteracoes = useMemo(() => {
    const grupos: Record<string, typeof todasAlteracoes> = {};
    todasAlteracoes.forEach(alt => {
      const id = alt.gabaritoOriginal.id;
      if (!grupos[id]) {
        grupos[id] = [];
      }
      grupos[id].push(alt);
    });
    return Object.values(grupos);
  }, [todasAlteracoes]);

  const [expandedGabaritos, setExpandedGabaritos] = useState<Record<string, boolean>>({});

  const toggleGabaritoExpansion = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setExpandedGabaritos(prev => ({
      ...prev,
      [id]: !prev[id]
    }));
  };

  const gabaritosFiltradosModal = gabaritos.filter(g =>
    `${g.referencia} ${g.nome}`.toLowerCase().includes(buscaGabaritoModal.toLowerCase())
  );

  const getStatusColorHex = (status: string | undefined) => {
    switch (status) {
      case 'Concluído': return '#10b981';
      case 'Tryout': return '#f59e0b';
      case 'Fabricação': return '#3b82f6';
      case 'Projeto': return '#0ea5e9';
      default: return '#6c757d';
    }
  };

  const copiarReferencia = (ref: string) => {
    if (!ref) return;
    navigator.clipboard.writeText(ref);
    toast.success('Referência copiada para a área de transferência!');
  };

  const uploadFotoGabarito = async (file: File, tipo: 'disp' | 'conj', gabaritoId: string) => {
    try {
      const uploadData = new FormData();
      uploadData.append('file', file);
      toast.loading('Enviando foto...', { id: 'upload-foto-gabarito' });
      const upRes = await fetch('http://localhost:3000/api/upload', { method: 'POST', body: uploadData });
      if (!upRes.ok) throw new Error('Falha no upload do arquivo de imagem.');
      const upJson = await upRes.json();
      const url = upJson.url;

      const putRes = await fetch(`http://localhost:3000/api/gabaritos/${gabaritoId}/imagem/${tipo}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url })
      });
      if (!putRes.ok) throw new Error('Falha ao vincular a foto ao gabarito.');

      toast.success(tipo === 'disp' ? 'Foto do gabarito atualizada!' : 'Foto do conjunto atualizada!', { id: 'upload-foto-gabarito' });
      setItemSelecionado(prev => prev ? {
        ...prev,
        miniatura_disp: tipo === 'disp' ? url : prev.miniatura_disp,
        miniatura_conj: tipo === 'conj' ? url : prev.miniatura_conj,
      } : null);
      carregarGabaritos();
    } catch (err: any) {
      console.error('Erro ao enviar foto:', err);
      toast.error(err.message || 'Erro ao enviar foto.', { id: 'upload-foto-gabarito' });
    }
  };

  const removerFotoGabarito = async (tipo: 'disp' | 'conj', gabaritoId: string) => {
    try {
      toast.loading('Removendo foto...', { id: 'remove-foto-gabarito' });
      const delRes = await fetch(`http://localhost:3000/api/gabaritos/${gabaritoId}/imagem/${tipo}`, {
        method: 'DELETE'
      });
      if (!delRes.ok) throw new Error('Falha ao remover a foto.');

      toast.success('Foto removida com sucesso!', { id: 'remove-foto-gabarito' });
      setItemSelecionado(prev => prev ? {
        ...prev,
        miniatura_disp: tipo === 'disp' ? undefined : prev.miniatura_disp,
        miniatura_conj: tipo === 'conj' ? undefined : prev.miniatura_conj,
      } : null);
      carregarGabaritos();
    } catch (err: any) {
      console.error('Erro ao remover foto:', err);
      toast.error(err.message || 'Erro ao remover foto.', { id: 'remove-foto-gabarito' });
    }
  };

  const getProximoStatus = (statusAtual: string, isContextoAlt: boolean = false, isManutencao: boolean = false) => {
    let list = statusList;
    if (isContextoAlt && isManutencao) {
      list = ['Iniciado', 'Em Execução', 'Concluído'];
    }
    const indice = list.indexOf(statusAtual);
    if (indice === -1 || indice === list.length - 1) return statusAtual;
    return list[indice + 1];
  };

  const atualizarStatusDireto = async (novoStatus: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!itemSelecionado) return;
    if (itemSelecionado.status === novoStatus) {
      toast(`O gabarito já está na etapa "${novoStatus}".`, { icon: 'ℹ️' });
      return;
    }

    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    const dia = String(hoje.getDate()).padStart(2, '0');
    const dataIso = `${ano}-${mes}-${dia}`;
    const dataBr = `${dia}/${mes}/${ano}`;

    // Atualização otimista imediata na UI
    const itemAtualizado: GabaritoItem = {
      ...itemSelecionado,
      status: novoStatus,
      historico: [...(itemSelecionado.historico || []), { status: novoStatus, data: dataBr }]
    };
    setItemSelecionado(itemAtualizado);
    setGabaritos(prev => prev.map(g => g.id === itemSelecionado.id ? itemAtualizado : g));

    try {
      const response = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status_atual: novoStatus,
          data_criacao: dataIso,
          novoStatus: novoStatus,
          dataMudanca: dataIso
        })
      });

      if (!response.ok) {
        throw new Error(`Erro ${response.status}: Falha ao atualizar etapa.`);
      }

      if (novoStatus === 'Concluído') {
        toast.success('Gabarito marcado como Concluído!');
      } else {
        toast.success(`Etapa atualizada para "${novoStatus}".`);
      }

      await carregarGabaritos();
    } catch (error: any) {
      console.error('Erro ao atualizar etapa do gabarito:', error);
      toast.error(error.message || 'Erro ao atualizar etapa.');
      await carregarGabaritos();
    }
  };

  const atualizarStatusAlteracaoDireto = async (novoStatus: string, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!itemSelecionado || !alteracaoSelecionada) return;
    if (alteracaoSelecionada.status === novoStatus) {
      toast(`A solicitação já está na etapa "${novoStatus}".`, { icon: 'ℹ️' });
      return;
    }

    const hoje = new Date();
    const ano = hoje.getFullYear();
    const mes = String(hoje.getMonth() + 1).padStart(2, '0');
    const dia = String(hoje.getDate()).padStart(2, '0');
    const dataIso = `${ano}-${mes}-${dia}`;
    const dataBr = `${dia}/${mes}/${ano}`;

    const altAtualizada = {
      ...alteracaoSelecionada,
      status: novoStatus
    };
    setAlteracaoSelecionada(altAtualizada);

    const histAtualizado = [...(itemSelecionado.historico || []), { status: novoStatus, data: dataBr }];
    const itemAtualizado: GabaritoItem = {
      ...itemSelecionado,
      historico: histAtualizado,
      listaAlteracoes: itemSelecionado.listaAlteracoes?.map(alt =>
        alt.revisao === alteracaoSelecionada.revisao ? altAtualizada : alt
      )
    };
    setItemSelecionado(itemAtualizado);

    try {
      const response = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/status-alteracao`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status_atual: novoStatus,
          revisao: alteracaoSelecionada.revisao,
          data_criacao: dataIso,
          novoStatus: novoStatus,
          dataMudanca: dataIso
        })
      });

      if (!response.ok) {
        throw new Error(`Erro ${response.status}: Falha ao atualizar etapa da alteração.`);
      }

      if (novoStatus === 'Concluído') {
        toast.success(`Alteração ${alteracaoSelecionada.revisao} concluída!`);
      } else {
        toast.success(`Etapa da alteração atualizada para "${novoStatus}".`);
      }

      await carregarGabaritos();
    } catch (error: any) {
      console.error('Erro ao atualizar etapa da alteração:', error);
      toast.error(error.message || 'Erro ao atualizar etapa.');
      await carregarGabaritos();
    }
  };

  const handleVoltar = (e?: React.MouseEvent) => {
    if (e) { e.preventDefault(); e.stopPropagation(); }

    if (modalAcao === 'detalhes' || modalAcao === 'editar' || modalAcao === 'historico_alteracoes' || modalAcao === 'excluir_gabarito' || modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_execucao') {
      setModalAcao('painel');
    } else if (modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao' || modalAcao === 'detalhes_alteracao') {
      setModalAcao('painel_alteracao');
    } else if (modalAcao === 'status') {
      if (formData.isContextoAlteracao) setModalAcao('painel_alteracao');
      else setModalAcao('painel');
    } else {
      setModalAcao(null);
    }
  };

  const isSubModal = modalAcao === 'detalhes' || modalAcao === 'detalhes_alteracao' || modalAcao === 'editar' || modalAcao === 'historico_alteracoes' || modalAcao === 'status' || modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' || modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_execucao';

  const abrirModalAcao = (acao: 'painel' | 'editar' | 'historico_alteracoes' | 'status' | 'detalhes' | 'detalhes_alteracao' | 'novo' | 'painel_alteracao' | 'editar_alteracao' | 'excluir_alteracao' | 'nova_alteracao_global' | 'excluir_gabarito' | 'relatorios' | 'horas_projeto' | 'horas_cadastro' | 'horas_execucao', item?: GabaritoItem | null, e?: React.MouseEvent) => {
    try {
      if (e) e.stopPropagation();

      if (item) setItemSelecionado(item);

      setModalAcao(acao);
      setShowStatusDropdown(false);
      setShowDatePicker(false);
      setDropdownTamanhoAberto(false);
      setDropdownAberto(false);

      if (acao === 'novo') {
        setFormData({
          tipoCadastro: 'novo',
          nome: '',
          referencia: '',
          conjunto: '',
          refConjunto: '',
          refMaquina: '',
          descMaquina: '',
          tamanho: 'M',
          qtd: 1,
          horasExecucao: '',
          custoTransformacao: '',
          miniatura_disp: null,
          miniatura_conj: null,
          previewDisp: null,
          previewConj: null,
          fileDisp: null,
          fileConj: null
        });
      } else if (acao === 'nova_alteracao_global') {
        setFormData({ gabarito_id: '', motivo: '', tipo_classificacao: 'Melhoria' });
        setBuscaGabaritoModal('');
      } else if (acao === 'relatorios') {
        setFiltroRel({ fonteDados: 'gabaritos', gabaritoId: '', status: '', dataInicio: '', dataFim: '' });
        setTituloRelatorio('Relatório AGROSS');
        setBuscaGabaritoModal('');
        // Reseta os filtros para TODOS true ao abrir
        setColunasBase({ referencia: true, nome: true, conjunto: true, refConjunto: true, refMaquina: true, descMaquina: true, tamanho: true, qtd: true, horas: true, custo: true, valor: true, status: true, data: true });
        setColunasAlt({ gabarito: true, nome: true, revisao: true, motivo: true, status: true, data: true });
      } else if (acao === 'editar' && item) {
        setFormData({
          nome: item.nome,
          referencia: item.referencia,
          conjunto: item.conjunto,
          refConjunto: item.refConjunto,
          refMaquina: item.refMaquina,
          descMaquina: item.descMaquina,
          tamanho: item.tamanho,
          qtd: item.qtd,
          horasExecucao: item.horasExecucao,
          custoTransformacao: item.custoTransformacao,
          miniatura_disp: item.miniatura_disp,
          miniatura_conj: item.miniatura_conj,
          previewDisp: item.miniatura_disp,
          previewConj: item.miniatura_conj
        });
      } else if (acao === 'editar_alteracao' && alteracaoSelecionada) {
        setFormData({ motivo: alteracaoSelecionada.motivo, horasAlteracao: alteracaoSelecionada.horas || '', mpCustoAlteracao: alteracaoSelecionada.mp_custo_transformacao || '', tipo_classificacao: alteracaoSelecionada.tipo_classificacao || 'Melhoria' });
      } else if (acao === 'status') {
        const isContextoAlteracao = (abaAtiva === 'alteracoes' || modalAcao === 'painel_alteracao');
        const isManutencao = isContextoAlteracao && alteracaoSelecionada?.tipo_classificacao === 'Manutenção';
        let statusAlvo = isManutencao ? 'Iniciado' : 'Projeto';

        if (isContextoAlteracao && alteracaoSelecionada) {
          statusAlvo = alteracaoSelecionada.status || statusAlvo;
        } else if (item && item.listaAlteracoes && item.listaAlteracoes.length > 0) {
          statusAlvo = item.listaAlteracoes[0].status || statusAlvo;
        } else if (item) {
          statusAlvo = item.status || 'Projeto';
        }

        const todayStr = new Date().toISOString().split('T')[0];
        setFormData({ status: getProximoStatus(statusAlvo, isContextoAlteracao, isManutencao), data: todayStr, isContextoAlteracao });
        setCalendarView(new Date());
      } else if (acao === 'horas_projeto' || acao === 'horas_cadastro' || acao === 'horas_execucao') {
        setDateRange(undefined);
        setHoursTab('auto');
        setEditingSprintId(null);
        const todayStr = new Date().toISOString().split('T')[0];
        const hora = horaAtual();
        const draft = localStorage.getItem(`draft_sprint_${item?.id}_${acao}`);
        if (draft) {
          try {
            const d = JSON.parse(draft);
            setFormData({ dataApt: d.dataApt || todayStr, horaInicio: d.horaInicio || hora, horaFim: d.horaFim || hora, obsApt: d.obsApt || '' });
          } catch {
            setFormData({ dataApt: todayStr, horaInicio: hora, horaFim: hora, obsApt: '' });
          }
        } else {
          setFormData({ dataApt: todayStr, horaInicio: hora, horaFim: hora, obsApt: '' });
        }
        const cat = acao === 'horas_projeto' ? 'Projeto' : acao === 'horas_cadastro' ? 'Cadastro' : 'Execucao';
        if (item) carregarSprints(String(item.id), cat);
      }
    } catch (error) {
      rastrearErro(`Abertura do Modal de Ação: ${acao}`, error);
    }
  };

  const parseDecimalSeguro = (valor: string | number) => {
    if (!valor) return 0;
    if (typeof valor === 'number') return valor;
    return Number(valor.replace(/\./g, '').replace(',', '.')) || 0;
  };

  const processarDadosRelatorio = () => {
    let dadosProcessados: any[] = [];

    if (filtroRel.fonteDados === 'gabaritos') {
      dadosProcessados = [...gabaritos];
    } else {
      dadosProcessados = gabaritos.flatMap(gab => (gab.listaAlteracoes || []).map(alt => ({ gabaritoOriginal: gab, ...alt })));
    }

    if (filtroRel.gabaritoId) {
      dadosProcessados = dadosProcessados.filter(item =>
        filtroRel.fonteDados === 'gabaritos' ? item.id === filtroRel.gabaritoId : item.gabaritoOriginal.id === filtroRel.gabaritoId
      );
    }
    if (filtroRel.status) {
      dadosProcessados = dadosProcessados.filter(item => item.status === filtroRel.status);
    }
    if (filtroRel.dataInicio) {
      dadosProcessados = dadosProcessados.filter(item => item.data && item.data >= filtroRel.dataInicio);
    }
    if (filtroRel.dataFim) {
      dadosProcessados = dadosProcessados.filter(item => item.data && item.data <= filtroRel.dataFim);
    }

    return dadosProcessados;
  };

  const exportarCSV = () => {
    try {
      const dados = processarDadosRelatorio();
      if (dados.length === 0) {
        toast.error('Nenhum dado encontrado com os filtros selecionados.', { icon: '🔍' });
        return;
      }

      let csvContent = "";

      if (filtroRel.fonteDados === 'gabaritos') {
        const headers = [];
        if (colunasBase.referencia) headers.push("Referencia");
        if (colunasBase.nome) headers.push("Dispositivo");
        if (colunasBase.conjunto) headers.push("Aplicacao");
        if (colunasBase.refConjunto) headers.push("Ref Aplicacao");
        if (colunasBase.refMaquina) headers.push("Ref Maquina");
        if (colunasBase.descMaquina) headers.push("Modelo Maquina");
        if (colunasBase.tamanho) headers.push("Tamanho");
        if (colunasBase.qtd) headers.push("Qtd");
        if (colunasBase.horas) headers.push("Horas Exec");
        if (colunasBase.custo) headers.push("Custo MP/Transf");
        if (colunasBase.valor) headers.push("Valor Total");
        if (colunasBase.status) headers.push("Status");
        if (colunasBase.data) headers.push("Data Registro");

        csvContent += headers.join(";") + "\n";

        dados.forEach(g => {
          const row = [];
          if (colunasBase.referencia) row.push(g.referencia);
          if (colunasBase.nome) row.push(`"${g.nome}"`);
          if (colunasBase.conjunto) row.push(`"${g.conjunto}"`);
          if (colunasBase.refConjunto) row.push(g.refConjunto);
          if (colunasBase.refMaquina) row.push(`"${g.refMaquina || ''}"`);
          if (colunasBase.descMaquina) row.push(`"${g.descMaquina || ''}"`);
          if (colunasBase.tamanho) row.push(g.tamanho);
          if (colunasBase.qtd) row.push(g.qtd);
          if (colunasBase.horas) row.push(g.horasExecucao);
          if (colunasBase.custo) row.push(g.custoTransformacao);
          if (colunasBase.valor) row.push(g.valorTotal);
          if (colunasBase.status) row.push(g.status);
          if (colunasBase.data) row.push(g.data);
          csvContent += row.join(";") + "\n";
        });
      } else {
        const headers = [];
        if (colunasAlt.gabarito) headers.push("Gabarito Base");
        if (colunasAlt.nome) headers.push("Nome Gabarito");
        if (colunasAlt.revisao) headers.push("Revisao");
        if (colunasAlt.motivo) headers.push("Motivo/Descricao");
        if (colunasAlt.status) headers.push("Status");
        if (colunasAlt.data) headers.push("Data");

        csvContent += headers.join(";") + "\n";

        dados.forEach(alt => {
          const row = [];
          if (colunasAlt.gabarito) row.push(alt.gabaritoOriginal.referencia);
          if (colunasAlt.nome) row.push(`"${alt.gabaritoOriginal.nome}"`);
          if (colunasAlt.revisao) row.push(alt.revisao);
          if (colunasAlt.motivo) row.push(`"${(alt.motivo || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`);
          if (colunasAlt.status) row.push(alt.status);
          if (colunasAlt.data) row.push(alt.data);
          csvContent += row.join(";") + "\n";
        });
      }

      const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${tituloRelatorio || 'Relatorio'}.csv`;
      link.click();
    } catch (error) {
      rastrearErro('Exportação de Relatório (CSV)', error);
    }
  };

  const exportarPDF = () => {
    try {
      const dados = processarDadosRelatorio();
      if (dados.length === 0) {
        toast.error('Nenhum dado encontrado com os filtros selecionados.', { icon: '🔍' });
        return;
      }

      const titulo = tituloRelatorio.trim() !== '' ? tituloRelatorio : (filtroRel.fonteDados === 'gabaritos' ? 'Inventário de Gabaritos' : 'Histórico de Alterações');

      let cabecalhoHtml = '<tr>';
      let linhasHtml = '';

      if (filtroRel.fonteDados === 'gabaritos') {
        if (colunasBase.referencia) cabecalhoHtml += '<th>Referência</th>';
        if (colunasBase.nome) cabecalhoHtml += '<th>Dispositivo</th>';
        if (colunasBase.conjunto) cabecalhoHtml += '<th>Aplicação</th>';
        if (colunasBase.refConjunto) cabecalhoHtml += '<th>Ref Aplicação</th>';
        if (colunasBase.refMaquina) cabecalhoHtml += '<th>Ref. Máquina</th>';
        if (colunasBase.descMaquina) cabecalhoHtml += '<th>Máquina/Modelo</th>';
        if (colunasBase.tamanho) cabecalhoHtml += '<th style="text-align:center;">Tam.</th>';
        if (colunasBase.qtd) cabecalhoHtml += '<th style="text-align:center;">Qtd</th>';
        if (colunasBase.horas) cabecalhoHtml += '<th style="text-align:center;">Horas</th>';
        if (colunasBase.custo) cabecalhoHtml += '<th>Custo MP</th>';
        if (colunasBase.valor) cabecalhoHtml += '<th>Valor Total</th>';
        if (colunasBase.status) cabecalhoHtml += '<th style="text-align:center;">Status</th>';
        if (colunasBase.data) cabecalhoHtml += '<th style="text-align:center;">Data</th>';

        linhasHtml = dados.map(g => {
          let row = '<tr>';
          if (colunasBase.referencia) row += `<td><strong>${g.referencia}</strong></td>`;
          if (colunasBase.nome) row += `<td>${g.nome}</td>`;
          if (colunasBase.conjunto) row += `<td>${g.conjunto}</td>`;
          if (colunasBase.refConjunto) row += `<td>${g.refConjunto || '-'}</td>`;
          if (colunasBase.refMaquina) row += `<td>${g.refMaquina || '-'}</td>`;
          if (colunasBase.descMaquina) row += `<td>${g.descMaquina || '-'}</td>`;
          if (colunasBase.tamanho) row += `<td style="text-align:center;">${g.tamanho}</td>`;
          if (colunasBase.qtd) row += `<td style="text-align:center;">${g.qtd}</td>`;
          if (colunasBase.horas) row += `<td style="text-align:center;">${g.horasExecucao}h</td>`;
          if (colunasBase.custo) row += `<td>R$ ${Number(g.custoTransformacao).toFixed(2)}</td>`;
          if (colunasBase.valor) row += `<td>R$ ${Number(g.valorTotal).toFixed(2)}</td>`;
          if (colunasBase.status) row += `<td style="text-align:center;"><span class="badge-status">${g.status}</span></td>`;
          if (colunasBase.data) row += `<td style="text-align:center;">${g.data}</td>`;
          row += '</tr>';
          return row;
        }).join('');

      } else {
        if (colunasAlt.gabarito) cabecalhoHtml += '<th>Gabarito Base</th>';
        if (colunasAlt.nome) cabecalhoHtml += '<th>Nome Gabarito</th>';
        if (colunasAlt.revisao) cabecalhoHtml += '<th style="text-align:center;">Revisão</th>';
        if (colunasAlt.data) cabecalhoHtml += '<th style="text-align:center;">Data</th>';
        if (colunasAlt.status) cabecalhoHtml += '<th style="text-align:center;">Status</th>';
        if (colunasAlt.motivo) cabecalhoHtml += '<th>Motivo / Descrição</th>';

        linhasHtml = dados.map(alt => {
          let row = '<tr>';
          if (colunasAlt.gabarito) row += `<td><strong>${alt.gabaritoOriginal.referencia}</strong></td>`;
          if (colunasAlt.nome) row += `<td>${alt.gabaritoOriginal.nome}</td>`;
          if (colunasAlt.revisao) row += `<td style="text-align:center;">${alt.revisao}</td>`;
          if (colunasAlt.data) row += `<td style="text-align:center;">${alt.data}</td>`;
          if (colunasAlt.status) row += `<td style="text-align:center;"><span class="badge-status">${alt.status}</span></td>`;
          if (colunasAlt.motivo) row += `<td style="max-width:350px;">${alt.motivo}</td>`;
          row += '</tr>';
          return row;
        }).join('');
      }
      cabecalhoHtml += '</tr>';

      const htmlPrint = `
        <html>
        <head>
            <title>${titulo}</title>
            <style>
                @page { size: landscape; margin: 10mm; }
                body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 20px; font-size: 11px; }
                .header { border-bottom: 3px solid #3b82f6; padding-bottom: 15px; margin-bottom: 25px; }
                h1 { color: #0f172a; margin: 0 0 5px 0; font-size: 26px; text-transform: uppercase; letter-spacing: 1px; }
                .meta { color: #64748b; font-size: 12px; margin: 0; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
                th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; vertical-align: middle; }
                th { background-color: #f1f5f9; color: #334155; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #cbd5e1; }
                tr:nth-child(even) { background-color: #f8fafc; }
                .badge-status { background-color: #e2e8f0; color: #334155; padding: 4px 8px; border-radius: 12px; font-weight: bold; font-size: 9px; text-transform: uppercase; }
                .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 15px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>${titulo}</h1>
                <p class="meta">
                  <strong>Emitido em:</strong> ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')} <br/>
                  <strong>Filtros aplicados:</strong> Status: ${filtroRel.status || 'Todos'} | Período: ${filtroRel.dataInicio ? formatarDataVisual(filtroRel.dataInicio) : 'Início'} até ${filtroRel.dataFim ? formatarDataVisual(filtroRel.dataFim) : 'Hoje'} | Dispositivo: ${filtroRel.gabaritoId ? buscaGabaritoModal : 'Todos'}
                </p>
            </div>
            <table><thead>${cabecalhoHtml}</thead><tbody>${linhasHtml}</tbody></table>
            <div class="footer">Relatório adaptativo gerado pelo Sistema de Engenharia.</div>
        </body>
        </html>
      `;

      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(htmlPrint);
        doc.close();

        iframe.onload = () => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            document.body.removeChild(iframe);
          }, 3000);
        };
      }
    } catch (error) {
      rastrearErro('Exportação de Relatório (PDF)', error);
    }
  };

  const handleSalvarAcao = async () => {
    try {
      let urlDisp = formData.miniatura_disp || null;
      if (formData.fileDisp) {
        const uploadData = new FormData();
        uploadData.append('file', formData.fileDisp);
        const upRes = await fetch('http://localhost:3000/api/upload', { method: 'POST', body: uploadData });
        if (upRes.ok) {
          const upJson = await upRes.json();
          urlDisp = upJson.url;
        }
      }

      let urlConj = formData.miniatura_conj || null;
      if (formData.fileConj) {
        const uploadData = new FormData();
        uploadData.append('file', formData.fileConj);
        const upRes = await fetch('http://localhost:3000/api/upload', { method: 'POST', body: uploadData });
        if (upRes.ok) {
          const upJson = await upRes.json();
          urlConj = upJson.url;
        }
      }

      let url = 'http://localhost:3000/api/gabaritos';
      let method = 'POST';
      const horasNumber = parseDecimalSeguro(formData.horasExecucao);
      const transformacaoNumber = parseDecimalSeguro(formData.custoTransformacao);
      const execucaoCalculada = 60 * 1.4 * horasNumber;
      const totalCalculado = transformacaoNumber + execucaoCalculada;

      let body: any = {
        nome: formData.nome || '',
        referencia: formData.referencia || '',
        conjunto: formData.conjunto || '',
        ref_conjunto: formData.refConjunto || '',
        ref_maquina: formData.refMaquina || '',
        desc_maquina: formData.descMaquina || '',
        tamanho: formData.tamanho || 'M',
        qtd: Number(formData.qtd) || 1,
        horas: horasNumber,
        mp_custo_transformacao: transformacaoNumber,
        media_projeto_execucao: execucaoCalculada,
        valor_total: totalCalculado,
        miniatura_disp: urlDisp,
        miniatura_conj: urlConj
      };

      if (modalAcao === 'novo') {
        body.status_atual = formData.tipoCadastro === 'existente' ? 'Concluído' : 'Projeto';
        body.data_criacao = new Date().toISOString().split('T')[0];
      } else if (modalAcao === 'nova_alteracao_global') {
        if (!formData.gabarito_id) {
          toast.error("Por favor, selecione um gabarito.", { icon: '⚠️' });
          return;
        }
        url += `/${formData.gabarito_id}/alteracao`;
        method = 'PUT';
        body = { motivo: formData.motivo, horas: formData.horasAlteracao, mp_custo_transformacao: formData.mpCustoAlteracao, tipo_classificacao: formData.tipo_classificacao };
      } else if (itemSelecionado) {

        if (modalAcao === 'status') {
          url += `/${itemSelecionado.id}`;
          method = 'PUT';
          url += formData.isContextoAlteracao ? '/status-alteracao' : '/status';
          body.status_atual = formData.status;
          body.data_criacao = formData.data;
          body.novoStatus = formData.status;
          body.dataMudanca = formData.data;

          if (formData.isContextoAlteracao && alteracaoSelecionada) {
            body.revisao = alteracaoSelecionada.revisao;
          }
        }
        else if (modalAcao === 'editar') {
          url += `/${itemSelecionado.id}`;
          method = 'PUT';
        }
        else if (modalAcao === 'editar_alteracao' && alteracaoSelecionada) {
          url += `/${itemSelecionado.id}/alteracao-edit`;
          method = 'PUT';
          body = { revisao: alteracaoSelecionada.revisao, motivo: formData.motivo, horas: formData.horasAlteracao, mp_custo_transformacao: formData.mpCustoAlteracao, tipo_classificacao: formData.tipo_classificacao };
        }
        else if (modalAcao === 'excluir_alteracao' && alteracaoSelecionada) {
          url += `/${itemSelecionado.id}/alteracao-del?revisao=${encodeURIComponent(alteracaoSelecionada.revisao)}`;
          method = 'DELETE';
          body = null;
        }
        else if (modalAcao === 'excluir_gabarito') {
          url += `/${itemSelecionado.id}`;
          method = 'DELETE';
          body = null;
        }
      }

      const fetchOptions: any = { method: method, headers: { 'Content-Type': 'application/json' } };
      if (body) fetchOptions.body = JSON.stringify(body);

      const response = await fetch(url, fetchOptions);

      if (!response.ok) {
        throw new Error(`Erro HTTP ${response.status}: Falha de comunicação com o backend.`);
      }

      carregarGabaritos();

      if (modalAcao === 'status' && formData.isContextoAlteracao && alteracaoSelecionada) {
        setAlteracaoSelecionada({ ...alteracaoSelecionada, status: formData.status });

        if (itemSelecionado) {
          const dataBr = formData.data.split('-').reverse().join('/');
          itemSelecionado.historico = [...(itemSelecionado.historico || []), { status: formData.status, data: dataBr }];
        }

        setModalAcao('painel_alteracao');
      } else if (modalAcao === 'status' && !formData.isContextoAlteracao && itemSelecionado) {
        const dataBr = formData.data.split('-').reverse().join('/');
        setItemSelecionado({
          ...itemSelecionado,
          status: formData.status,
          historico: [...(itemSelecionado.historico || []), { status: formData.status, data: dataBr }]
        });
        setModalAcao('painel');
      } else if (modalAcao === 'editar_alteracao' && alteracaoSelecionada) {
        setAlteracaoSelecionada({ ...alteracaoSelecionada, motivo: formData.motivo, horas: formData.horasAlteracao, mp_custo_transformacao: formData.mpCustoAlteracao, tipo_classificacao: formData.tipo_classificacao });
        setModalAcao('painel_alteracao');
      } else if (modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito') {
        setModalAcao(null);
      } else {
        setModalAcao(null);
      }

    } catch (error) {
      rastrearErro(`Gravação no Banco (Modal: ${modalAcao})`, error);
    }
  };

  const calculoEmTempoReal = () => {
    const h = parseDecimalSeguro(formData.horasExecucao);
    const transf = parseDecimalSeguro(formData.custoTransformacao);
    const custoExec = 60 * 1.4 * h;
    const total = transf + custoExec;
    return { custoExec, total };
  };

  const formValoresMatematicos = calculoEmTempoReal();

  const formatarDataVisual = (dataStr: string) => {
    if (!dataStr) return '';
    const [ano, mes, dia] = dataStr.split('-');
    const nomeMes = meses[parseInt(mes, 10) - 1].substring(0, 3);
    return `${dia} de ${nomeMes}, ${ano}`;
  };

  // =========================================================================
  // CALENDÁRIO PREMIUM E INTERATIVO
  // =========================================================================
  const renderInteractiveCalendar = (isRelatorio = false) => {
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
      const isSelected = isRelatorio ? filtroRel.dataInicio === dateStr : formData.data === dateStr;

      days.push(
        <div key={`day-${d}`} className="d-flex justify-content-center align-items-center" style={{ height: '36px' }}>
          <button
            className={`btn btn-sm rounded-circle fw-bold transition-all ${isSelected ? 'bg-primary text-white shadow-sm' : 'bg-transparent text-secondary hover-bg-light'}`}
            onClick={(e) => {
              e.preventDefault(); e.stopPropagation();
              if (isRelatorio) setFiltroRel({ ...filtroRel, dataInicio: dateStr });
              else setFormData({ ...formData, data: dateStr });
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
          <button className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" style={{ width: '32px', height: '32px', background: 'transparent' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(year, month - 1, 1)); }}><i className="bi bi-chevron-left small"></i></button>
          <span className="fw-bold fs-6 text-dark text-capitalize">{meses[month]} {year}</span>
          <button className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" style={{ width: '32px', height: '32px', background: 'transparent' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(year, month + 1, 1)); }}><i className="bi bi-chevron-right small"></i></button>
        </div>
        <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
          {diasSemana.map((d, i) => <div key={`dw-${i}`} className="text-center text-dark fw-bold" style={{ fontSize: '0.8rem' }}>{d}</div>)}
        </div>
        <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
          {days}
        </div>
        {isRelatorio && (
          <div className="mt-3 pt-3 border-top border-light text-center">
            <button className="btn btn-sm bg-transparent fw-medium text-muted hover-text-dark border-0" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFiltroRel({ ...filtroRel, dataInicio: '' }); setShowDatePicker(false); }}>Limpar Data</button>
          </div>
        )}
      </div>
    );
  };

  let minHeightModal = 'auto';
  if (modalAcao === 'novo' || modalAcao === 'editar') minHeightModal = '550px';

  // Lógica de Overflow para modais curtos e longos
  const isShortModal = modalAcao === 'status' || modalAcao === 'nova_alteracao_global' || modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' || modalAcao === 'painel' || modalAcao === 'painel_alteracao' || modalAcao === 'editar_alteracao' || modalAcao === 'detalhes' || modalAcao === 'detalhes_alteracao';
  const isHoursModal = modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_execucao';

  // Lógica para alternar todos os dados nas colunas
  const handleToggleAllColumns = (e: React.ChangeEvent<HTMLInputElement>) => {
    const isChecked = e.target.checked;
    if (filtroRel.fonteDados === 'gabaritos') {
      setColunasBase({
        referencia: isChecked, nome: isChecked, conjunto: isChecked, refConjunto: isChecked,
        refMaquina: isChecked, descMaquina: isChecked, tamanho: isChecked, qtd: isChecked,
        horas: isChecked, custo: isChecked, valor: isChecked, status: isChecked, data: isChecked
      });
    } else {
      setColunasAlt({
        gabarito: isChecked, nome: isChecked, revisao: isChecked, motivo: isChecked, status: isChecked, data: isChecked
      });
    }
  };

  const isAllColumnsSelected = filtroRel.fonteDados === 'gabaritos'
    ? Object.values(colunasBase).every(Boolean)
    : Object.values(colunasAlt).every(Boolean);

  if (carregando) {
    return <div className="p-5 text-center fw-bold text-muted">Carregando inventário...</div>;
  }

  const isManutencao = alteracaoSelecionada?.tipo_classificacao === 'Manutenção';
  const stepsAlt = isManutencao ? ['Iniciado', 'Em Execução', 'Concluído'] : ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
  const currentStatusAlt = alteracaoSelecionada?.status || (isManutencao ? 'Iniciado' : 'Projeto');
  let currentIndexAlt = stepsAlt.indexOf(currentStatusAlt);
  if (currentIndexAlt === -1) currentIndexAlt = 0;

  return (
    <>
      <style>{`
        .modal-wrapper-card, .unified-management-modal, .card-body {
          overscroll-behavior: contain;
        }

        .hover-row:hover { background-color: #f8fafc !important; }
        
        .card-gabarito { 
          transition: transform 0.2s ease, box-shadow 0.2s ease; 
          border-left-width: 6px !important;
          border-left-style: solid !important;
          border-left-color: var(--status-color, #cbd5e1) !important;
        }
        .card-gabarito:hover { 
          transform: translateY(-2px); 
          box-shadow: 0 4px 12px rgba(0,0,0,0.05) !important; 
        }
        
        .btn-action-circle {
          width: 32px; height: 32px;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          background-color: #f8fafc; border: 1px solid #e2e8f0;
          color: #64748b; transition: all 0.2s;
        }
        .card-gabarito:hover .btn-action-circle { background-color: #e2e8f0; color: #334155; }
        
        .detail-card {
          background-color: #f8fafc;
          border: 1px solid #f1f5f9;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          cursor: default;
        }
        .detail-card:hover {
          background-color: #ffffff;
          border-color: #cbd5e1;
          box-shadow: 0 4px 10px rgba(0,0,0,0.04);
        }
        
        .action-tile {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 0.75rem 0.5rem; 
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          cursor: pointer;
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          text-align: center;
          height: 100%;
          color: #475569;
        }
        .action-tile:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 16px -4px rgba(0,0,0,0.08);
          border-color: #cbd5e1;
          color: #1e293b;
        }
        .action-tile i { font-size: 1.4rem; transition: transform 0.2s; color: #94a3b8; }
        .action-tile:hover i { transform: scale(1.1); }
        
        .action-tile.edit i { color: #3b82f6; }
        .action-tile.finance i { color: #06b6d4; }
        .action-tile.history i { color: #f59e0b; }
        .action-tile.update i { color: #10b981; }

        /* Estilos Padronizados do Modal de Gestão (Padrão Projetos de Melhoria) */
        .project-modal-card {
          border-color: #e2e8f0 !important;
          border-radius: 16px !important;
          position: relative;
          transition: box-shadow .2s ease, transform .2s ease;
        }
        .project-modal-card:hover {
          box-shadow: 0 8px 20px -12px rgba(15, 23, 42, .22) !important;
        }
        .project-card-heading {
          position: relative;
          margin: 0 0 .35rem;
          color: #94a3b8;
          font-size: 10px;
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: .08em;
        }
        .project-card-wash {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(135deg, rgba(59,130,246,.04), transparent 65%);
        }
        .project-value-card {
          background: #f0fdf4 !important;
          border-color: #bbf7d0 !important;
          border-radius: 16px !important;
          transition: transform .2s ease, box-shadow .2s ease;
        }
        .project-value-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 18px -4px rgba(16, 185, 129, 0.16) !important;
        }
        .project-value-wash {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(135deg, rgba(34,197,94,.08), transparent 70%);
        }
        .project-value-heading {
          color: #15803d;
          font-size: 10px;
          font-weight: 700;
          letter-spacing: .08em;
          text-transform: uppercase;
          margin: 0 0 .25rem;
        }
        .project-step-button {
          cursor: pointer;
          border-radius: 12px;
          transition: transform .18s ease, filter .18s ease;
          user-select: none;
        }
        .project-step-button:hover {
          transform: translateY(-2px);
          filter: brightness(.97);
        }
        .project-action-tile {
          min-height: 64px;
          padding: .45rem .35rem;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          background: #fff;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: .25rem;
          color: #475569;
          font-size: .78rem;
          font-weight: 700;
          transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease, background .2s ease;
          cursor: pointer;
          user-select: none;
        }
        .project-action-tile:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 16px -6px rgba(0,0,0,.10);
        }
        .project-action-icon {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          display: grid;
          place-items: center;
          font-size: .95rem;
          transition: transform .2s ease;
        }
        .project-action-tile:hover .project-action-icon {
          transform: scale(1.08);
        }
        .project-action-stage .project-action-icon { background: #dcfce7; color: #16a34a; }
        .project-action-stage:hover { border-color: #86efac; }
        .project-action-edit .project-action-icon { background: #dbeafe; color: #2563eb; }
        .project-action-edit:hover { border-color: #93c5fd; }
        .project-action-cost .project-action-icon { background: #cffafe; color: #0891b2; }
        .project-action-cost:hover { border-color: #67e8f9; }
        .project-action-history .project-action-icon { background: #fef3c7; color: #d97706; }
        .project-action-history:hover { border-color: #fde68a; }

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

        .pulse-active {
          animation: pulse-ring 2s infinite;
        }
        @keyframes pulse-ring {
          0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.6); }
          70% { box-shadow: 0 0 0 8px rgba(59, 130, 246, 0); }
          100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
        }

        .hover-opacity-100:hover { opacity: 1 !important; }
        .cursor-zoom-in { cursor: zoom-in !important; }
        .tabular-nums { font-variant-numeric: tabular-nums; }
        .shadow-xs { box-shadow: 0 1px 2px 0 rgba(0, 0, 0, 0.05); }

        .btn-outline-action { border: 1px solid #e2e8f0; color: #64748b; background: white; transition: all 0.2s; padding: 0.3rem 0.6rem;}
        .btn-outline-action:hover { background: #f1f5f9; color: #334155; }
        .btn-outline-action.danger:hover { background: #fef2f2; color: #ef4444; border-color: #fca5a5; }

        .btn-custom-orange {
          background-color: #f59e0b !important;
          color: #ffffff !important;
          border: none;
        }
        .btn-custom-orange:hover {
          background-color: #d97706 !important;
          color: #ffffff !important;
        }

        .form-check-input:checked {
            background-color: #3b82f6;
            border-color: #3b82f6;
        }
            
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
        
        .hover-bg-light:hover { background-color: #f1f5f9 !important; }
        .hover-text-dark:hover { color: #1e293b !important; }

        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
      `}</style>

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
              <i className={`bi ${abaAtiva === 'base' ? 'bi-tools text-primary' : 'bi-clock-history text-warning'} me-2`}></i>
              {abaAtiva === 'base' ? 'Inventário de Gabaritos' : 'Histórico de Alterações'}
            </h4>
            <p className="hc-page-subtitle mb-0">
              {abaAtiva === 'base' ? 'Gerenciamento e controle de dispositivos de produção' : 'Acompanhamento de todas as melhorias e manutenções solicitadas'}
            </p>
          </div>
          <div className="d-flex gap-3">
            <button
              type="button"
              className="btn bg-white fw-bold shadow-sm d-flex align-items-center px-4 transition-all hover-row"
              style={{ borderRadius: '10px', border: '1px solid #cbd5e1', color: '#1e293b' }}
              onClick={() => abrirModalAcao('relatorios')}
            >
              <i className="bi bi-printer me-2 text-primary"></i> Emitir Relatório
            </button>
            <button type="button" className="btn btn-custom-orange fw-bold shadow-sm d-flex align-items-center px-4 transition-all" style={{ borderRadius: '10px' }} onClick={() => abrirModalAcao('nova_alteracao_global')}>
              <i className="bi bi-tools me-2"></i> Nova Alteração
            </button>
            <button type="button" className="btn btn-primary fw-bold shadow-sm d-flex align-items-center px-4 transition-all" style={{ borderRadius: '10px' }} onClick={() => abrirModalAcao('novo')}>
              <i className="bi bi-plus-lg me-2"></i> Novo Gabarito
            </button>
          </div>
        </div>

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
              placeholder="Pesquisar por referência, dispositivo, aplicação, máquina ou status..."
              style={{
                paddingLeft: '42px',
                paddingRight: termoBusca ? '105px' : '16px',
                paddingTop: '8px',
                paddingBottom: '8px',
                fontSize: '0.92rem',
              }}
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value)}
            />
            {termoBusca && (
              <button
                type="button"
                className="hc-search-clear"
                onClick={() => setTermoBusca('')}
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
            <div className="d-flex flex-wrap align-items-center gap-2">
              <SlidingTabs
                value={abaAtiva}
                onChange={setAbaAtiva}
                options={opcoesAbaPrincipal}
              />
              <SlidingTabs
                value={abaAtiva === 'base' ? statusFiltro : statusFiltroAlt}
                onChange={(val) => abaAtiva === 'base' ? setStatusFiltro(val) : setStatusFiltroAlt(val)}
                options={abaAtiva === 'base' ? opcoesFiltroStatusBase : opcoesFiltroStatusAlt}
              />
            </div>
            <div className="d-flex align-items-center gap-3 ms-auto">
              {(termoBusca || (abaAtiva === 'base' ? statusFiltro !== 'Todos' : statusFiltroAlt !== 'Todos')) && (
                <button
                  type="button"
                  className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
                  style={{ color: '#1d4ed8', fontSize: '0.8rem' }}
                  onClick={() => {
                    setTermoBusca('');
                    setStatusFiltro('Todos');
                    setStatusFiltroAlt('Todos');
                  }}
                >
                  <i className="bi bi-arrow-counterclockwise me-1"></i>Limpar filtros
                </button>
              )}
              <div className="small fw-bold tabular-nums" style={{ color: '#334155' }}>
                {abaAtiva === 'base' ? gabaritosFiltrados.length : todasAlteracoes.length} registro(s) encontrado(s)
              </div>
            </div>
          </div>
        </div>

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
          <div style={{ flexShrink: 0, paddingRight: '16px' }}>
            {abaAtiva === 'base' ? (
              <div
                className="hc-list-header text-uppercase hc-grid-gabaritos"
                style={{ position: 'static', paddingTop: '2px', paddingBottom: '8px' }}
              >
                <div className="text-center">Foto</div>
                <div>Referência</div>
                <div>Dispositivo</div>
                <div>Aplicação</div>
                <div>Investimento & Horas</div>
                <div className="text-center">Status Atual</div>
                <div className="text-center">Ações Rápidas</div>
              </div>
            ) : (
              <div
                className="hc-list-header text-uppercase hc-grid-alteracoes-parent"
                style={{ position: 'static', paddingTop: '2px', paddingBottom: '8px' }}
              >
                <div className="text-center">Foto</div>
                <div>Gabarito (Ref)</div>
                <div>Intervenções Registradas</div>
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
              overflowY: modalAcao ? 'hidden' : 'auto',
              overflowX: 'hidden',
              scrollbarGutter: 'stable',
              gap: '0.65rem',
              paddingTop: '2px',
              paddingRight: '8px',
              paddingBottom: '16px',
              overscrollBehavior: 'contain',
            }}
          >

            {abaAtiva === 'base' ? (
              gabaritosFiltrados.length === 0 ? (
                <div className="bg-white rounded-4 p-5 text-center shadow-sm" style={{ border: '1px solid #cbd5e1' }}>
                  <i className="bi bi-inbox fs-1" style={{ color: '#64748b' }}></i>
                  <h6 className="fw-bold mt-3 mb-1" style={{ color: '#0f172a' }}>Nenhum gabarito encontrado nesta categoria</h6>
                  <p className="small mb-0" style={{ color: '#475569' }}>Tente ajustar a pesquisa ou selecionar outro filtro de etapa.</p>
                </div>
              ) : (
                gabaritosFiltrados.map((item) => {
                  const hexColor = getStatusColorHex(item.status);
                  const totalInvestido = (item.custo_base_total || 0) + (item.custo_alteracoes_total || 0);
                  const totalHorasItem = (item.horasProjeto || 0) + (item.horasCadastro || 0) + (item.horasExecucao || 0);

                  return (
                    <div
                      key={item.id}
                      className="rounded-4 hc-row-card flex-shrink-0"
                      style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                      onClick={(e) => abrirModalAcao('painel', item, e)}
                    >
                      <div className="hc-grid-gabaritos">
                        {/* Foto */}
                        <div className="d-flex justify-content-center">
                          <div
                            className={`hc-thumb-box ${item.miniatura_disp ? 'hc-thumb-box--has-img' : ''}`}
                            title={item.miniatura_disp ? 'Clique para ampliar a foto' : 'Sem foto cadastrada'}
                            onClick={(e) => {
                              if (item.miniatura_disp) {
                                e.stopPropagation();
                                setImagemPreviewFullScreen(item.miniatura_disp);
                              }
                            }}
                          >
                            {item.miniatura_disp ? (
                              <img src={item.miniatura_disp} alt="Miniatura" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <i className="bi bi-image fs-5" style={{ color: '#64748b' }}></i>
                            )}
                          </div>
                        </div>

                        {/* Referência + Data */}
                        <div className="d-flex flex-column align-items-start justify-content-center">
                          {item.referencia?.trim() ? (
                            <button
                              type="button"
                              className="hc-ref-pill tabular-nums"
                              title="Clique para copiar referência"
                              onClick={(e) => {
                                e.stopPropagation();
                                copiarReferencia(item.referencia);
                              }}
                            >
                              <i className="bi bi-upc-scan text-primary"></i>
                              <span className="text-truncate">{item.referencia.trim()}</span>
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
                            <i className="bi bi-calendar-event me-1"></i>{item.data || '--/--/----'}
                          </span>
                        </div>

                        {/* Dispositivo */}
                        <div className="d-flex flex-column justify-content-center">
                          <div className="fw-bold text-truncate" style={{ color: '#0f172a', fontSize: '0.93rem' }} title={item.nome || ''}>
                            {item.nome || 'Dispositivo sem nome cadastrado'}
                          </div>
                          <div className="text-truncate" style={{ color: '#475569', fontSize: '0.78rem', fontWeight: 600 }}>
                            Porte {item.tamanho || 'M'} · {item.qtd || 1} un.
                          </div>
                        </div>

                        {/* Aplicação */}
                        <div className="d-flex flex-column justify-content-center">
                          <span className="fw-bold text-truncate" style={{ fontSize: '0.88rem', color: '#1e293b' }} title={item.conjunto || ''}>
                            {item.conjunto || 'Aplicação não informada'}
                          </span>
                          <span className="text-truncate tabular-nums" style={{ fontSize: '0.76rem', color: '#475569', fontWeight: 600 }}>
                            {item.refConjunto ? `Ref: ${item.refConjunto}` : 'Sem ref. conjunto'}
                          </span>
                        </div>

                        {/* Investimento & Horas */}
                        <div className="d-flex flex-column justify-content-center">
                          <span className="fw-bold tabular-nums text-truncate" style={{ fontSize: '0.92rem', color: '#0f172a' }}>
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(totalInvestido)}
                          </span>
                          <span className="tabular-nums text-truncate" style={{ fontSize: '0.76rem', color: '#334155', fontWeight: 600 }}>
                            <i className="bi bi-clock-history text-primary me-1"></i>
                            {totalHorasItem.toFixed(1)}h ({horasHHMM(totalHorasItem)})
                          </span>
                        </div>

                        {/* Status Atual Interativo */}
                        <div className="d-flex justify-content-center">
                          <button
                            type="button"
                            className="hc-status-btn"
                            style={{ backgroundColor: hexColor }}
                            title="Clique para avançar ou alterar etapa rapidamente"
                            onClick={(e) => abrirModalAcao('status', item, e)}
                          >
                            <span>{item.status || 'Projeto'}</span>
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
                              onClick={(e) => abrirModalAcao('horas_projeto', item, e)}
                            >
                              <i className="bi bi-stopwatch"></i>
                            </button>
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--edit"
                              title="Editar cadastro do gabarito"
                              onClick={(e) => abrirModalAcao('editar', item, e)}
                            >
                              <i className="bi bi-pencil-square"></i>
                            </button>
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--cost"
                              title="Ver relatório de custos"
                              onClick={(e) => abrirModalAcao('detalhes', item, e)}
                            >
                              <i className="bi bi-currency-dollar"></i>
                            </button>
                            <button
                              type="button"
                              className="hc-quick-btn hc-quick-btn--open"
                              title="Abrir Gestão do Gabarito"
                              onClick={(e) => abrirModalAcao('painel', item, e)}
                            >
                              <i className="bi bi-box-arrow-up-right"></i>
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              groupedAlteracoes.length === 0 ? (
                <div className="bg-white rounded-4 p-5 text-center shadow-sm" style={{ border: '1px solid #cbd5e1' }}>
                  <i className="bi bi-inbox fs-1" style={{ color: '#64748b' }}></i>
                  <h6 className="fw-bold mt-3 mb-1" style={{ color: '#0f172a' }}>Nenhuma alteração encontrada</h6>
                  <p className="small mb-0" style={{ color: '#475569' }}>Tente ajustar a pesquisa ou o filtro de status.</p>
                </div>
              ) : (
                groupedAlteracoes.map((grupoAlt, groupIndex) => {
                  const gabaritoInfo = grupoAlt[0].gabaritoOriginal;
                  const isExpanded = expandedGabaritos[gabaritoInfo.id];

                  return (
                    <div
                      key={`grupo-${gabaritoInfo.id}-${groupIndex}`}
                      className="rounded-4 overflow-hidden flex-shrink-0 hc-row-card hc-row-card--flush"
                      style={{ '--status-color': '#0ea5e9' } as React.CSSProperties}
                    >
                      {/* Cartão Pai (Gabarito) */}
                      <div
                        className="hc-grid-alteracoes-parent"
                        style={{ cursor: 'pointer', padding: '0.75rem 20px' }}
                        onClick={(e) => toggleGabaritoExpansion(gabaritoInfo.id, e)}
                      >
                        <div className="d-flex justify-content-center">
                          <div
                            className={`hc-thumb-box ${gabaritoInfo.miniatura_disp ? 'hc-thumb-box--has-img' : ''}`}
                            onClick={(e) => {
                              if (gabaritoInfo.miniatura_disp) {
                                e.stopPropagation();
                                setImagemPreviewFullScreen(gabaritoInfo.miniatura_disp);
                              }
                            }}
                          >
                            {gabaritoInfo.miniatura_disp ? (
                              <img src={gabaritoInfo.miniatura_disp} alt="Miniatura" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <i className="bi bi-image fs-5" style={{ color: '#64748b' }}></i>
                            )}
                          </div>
                        </div>
                        <div className="d-flex flex-column align-items-start justify-content-center">
                          {gabaritoInfo.referencia?.trim() ? (
                            <button
                              type="button"
                              className="hc-ref-pill tabular-nums"
                              title="Clique para copiar referência"
                              onClick={(e) => {
                                e.stopPropagation();
                                copiarReferencia(gabaritoInfo.referencia);
                              }}
                            >
                              <i className="bi bi-upc-scan text-primary"></i>
                              <span className="text-truncate">{gabaritoInfo.referencia.trim()}</span>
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
                          <span className="text-truncate mt-1 w-100" style={{ fontSize: '0.8rem', color: '#334155', fontWeight: 600 }}>
                            {gabaritoInfo.nome || 'Dispositivo sem nome cadastrado'}
                          </span>
                        </div>
                        <div className="d-flex align-items-center">
                          <span
                            className="badge px-3 py-2 rounded-pill shadow-sm"
                            style={{ backgroundColor: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1', fontSize: '0.78rem', fontWeight: 700 }}
                          >
                            <i className="bi bi-tools text-primary me-2"></i>
                            {grupoAlt.length} {grupoAlt.length === 1 ? 'Intervenção Registrada' : 'Intervenções Registradas'}
                          </span>
                        </div>
                        <div className="d-flex justify-content-center gap-2" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="hc-quick-btn hc-quick-btn--open"
                            title="Abrir Gestão do Gabarito Base"
                            onClick={(e) => abrirModalAcao('painel', gabaritoInfo, e)}
                          >
                            <i className="bi bi-box-arrow-up-right"></i>
                          </button>
                          <button
                            type="button"
                            className="hc-quick-btn"
                            title={isExpanded ? 'Recolher intervenções' : 'Expandir intervenções'}
                            onClick={(e) => toggleGabaritoExpansion(gabaritoInfo.id, e)}
                          >
                            <i className={`bi bi-chevron-${isExpanded ? 'up' : 'down'}`}></i>
                          </button>
                        </div>
                      </div>

                      {/* Área Expandida (Sublista) */}
                      {isExpanded && (
                        <div className="p-3" style={{ backgroundColor: '#f1f5f9', borderTop: '1px solid #cbd5e1' }}>
                          <div className="d-flex flex-column gap-2 ms-5 me-2 ps-4 py-2" style={{ borderLeft: '2px solid #94a3b8' }}>

                            {/* Cabeçalho da Sublista */}
                            <div className="hc-list-header hc-list-header--sub text-uppercase hc-grid-alteracoes-sub mb-1 pb-2" style={{ borderBottom: '1px solid #cbd5e1' }}>
                              <div>Data</div>
                              <div>Classificação</div>
                              <div>Descrição da Intervenção</div>
                              <div className="text-center">Etapa Atual</div>
                              <div className="text-center">Ações</div>
                            </div>

                            {/* Itens da Sublista */}
                            {grupoAlt.map((altItem, itemIndex) => {
                              const hexColor = getStatusColorHex(altItem.status || 'Projeto');
                              const isMelhoria = altItem.tipo_classificacao === 'Melhoria';
                              const badgeBg = isMelhoria ? '#dbeafe' : '#ffedd5';
                              const badgeText = isMelhoria ? '#1d4ed8' : '#b45309';
                              const badgeBorder = isMelhoria ? '#93c5fd' : '#fdba74';

                              const selecionarAlteracao = () => {
                                setItemSelecionado(altItem.gabaritoOriginal);
                                setAlteracaoSelecionada({
                                  revisao: altItem.revisao,
                                  motivo: altItem.motivo,
                                  data: altItem.data,
                                  status: altItem.status,
                                  horas: altItem.horas,
                                  mp_custo_transformacao: altItem.mp_custo_transformacao,
                                  custo_total_alteracao: altItem.custo_total_alteracao,
                                  tipo_classificacao: altItem.tipo_classificacao,
                                });
                                setShowStatusDropdown(false);
                                setShowDatePicker(false);
                              };

                              return (
                                <div
                                  key={`alt-${altItem.gabaritoOriginal.id}-${itemIndex}`}
                                  className="bg-white rounded-3 hc-row-card hc-row-card--sub hc-grid-alteracoes-sub"
                                  style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selecionarAlteracao();
                                    setModalAcao('painel_alteracao');
                                  }}
                                >
                                  {/* Data */}
                                  <div style={{ fontSize: '0.84rem', color: '#334155' }} className="fw-bold tabular-nums text-truncate">
                                    <i className="bi bi-calendar-event me-1 text-primary"></i> {altItem.data}
                                  </div>

                                  {/* Classificação */}
                                  <div>
                                    <span className="badge rounded-pill px-3 py-1 fw-bold" style={{ backgroundColor: badgeBg, color: badgeText, border: `1px solid ${badgeBorder}`, fontSize: '0.75rem' }}>
                                      <i className={`bi ${isMelhoria ? 'bi-graph-up-arrow' : 'bi-tools'} me-1`}></i>
                                      {altItem.tipo_classificacao || 'Melhoria'}
                                    </span>
                                  </div>

                                  {/* Descrição */}
                                  <div style={{ fontSize: '0.9rem', color: '#0f172a' }} className="fw-semibold text-truncate" title={altItem.motivo || ''}>
                                    {altItem.motivo}
                                  </div>

                                  {/* Etapa */}
                                  <div className="d-flex justify-content-center">
                                    <span className="badge rounded-pill px-3 py-1.5 shadow-sm fw-bold" style={{ backgroundColor: hexColor, color: '#fff', fontSize: '0.75rem' }}>
                                      {altItem.status || 'Projeto'}
                                    </span>
                                  </div>

                                  {/* Ações */}
                                  <div className="d-flex justify-content-center" onClick={(e) => e.stopPropagation()}>
                                    <div className="hc-quick-actions">
                                      <button
                                        type="button"
                                        className="hc-quick-btn hc-quick-btn--cost"
                                        title="Ver custos desta intervenção"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          selecionarAlteracao();
                                          setModalAcao('detalhes_alteracao');
                                        }}
                                      >
                                        <i className="bi bi-currency-dollar"></i>
                                      </button>
                                      <button
                                        type="button"
                                        className="hc-quick-btn hc-quick-btn--open"
                                        title="Abrir painel da intervenção"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          selecionarAlteracao();
                                          setModalAcao('painel_alteracao');
                                        }}
                                      >
                                        <i className="bi bi-box-arrow-up-right"></i>
                                      </button>
                                    </div>
                                  </div>

                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )
            )}
          </div>
        </div>

        <ModalWrapper
          isOpen={Boolean(modalAcao)}
          onClose={() => setModalAcao(null)}
          className={`card border-0 shadow-lg d-flex flex-column overflow-hidden ${isHoursModal ? 'app-hours-modal-dialog' : ''} ${modalAcao === 'painel' ? 'unified-management-modal' : ''}`}
          style={{
            width: '100%',
            maxWidth: (modalAcao === 'status' || modalAcao === 'nova_alteracao_global' || modalAcao === 'editar_alteracao') ? '800px' : isHoursModal ? '940px' : (modalAcao === 'detalhes' || modalAcao === 'detalhes_alteracao' || modalAcao === 'novo' || modalAcao === 'editar' || modalAcao === 'painel' || modalAcao === 'painel_alteracao' || modalAcao === 'historico_alteracoes' || modalAcao === 'relatorios') ? '1100px' : '500px',
            borderRadius: isHoursModal ? '20px' : '16px',
            animation: 'slideDownControl 0.2s ease-out',
            maxHeight: isHoursModal ? '90vh' : '90vh'
          }}
        >
          {modalAcao && (
            <>
              <div
                className={
                  modalAcao === 'painel'
                    ? 'bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0 rounded-t-2xl'
                    : 'card-header bg-white py-3 px-4 px-md-5 border-bottom d-flex justify-content-between align-items-center flex-shrink-0'
                }
                style={
                  modalAcao === 'painel'
                    ? {
                        padding: '14px 20px',
                        backgroundColor: '#ffffff',
                        borderBottom: '1px solid #e2e8f0',
                        borderTopLeftRadius: '16px',
                        borderTopRightRadius: '16px',
                      }
                    : { borderTopLeftRadius: isHoursModal ? '20px' : '16px', borderTopRightRadius: isHoursModal ? '20px' : '16px' }
                }
              >
                <div className="d-flex align-items-center flex-grow-1 min-w-0 me-3">
                  {isSubModal && (
                    <button className="btn btn-light rounded-circle me-3 d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light flex-shrink-0" onClick={handleVoltar} style={{ width: '36px', height: '36px' }} title="Voltar para tela anterior">
                      <i className="bi bi-arrow-left fs-5"></i>
                    </button>
                  )}

                  {modalAcao === 'painel' && itemSelecionado ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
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
                        }}
                      >
                        <i className="bi bi-gear-wide-connected" style={{ fontSize: '1.2rem', lineHeight: 1 }}></i>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '3px' }}>
                          <h5 style={{ fontSize: '1.12rem', fontWeight: 800, color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                            Gestão do Gabarito
                          </h5>
                          {(() => {
                            const st = itemSelecionado.status || 'Projeto';
                            let softStyle = { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
                            if (st === 'Fabricação') softStyle = { bg: '#f5f3ff', color: '#6d28d9', border: '#ddd6fe' };
                            else if (st === 'Tryout') softStyle = { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
                            else if (st === 'Concluído' || st === 'Liberado') softStyle = { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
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
                                onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}
                              >
                                <i className="bi bi-circle-fill" style={{ fontSize: '6px' }}></i>
                                <span>{st}</span>
                                <i className="bi bi-chevron-expand" style={{ fontSize: '10px', opacity: 0.85 }}></i>
                              </button>
                            );
                          })()}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {itemSelecionado.referencia?.trim() ? (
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
                              onClick={() => copiarReferencia(itemSelecionado.referencia)}
                            >
                              <i className="bi bi-upc-scan" style={{ color: '#2563eb' }}></i>
                              <span className="tabular-nums">{itemSelecionado.referencia.trim()}</span>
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
                            {itemSelecionado.nome || 'Dispositivo sem nome cadastrado'}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : modalAcao === 'painel_alteracao' && itemSelecionado && alteracaoSelecionada ? (
                    <div className="d-flex align-items-center gap-3 min-w-0 flex-grow-1">
                      <div className="rounded-3 bg-warning bg-opacity-10 text-warning border border-warning border-opacity-20 d-flex align-items-center justify-content-center flex-shrink-0 shadow-sm" style={{ width: '48px', height: '48px' }}>
                        <i className="bi bi-tools fs-4"></i>
                      </div>
                      <div className="min-w-0 flex-grow-1">
                        <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                          <h5 className="fw-bolder text-dark mb-0 fs-5" style={{ letterSpacing: '-0.02em' }}>Gestão da Alteração</h5>
                          <span className="badge rounded-pill px-2.5 py-1 shadow-sm ms-2" style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: '0.75rem', fontWeight: 700 }}>
                            {alteracaoSelecionada.revisao}
                          </span>
                          <span
                            className="badge rounded-pill px-2.5 py-1 shadow-sm text-white ms-1"
                            style={{
                              backgroundColor: getStatusColorHex(alteracaoSelecionada.status),
                              fontSize: '0.75rem',
                              fontWeight: 700,
                              letterSpacing: '0.04em'
                            }}
                          >
                            {alteracaoSelecionada.status || 'Iniciado'}
                          </span>
                        </div>
                        <div className="d-flex align-items-center gap-2 mt-1 flex-wrap" style={{ fontSize: '0.875rem', color: '#64748b' }}>
                          <span
                            className="fw-bold text-dark bg-light px-2.5 py-0.5 rounded-3 border d-inline-flex align-items-center gap-2 cursor-pointer hover-border-primary transition-all shadow-xs"
                            title="Clique para copiar referência"
                            onClick={() => copiarReferencia(itemSelecionado.referencia)}
                            style={{ fontSize: '0.78rem', cursor: 'pointer', letterSpacing: '0.02em' }}
                          >
                            <i className="bi bi-upc text-warning"></i>
                            <span>{itemSelecionado.referencia}</span>
                            <i className="bi bi-copy text-muted ms-1" style={{ fontSize: '0.70rem' }}></i>
                          </span>
                          <span className="text-secondary opacity-40">·</span>
                          <span className="fw-medium text-secondary text-truncate" style={{ maxWidth: '420px', fontSize: '0.875rem' }}>
                            {alteracaoSelecionada.motivo || itemSelecionado.nome}
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (modalAcao === 'novo' || modalAcao === 'editar') ? (
                    <div className="d-flex align-items-center gap-3 min-w-0">
                      <div
                        className="d-flex align-items-center justify-content-center flex-shrink-0"
                        style={{
                          width: '44px',
                          height: '44px',
                          borderRadius: '12px',
                          backgroundColor: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          color: '#2563eb'
                        }}
                      >
                        <i className={modalAcao === 'novo' ? 'bi bi-node-plus-fill fs-5' : 'bi bi-pencil-square fs-5'}></i>
                      </div>
                      <div className="min-w-0">
                        <h5 className="mb-0 fw-bold" style={{ color: '#0f172a', fontSize: '1.15rem', letterSpacing: '-0.01em' }}>
                          {modalAcao === 'novo' ? 'Cadastrar Novo Gabarito' : 'Editar Cadastro de Gabarito'}
                        </h5>
                        <div className="text-muted mt-0.5" style={{ fontSize: '0.82rem', fontWeight: 500 }}>
                          {modalAcao === 'novo'
                            ? 'Preencha os dados base e as especificações de manufatura.'
                            : `${itemSelecionado?.referencia || 'Gabarito'} · ${itemSelecionado?.nome || ''}`}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <h5 className="fw-bold text-dark mb-0 d-flex align-items-center" style={{ fontSize: '1.25rem' }}>
                        {modalAcao === 'nova_alteracao_global' && <><i className="bi bi-tools me-2 text-warning"></i> Registrar Nova Alteração Geral</>}
                        {modalAcao === 'historico_alteracoes' && <><i className="bi bi-clock-history me-2 text-warning"></i> Histórico de Alterações e Melhorias</>}
                        {modalAcao === 'status' && <><i className="bi bi-check2-circle me-2 text-success"></i> Atualizar Etapa {formData.isContextoAlteracao ? 'da Alteração' : 'do Projeto'}</>}
                        {modalAcao === 'detalhes' && <><i className="bi bi-bar-chart-steps me-2 text-info"></i> Detalhamento e Relatório de Custos Base</>}
                        {modalAcao === 'detalhes_alteracao' && <><i className="bi bi-bar-chart-steps me-2 text-info"></i> Detalhamento e Relatório de Custos da Solicitação</>}
                        {modalAcao === 'editar_alteracao' && <><i className="bi bi-pencil-square me-2 text-primary"></i> Editar Solicitação</>}
                        {modalAcao === 'excluir_alteracao' && <><i className="bi bi-trash-fill me-2 text-danger"></i> Excluir Solicitação</>}
                        {modalAcao === 'excluir_gabarito' && <><i className="bi bi-trash-fill me-2 text-danger"></i> Excluir Gabarito Base</>}
                        {modalAcao === 'relatorios' && <><i className="bi bi-file-earmark-bar-graph me-2 text-primary"></i> Construtor de Relatórios Customizados</>}
                        {modalAcao === 'horas_projeto' && <><i className="bi bi-rulers me-2 text-primary"></i> Apontamento de Horas (Projeto)</>}
                        {modalAcao === 'horas_cadastro' && <><i className="bi bi-keyboard me-2 text-secondary"></i> Apontamento de Horas (Cadastro)</>}
                        {modalAcao === 'horas_execucao' && <><i className="bi bi-fire me-2 text-danger"></i> Apontamento de Horas (Montagem)</>}
                      </h5>
                      {(modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao') && <div className="text-muted mt-1">{itemSelecionado?.referencia} - {alteracaoSelecionada?.revisao}</div>}
                      {modalAcao !== 'relatorios' && modalAcao !== 'nova_alteracao_global' && modalAcao !== 'editar_alteracao' && modalAcao !== 'excluir_alteracao' && modalAcao !== 'excluir_gabarito' && <div className="text-muted mt-1">{itemSelecionado?.referencia} - {itemSelecionado?.nome}</div>}
                      {modalAcao === 'nova_alteracao_global' && <div className="text-muted mt-1">Vincule uma alteração a um gabarito existente.</div>}
                      {modalAcao === 'relatorios' && <div className="text-muted mt-1">Monte seu relatório dinamicamente escolhendo filtros e colunas.</div>}
                    </div>
                  )}
                </div>
                <button className="btn-close flex-shrink-0" onClick={() => setModalAcao(null)} style={{ cursor: 'pointer' }} aria-label="Fechar modal"></button>
              </div>

              <div
                className={
                  modalAcao === 'painel'
                    ? ''
                    : (modalAcao === 'novo' || modalAcao === 'editar')
                      ? 'p-4 p-md-5 overflow-y-auto custom-scrollbar'
                      : `card-body ${isHoursModal ? 'app-hours-modal-body p-3 p-md-4' : 'p-3'} bg-light ${(isHoursModal || isShortModal) ? '' : 'custom-scrollbar'}`
                }
                style={{
                  position: 'relative',
                  zIndex: 20,
                  padding: modalAcao === 'painel' ? '16px 20px' : undefined,
                  backgroundColor: (modalAcao === 'painel' || modalAcao === 'novo' || modalAcao === 'editar') ? '#f8fafc' : undefined,
                  overflowY: modalAcao === 'painel' ? 'visible' : (isHoursModal ? 'hidden' : (isShortModal ? 'visible' : 'auto')),
                  flex: isHoursModal ? '1 1 auto' : undefined,
                  minHeight: isHoursModal ? 0 : minHeightModal,
                  maxHeight: modalAcao === 'painel' ? 'none' : 'calc(90vh - 126px)'
                }}
              >

                {/* 1. MODAL: RELATÓRIOS CONSTRUTOR ADAPTATIVO */}
                {modalAcao === 'relatorios' && (
                  <div className="row g-3 align-items-stretch justify-content-center">

                    <div className="col-md-4 d-flex flex-column gap-3">
                      <div>
                        <h6 className="fw-bold text-secondary mb-2 text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.80rem' }}>
                          <i className="bi bi-funnel-fill me-2 text-primary"></i>1. Origem e Título
                        </h6>
                        <div className="bg-white p-3 rounded-4 shadow-sm border border-secondary border-opacity-25 d-flex flex-column gap-3">

                          <div>
                            <label className="text-muted small fw-bold mb-1">Título do Documento</label>
                            <input
                              type="text"
                              className="form-control shadow-none border-secondary border-opacity-25 rounded-3"
                              placeholder="Ex: Relatório de Custos Q3"
                              value={tituloRelatorio}
                              onChange={e => setTituloRelatorio(e.target.value)}
                            />
                          </div>

                          <div className="mt-2">
                            <label className="text-muted small fw-bold mb-2">Base de Dados</label>
                            <div
                              className={`p-2 rounded-3 border cursor-pointer transition-all mb-2 ${filtroRel.fonteDados === 'gabaritos' ? 'border-primary bg-primary bg-opacity-10' : 'border-secondary border-opacity-25 hover-bg-light'}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setFiltroRel({ ...filtroRel, fonteDados: 'gabaritos' })}
                            >
                              <div className={`fw-bold small ${filtroRel.fonteDados === 'gabaritos' ? 'text-primary' : 'text-dark'}`}><i className="bi bi-box me-2"></i>Inventário Geral</div>
                            </div>

                            <div
                              className={`p-2 rounded-3 border cursor-pointer transition-all ${filtroRel.fonteDados === 'alteracoes' ? 'border-primary bg-primary bg-opacity-10' : 'border-secondary border-opacity-25 hover-bg-light'}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => setFiltroRel({ ...filtroRel, fonteDados: 'alteracoes' })}
                            >
                              <div className={`fw-bold small ${filtroRel.fonteDados === 'alteracoes' ? 'text-primary' : 'text-dark'}`}><i className="bi bi-tools me-2"></i>Histórico Manutenções</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="col-md-8 d-flex flex-column gap-3">
                      <div>
                        <h6 className="fw-bold text-secondary mb-2 text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.80rem' }}>
                          <i className="bi bi-sliders me-2 text-warning"></i>2. Filtros e Colunas Exibidas
                        </h6>
                        <div className="bg-white p-3 p-md-4 rounded-4 shadow-sm border border-secondary border-opacity-25">

                          {/* GRID DE FILTROS COM DROPDOWNS CUSTOMIZADOS */}
                          <div className="row g-3 mb-3 pb-3 border-bottom border-secondary border-opacity-25">

                            <div className="col-12">
                              <label className="text-muted small fw-bold mb-2">Filtro de Status</label>
                              <div className="d-flex flex-wrap gap-2">
                                {['Todos', 'Projeto', 'Fabricação', 'Tryout', 'Concluído'].map((opt) => {
                                  const val = opt === 'Todos' ? '' : opt;
                                  const isSelected = filtroRel.status === val;
                                  return (
                                    <button
                                      key={opt}
                                      className={`btn btn-sm rounded-pill fw-bold px-3 transition-all ${isSelected ? 'btn-primary shadow-sm text-white' : 'btn-light border text-secondary hover-bg-light'}`}
                                      onClick={(e) => {
                                        e.preventDefault();
                                        setFiltroRel({ ...filtroRel, status: val });
                                      }}
                                    >
                                      {opt}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>

                            <div className="col-md-6 position-relative">
                              <label className="text-muted small fw-bold mb-1">Data Mínima</label>
                              <SmartPopover isOpen={showDatePicker} onClose={() => setShowDatePicker(false)} placement="bottom" matchWidth={false} trigger={
                                <div className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 d-flex justify-content-between align-items-center bg-white custom-select-box ${showDatePicker ? 'focus-active' : ''}`} tabIndex={0} onClick={() => { setShowDatePicker(!showDatePicker); setDropdownAberto(false); }} style={{ cursor: 'pointer', height: '38px' }}>
                                  <span className={filtroRel.dataInicio === '' ? 'text-muted' : 'text-dark fw-medium'}>{filtroRel.dataInicio ? formatarDataVisual(filtroRel.dataInicio) : 'dd/mm/aaaa'}</span>
                                  <i className="bi bi-calendar3 text-muted small"></i>
                                </div>
                              }>
                                {renderInteractiveCalendar(true)}
                              </SmartPopover>
                            </div>

                            <div className="col-md-6 position-relative">
                              <label className="text-muted small fw-bold mb-1">Apenas do Item</label>
                              <SmartPopover isOpen={dropdownAberto} onClose={() => setDropdownAberto(false)} matchWidth={true} trigger={
                                <div className="position-relative w-100">
                                  <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                                  <input type="text" className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 ${dropdownAberto ? 'focus-active' : ''}`} style={{ paddingLeft: '35px', height: '38px' }} placeholder="Buscar..." tabIndex={0} value={buscaGabaritoModal} onChange={e => { setBuscaGabaritoModal(e.target.value); setDropdownAberto(true); setShowDatePicker(false); setFiltroRel({ ...filtroRel, gabaritoId: '' }); }} onFocus={() => { setDropdownAberto(true); setShowDatePicker(false); }} />
                                </div>
                              }>
                                <div className="bg-white border border-secondary border-opacity-25 rounded-3 shadow-lg custom-scrollbar py-1" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                  {gabaritosFiltradosModal.map(g => {
                                    const isSelected = filtroRel.gabaritoId === g.id;
                                    return (
                                      <div key={g.id} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={() => { setFiltroRel({ ...filtroRel, gabaritoId: g.id }); setBuscaGabaritoModal(`${g.referencia}`); setDropdownAberto(false); }}>
                                        {g.referencia}
                                      </div>
                                    )
                                  })}
                                  {gabaritosFiltradosModal.length === 0 && <div className="p-3 text-muted small text-center">Nenhum encontrado.</div>}
                                </div>
                              </SmartPopover>
                            </div>
                          </div>

                          {/* SELEÇÃO DE COLUNAS */}
                          <div className="d-flex justify-content-between align-items-center mb-3">
                            <label className="text-muted small fw-bold mb-0">
                              <i className="bi bi-layout-three-columns me-2 text-info"></i>Selecione os dados que deseja imprimir nas colunas:
                            </label>
                            <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
                              <input
                                className="form-check-input shadow-none m-0"
                                type="checkbox"
                                id="selectAllToggle"
                                checked={isAllColumnsSelected}
                                onChange={handleToggleAllColumns}
                                style={{ cursor: 'pointer' }}
                              />
                              <label className="form-check-label text-muted small fw-bold mb-0" htmlFor="selectAllToggle" style={{ cursor: 'pointer' }}>
                                Selecionar Todos
                              </label>
                            </div>
                          </div>

                          <div className="row g-2">
                            {filtroRel.fonteDados === 'gabaritos' ? (
                              <>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.referencia} onChange={(e) => setColunasBase({ ...colunasBase, referencia: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Referência</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.nome} onChange={(e) => setColunasBase({ ...colunasBase, nome: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Dispositivo</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.conjunto} onChange={(e) => setColunasBase({ ...colunasBase, conjunto: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Aplicação</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.refConjunto} onChange={(e) => setColunasBase({ ...colunasBase, refConjunto: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Ref. Aplicação</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.refMaquina} onChange={(e) => setColunasBase({ ...colunasBase, refMaquina: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Ref. Máquina</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.descMaquina} onChange={(e) => setColunasBase({ ...colunasBase, descMaquina: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Modelo Máquina</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.tamanho} onChange={(e) => setColunasBase({ ...colunasBase, tamanho: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Tamanho</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.qtd} onChange={(e) => setColunasBase({ ...colunasBase, qtd: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Quantidades</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.horas} onChange={(e) => setColunasBase({ ...colunasBase, horas: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Horas de Exec.</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.custo} onChange={(e) => setColunasBase({ ...colunasBase, custo: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Custo Mat. Prima</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.valor} onChange={(e) => setColunasBase({ ...colunasBase, valor: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Valor Final</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.status} onChange={(e) => setColunasBase({ ...colunasBase, status: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Status</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.data} onChange={(e) => setColunasBase({ ...colunasBase, data: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Data Alteração</label></div></div>
                              </>
                            ) : (
                              <>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.gabarito} onChange={(e) => setColunasAlt({ ...colunasAlt, gabarito: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Gabarito Base</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.nome} onChange={(e) => setColunasAlt({ ...colunasAlt, nome: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Nome Dispositivo</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.revisao} onChange={(e) => setColunasAlt({ ...colunasAlt, revisao: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Revisão</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.status} onChange={(e) => setColunasAlt({ ...colunasAlt, status: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Status</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.data} onChange={(e) => setColunasAlt({ ...colunasAlt, data: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Data Manutenção</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.motivo} onChange={(e) => setColunasAlt({ ...colunasAlt, motivo: e.target.checked })} /><label className="form-check-label text-muted small fw-medium">Motivo/Descrição</label></div></div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. MODAL: STATUS E DATAS (Atualizar Etapa) */}
                {modalAcao === 'status' && (
                  <div className="row g-4 justify-content-center">
                    <div className="col-md-6">
                      <SmartPopover isOpen={showStatusDropdown} onClose={() => setShowStatusDropdown(false)} matchWidth={true} trigger={
                        <div className={`bg-white border border-secondary border-opacity-25 rounded-4 d-flex align-items-center p-3 transition-all shadow-sm custom-select-box ${showStatusDropdown ? 'focus-active' : ''}`} tabIndex={0} onClick={() => { setShowDatePicker(false); setShowStatusDropdown(!showStatusDropdown); }} style={{ cursor: 'pointer' }}>
                          <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}><i className="bi bi-tag-fill fs-5"></i></div>
                          <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                            <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>
                              {formData.isContextoAlteracao ? 'Nova Etapa da Alteração' : 'Etapa do Projeto'}
                            </span>
                            <span className="fw-bold text-dark fs-5" style={{ marginTop: '-2px' }}>{formData.status}</span>
                          </div>
                          <div className="me-2 text-muted"><i className={`bi bi-chevron-down fs-5 icon-transition ${showStatusDropdown ? 'open' : ''}`}></i></div>
                        </div>
                      }>
                        <div className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-2 custom-scrollbar" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                          {statusList.map(s => {
                            const isSelected = formData.status === s;
                            return (
                              <div key={s} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFormData({ ...formData, status: s }); setShowStatusDropdown(false); }}>
                                {s}
                              </div>
                            )
                          })}
                        </div>
                      </SmartPopover>
                    </div>
                    <div className="col-md-6">
                      <SmartPopover isOpen={showDatePicker} onClose={() => setShowDatePicker(false)} matchWidth={false} trigger={
                        <div className={`bg-white border border-secondary border-opacity-25 rounded-4 shadow-sm d-flex align-items-center p-3 custom-select-box ${showDatePicker ? 'focus-active' : ''}`} tabIndex={0} onClick={() => { setShowStatusDropdown(false); setShowDatePicker(!showDatePicker); }} style={{ cursor: 'pointer' }}>
                          <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}><i className="bi bi-calendar3 fs-5"></i></div>
                          <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                            <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>Data Efetiva</span>
                            <span className="fw-bold text-dark fs-5" style={{ marginTop: '-2px' }}>{formatarDataVisual(formData.data)}</span>
                          </div>
                          <div className="me-2 text-muted"><i className={`bi bi-chevron-down fs-5 icon-transition ${showDatePicker ? 'open' : ''}`}></i></div>
                        </div>
                      }>
                        {renderInteractiveCalendar(false)}
                      </SmartPopover>
                    </div>
                  </div>
                )}

                {/* 3. MODAL: NOVO OU EDITAR */}
                {(modalAcao === 'editar' || modalAcao === 'novo') && (
                  <>
                    {modalAcao === 'novo' && (
                      <div className="d-flex justify-content-center mb-4">
                        <div
                          className="d-flex p-1 rounded-pill position-relative shadow-sm"
                          style={{
                            backgroundColor: '#f1f5f9',
                            width: '380px',
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          <div
                            className="position-absolute rounded-pill"
                            style={{
                              top: '3px',
                              bottom: '3px',
                              width: 'calc(50% - 3px)',
                              left: formData.tipoCadastro === 'novo' ? '3px' : '50%',
                              backgroundColor: '#2563eb',
                              boxShadow: '0 2px 6px rgba(37, 99, 235, 0.28)',
                              transition: 'all 0.25s cubic-bezier(0.25, 1, 0.5, 1)',
                              zIndex: 1
                            }}
                          />
                          <button
                            type="button"
                            className="btn rounded-pill w-50 position-relative fw-bold border-0 transition-all d-flex align-items-center justify-content-center gap-2 shadow-none"
                            style={{
                              zIndex: 2,
                              fontSize: '0.84rem',
                              color: formData.tipoCadastro === 'novo' ? '#ffffff' : '#64748b',
                              padding: '7px 16px'
                            }}
                            onClick={(e) => { e.preventDefault(); setFormData({ ...formData, tipoCadastro: 'novo' }); }}
                          >
                            <i className="bi bi-asterisk"></i>
                            <span>Projeto Novo</span>
                          </button>
                          <button
                            type="button"
                            className="btn rounded-pill w-50 position-relative fw-bold border-0 transition-all d-flex align-items-center justify-content-center gap-2 shadow-none"
                            style={{
                              zIndex: 2,
                              fontSize: '0.84rem',
                              color: formData.tipoCadastro === 'existente' ? '#ffffff' : '#64748b',
                              padding: '7px 16px'
                            }}
                            onClick={(e) => { e.preventDefault(); setFormData({ ...formData, tipoCadastro: 'existente' }); }}
                          >
                            <i className="bi bi-box-arrow-in-down"></i>
                            <span>Existente</span>
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="row g-4 align-items-stretch">
                      {/* CARD 1: DADOS BASE */}
                      <div className="col-md-6">
                        <div
                          className="bg-white p-4 rounded-4 h-100 d-flex flex-column gap-3 shadow-sm"
                          style={{
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          <div className="d-flex align-items-center gap-2 pb-2.5 border-bottom" style={{ borderColor: '#f1f5f9' }}>
                            <div
                              className="d-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#eff6ff', color: '#2563eb', fontSize: '0.82rem' }}
                            >
                              <i className="bi bi-info-circle-fill"></i>
                            </div>
                            <span className="fw-bold" style={{ fontSize: '0.82rem', color: '#0f172a', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                              Dados Base
                            </span>
                          </div>

                          <div className="row g-3">
                            <div className="col-7">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Dispositivo / Nome
                              </label>
                              <input
                                type="text"
                                className="form-control"
                                style={{
                                  height: '40px',
                                  borderRadius: '10px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.86rem',
                                  color: '#0f172a',
                                  boxShadow: 'none'
                                }}
                                tabIndex={0}
                                placeholder="Nome do dispositivo..."
                                value={formData.nome || ''}
                                onChange={e => setFormData({ ...formData, nome: e.target.value })}
                                onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                              />
                            </div>
                            <div className="col-5">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Ref. Gabarito
                              </label>
                              <input
                                type="text"
                                className="form-control"
                                style={{
                                  height: '40px',
                                  borderRadius: '10px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.86rem',
                                  color: '#0f172a',
                                  boxShadow: 'none'
                                }}
                                tabIndex={0}
                                placeholder="Ex: GAB-001"
                                value={formData.referencia || ''}
                                onChange={e => setFormData({ ...formData, referencia: e.target.value })}
                                onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                              />
                            </div>
                            <div className="col-7">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Conjunto Aplicado
                              </label>
                              <input
                                type="text"
                                className="form-control"
                                style={{
                                  height: '40px',
                                  borderRadius: '10px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.86rem',
                                  color: '#0f172a',
                                  boxShadow: 'none'
                                }}
                                tabIndex={0}
                                placeholder="Ex: Chassi 4500"
                                value={formData.conjunto || ''}
                                onChange={e => setFormData({ ...formData, conjunto: e.target.value })}
                                onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                              />
                            </div>
                            <div className="col-5">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Ref. Conjunto
                              </label>
                              <input
                                type="text"
                                className="form-control"
                                style={{
                                  height: '40px',
                                  borderRadius: '10px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.86rem',
                                  color: '#0f172a',
                                  boxShadow: 'none'
                                }}
                                tabIndex={0}
                                placeholder="Ex: S01720000"
                                value={formData.refConjunto || ''}
                                onChange={e => setFormData({ ...formData, refConjunto: e.target.value })}
                                onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                              />
                            </div>

                            {/* UPLOADS */}
                            <div className="col-6 mt-1">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Miniatura: Dispositivo
                              </label>
                              <div
                                className="d-flex align-items-center justify-content-center p-2.5 rounded-3 position-relative"
                                style={{
                                  cursor: 'pointer',
                                  minHeight: '94px',
                                  border: '2px dashed #cbd5e1',
                                  backgroundColor: '#f8fafc',
                                  transition: 'all 0.18s ease'
                                }}
                                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = '#3b82f6'; (e.currentTarget as HTMLElement).style.backgroundColor = '#eff6ff'; }}
                                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = '#cbd5e1'; (e.currentTarget as HTMLElement).style.backgroundColor = '#f8fafc'; }}
                                onClick={() => document.getElementById('upload-miniatura-disp')?.click()}
                              >
                                <input
                                  type="file"
                                  id="upload-miniatura-disp"
                                  className="d-none"
                                  accept="image/*"
                                  onChange={(e) => {
                                    if (e.target.files && e.target.files[0]) {
                                      setFormData({
                                        ...formData,
                                        fileDisp: e.target.files[0],
                                        previewDisp: URL.createObjectURL(e.target.files[0])
                                      });
                                    }
                                  }}
                                />
                                {formData.previewDisp ? (
                                  <div className="position-relative d-inline-block">
                                    <img
                                      src={formData.previewDisp}
                                      alt="Preview Dispositivo"
                                      style={{
                                        height: '74px',
                                        maxWidth: '100%',
                                        borderRadius: '8px',
                                        objectFit: 'cover',
                                        border: '1px solid #e2e8f0',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.06)'
                                      }}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-danger position-absolute rounded-circle d-flex align-items-center justify-content-center shadow-sm"
                                      style={{ top: '-8px', right: '-8px', width: '22px', height: '22px', padding: 0, zIndex: 10 }}
                                      title="Remover imagem"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setFormData({ ...formData, fileDisp: null, previewDisp: null });
                                        const el = document.getElementById('upload-miniatura-disp') as HTMLInputElement;
                                        if (el) el.value = '';
                                      }}
                                    >
                                      <i className="bi bi-x" style={{ fontSize: '0.85rem' }}></i>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-center py-1">
                                    <div
                                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-1"
                                      style={{ width: '32px', height: '32px', backgroundColor: '#e2e8f0', color: '#64748b' }}
                                    >
                                      <i className="bi bi-camera fs-6"></i>
                                    </div>
                                    <div className="fw-semibold text-dark" style={{ fontSize: '0.74rem' }}>Anexar Dispositivo</div>
                                    <span className="text-muted" style={{ fontSize: '0.66rem' }}>JPG, PNG ou WEBP</span>
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="col-6 mt-1">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Miniatura: Conjunto
                              </label>
                              <div
                                className="d-flex align-items-center justify-content-center p-2.5 rounded-3 position-relative"
                                style={{
                                  cursor: 'pointer',
                                  minHeight: '94px',
                                  border: '2px dashed #cbd5e1',
                                  backgroundColor: '#f8fafc',
                                  transition: 'all 0.18s ease'
                                }}
                                onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = '#3b82f6'; (e.currentTarget as HTMLElement).style.backgroundColor = '#eff6ff'; }}
                                onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = '#cbd5e1'; (e.currentTarget as HTMLElement).style.backgroundColor = '#f8fafc'; }}
                                onClick={() => document.getElementById('upload-miniatura-conj')?.click()}
                              >
                                <input
                                  type="file"
                                  id="upload-miniatura-conj"
                                  className="d-none"
                                  accept="image/*"
                                  onChange={(e) => {
                                    if (e.target.files && e.target.files[0]) {
                                      setFormData({
                                        ...formData,
                                        fileConj: e.target.files[0],
                                        previewConj: URL.createObjectURL(e.target.files[0])
                                      });
                                    }
                                  }}
                                />
                                {formData.previewConj ? (
                                  <div className="position-relative d-inline-block">
                                    <img
                                      src={formData.previewConj}
                                      alt="Preview Conjunto"
                                      style={{
                                        height: '74px',
                                        maxWidth: '100%',
                                        borderRadius: '8px',
                                        objectFit: 'cover',
                                        border: '1px solid #e2e8f0',
                                        boxShadow: '0 2px 4px rgba(0,0,0,0.06)'
                                      }}
                                    />
                                    <button
                                      type="button"
                                      className="btn btn-sm btn-danger position-absolute rounded-circle d-flex align-items-center justify-content-center shadow-sm"
                                      style={{ top: '-8px', right: '-8px', width: '22px', height: '22px', padding: 0, zIndex: 10 }}
                                      title="Remover imagem"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setFormData({ ...formData, fileConj: null, previewConj: null });
                                        const el = document.getElementById('upload-miniatura-conj') as HTMLInputElement;
                                        if (el) el.value = '';
                                      }}
                                    >
                                      <i className="bi bi-x" style={{ fontSize: '0.85rem' }}></i>
                                    </button>
                                  </div>
                                ) : (
                                  <div className="text-center py-1">
                                    <div
                                      className="d-inline-flex align-items-center justify-content-center rounded-circle mb-1"
                                      style={{ width: '32px', height: '32px', backgroundColor: '#e2e8f0', color: '#64748b' }}
                                    >
                                      <i className="bi bi-camera fs-6"></i>
                                    </div>
                                    <div className="fw-semibold text-dark" style={{ fontSize: '0.74rem' }}>Anexar Conjunto</div>
                                    <span className="text-muted" style={{ fontSize: '0.66rem' }}>JPG, PNG ou WEBP</span>
                                  </div>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* CARD 2: ESPECIFICAÇÕES E CUSTOS */}
                      <div className="col-md-6">
                        <div
                          className="bg-white p-4 rounded-4 h-100 d-flex flex-column gap-3 shadow-sm"
                          style={{
                            border: '1px solid #e2e8f0'
                          }}
                        >
                          <div className="d-flex align-items-center gap-2 pb-2.5 border-bottom" style={{ borderColor: '#f1f5f9' }}>
                            <div
                              className="d-flex align-items-center justify-content-center flex-shrink-0"
                              style={{ width: '28px', height: '28px', borderRadius: '8px', backgroundColor: '#fef3c7', color: '#d97706', fontSize: '0.82rem' }}
                            >
                              <i className="bi bi-calculator-fill"></i>
                            </div>
                            <span className="fw-bold" style={{ fontSize: '0.82rem', color: '#0f172a', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                              Especificações e Custos
                            </span>
                          </div>

                          <div className="row g-3">
                            <div className="col-6">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Tamanho
                              </label>
                              <SmartPopover
                                isOpen={dropdownTamanhoAberto}
                                onClose={() => setDropdownTamanhoAberto(false)}
                                matchWidth={true}
                                trigger={
                                  <div
                                    className={`form-control d-flex justify-content-between align-items-center bg-white ${dropdownTamanhoAberto ? 'focus-active' : ''}`}
                                    style={{
                                      cursor: 'pointer',
                                      height: '40px',
                                      borderRadius: '10px',
                                      border: `1px solid ${dropdownTamanhoAberto ? '#2563eb' : '#cbd5e1'}`,
                                      boxShadow: dropdownTamanhoAberto ? '0 0 0 3px rgba(37, 99, 235, 0.12)' : 'none',
                                      fontSize: '0.86rem',
                                      color: '#0f172a',
                                      transition: 'all 0.15s ease'
                                    }}
                                    tabIndex={0}
                                    onClick={() => setDropdownTamanhoAberto(!dropdownTamanhoAberto)}
                                  >
                                    <span className="fw-medium text-truncate">
                                      {formData.tamanho === 'PP' ? 'Muito Pequeno (PP)' : formData.tamanho === 'P' ? 'Pequeno (P)' : formData.tamanho === 'M' ? 'Médio (M)' : formData.tamanho === 'G1' ? 'Grande (G1)' : formData.tamanho === 'G2' ? 'Extra Grande (G2)' : 'Médio (M)'}
                                    </span>
                                    <i className={`bi bi-chevron-down text-muted small icon-transition ${dropdownTamanhoAberto ? 'open' : ''}`}></i>
                                  </div>
                                }
                              >
                                <div className="bg-white rounded-3 shadow-lg py-1" style={{ borderRadius: '12px', border: '1px solid #cbd5e1' }}>
                                  <div className="d-flex flex-column">
                                    {[
                                      { val: 'PP', label: 'Muito Pequeno (PP)' },
                                      { val: 'P', label: 'Pequeno (P)' },
                                      { val: 'M', label: 'Médio (M)' },
                                      { val: 'G1', label: 'Grande (G1)' },
                                      { val: 'G2', label: 'Extra Grande (G2)' }
                                    ].map((opt) => {
                                      const isSelected = (formData.tamanho || 'M') === opt.val;
                                      return (
                                        <div
                                          key={opt.val}
                                          className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`}
                                          onClick={() => {
                                            setFormData({ ...formData, tamanho: opt.val });
                                            setDropdownTamanhoAberto(false);
                                          }}
                                        >
                                          {opt.label}
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              </SmartPopover>
                            </div>

                            <div className="col-6">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Unidades (QTD)
                              </label>
                              <input
                                type="number"
                                className="form-control"
                                style={{
                                  height: '40px',
                                  borderRadius: '10px',
                                  border: '1px solid #cbd5e1',
                                  fontSize: '0.86rem',
                                  color: '#0f172a',
                                  boxShadow: 'none'
                                }}
                                tabIndex={0}
                                min="1"
                                value={formData.qtd || 1}
                                onChange={e => setFormData({ ...formData, qtd: Number(e.target.value) })}
                                onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                              />
                            </div>

                            <div className="col-6">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Horas Execução
                              </label>
                              <div className="input-group">
                                <input
                                  type="text"
                                  className="form-control"
                                  style={{
                                    height: '40px',
                                    borderTopLeftRadius: '10px',
                                    borderBottomLeftRadius: '10px',
                                    border: '1px solid #cbd5e1',
                                    borderRight: 'none',
                                    fontSize: '0.86rem',
                                    color: '#0f172a',
                                    boxShadow: 'none'
                                  }}
                                  tabIndex={0}
                                  placeholder="Ex: 10,5"
                                  value={formData.horasExecucao}
                                  onChange={e => setFormData({ ...formData, horasExecucao: e.target.value })}
                                  onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                  onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                                />
                                <span
                                  className="input-group-text fw-bold"
                                  style={{
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderLeft: 'none',
                                    borderTopRightRadius: '10px',
                                    borderBottomRightRadius: '10px',
                                    color: '#64748b',
                                    fontSize: '0.82rem'
                                  }}
                                >
                                  h
                                </span>
                              </div>
                            </div>

                            <div className="col-6">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                MP + Transf.
                              </label>
                              <div className="input-group">
                                <span
                                  className="input-group-text fw-bold"
                                  style={{
                                    backgroundColor: '#f8fafc',
                                    border: '1px solid #cbd5e1',
                                    borderRight: 'none',
                                    borderTopLeftRadius: '10px',
                                    borderBottomLeftRadius: '10px',
                                    color: '#64748b',
                                    fontSize: '0.82rem'
                                  }}
                                >
                                  R$
                                </span>
                                <input
                                  type="text"
                                  className="form-control"
                                  style={{
                                    height: '40px',
                                    borderTopRightRadius: '10px',
                                    borderBottomRightRadius: '10px',
                                    border: '1px solid #cbd5e1',
                                    borderLeft: 'none',
                                    fontSize: '0.86rem',
                                    color: '#0f172a',
                                    boxShadow: 'none'
                                  }}
                                  tabIndex={0}
                                  placeholder="Ex: 1500,00"
                                  value={formData.custoTransformacao}
                                  onChange={e => setFormData({ ...formData, custoTransformacao: e.target.value })}
                                  onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                  onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                                />
                              </div>
                            </div>
                          </div>

                          <div className="mt-auto pt-3">
                            <div
                              className="p-3 rounded-3 d-flex flex-column gap-2"
                              style={{
                                backgroundColor: '#f8fafc',
                                border: '1px solid #e2e8f0'
                              }}
                            >
                              <div className="d-flex justify-content-between align-items-center">
                                <span className="fw-semibold" style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                  Custo de Execução:
                                </span>
                                <span className="fw-bold" style={{ fontSize: '0.88rem', color: '#334155' }}>
                                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.custoExec)}
                                </span>
                              </div>
                              <div
                                className="d-flex justify-content-between align-items-center p-2.5 rounded-2"
                                style={{
                                  backgroundColor: '#dcfce7',
                                  border: '1px solid #86efac'
                                }}
                              >
                                <span className="fw-bold" style={{ fontSize: '0.82rem', color: '#166534', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                  Valor Lançado:
                                </span>
                                <span className="fs-5" style={{ color: '#15803d', fontWeight: 800 }}>
                                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.total)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* 4. MODAL: NOVA ALTERAÇÃO GLOBAL */}
                {modalAcao === 'nova_alteracao_global' && (
                  <div className="row g-4 justify-content-center">
                    <div className="col-md-10">
                      <div className="alert alert-warning border-warning mb-2 py-1 px-3 shadow-sm" style={{ fontSize: '0.8rem' }}>
                        <i className="bi bi-info-circle-fill me-2"></i>
                        Selecione o gabarito base que receberá a manutenção. O sistema criará um novo registro independente na tabela e retornará a etapa de trabalho para <strong>Projeto</strong>.
                      </div>

                      <div className="d-flex flex-column gap-2">
                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Selecione o Gabarito</label>
                          <SmartPopover isOpen={dropdownAberto} onClose={() => setDropdownAberto(false)} matchWidth={true} trigger={
                            <div className="position-relative w-100">
                              <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                              <input type="text" className={`form-control shadow-sm border border-secondary border-opacity-25 rounded-3 ${dropdownAberto ? 'focus-active' : ''}`} style={{ paddingLeft: '35px', height: '36px', transition: 'box-shadow 0.2s, border-color 0.2s', fontSize: '0.85rem' }} placeholder="Escreva para buscar referência ou nome..." tabIndex={0} value={buscaGabaritoModal} onChange={e => { setBuscaGabaritoModal(e.target.value); setDropdownAberto(true); setShowStatusDropdown(false); setShowDatePicker(false); setFiltroRel({ ...filtroRel, gabaritoId: '' }); }} onFocus={(e) => { setDropdownAberto(true); e.target.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.target.style.borderColor = '#0d6efd'; }} onBlur={(e) => { e.target.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.target.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }} />
                            </div>
                          }>
                            <div className="bg-white border border-secondary border-opacity-25 rounded-3 shadow-lg custom-scrollbar py-1" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                              <div className="d-flex flex-column">
                                {gabaritosFiltradosModal.map(g => {
                                  const isSelected = formData.gabarito_id === g.id;
                                  return (
                                    <div key={g.id} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={() => { setFormData({ ...formData, gabarito_id: g.id }); setBuscaGabaritoModal(`${g.referencia} - ${g.nome}`); setDropdownAberto(false); }}>
                                      <div style={{ fontSize: '0.85rem' }}>{g.referencia}</div>
                                      <div className={isSelected ? 'text-white-50' : 'text-muted'} style={{ fontSize: '0.7rem' }}>{g.nome}</div>
                                    </div>
                                  )
                                })}
                                {gabaritosFiltradosModal.length === 0 && <div className="p-2 text-muted small text-center">Nenhum encontrado.</div>}
                              </div>
                            </div>
                          </SmartPopover>
                        </div>

                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Classificação Contábil da Alteração</label>
                          <div className="row g-2">
                            <div className="col-12 col-md-6">
                              <div
                                onClick={() => setFormData({ ...formData, tipo_classificacao: 'Melhoria' })}
                                className={`p-2 rounded-3 border d-flex align-items-center h-100 bg-white`}
                                style={{
                                  cursor: 'pointer', transition: 'all 0.2s',
                                  borderColor: formData.tipo_classificacao !== 'Manutenção' ? '#0d6efd' : 'rgba(108, 117, 125, 0.25)',
                                  boxShadow: formData.tipo_classificacao !== 'Manutenção' ? '0 0 0 1px #0d6efd' : 'none',
                                  backgroundColor: formData.tipo_classificacao !== 'Manutenção' ? '#eff6ff' : '#fff'
                                }}
                              >
                                <div className={`me-2 d-flex justify-content-center align-items-center rounded-circle flex-shrink-0`} style={{ width: '32px', height: '32px', backgroundColor: formData.tipo_classificacao !== 'Manutenção' ? '#0d6efd' : '#f8f9fa', color: formData.tipo_classificacao !== 'Manutenção' ? '#fff' : '#6c757d' }}>
                                  <i className="bi bi-graph-up-arrow" style={{ fontSize: '0.85rem' }}></i>
                                </div>
                                <div>
                                  <div className={`fw-bold mb-0`} style={{ fontSize: '0.85rem', color: formData.tipo_classificacao !== 'Manutenção' ? '#0d6efd' : '#212529' }}>Melhoria</div>
                                  <div className="text-muted" style={{ fontSize: '0.7rem', lineHeight: '1.1' }}>Capitalizado no Imobilizado - Aumenta vida útil.</div>
                                </div>
                              </div>
                            </div>
                            <div className="col-12 col-md-6">
                              <div
                                onClick={() => setFormData({ ...formData, tipo_classificacao: 'Manutenção' })}
                                className={`p-2 rounded-3 border d-flex align-items-center h-100 bg-white`}
                                style={{
                                  cursor: 'pointer', transition: 'all 0.2s',
                                  borderColor: formData.tipo_classificacao === 'Manutenção' ? '#0d6efd' : 'rgba(108, 117, 125, 0.25)',
                                  boxShadow: formData.tipo_classificacao === 'Manutenção' ? '0 0 0 1px #0d6efd' : 'none',
                                  backgroundColor: formData.tipo_classificacao === 'Manutenção' ? '#eff6ff' : '#fff'
                                }}
                              >
                                <div className={`me-2 d-flex justify-content-center align-items-center rounded-circle flex-shrink-0`} style={{ width: '32px', height: '32px', backgroundColor: formData.tipo_classificacao === 'Manutenção' ? '#0d6efd' : '#f8f9fa', color: formData.tipo_classificacao === 'Manutenção' ? '#fff' : '#6c757d' }}>
                                  <i className="bi bi-tools" style={{ fontSize: '0.85rem' }}></i>
                                </div>
                                <div>
                                  <div className={`fw-bold mb-0`} style={{ fontSize: '0.85rem', color: formData.tipo_classificacao === 'Manutenção' ? '#0d6efd' : '#212529' }}>Manutenção</div>
                                  <div className="text-muted" style={{ fontSize: '0.7rem', lineHeight: '1.1' }}>Despesa padrão - Reparo para função original.</div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Descreva os detalhes e o motivo da manutenção/melhoria</label>
                          <textarea
                            className="form-control shadow-sm border border-secondary border-opacity-25 rounded-3 p-2"
                            style={{ transition: 'box-shadow 0.2s, border-color 0.2s', fontSize: '0.85rem' }}
                            rows={2}
                            placeholder="Ex: Reforço da solda no pino base..."
                            tabIndex={0}
                            value={formData.motivo || ''}
                            onChange={e => setFormData({ ...formData, motivo: e.target.value })}
                            onFocus={(e) => { e.target.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.target.style.borderColor = '#0d6efd'; }}
                            onBlur={(e) => { e.target.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.target.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }}
                          ></textarea>
                        </div>

                        <div>
                          <div className="row g-2">
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Horas Investidas</label>
                              <div className="flex items-center border border-gray-300 rounded-md shadow-sm overflow-hidden bg-white transition-all focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500" style={{ height: '36px', display: 'flex', border: '1px solid rgba(108, 117, 125, 0.25)' }} onFocus={(e) => { e.currentTarget.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.currentTarget.style.borderColor = '#0d6efd'; }} onBlur={(e) => { e.currentTarget.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.currentTarget.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }}>
                                <input type="number" className="flex-1 border-none focus:ring-0 focus:outline-none p-2 text-sm bg-transparent" style={{ outline: 'none', boxShadow: 'none', border: 'none', width: '100%', flex: 1, padding: '0.5rem' }} tabIndex={0} placeholder="Ex: 5.5" value={formData.horasAlteracao || ''} onChange={e => setFormData({ ...formData, horasAlteracao: e.target.value })} />
                                <span className="px-3 py-2 bg-gray-50 text-gray-500 text-sm font-medium border-l border-gray-200" style={{ backgroundColor: '#f8f9fa', borderLeft: '1px solid rgba(108, 117, 125, 0.25)', padding: '0 0.75rem', display: 'flex', alignItems: 'center', height: '100%' }}>h</span>
                              </div>
                            </div>
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Custo Material/Transf.</label>
                              <div className="flex items-center border border-gray-300 rounded-md shadow-sm overflow-hidden bg-white transition-all focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500" style={{ height: '36px', display: 'flex', border: '1px solid rgba(108, 117, 125, 0.25)' }} onFocus={(e) => { e.currentTarget.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.currentTarget.style.borderColor = '#0d6efd'; }} onBlur={(e) => { e.currentTarget.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.currentTarget.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }}>
                                <span className="px-3 py-2 bg-gray-50 text-gray-500 text-sm font-medium border-r border-gray-200" style={{ backgroundColor: '#f8f9fa', borderRight: '1px solid rgba(108, 117, 125, 0.25)', padding: '0 0.75rem', display: 'flex', alignItems: 'center', height: '100%' }}>R$</span>
                                <input type="number" className="flex-1 border-none focus:ring-0 focus:outline-none p-2 text-sm bg-transparent" style={{ outline: 'none', boxShadow: 'none', border: 'none', width: '100%', flex: 1, padding: '0.5rem' }} tabIndex={0} placeholder="Ex: 350.00" value={formData.mpCustoAlteracao || ''} onChange={e => setFormData({ ...formData, mpCustoAlteracao: e.target.value })} />
                              </div>
                            </div>
                          </div>

                          {(() => {
                            const horas = parseFloat(String(formData.horasAlteracao)) || 0;
                            const mp = parseFloat(String(formData.mpCustoAlteracao)) || 0;
                            const maoDeObra = horas * 60 * 1.4;
                            const total = maoDeObra + mp;
                            return (
                              <div className="mt-2 p-3 rounded-3 border border-secondary border-opacity-25 shadow-sm" style={{ backgroundColor: '#f8fafc' }}>
                                <div className="d-flex justify-content-between mb-1">
                                  <span className="text-muted fw-bold" style={{ fontSize: '0.75rem' }}>Mão de Obra e Execução (60 * 1.4 * Horas):</span>
                                  <span className="text-dark fw-bold" style={{ fontSize: '0.75rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(maoDeObra)}</span>
                                </div>
                                <div className="d-flex justify-content-between mb-1 pb-1 border-bottom">
                                  <span className="text-muted fw-bold" style={{ fontSize: '0.75rem' }}>Custo MP + Transf.:</span>
                                  <span className="text-dark fw-bold" style={{ fontSize: '0.75rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(mp)}</span>
                                </div>
                                <div className="d-flex justify-content-between align-items-center mt-1">
                                  <span className="text-primary fw-bold text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.75rem' }}>Custo Estimado da Alteração:</span>
                                  <span className="text-primary fw-bold" style={{ fontSize: '1rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(total)}</span>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2.5 MODAL: APONTAMENTO DE HORAS (PROJETO, CADASTRO, MONTAGEM) */}
                {(modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_execucao') && itemSelecionado && (() => {
                  const diasSelecionadosCount = dateRange?.from
                    ? (dateRange.to
                      ? Math.max(1, Math.round((new Date(dateRange.to).getTime() - new Date(dateRange.from).getTime()) / (1000 * 60 * 60 * 24)) + 1)
                      : 1)
                    : 0;

                  return (
                    <div className="row g-3 g-md-4 align-items-stretch" style={{ minHeight: '440px' }}>
                      {/* Lado Esquerdo: Abas + Calendário Turno Completo ou Formulário Manual */}
                      <div className="col-12 col-md-7 border-end pe-md-4 d-flex flex-column">
                        <SlidingTabs
                          value={hoursTab}
                          onChange={setHoursTab}
                          fullWidth
                          className="mb-3 flex-shrink-0"
                          options={[
                            { value: 'auto', label: 'Turno Completo', icon: 'bi-calendar2-week' },
                            { value: 'manual', label: 'Apontamento Manual', icon: 'bi-pencil-square' },
                          ]}
                        />

                        {hoursTab === 'auto' && (
                          <div className="bg-white border rounded-4 shadow-sm p-3 flex-grow-1 d-flex flex-column justify-content-between overflow-hidden">
                            <div className="d-flex flex-column align-items-center flex-grow-1 justify-content-center py-2">
                              <AirbnbCalendar
                                startDate={dateRange?.from}
                                endDate={dateRange?.to}
                                onChange={setDateRange}
                              />
                            </div>
                            <button
                              type="button"
                              className="btn btn-primary w-100 rounded-pill fw-bold shadow-sm py-2.5 mt-2 flex-shrink-0 d-flex align-items-center justify-content-center gap-2"
                              onClick={() => void registrarTurnosCompletosGabarito()}
                              disabled={!dateRange?.from || savingBatch}
                              style={{ height: '46px', fontSize: '0.92rem' }}
                            >
                              <i className="bi bi-lightning-charge-fill"></i>
                              {savingBatch
                                ? 'Registrando turnos...'
                                : (diasSelecionadosCount > 0
                                  ? `Preencher Dias Selecionados (${diasSelecionadosCount} ${diasSelecionadosCount === 1 ? 'dia' : 'dias'})`
                                  : 'Preencher Dias Selecionados')}
                            </button>
                          </div>
                        )}

                        {hoursTab === 'manual' && (
                          <div className="bg-white border rounded-4 shadow-sm p-3 p-md-4 flex-grow-1 d-flex flex-column justify-content-between overflow-y-auto custom-scrollbar">
                            <div>
                              {/* Atalhos Rápidos de Turno para Eliminar Espaço Vazio e Agilizar Lançamento */}
                              <div className="mb-3">
                                <span className="text-muted fw-bold d-block mb-1.5" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>
                                  ATALHO RÁPIDO DE TURNO
                                </span>
                                <div className="d-flex gap-2 flex-wrap">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none"
                                    style={{ fontSize: '0.78rem' }}
                                    onClick={() => {
                                      setFormData((curr: any) => ({ ...curr, horaInicio: '07:10', horaFim: '11:40', obsApt: curr.obsApt || 'Turno Manhã' }));
                                    }}
                                  >
                                    <span>☀️</span> Turno Manhã <span className="text-muted fw-normal">(07:10 às 11:40)</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none"
                                    style={{ fontSize: '0.78rem' }}
                                    onClick={() => {
                                      setFormData((curr: any) => ({ ...curr, horaInicio: '12:50', horaFim: '17:08', obsApt: curr.obsApt || 'Turno Tarde' }));
                                    }}
                                  >
                                    <span>⛅</span> Turno Tarde <span className="text-muted fw-normal">(12:50 às 17:08)</span>
                                  </button>
                                </div>
                              </div>

                              <div className="row g-3 mb-3 align-items-end">
                                <div className="col-12 col-md-4">
                                  <label className="text-muted fw-bold mb-2 text-truncate" style={{ fontSize: '0.7rem', letterSpacing: '0.5px', display: 'block' }}>DATA</label>
                                  <div
                                    className="bg-white border rounded-pill shadow-sm d-flex align-items-center px-2 transition-all hover-border-primary cursor-pointer w-100"
                                    style={{ height: '48px' }}
                                  >
                                    <DatePicker
                                      id="input-data-apt"
                                      selected={formData.dataApt ? new Date(formData.dataApt + 'T00:00:00') : null}
                                      onChange={(date: Date | null) => {
                                        const dateStr = date ? `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` : '';
                                        setFormData((current: any) => ({ ...current, dataApt: dateStr }));
                                      }}
                                      locale={ptBR}
                                      dateFormat="dd/MM/yyyy"
                                      customInput={<input className="border-0 bg-transparent flex-grow-1 shadow-none outline-none fw-bold text-dark cursor-pointer h-100 p-0 m-0 text-center w-100" style={{ outline: 'none', minWidth: '0', fontSize: '0.85rem', lineHeight: 'normal' }} />}
                                      wrapperClassName="flex-grow-1 h-100 d-flex align-items-center"
                                      calendarClassName="airbnb-date-picker"
                                      renderCustomHeader={renderAirbnbCalendarHeader}
                                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('input-hora-inicio-h')?.focus(); } }}
                                      tabIndex={1}
                                      autoComplete="off"
                                      portalId="root"
                                    />
                                    <i className="bi bi-calendar3 text-primary ms-1 pointer-events-none" style={{ fontSize: '0.9rem' }}></i>
                                  </div>
                                </div>
                                <IsolatedTimeInput
                                  label="INÍCIO"
                                  inputId="input-hora-inicio"
                                  value={formData.horaInicio}
                                  onChange={(val: string) => setFormData((current: any) => ({ ...current, horaInicio: val }))}
                                  tabIndex={2}
                                  nextFocusId="input-hora-fim-h"
                                />
                                <IsolatedTimeInput
                                  label="FIM"
                                  inputId="input-hora-fim"
                                  value={formData.horaFim}
                                  onChange={(val: string) => setFormData((current: any) => ({ ...current, horaFim: val }))}
                                  tabIndex={3}
                                  nextFocusId="input-obs-apt"
                                />
                              </div>

                              <div className="mb-3">
                                <div className="d-flex justify-content-between align-items-end mb-2">
                                  <label className="text-muted fw-bold mb-0" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>OBSERVAÇÃO (OPCIONAL)</label>
                                  <span className="text-muted fw-bold" style={{ fontSize: '0.75rem' }}>Tempo: <strong className="text-primary fs-6">{horasHHMM(calcularHoras(formData.horaInicio, formData.horaFim))}</strong></span>
                                </div>
                                <input
                                  id="input-obs-apt"
                                  type="text"
                                  className="form-control rounded-pill shadow-sm border-secondary border-opacity-25 px-4"
                                  style={{ height: '48px', fontSize: '0.9rem' }}
                                  value={formData.obsApt || ''}
                                  onChange={e => setFormData((current: any) => ({ ...current, obsApt: e.target.value }))}
                                  placeholder="Ex: Usinagem de guias, furação, testes..."
                                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); document.getElementById('btn-salvar-apt')?.click(); } }}
                                  tabIndex={4}
                                />
                              </div>
                            </div>

                            <button
                              id="btn-salvar-apt"
                              tabIndex={5}
                              className="btn btn-primary rounded-pill fw-bold shadow-sm transition-all w-100 flex-shrink-0 mt-3"
                              style={{ height: '48px', fontSize: '1rem' }}
                              onClick={() => void saveSession()}
                            >
                              <i className="bi bi-check2-circle me-2"></i> Salvar Sessão
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Lado Direito: Total Acumulado + Card de Sessões Anteriores que preenche todo o espaço vertical */}
                      <div className="col-12 col-md-5 ps-md-2 d-flex flex-column min-w-0">
                        {/* Card de Total Acumulado Padronizado */}
                        <div className="bg-white border rounded-4 p-3 d-flex justify-content-between align-items-center shadow-sm mb-3 flex-shrink-0">
                          <div>
                            <span className="text-muted fw-bold d-block text-uppercase" style={{ fontSize: '0.72rem', letterSpacing: '0.5px' }}>
                              Total Acumulado ({modalAcao === 'horas_projeto' ? 'Projeto' : modalAcao === 'horas_cadastro' ? 'Cadastro' : 'Montagem'})
                            </span>
                            <span className="text-dark fw-bold fs-4">
                              {horasHHMM(Number((modalAcao === 'horas_projeto' ? itemSelecionado.horasProjeto : modalAcao === 'horas_cadastro' ? itemSelecionado.horasCadastro : itemSelecionado.horasExecucao) || 0))}
                            </span>
                          </div>
                          <div className="bg-light rounded-circle d-flex align-items-center justify-content-center shadow-sm border border-secondary border-opacity-10" style={{ width: '48px', height: '48px' }}>
                            <i className={`bi fs-4 ${modalAcao === 'horas_projeto' ? 'bi-rulers text-primary' :
                              modalAcao === 'horas_cadastro' ? 'bi-keyboard text-secondary' :
                                'bi-fire text-danger'
                              }`}></i>
                          </div>
                        </div>

                        {/* Card de Sessões Anteriores que Preenche todo o restante */}
                        <div className="bg-white border rounded-4 shadow-sm p-3 flex-grow-1 d-flex flex-column overflow-hidden min-h-0" style={{ minHeight: '280px' }}>
                          <div className="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom flex-shrink-0">
                            <div className="d-flex align-items-center gap-2">
                              <i className="bi bi-clock-history text-primary"></i>
                              <span className="fw-bold text-secondary text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>Sessões Anteriores</span>
                            </div>
                            <span className="badge bg-light text-secondary border rounded-pill px-2.5 py-1 fw-bold" style={{ fontSize: '0.7rem' }}>
                              {sprints.length} {sprints.length === 1 ? 'registro' : 'registros'}
                            </span>
                          </div>

                          {/* Lista com scroll interno fino dentro do card */}
                          <div
                            className="app-hours-history-scroll custom-scrollbar flex-grow-1 overflow-y-auto pe-1 d-flex flex-column gap-2"
                            style={{ maxHeight: '360px' }}
                          >
                            {(() => {
                              if (sprints.length === 0) return (
                                <div className="text-muted small text-center py-5 d-flex flex-column align-items-center justify-content-center flex-grow-1">
                                  <i className="bi bi-inbox fs-2 mb-2 text-secondary opacity-50"></i>
                                  Nenhuma sessão registrada para esta etapa.
                                </div>
                              );

                              const groupedSprints = sprints.reduce((acc, curr) => {
                                const rawDate = curr.data_apontamento ? curr.data_apontamento.split('T')[0] : '1970-01-01';
                                if (!acc[rawDate]) acc[rawDate] = [];
                                acc[rawDate].push(curr);
                                return acc;
                              }, {} as Record<string, any[]>);

                              return Object.keys(groupedSprints).sort((a, b) => a < b ? 1 : -1).map(dateStr => {
                                const daySprints = groupedSprints[dateStr];
                                const parts = dateStr.split('-');
                                const formattedDate = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : 'Sem Data';
                                return (
                                  <div key={dateStr} className="d-flex flex-column gap-1">
                                    <div className="text-muted fw-bold ps-1" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>{formattedDate}</div>
                                    <div className="bg-light border rounded-3 shadow-none overflow-hidden d-flex flex-column">
                                      {daySprints.map((s: any, index: number) => {
                                        const startTime = s.hora_inicio || '--:--';
                                        const endTime = s.hora_fim || '--:--';
                                        const formattedStart = startTime.includes('T') ? startTime.split('T')[1].substring(0, 5) : (startTime.length > 5 ? startTime.slice(0, 5) : startTime);
                                        const formattedEnd = endTime.includes('T') ? endTime.split('T')[1].substring(0, 5) : (endTime.length > 5 ? endTime.slice(0, 5) : endTime);
                                        const isEditing = String(editingSprintId) === String(s.id);

                                        return (
                                          <div key={s.id} className={`d-flex flex-column px-3 py-2 transition-colors ${index < daySprints.length - 1 ? 'border-bottom border-secondary border-opacity-10' : ''} ${isEditing ? 'bg-white' : 'hover-bg-white'}`}>
                                            {isEditing ? (
                                              <div className="d-flex flex-column gap-2 py-1">
                                                <div className="d-flex gap-2 align-items-center">
                                                  <input type="time" className="form-control form-control-sm border-secondary border-opacity-25 fw-bold text-center" style={{ width: '85px' }} value={editingSprintData.horaInicio || ''} onChange={e => setEditingSprintData({ ...editingSprintData, horaInicio: e.target.value })} />
                                                  <span className="text-muted" style={{ fontSize: '0.8rem' }}>às</span>
                                                  <input type="time" className="form-control form-control-sm border-secondary border-opacity-25 fw-bold text-center" style={{ width: '85px' }} value={editingSprintData.horaFim || ''} onChange={e => setEditingSprintData({ ...editingSprintData, horaFim: e.target.value })} />
                                                </div>
                                                <div className="d-flex gap-2">
                                                  <input type="text" className="form-control form-control-sm border-secondary border-opacity-25 flex-grow-1" placeholder="Observação..." value={editingSprintData.observacao || ''} onChange={e => setEditingSprintData({ ...editingSprintData, observacao: e.target.value })} />
                                                  <button className="btn btn-sm btn-primary py-0 px-2" onClick={() => void handleSalvarEdicaoSprint()} title="Salvar"><i className="bi bi-check2"></i></button>
                                                  <button className="btn btn-sm btn-outline-secondary py-0 px-2 bg-white" onClick={() => setEditingSprintId(null)} title="Cancelar"><i className="bi bi-x"></i></button>
                                                </div>
                                              </div>
                                            ) : (
                                              <div className="d-flex justify-content-between align-items-center">
                                                <div className="d-flex flex-column">
                                                  <span className="fw-bold text-secondary" style={{ fontSize: '0.75rem' }}>{formattedStart} às {formattedEnd}</span>
                                                  <span className="text-muted" style={{ fontSize: '0.65rem' }}>{s.observacao || 'Sem observação'}</span>
                                                </div>
                                                <div className="d-flex align-items-center gap-2">
                                                  <span className="fw-bold text-primary me-2" style={{ fontSize: '0.75rem' }}>{horasHHMM(Number(s.horas))}</span>
                                                  <button className="btn btn-sm p-1 text-secondary hover-text-primary border-0 bg-transparent transition-colors" onClick={() => { setEditingSprintId(s.id); setEditingSprintData({ horaInicio: formattedStart, horaFim: formattedEnd, observacao: s.observacao || '' }); }} title="Editar Sessão"><i className="bi bi-pencil"></i></button>
                                                  <button className="btn btn-sm p-1 text-secondary hover-text-danger border-0 bg-transparent transition-colors" onClick={() => void handleExcluirSprint(s.id)} title="Excluir Sessão"><i className="bi bi-trash"></i></button>
                                                </div>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })}
                                    </div>
                                  </div>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      </div>

                      <style dangerouslySetInnerHTML={{
                        __html: `
                      input[type="time"]::-webkit-calendar-picker-indicator,
                      input[type="date"]::-webkit-calendar-picker-indicator {
                          display: none !important;
                          -webkit-appearance: none !important;
                          opacity: 0 !important;
                          width: 0 !important;
                          height: 0 !important;
                          margin: 0 !important;
                          padding: 0 !important;
                          pointer-events: none !important;
                      }
                      .cursor-pointer { cursor: pointer; }
                      .hover-border-primary:hover { border-color: #0d6efd !important; }
                      .hover-bg-white:hover { background-color: #ffffff !important; }
                      .group:hover .hover-opacity-100, .group:hover button { opacity: 1 !important; }
                      .border-dashed { border-style: dashed !important; }
                    `}} />
                    </div>
                  );
                })()}

                {/* 5. MODAL: DETALHES DE CUSTOS */}
                {modalAcao === 'detalhes' && itemSelecionado && (
                  <div className="row g-2.5 align-items-stretch">
                    <div className="col-md-6">
                      <div className="bg-white p-3 rounded-4 border shadow-xs h-100 d-flex flex-column justify-content-between">
                        <div>
                          <h6 className="fw-bold text-secondary mb-2 small text-uppercase d-flex align-items-center gap-2" style={{ letterSpacing: '0.04em', fontSize: '0.74rem' }}>
                            <i className="bi bi-box-seam text-primary"></i>Especificações Físicas
                          </h6>
                          <div className="d-flex justify-content-between align-items-center py-1 border-bottom">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Tamanho do Gabarito:</span>
                            <span className="badge bg-dark rounded-pill px-3 py-1" style={{ fontSize: '0.80rem', fontWeight: 700 }}>{itemSelecionado.tamanho}</span>
                          </div>
                        </div>
                        <div className="d-flex justify-content-between align-items-center pt-2">
                          <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Dispositivos Produzidos (QTD):</span>
                          <span className="text-dark fw-bold" style={{ fontSize: '0.92rem' }}>{itemSelecionado.qtd} un</span>
                        </div>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="bg-white p-3 rounded-4 border shadow-xs h-100 d-flex flex-column justify-content-between">
                        <h6 className="fw-bold text-secondary mb-2 small text-uppercase d-flex align-items-center gap-2" style={{ letterSpacing: '0.04em', fontSize: '0.74rem' }}>
                          <i className="bi bi-stopwatch text-warning"></i>Tempo de Execução e Horas
                        </h6>
                        <div className="d-flex flex-column gap-1">
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.80rem' }}>Horas de Projeto:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.84rem' }}>{Number(itemSelecionado.horasProjeto || 0).toFixed(1)} h</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.80rem' }}>Horas de Cadastro:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.84rem' }}>{Number(itemSelecionado.horasCadastro || 0).toFixed(1)} h</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.80rem' }}>Horas de Montagem:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.84rem' }}>{Number(itemSelecionado.horasExecucao || 0).toFixed(1)} h</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom">
                            <span className="text-primary fw-bold" style={{ fontSize: '0.80rem' }}>Total de Horas:</span>
                            <span className="text-primary fw-bold" style={{ fontSize: '0.88rem' }}>{((itemSelecionado.horasProjeto || 0) + (itemSelecionado.horasCadastro || 0) + (itemSelecionado.horasExecucao || 0)).toFixed(1)} h</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center pt-1">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.80rem' }}>Custo Horas <small className="opacity-75">(60 * 1.4 * H)</small>:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.88rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoExecucao || 0)}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="col-12">
                      <div className="bg-white p-3 rounded-4 border shadow-xs border-start border-4 border-info">
                        <h6 className="fw-bold text-secondary mb-2 small text-uppercase d-flex align-items-center gap-2" style={{ letterSpacing: '0.04em', fontSize: '0.74rem' }}>
                          <i className="bi bi-cash-coin text-success"></i>Composição do Valor Total do Imobilizado
                        </h6>
                        <div className="d-flex flex-column gap-1">
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>MP + Custo de Transformação:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoTransformacao || 0)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Média de Projeto e Execução <span className="opacity-50 small fw-normal">(60 * 1.4 * H)</span>:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoExecucao || 0)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Total Investido em Melhorias:</span>
                            <span className="text-success fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custo_alteracoes_total || 0)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Total Gasto em Manutenções <span className="opacity-50 small fw-normal">(Não Capitalizado)</span>:</span>
                            <span className="text-danger fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custo_manutencoes_total || 0)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center mt-2 pt-1.5 border-top border-2">
                            <span className="text-dark fw-bold text-uppercase" style={{ fontSize: '0.90rem', letterSpacing: '0.02em' }}>Valor Total Lançado:</span>
                            <span className="text-primary fw-bolder fs-4">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((itemSelecionado.custo_base_total || 0) + (itemSelecionado.custo_alteracoes_total || 0))}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5B. MODAL: DETALHES DE CUSTOS DA ALTERAÇÃO */}
                {modalAcao === 'detalhes_alteracao' && itemSelecionado && alteracaoSelecionada && (
                  <div className="row g-2.5 justify-content-center">
                    <div className="col-12">
                      <div className="bg-white p-3 rounded-4 border shadow-xs border-start border-4 border-info">
                        <h6 className="fw-bold text-secondary mb-2 small text-uppercase d-flex align-items-center gap-2" style={{ letterSpacing: '0.04em', fontSize: '0.74rem' }}>
                          <i className="bi bi-cash-coin text-success"></i>Relatório Estimado de Custos da Solicitação ({alteracaoSelecionada.revisao})
                        </h6>

                        <div className="row g-2 mb-2">
                          <div className="col-6">
                            <div className="p-2 bg-light rounded-3 border d-flex justify-content-between align-items-center">
                              <span className="text-muted fw-semibold small">Horas Investidas:</span>
                              <span className="text-dark fw-bold" style={{ fontSize: '0.90rem' }}>{alteracaoSelecionada.horas || 0} h</span>
                            </div>
                          </div>
                          <div className="col-6">
                            <div className="p-2 bg-light rounded-3 border d-flex justify-content-between align-items-center">
                              <span className="text-muted fw-semibold small">Custo MP + Transf.:</span>
                              <span className="text-dark fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(alteracaoSelecionada.mp_custo_transformacao || 0)}</span>
                            </div>
                          </div>
                        </div>

                        <div className="d-flex flex-column gap-1">
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Custo Base Original Herdado:</span>
                            <span className="text-secondary fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.valorTotal || 0)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>MP + Custo de Transformação:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(alteracaoSelecionada.mp_custo_transformacao || 0)}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-muted fw-semibold" style={{ fontSize: '0.84rem' }}>Mão de Obra e Execução <span className="opacity-50 small fw-normal">(60 * 1.4 * Horas)</span>:</span>
                            <span className="text-dark fw-bold" style={{ fontSize: '0.90rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(60 * 1.4 * (alteracaoSelecionada.horas || 0))}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center py-0.5 border-bottom border-light">
                            <span className="text-dark fw-bold text-uppercase" style={{ fontSize: '0.84rem' }}>Custo Estimado da Alteração:</span>
                            <span className="text-warning fw-bold fs-5">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(alteracaoSelecionada.custo_total_alteracao || ((alteracaoSelecionada.mp_custo_transformacao || 0) + (60 * 1.4 * (alteracaoSelecionada.horas || 0))))}</span>
                          </div>
                          <div className="d-flex justify-content-between align-items-center mt-2 pt-1.5 border-top border-2">
                            <span className="text-dark fw-bold text-uppercase" style={{ fontSize: '0.90rem', letterSpacing: '0.02em' }}>Custo Total Consolidado <small className="opacity-50 fw-normal fs-6">(Base + Alteração)</small>:</span>
                            <span className="text-primary fw-bolder fs-4">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.valorConsolidado || ((itemSelecionado.valorTotal || 0) + (alteracaoSelecionada.custo_total_alteracao || 0)))}</span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 6. MODAL: PAINEL BASE (GESTÃO DO GABARITO — LIMPO E SEM SCROLL) */}
                {modalAcao === 'painel' && itemSelecionado && (
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                      gap: '16px',
                      alignItems: 'stretch',
                    }}
                  >
                    {/* ESQUERDA: FICHA TÉCNICA DO DISPOSITIVO */}
                    <div
                      style={{
                        gridColumn: 'span 5 / span 5',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '14px',
                        minWidth: 0,
                      }}
                    >
                      {/* Quadro 1: Referência Cadastrada e Data de Registro */}
                      <section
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
                            {itemSelecionado.referencia?.trim() ? (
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
                                onClick={() => copiarReferencia(itemSelecionado.referencia)}
                              >
                                <span className="tabular-nums">{itemSelecionado.referencia.trim()}</span>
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
                              ID #{itemSelecionado.id}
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
                            <span>{itemSelecionado.data || '--/--/----'}</span>
                          </span>
                        </div>
                      </section>

                      {/* Quadro 2: Aplicação, Fotos e Especificação Dimensional & Qtd (Sem bordas aninhadas redundantes) */}
                      <section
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
                        {/* Seção 1: Aplicação / Conjunto (separada por linha divisória sutil) */}
                        <div
                          style={{
                            paddingBottom: '11px',
                            borderBottom: '1px solid #f1f5f9',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '4px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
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
                              <i className="bi bi-layers" style={{ color: '#2563eb' }}></i>
                              <span>Aplicação / Conjunto</span>
                            </span>
                            {itemSelecionado.refConjunto ? (
                              <button
                                type="button"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '2px 8px',
                                  borderRadius: '999px',
                                  backgroundColor: '#f8fafc',
                                  border: '1px solid #e2e8f0',
                                  color: '#475569',
                                  fontSize: '11px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                }}
                                title="Clique para copiar referência do conjunto"
                                onClick={() => copiarReferencia(itemSelecionado.refConjunto || '')}
                              >
                                <span>Ref: {itemSelecionado.refConjunto}</span>
                                <i className="bi bi-copy" style={{ fontSize: '10px' }}></i>
                              </button>
                            ) : (
                              <span style={{ fontSize: '11px', fontWeight: 500, color: '#94a3b8' }}>Sem ref.</span>
                            )}
                          </div>
                          <div
                            style={{
                              fontSize: '13.5px',
                              fontWeight: 700,
                              color: '#0f172a',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {itemSelecionado.conjunto || (
                              <span style={{ fontSize: '12.5px', fontWeight: 500, color: '#64748b' }}>
                                Aplicação não informada
                              </span>
                            )}
                          </div>
                          {(itemSelecionado.descMaquina || itemSelecionado.refMaquina) && (
                            <div
                              style={{
                                fontSize: '11.5px',
                                color: '#64748b',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '6px',
                                marginTop: '2px',
                              }}
                            >
                              <i className="bi bi-cpu" style={{ color: '#2563eb' }}></i>
                              <span className="text-truncate">
                                Máquina: <strong style={{ color: '#334155' }}>{itemSelecionado.descMaquina || itemSelecionado.refMaquina}</strong>
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Seção 2: Miniaturas Visuais (DISP. GABARITO e CONJUNTO com gap de 16px e altura 96px) */}
                        <div
                          style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                            gap: '16px',
                            paddingBottom: '12px',
                            borderBottom: '1px solid #f1f5f9',
                          }}
                        >
                          {/* Miniatura Dispositivo */}
                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '6px',
                                gap: '6px',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  color: '#64748b',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <i className="bi bi-tools" style={{ color: '#2563eb' }}></i>
                                <span>Disp. Gabarito</span>
                              </span>
                              {itemSelecionado.miniatura_disp && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                  <button
                                    type="button"
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      padding: '2px',
                                      color: '#2563eb',
                                      fontSize: '13px',
                                      cursor: 'pointer',
                                      lineHeight: 1,
                                    }}
                                    title="Trocar foto do gabarito"
                                    onClick={() => document.getElementById(`upload-quick-disp-${itemSelecionado.id}`)?.click()}
                                  >
                                    <i className="bi bi-camera"></i>
                                  </button>
                                  <button
                                    type="button"
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      padding: '2px',
                                      color: '#dc2626',
                                      fontSize: '13px',
                                      cursor: 'pointer',
                                      lineHeight: 1,
                                    }}
                                    title="Remover foto do gabarito"
                                    onClick={() => {
                                      setConfirmDialog({
                                        isOpen: true,
                                        title: 'Remover Foto do Gabarito',
                                        message: 'Deseja realmente remover a foto do gabarito deste item?',
                                        confirmText: 'Sim, Remover',
                                        type: 'danger',
                                        onConfirm: () => {
                                          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                          removerFotoGabarito('disp', itemSelecionado.id);
                                        }
                                      });
                                    }}
                                  >
                                    <i className="bi bi-trash"></i>
                                  </button>
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                height: '96px',
                                width: '100%',
                                borderRadius: '8px',
                                border: itemSelecionado.miniatura_disp ? '1px solid #e2e8f0' : '1.5px dashed #cbd5e1',
                                backgroundColor: '#f8fafc',
                                overflow: 'hidden',
                                position: 'relative',
                                cursor: itemSelecionado.miniatura_disp ? 'zoom-in' : 'pointer',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '4px',
                              }}
                              onClick={() => {
                                if (itemSelecionado.miniatura_disp) {
                                  setImagemPreviewFullScreen(itemSelecionado.miniatura_disp);
                                } else {
                                  document.getElementById(`upload-quick-disp-${itemSelecionado.id}`)?.click();
                                }
                              }}
                            >
                              {itemSelecionado.miniatura_disp ? (
                                <>
                                  <img
                                    src={itemSelecionado.miniatura_disp}
                                    alt="Miniatura Dispositivo"
                                    style={{ width: '100%', height: '96px', objectFit: 'cover', borderRadius: '8px', display: 'block' }}
                                  />
                                  <div
                                    className="position-absolute bg-dark bg-opacity-30 d-flex align-items-center justify-content-center text-white opacity-0 hover-opacity-100 transition-opacity"
                                    style={{ inset: 0 }}
                                    title="Clique para ampliar em tela cheia"
                                  >
                                    <i className="bi bi-arrows-fullscreen fs-5"></i>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-camera-fill" style={{ color: '#2563eb', fontSize: '16px', lineHeight: 1 }}></i>
                                  <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', color: '#2563eb' }}>
                                    + Foto Gabarito
                                  </span>
                                </>
                              )}
                              <input
                                type="file"
                                id={`upload-quick-disp-${itemSelecionado.id}`}
                                className="d-none"
                                accept="image/*"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) uploadFotoGabarito(file, 'disp', itemSelecionado.id);
                                }}
                              />
                            </div>
                          </div>

                          {/* Miniatura Conjunto */}
                          <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                marginBottom: '6px',
                                gap: '6px',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '10.5px',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  color: '#64748b',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <i className="bi bi-bounding-box-circles" style={{ color: '#0891b2' }}></i>
                                <span>Conjunto</span>
                              </span>
                              {itemSelecionado.miniatura_conj && (
                                <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                                  <button
                                    type="button"
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      padding: '2px',
                                      color: '#0891b2',
                                      fontSize: '13px',
                                      cursor: 'pointer',
                                      lineHeight: 1,
                                    }}
                                    title="Trocar foto da peça/conjunto"
                                    onClick={() => document.getElementById(`upload-quick-conj-${itemSelecionado.id}`)?.click()}
                                  >
                                    <i className="bi bi-camera"></i>
                                  </button>
                                  <button
                                    type="button"
                                    style={{
                                      background: 'transparent',
                                      border: 'none',
                                      padding: '2px',
                                      color: '#dc2626',
                                      fontSize: '13px',
                                      cursor: 'pointer',
                                      lineHeight: 1,
                                    }}
                                    title="Remover foto da peça/conjunto"
                                    onClick={() => {
                                      setConfirmDialog({
                                        isOpen: true,
                                        title: 'Remover Foto do Conjunto',
                                        message: 'Deseja realmente remover a foto do conjunto/peça deste item?',
                                        confirmText: 'Sim, Remover',
                                        type: 'danger',
                                        onConfirm: () => {
                                          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
                                          removerFotoGabarito('conj', itemSelecionado.id);
                                        }
                                      });
                                    }}
                                  >
                                    <i className="bi bi-trash"></i>
                                  </button>
                                </div>
                              )}
                            </div>

                            <div
                              style={{
                                height: '96px',
                                width: '100%',
                                borderRadius: '8px',
                                border: itemSelecionado.miniatura_conj ? '1px solid #e2e8f0' : '1.5px dashed #cbd5e1',
                                backgroundColor: '#f8fafc',
                                overflow: 'hidden',
                                position: 'relative',
                                cursor: itemSelecionado.miniatura_conj ? 'zoom-in' : 'pointer',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '4px',
                              }}
                              onClick={() => {
                                if (itemSelecionado.miniatura_conj) {
                                  setImagemPreviewFullScreen(itemSelecionado.miniatura_conj);
                                } else {
                                  document.getElementById(`upload-quick-conj-${itemSelecionado.id}`)?.click();
                                }
                              }}
                            >
                              {itemSelecionado.miniatura_conj ? (
                                <>
                                  <img
                                    src={itemSelecionado.miniatura_conj}
                                    alt="Miniatura Conjunto"
                                    style={{ width: '100%', height: '96px', objectFit: 'cover', borderRadius: '8px', display: 'block' }}
                                  />
                                  <div
                                    className="position-absolute bg-dark bg-opacity-30 d-flex align-items-center justify-content-center text-white opacity-0 hover-opacity-100 transition-opacity"
                                    style={{ inset: 0 }}
                                    title="Clique para ampliar em tela cheia"
                                  >
                                    <i className="bi bi-arrows-fullscreen fs-5"></i>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-camera-fill" style={{ color: '#0891b2', fontSize: '16px', lineHeight: 1 }}></i>
                                  <span style={{ fontSize: '10.5px', fontWeight: 700, textTransform: 'uppercase', color: '#0891b2' }}>
                                    + Foto Conjunto
                                  </span>
                                </>
                              )}
                              <input
                                type="file"
                                id={`upload-quick-conj-${itemSelecionado.id}`}
                                className="d-none"
                                accept="image/*"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) uploadFotoGabarito(file, 'conj', itemSelecionado.id);
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Seção 3: PADRÃO DIMENSIONAL & QTD PROD. (Sem bordas de caixa aninhadas, grid 1.6fr 1fr) */}
                        {(() => {
                          const t = itemSelecionado.tamanho || 'M';
                          let dimBadge = { nome: 'Porte Médio', faixa: '400 a 800 mm', cor: '#0f766e', bg: '#f0fdfa', border: '#ccfbf1' };
                          if (t === 'PP') dimBadge = { nome: 'Muito Pequeno', faixa: '< 200 mm', cor: '#3730a3', bg: '#eef2ff', border: '#c7d2fe' };
                          else if (t === 'P') dimBadge = { nome: 'Pequeno', faixa: '200 a 400 mm', cor: '#0369a1', bg: '#f0f9ff', border: '#bae6fd' };
                          else if (t === 'M') dimBadge = { nome: 'Porte Médio', faixa: '400 a 800 mm', cor: '#0f766e', bg: '#f0fdfa', border: '#ccfbf1' };
                          else if (t === 'G1') dimBadge = { nome: 'Grande (G1)', faixa: '800 a 1200 mm', cor: '#b45309', bg: '#fffbeb', border: '#fde68a' };
                          else if (t === 'G2') dimBadge = { nome: 'Extra Grande (G2)', faixa: '> 1200 mm', cor: '#b91c1c', bg: '#fef2f2', border: '#fecaca' };

                          return (
                            <div
                              style={{
                                display: 'grid',
                                gridTemplateColumns: '1.6fr 1fr',
                                gap: '10px',
                                alignItems: 'center',
                              }}
                            >
                              {/* Padrão Dimensional */}
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  gap: '6px',
                                  minWidth: 0,
                                  paddingRight: '10px',
                                  borderRight: '1px solid #f1f5f9',
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                  <span
                                    style={{
                                      fontSize: '10px',
                                      fontWeight: 700,
                                      textTransform: 'uppercase',
                                      letterSpacing: '0.04em',
                                      whiteSpace: 'nowrap',
                                      color: '#64748b',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                    }}
                                  >
                                    <i className="bi bi-rulers" style={{ color: '#2563eb' }}></i>
                                    <span>Padrão Dimensional</span>
                                  </span>
                                  <span
                                    style={{
                                      background: dimBadge.bg,
                                      color: dimBadge.cor,
                                      border: `1px solid ${dimBadge.border}`,
                                      borderRadius: '999px',
                                      padding: '2px 8px',
                                      fontSize: '10.5px',
                                      fontWeight: 600,
                                      whiteSpace: 'nowrap',
                                      flexShrink: 0,
                                    }}
                                  >
                                    {dimBadge.faixa}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                  <span
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      width: '26px',
                                      height: '26px',
                                      borderRadius: '50%',
                                      backgroundColor: '#0f172a',
                                      color: '#ffffff',
                                      fontSize: '11.5px',
                                      fontWeight: 700,
                                      flexShrink: 0,
                                    }}
                                  >
                                    {itemSelecionado.tamanho || 'M'}
                                  </span>
                                  <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                                    <span style={{ fontSize: '12.5px', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
                                      {dimBadge.nome}
                                    </span>
                                    <span style={{ fontSize: '10.5px', color: '#64748b', lineHeight: 1.2 }}>
                                      Classificação Dimensional
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Qtd Prod. */}
                              <div
                                style={{
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'space-between',
                                  gap: '4px',
                                  paddingLeft: '4px',
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: '10px',
                                    fontWeight: 700,
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.04em',
                                    whiteSpace: 'nowrap',
                                    color: '#64748b',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '5px',
                                  }}
                                >
                                  <i className="bi bi-boxes" style={{ color: '#2563eb' }}></i>
                                  <span>Qtd Prod.</span>
                                </span>
                                <div style={{ display: 'flex', alignItems: 'baseline', gap: '4px' }}>
                                  <span className="tabular-nums" style={{ fontSize: '18px', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                                    {itemSelecionado.qtd || 1}
                                  </span>
                                  <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>un</span>
                                </div>
                                <span style={{ fontSize: '10.5px', color: '#64748b', lineHeight: 1.2 }}>
                                  Dispositivo(s)
                                </span>
                              </div>
                            </div>
                          );
                        })()}
                      </section>

                      {/* Quadro 3: Valor Total Imobilizado Card Financeiro */}
                      <section
                        className="um-value-card"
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
                        onClick={() => abrirModalAcao('detalhes', itemSelecionado)}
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
                              {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((itemSelecionado.custo_base_total || 0) + (itemSelecionado.custo_alteracoes_total || 0))}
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

                    {/* DIREITA: EVOLUÇÃO, COMANDOS E HORAS */}
                    <div
                      style={{
                        gridColumn: 'span 7 / span 7',
                        display: 'flex',
                        flexDirection: 'column',
                        justifyContent: 'space-between',
                        gap: '14px',
                        minWidth: 0,
                      }}
                    >
                      {/* Quadro 1: Histórico de Status Interativo */}
                      <section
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
                            <span>Histórico de Status do Projeto Base</span>
                          </h3>
                          <button
                            type="button"
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              padding: '3px 10px',
                              borderRadius: '999px',
                              backgroundColor: '#eff6ff',
                              border: '1px solid #bfdbfe',
                              color: '#1d4ed8',
                              fontSize: '11.5px',
                              fontWeight: 600,
                              cursor: 'pointer',
                            }}
                            title="Clique para avançar ou alterar etapa e data"
                            onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}
                          >
                            <span>Fase: {itemSelecionado.status || 'Projeto'}</span>
                            <i className="bi bi-pencil-square" style={{ fontSize: '10px' }}></i>
                          </button>
                        </div>

                        <div className="relative flex justify-between items-start w-full px-2 mt-1 mb-0.5" style={{ zIndex: 1 }}>
                          <div className="absolute" style={{ top: 15, left: '12%', right: '12%', height: 3, backgroundColor: '#e2e8f0', zIndex: 0, borderRadius: 2 }} />

                          {(() => {
                            const stepsBase = ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
                            const currentStatusBase = itemSelecionado.status || 'Projeto';
                            let currentIndexBase = stepsBase.indexOf(currentStatusBase);
                            if (currentIndexBase === -1) currentIndexBase = 0;

                            return (
                              <>
                                <div className="absolute" style={{ top: 15, left: '12%', width: `${(currentIndexBase / (stepsBase.length - 1)) * 76}%`, height: 3, backgroundColor: currentIndexBase === 3 ? '#10b981' : '#3b82f6', zIndex: 0, transition: 'width 0.5s ease', borderRadius: 2 }} />

                                {stepsBase.map((step, index) => {
                                  const isFinishedAll = currentIndexBase === 3;
                                  const isPassed = index <= currentIndexBase;
                                  const isCurrent = index === currentIndexBase && !isFinishedAll;

                                  const pulseClass = isCurrent ? 'pulse-active' : '';
                                  const iconColor = isPassed ? 'bg-success border-success text-white' : (isCurrent ? `bg-primary border-primary text-white ${pulseClass}` : 'um-step-pending');
                                  const stepTextColor = isPassed ? 'text-emerald-600' : (isCurrent ? 'text-blue-600' : 'text-slate-500');

                                  let dataDoStep = null;
                                  if (index === 0) {
                                    dataDoStep = itemSelecionado.data;
                                  } else if (isPassed && itemSelecionado.historico) {
                                    const ocorrencias = itemSelecionado.historico.filter(h => h.status === step);
                                    if (ocorrencias.length > 0) {
                                      dataDoStep = ocorrencias[ocorrencias.length - 1].data;
                                    }
                                  }

                                  return (
                                    <button
                                      key={step}
                                      type="button"
                                      className="project-step-button border-0 bg-transparent relative flex flex-col items-center gap-1 px-1"
                                      style={{ zIndex: 1, width: '25%', cursor: 'pointer' }}
                                      onClick={(e) => void atualizarStatusDireto(step, e)}
                                      title={`Definir etapa: ${step} (Atalho Rápido)`}
                                      aria-label={`Definir etapa: ${step}`}
                                      aria-current={itemSelecionado.status === step ? 'step' : undefined}
                                    >
                                      <div
                                        className={`rounded-circle d-flex align-items-center justify-content-center border border-3 shadow-sm ${iconColor}`}
                                        style={{ width: '32px', height: '32px', transition: 'all 0.3s ease' }}
                                      >
                                        {isPassed && !isCurrent ? <i className="bi bi-check-lg fw-bold fs-6"></i> : <span style={{ fontSize: '0.82rem', fontWeight: '900' }}>{index + 1}</span>}
                                      </div>
                                      <span className={`text-xs font-bold text-center mt-0.5 ${stepTextColor}`}>{step}</span>

                                      {dataDoStep ? (
                                        <span className="text-[11px] font-semibold text-slate-500 whitespace-nowrap tabular-nums">
                                          <i className={`bi ${index === 3 && isPassed ? 'bi-calendar-check text-emerald-600' : 'bi-calendar-event text-slate-400'} me-1`}></i>{dataDoStep}
                                        </span>
                                      ) : (
                                        isPassed && index > 0 ? (
                                          <span className="text-[11px] font-semibold text-slate-400 whitespace-nowrap opacity-40 tabular-nums">--/--/----</span>
                                        ) : null
                                      )}
                                    </button>
                                  );
                                })}
                              </>
                            );
                          })()}
                        </div>
                      </section>

                      {/* Quadro 2: Tiles de Ação 1x4 */}
                      <section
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
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: '10px' }}>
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
                            onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}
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
                            onClick={(e) => abrirModalAcao('editar', itemSelecionado, e)}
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
                            onClick={(e) => abrirModalAcao('detalhes', itemSelecionado, e)}
                            title="Ver relatório de composição de custos base"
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

                          <button
                            type="button"
                            className="um-action-btn um-action-history"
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
                            onClick={(e) => abrirModalAcao('historico_alteracoes', itemSelecionado, e)}
                            title="Ver histórico de intervenções e alterações"
                          >
                            <span
                              className="um-action-icon"
                              style={{
                                width: '30px',
                                height: '30px',
                                borderRadius: '8px',
                                backgroundColor: '#fffbeb',
                                color: '#d97706',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                marginBottom: '2px',
                              }}
                            >
                              <i className="bi bi-tools" style={{ fontSize: '15px', lineHeight: 1 }}></i>
                            </span>
                            <span style={{ fontSize: '12px', fontWeight: 700, color: '#1e293b', lineHeight: 1.2 }}>Alterações</span>
                            <span style={{ fontSize: '11px', fontWeight: 500, color: '#64748b', lineHeight: 1.2 }}>{itemSelecionado.listaAlteracoes?.length || 0} reg.</span>
                          </button>
                        </div>
                      </section>

                      {/* Quadro 3: Apontamento de Horas com 3 Cards (Alinhado na base com Valor Total Imobilizado) */}
                      <section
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
                            <i className="bi bi-stopwatch-fill" style={{ color: '#2563eb' }}></i>
                            <span>Apontamento de Horas</span>
                          </h3>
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
                            <strong style={{ color: '#2563eb', fontWeight: 700 }}>
                              {((itemSelecionado.horasProjeto || 0) + (itemSelecionado.horasCadastro || 0) + (itemSelecionado.horasExecucao || 0)).toFixed(1)}h
                            </strong>
                            <span style={{ color: '#64748b' }}>
                              ({horasHHMM((itemSelecionado.horasProjeto || 0) + (itemSelecionado.horasCadastro || 0) + (itemSelecionado.horasExecucao || 0))})
                            </span>
                          </span>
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
                            onClick={(e) => abrirModalAcao('horas_projeto', itemSelecionado, e)}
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
                                {Number(itemSelecionado.horasProjeto || 0).toFixed(1)}h
                              </span>
                              <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                {horasHHMM(itemSelecionado.horasProjeto || 0)}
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
                            onClick={(e) => abrirModalAcao('horas_cadastro', itemSelecionado, e)}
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
                                {Number(itemSelecionado.horasCadastro || 0).toFixed(1)}h
                              </span>
                              <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                {horasHHMM(itemSelecionado.horasCadastro || 0)}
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
                            onClick={(e) => abrirModalAcao('horas_execucao', itemSelecionado, e)}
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
                                {Number(itemSelecionado.horasExecucao || 0).toFixed(1)}h
                              </span>
                              <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                {horasHHMM(itemSelecionado.horasExecucao || 0)}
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
                )}

                {/* 7. MODAL: PAINEL DE ALTERAÇÃO EXCLUSIVO */}
                {modalAcao === 'painel_alteracao' && itemSelecionado && alteracaoSelecionada && (
                  <div className="row g-2.5 align-items-stretch">

                    {/* ESQUERDA: FICHA DA SOLICITAÇÃO */}
                    <div className="col-12 col-lg-5 d-flex flex-column gap-2.5">

                      {/* Quadro 1: Identificação da Solicitação */}
                      <section className="project-modal-card bg-white rounded-4 shadow-sm border p-2.5 px-3 d-flex align-items-center justify-content-between position-relative overflow-hidden flex-shrink-0">
                        <div className="project-card-wash"></div>
                        <div className="min-w-0 pe-2 position-relative" style={{ zIndex: 1 }}>
                          <h3 className="project-card-heading mb-1">Solicitação / Revisão</h3>
                          <div className="d-flex align-items-center gap-2">
                            <span className="badge rounded-pill px-2.5 py-1 shadow-xs" style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', fontSize: '0.78rem', fontWeight: 700 }}>
                              {alteracaoSelecionada.revisao}
                            </span>
                            <span className={`badge rounded-pill px-2.5 py-1 shadow-xs ${alteracaoSelecionada.tipo_classificacao === 'Manutenção' ? 'bg-warning bg-opacity-10 text-dark border border-warning border-opacity-25' : 'bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25'}`} style={{ fontSize: '0.74rem', fontWeight: 700 }}>
                              <i className={`bi ${alteracaoSelecionada.tipo_classificacao === 'Manutenção' ? 'bi-tools' : 'bi-graph-up-arrow'} me-1`}></i>
                              {alteracaoSelecionada.tipo_classificacao || 'Melhoria'}
                            </span>
                          </div>
                        </div>
                        <div className="text-end flex-shrink-0 position-relative" style={{ zIndex: 1 }}>
                          <h3 className="project-card-heading mb-1">Data Registro</h3>
                          <span className="badge bg-warning bg-opacity-10 text-dark border border-warning border-opacity-20 px-2.5 py-1 fw-bold shadow-xs tabular-nums d-inline-flex align-items-center gap-1.5" style={{ fontSize: '0.76rem' }}>
                            <i className="bi bi-calendar-event"></i>
                            <span>{alteracaoSelecionada.data || '--/--/----'}</span>
                          </span>
                        </div>
                      </section>

                      {/* Quadro 2: Dispositivo Vinculado & Descrição / Escopo */}
                      <section className="project-modal-card bg-white rounded-4 shadow-sm border p-3 flex-grow-1 d-flex flex-column gap-2.5 position-relative overflow-hidden">
                        <div className="project-card-wash"></div>

                        {/* Dispositivo Vinculado */}
                        <div className="p-2.5 rounded-3 border bg-light d-flex align-items-center gap-2.5 flex-shrink-0 position-relative" style={{ zIndex: 1 }}>
                          <div
                            className="rounded-3 shadow-xs bg-white d-flex align-items-center justify-content-center border flex-shrink-0"
                            style={{ width: '46px', height: '46px', overflow: 'hidden', cursor: itemSelecionado.miniatura_disp ? 'zoom-in' : 'default' }}
                            onClick={() => itemSelecionado.miniatura_disp && setImagemPreviewFullScreen(itemSelecionado.miniatura_disp)}
                            title={itemSelecionado.miniatura_disp ? "Clique para ampliar a foto" : undefined}
                          >
                            {itemSelecionado.miniatura_disp ? (
                              <img src={itemSelecionado.miniatura_disp} alt="Miniatura" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            ) : (
                              <i className="bi bi-tools text-primary fs-5"></i>
                            )}
                          </div>
                          <div className="d-flex flex-column overflow-hidden min-w-0">
                            <span className="project-card-heading mb-0.5">Gabarito Vinculado</span>
                            <span className="fw-bold text-dark fs-6 text-truncate lh-sm">{itemSelecionado.referencia}</span>
                            <span className="text-secondary small text-truncate fw-medium mt-0.5" style={{ fontSize: '0.80rem' }}>{itemSelecionado.nome}</span>
                          </div>
                        </div>

                        {/* Descrição da Alteração */}
                        <div className="p-2.5 rounded-3 border bg-white d-flex flex-column flex-grow-1 position-relative" style={{ zIndex: 1 }}>
                          <h3 className="project-card-heading mb-1.5 d-flex align-items-center gap-1.5">
                            <i className="bi bi-card-text text-primary"></i>Descrição da Alteração / Escopo
                          </h3>
                          <div className="text-dark fw-medium bg-light p-2.5 rounded-3 border flex-grow-1 overflow-auto shadow-xs custom-scrollbar lh-base" style={{ fontSize: '0.84rem', minHeight: '80px' }}>
                            {alteracaoSelecionada.motivo || "Nenhum motivo registrado."}
                          </div>
                        </div>
                      </section>
                    </div>

                    {/* DIREITA: PROGRESSO E AÇÕES */}
                    <div className="col-12 col-lg-7 d-flex flex-column gap-2.5">

                      {/* Quadro 1: Progresso e Evolução da Solicitação (com Atalho Rápido) */}
                      <section className="project-modal-card bg-white rounded-4 shadow-sm border p-3 position-relative overflow-hidden flex-shrink-0">
                        <div className="position-absolute top-0 end-0 p-3 opacity-25" style={{ zIndex: 0 }}>
                          <i className="bi bi-rocket-takeoff fs-1 text-warning"></i>
                        </div>
                        <div className="d-flex justify-content-between align-items-center mb-2.5 position-relative" style={{ zIndex: 1 }}>
                          <h3 className="project-card-heading mb-0 d-flex align-items-center gap-1.5">
                            <i className="bi bi-bezier2 text-warning"></i>Linha de Evolução da Solicitação
                          </h3>
                          <span className="badge bg-warning bg-opacity-10 text-dark border border-warning border-opacity-20 px-2.5 py-0.5 fw-bold rounded-pill" style={{ fontSize: '0.72rem' }}>
                            Etapa: {alteracaoSelecionada.status || 'Iniciado'}
                          </span>
                        </div>

                        <div className="position-relative d-flex justify-content-between align-items-start w-100 px-2 px-sm-3 mt-2 mb-1" style={{ zIndex: 1 }}>
                          <div className="position-absolute" style={{ top: 16, left: '12%', right: '12%', height: 4, backgroundColor: '#e2e8f0', zIndex: 0, borderRadius: 2 }} />

                          <div className="position-absolute" style={{ top: 16, left: '12%', width: `${(currentIndexAlt / (stepsAlt.length - 1)) * 76}%`, height: 4, backgroundColor: currentIndexAlt === (stepsAlt.length - 1) ? '#10b981' : '#3b82f6', zIndex: 0, transition: 'width 0.5s ease', borderRadius: 2 }} />

                          {stepsAlt.map((step, index) => {
                            const isFinishedAll = currentIndexAlt === (stepsAlt.length - 1);
                            const isPassed = index <= currentIndexAlt;
                            const isCurrent = index === currentIndexAlt && !isFinishedAll;

                            const pulseClass = isCurrent ? 'pulse-active' : '';
                            let iconColor = isPassed ? 'bg-success border-success text-white' : (isCurrent ? `bg-primary border-primary text-white ${pulseClass}` : 'bg-white border-light text-muted');
                            let stepTextColor = isPassed ? 'text-success' : (isCurrent ? 'text-primary' : 'text-muted');

                            let dataDoStep = null;
                            if (index === 0) {
                              dataDoStep = alteracaoSelecionada.data;
                            } else if (isPassed && itemSelecionado.historico) {
                              const parseBrDate = (str: string) => {
                                if (!str) return new Date(0);
                                const parts = str.split('/');
                                if (parts.length !== 3) return new Date(0);
                                return new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`);
                              };
                              const dataInicioRev = parseBrDate(alteracaoSelecionada.data);
                              const ocorrencias = itemSelecionado.historico.filter(h => h.status === step);
                              const validas = ocorrencias.filter(h => parseBrDate(h.data) >= dataInicioRev);
                              if (validas.length > 0) {
                                dataDoStep = validas[validas.length - 1].data;
                              }
                            }

                            return (
                              <button
                                key={step}
                                type="button"
                                className="project-step-button border-0 bg-transparent position-relative d-flex flex-column align-items-center gap-1 px-1"
                                style={{ zIndex: 1, width: '25%', cursor: 'pointer' }}
                                onClick={(e) => void atualizarStatusAlteracaoDireto(step, e)}
                                title={`Definir etapa: ${step} (Atalho Rápido)`}
                                aria-label={`Definir etapa: ${step}`}
                                aria-current={alteracaoSelecionada.status === step ? 'step' : undefined}
                              >
                                <div
                                  className={`rounded-circle d-flex align-items-center justify-content-center border border-3 shadow-sm ${iconColor}`}
                                  style={{ width: '34px', height: '34px', transition: 'all 0.3s ease' }}
                                >
                                  {isPassed && !isCurrent ? <i className="bi bi-check-lg fw-bold fs-6"></i> : <span style={{ fontSize: '0.85rem', fontWeight: '900' }}>{index + 1}</span>}
                                </div>
                                <span className={`small fw-bold text-center mt-1 ${stepTextColor}`} style={{ fontSize: '0.80rem' }}>{step}</span>

                                {dataDoStep ? (
                                  <span className="text-muted fw-bold text-nowrap mt-0.5 tabular-nums" style={{ fontSize: '0.70rem' }}>
                                    <i className={`bi ${index === 3 && isPassed ? 'bi-calendar-check text-success' : 'bi-calendar-event'} me-1`}></i>{dataDoStep}
                                  </span>
                                ) : (
                                  isPassed && index > 0 ? (
                                    <span className="text-muted fw-bold mt-0.5 text-nowrap opacity-40 tabular-nums" style={{ fontSize: '0.70rem' }}>--/--/----</span>
                                  ) : null
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      {/* Quadro 2: Ações da Solicitação */}
                      <section className="project-modal-card bg-white rounded-4 shadow-sm border p-3 flex-shrink-0">
                        <div className="d-flex justify-content-between align-items-center mb-2.5">
                          <h3 className="project-card-heading mb-0 d-flex align-items-center gap-1.5">
                            <i className="bi bi-lightning-charge-fill text-warning"></i>Ações e Gerenciamento
                          </h3>
                        </div>
                        <div className="row g-2">
                          <div className="col-6">
                            <button
                              type="button"
                              className="project-action-tile project-action-stage w-100"
                              onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}
                              title="Avançar fase ou alterar data manualmente"
                            >
                              <span className="project-action-icon"><i className="bi bi-check2-circle"></i></span>
                              <span>Atualizar Etapa</span>
                              <span className="text-muted" style={{ fontSize: '0.67rem', fontWeight: 500 }}>Avançar fase</span>
                            </button>
                          </div>
                          <div className="col-6">
                            <button
                              type="button"
                              className="project-action-tile project-action-cost w-100"
                              onClick={(e) => abrirModalAcao('detalhes_alteracao', itemSelecionado, e)}
                              title="Ver relatório financeiro da alteração"
                            >
                              <span className="project-action-icon"><i className="bi bi-currency-dollar"></i></span>
                              <span>Custos da Solicitação</span>
                              <span className="text-muted" style={{ fontSize: '0.67rem', fontWeight: 500 }}>Relatório financeiro</span>
                            </button>
                          </div>
                        </div>
                      </section>

                    </div>
                  </div>
                )}

                {/* 8. MODAL: HISTORICO LINHA DO TEMPO */}
                {modalAcao === 'historico_alteracoes' && itemSelecionado && (
                  <div className="row g-4">
                    <div className="col-12">
                      <div className="mb-4">
                        <h6 className="fw-bold text-secondary mb-0 text-uppercase" style={{ letterSpacing: '0.5px' }}>Linha do Tempo de Intervenções</h6>
                      </div>
                      <div className="bg-white p-4 p-md-5 rounded-4 shadow-sm border border-secondary border-opacity-25">
                        {itemSelecionado.listaAlteracoes && itemSelecionado.listaAlteracoes.length > 0 ? (
                          <div className="position-relative">
                            <div className="position-absolute" style={{ left: '19px', top: '10px', bottom: '10px', width: '2px', backgroundColor: '#e2e8f0' }}></div>
                            {itemSelecionado.listaAlteracoes.map((alt, index) => {
                              const isUltima = index === 0;
                              const isMelhoria = alt.tipo_classificacao === 'Melhoria';

                              const iconClass = isMelhoria ? 'bi-graph-up-arrow' : 'bi-tools';
                              const circleColorClass = isMelhoria ? 'bg-primary text-white' : 'bg-warning text-dark';
                              const headerBgClass = isMelhoria ? 'bg-primary bg-opacity-10' : 'bg-warning bg-opacity-10';
                              const headerBorderClass = isMelhoria ? 'border-primary' : 'border-warning';
                              const titleColorClass = isMelhoria ? 'text-primary' : 'text-warning';
                              const badgeText = isMelhoria ? 'Melhoria (Capitalizado)' : 'Manutenção de Rotina';

                              return (
                                <div key={index} className="ms-5 position-relative mb-4">
                                  {/* Nó da Timeline */}
                                  <div
                                    className={`position-absolute rounded-circle shadow-sm d-flex align-items-center justify-content-center ${circleColorClass}`}
                                    style={{ width: '40px', height: '40px', left: '-51px', top: '0px', border: '4px solid white', zIndex: 2 }}
                                  >
                                    <i className={`bi ${iconClass} fs-6`}></i>
                                  </div>

                                  {/* Cartão de Intervenção */}
                                  <div className={`rounded-4 overflow-hidden border shadow-sm`}>
                                    <div className={`p-3 border-bottom border-opacity-25 d-flex justify-content-between align-items-center ${headerBgClass} ${headerBorderClass}`}>
                                      <div className="d-flex align-items-center gap-3">
                                        <span className={`badge rounded-pill px-3 py-2 fs-6 shadow-sm`} style={{ backgroundColor: isUltima ? '#1e293b' : '#64748b', color: '#fff' }}>
                                          {alt.revisao}
                                        </span>
                                        <div className="d-flex flex-column">
                                          <span className={`fw-bold text-uppercase ${titleColorClass}`} style={{ fontSize: '0.8rem', letterSpacing: '0.5px' }}>{badgeText}</span>
                                          <span className="text-muted fw-bold mt-1" style={{ fontSize: '0.85rem' }}>
                                            <i className="bi bi-calendar-event me-1"></i> {alt.data}
                                          </span>
                                        </div>
                                      </div>
                                      {isUltima ? (
                                        <div className="d-flex align-items-center gap-2">
                                          <span className="text-muted fw-bold me-1 d-none d-md-inline" style={{ fontSize: '0.85rem' }}>Etapa Atual:</span>
                                          <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: getStatusColorHex(alt.status || 'Projeto'), color: '#fff' }}>{alt.status || 'Projeto'}</span>
                                        </div>
                                      ) : (
                                        <span className="badge rounded-pill px-3 py-2 bg-success text-white shadow-sm"><i className="bi bi-check-all me-1"></i> Concluído</span>
                                      )}
                                    </div>

                                    <div className="bg-white p-3 d-flex flex-column gap-3">
                                      <div>
                                        <span className="text-muted fw-bold text-uppercase d-block mb-1" style={{ fontSize: '0.75rem' }}>Descrição do que foi feito:</span>
                                        <p className="text-dark mb-0 fw-medium" style={{ fontSize: '0.9rem' }}>{alt.motivo}</p>
                                      </div>
                                      <div className="d-flex justify-content-between align-items-end mt-2 pt-2 border-top border-light">
                                        <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem' }}>Custo Total da Intervenção</span>
                                        <span className={`fw-bold fs-5 ${isMelhoria ? 'text-primary' : 'text-warning'}`}>
                                          {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(alt.custo_total_alteracao || 0)}
                                        </span>
                                      </div>
                                    </div>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <div className="text-center py-5">
                            <i className="bi bi-inbox text-muted mb-3" style={{ fontSize: '3.5rem', opacity: 0.5 }}></i>
                            <h5 className="fw-bold text-muted">Nenhuma alteração registrada para este gabarito.</h5>
                            <p className="text-muted">A peça ainda se encontra no seu projeto original base (Rev 00).</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 9. MODAL: EDITAR ALTERAÇÃO */}
                {modalAcao === 'editar_alteracao' && (
                  <div className="row g-3 justify-content-center">
                    <div className="col-md-10">
                      <div className="d-flex flex-column gap-2">
                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Classificação Contábil da Alteração</label>
                          <div className="row g-2">
                            <div className="col-12 col-md-6">
                              <div
                                onClick={() => setFormData({ ...formData, tipo_classificacao: 'Melhoria' })}
                                className={`p-2 rounded-3 border d-flex align-items-center h-100 bg-white`}
                                style={{
                                  cursor: 'pointer', transition: 'all 0.2s',
                                  borderColor: formData.tipo_classificacao !== 'Manutenção' ? '#0d6efd' : 'rgba(108, 117, 125, 0.25)',
                                  boxShadow: formData.tipo_classificacao !== 'Manutenção' ? '0 0 0 1px #0d6efd' : 'none',
                                  backgroundColor: formData.tipo_classificacao !== 'Manutenção' ? '#eff6ff' : '#fff'
                                }}
                              >
                                <div className={`me-2 d-flex justify-content-center align-items-center rounded-circle flex-shrink-0`} style={{ width: '32px', height: '32px', backgroundColor: formData.tipo_classificacao !== 'Manutenção' ? '#0d6efd' : '#f8f9fa', color: formData.tipo_classificacao !== 'Manutenção' ? '#fff' : '#6c757d' }}>
                                  <i className="bi bi-graph-up-arrow" style={{ fontSize: '0.85rem' }}></i>
                                </div>
                                <div>
                                  <div className={`fw-bold mb-0`} style={{ fontSize: '0.85rem', color: formData.tipo_classificacao !== 'Manutenção' ? '#0d6efd' : '#212529' }}>Melhoria</div>
                                  <div className="text-muted" style={{ fontSize: '0.7rem', lineHeight: '1.1' }}>Capitalizado no Imobilizado - Aumenta vida útil.</div>
                                </div>
                              </div>
                            </div>
                            <div className="col-12 col-md-6">
                              <div
                                onClick={() => setFormData({ ...formData, tipo_classificacao: 'Manutenção' })}
                                className={`p-2 rounded-3 border d-flex align-items-center h-100 bg-white`}
                                style={{
                                  cursor: 'pointer', transition: 'all 0.2s',
                                  borderColor: formData.tipo_classificacao === 'Manutenção' ? '#0d6efd' : 'rgba(108, 117, 125, 0.25)',
                                  boxShadow: formData.tipo_classificacao === 'Manutenção' ? '0 0 0 1px #0d6efd' : 'none',
                                  backgroundColor: formData.tipo_classificacao === 'Manutenção' ? '#eff6ff' : '#fff'
                                }}
                              >
                                <div className={`me-2 d-flex justify-content-center align-items-center rounded-circle flex-shrink-0`} style={{ width: '32px', height: '32px', backgroundColor: formData.tipo_classificacao === 'Manutenção' ? '#0d6efd' : '#f8f9fa', color: formData.tipo_classificacao === 'Manutenção' ? '#fff' : '#6c757d' }}>
                                  <i className="bi bi-tools" style={{ fontSize: '0.85rem' }}></i>
                                </div>
                                <div>
                                  <div className={`fw-bold mb-0`} style={{ fontSize: '0.85rem', color: formData.tipo_classificacao === 'Manutenção' ? '#0d6efd' : '#212529' }}>Manutenção</div>
                                  <div className="text-muted" style={{ fontSize: '0.7rem', lineHeight: '1.1' }}>Despesa padrão - Reparo para função original.</div>
                                </div>
                              </div>
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Edite a descrição da manutenção solicitada</label>
                          <textarea
                            className="form-control shadow-sm border border-secondary border-opacity-25 rounded-3 p-2"
                            style={{ transition: 'box-shadow 0.2s, border-color 0.2s', fontSize: '0.85rem' }}
                            rows={2}
                            tabIndex={0}
                            value={formData.motivo || ''}
                            onChange={e => setFormData({ ...formData, motivo: e.target.value })}
                            onFocus={(e) => { e.target.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.target.style.borderColor = '#0d6efd'; }}
                            onBlur={(e) => { e.target.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.target.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }}
                          ></textarea>
                        </div>

                        <div>
                          <div className="row g-2">
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Horas Investidas</label>
                              <div className="flex items-center border border-gray-300 rounded-md shadow-sm overflow-hidden bg-white transition-all focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500" style={{ height: '36px', display: 'flex', border: '1px solid rgba(108, 117, 125, 0.25)' }} onFocus={(e) => { e.currentTarget.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.currentTarget.style.borderColor = '#0d6efd'; }} onBlur={(e) => { e.currentTarget.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.currentTarget.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }}>
                                <input type="number" className="flex-1 border-none focus:ring-0 focus:outline-none p-2 text-sm bg-transparent" style={{ outline: 'none', boxShadow: 'none', border: 'none', width: '100%', flex: 1, padding: '0.5rem' }} tabIndex={0} value={formData.horasAlteracao || ''} onChange={e => setFormData({ ...formData, horasAlteracao: e.target.value })} />
                                <span className="px-3 py-2 bg-gray-50 text-gray-500 text-sm font-medium border-l border-gray-200" style={{ backgroundColor: '#f8f9fa', borderLeft: '1px solid rgba(108, 117, 125, 0.25)', padding: '0 0.75rem', display: 'flex', alignItems: 'center', height: '100%' }}>h</span>
                              </div>
                            </div>
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Custo MP + Transf.</label>
                              <div className="flex items-center border border-gray-300 rounded-md shadow-sm overflow-hidden bg-white transition-all focus-within:ring-2 focus-within:ring-blue-500 focus-within:border-blue-500" style={{ height: '36px', display: 'flex', border: '1px solid rgba(108, 117, 125, 0.25)' }} onFocus={(e) => { e.currentTarget.style.boxShadow = '0 0 0 2px rgba(13, 110, 253, 0.25)'; e.currentTarget.style.borderColor = '#0d6efd'; }} onBlur={(e) => { e.currentTarget.style.boxShadow = '0 .125rem .25rem rgba(0,0,0,.075)'; e.currentTarget.style.borderColor = 'rgba(108, 117, 125, 0.25)'; }}>
                                <span className="px-3 py-2 bg-gray-50 text-gray-500 text-sm font-medium border-r border-gray-200" style={{ backgroundColor: '#f8f9fa', borderRight: '1px solid rgba(108, 117, 125, 0.25)', padding: '0 0.75rem', display: 'flex', alignItems: 'center', height: '100%' }}>R$</span>
                                <input type="number" className="flex-1 border-none focus:ring-0 focus:outline-none p-2 text-sm bg-transparent" style={{ outline: 'none', boxShadow: 'none', border: 'none', width: '100%', flex: 1, padding: '0.5rem' }} tabIndex={0} value={formData.mpCustoAlteracao || ''} onChange={e => setFormData({ ...formData, mpCustoAlteracao: e.target.value })} />
                              </div>
                            </div>
                          </div>

                          {(() => {
                            const horas = parseFloat(String(formData.horasAlteracao)) || 0;
                            const mp = parseFloat(String(formData.mpCustoAlteracao)) || 0;
                            const maoDeObra = horas * 60 * 1.4;
                            const total = maoDeObra + mp;
                            return (
                              <div className="mt-2 p-3 rounded-3 border border-secondary border-opacity-25 shadow-sm" style={{ backgroundColor: '#f8fafc' }}>
                                <div className="d-flex justify-content-between mb-1">
                                  <span className="text-muted fw-bold" style={{ fontSize: '0.75rem' }}>Mão de Obra e Execução (60 * 1.4 * Horas):</span>
                                  <span className="text-dark fw-bold" style={{ fontSize: '0.75rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(maoDeObra)}</span>
                                </div>
                                <div className="d-flex justify-content-between mb-1 pb-1 border-bottom">
                                  <span className="text-muted fw-bold" style={{ fontSize: '0.75rem' }}>Custo MP + Transf.:</span>
                                  <span className="text-dark fw-bold" style={{ fontSize: '0.75rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(mp)}</span>
                                </div>
                                <div className="d-flex justify-content-between align-items-center mt-1">
                                  <span className="text-primary fw-bold text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.75rem' }}>Custo Estimado da Alteração:</span>
                                  <span className="text-primary fw-bold" style={{ fontSize: '1rem' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(total)}</span>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 10. MODAL: CONFIRMAR EXCLUSÃO ALTERAÇÃO */}
                {modalAcao === 'excluir_alteracao' && (
                  <div className="text-center py-5">
                    <div className="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center mx-auto mb-3" style={{ width: '80px', height: '80px' }}>
                      <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '3rem' }}></i>
                    </div>
                    <h4 className="fw-bold text-dark">Atenção!</h4>
                    <p className="text-muted mb-1 fs-5">Você está prestes a apagar a solicitação <strong>{alteracaoSelecionada?.revisao}</strong>.</p>
                    <p className="text-muted fs-6">Esta ação não pode ser desfeita. Deseja continuar?</p>
                  </div>
                )}

                {/* 11. MODAL: CONFIRMAR EXCLUSÃO GABARITO BASE */}
                {modalAcao === 'excluir_gabarito' && (
                  <div className="text-center py-5">
                    <div className="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center mx-auto mb-3" style={{ width: '80px', height: '80px' }}>
                      <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '3rem' }}></i>
                    </div>
                    <h4 className="fw-bold text-dark">Atenção Extrema!</h4>
                    <p className="text-muted mb-1 fs-5">Você está prestes a apagar completamente o gabarito <strong>{itemSelecionado?.referencia}</strong>.</p>
                    <p className="text-muted fs-6 px-3">Isso apagará também todo o histórico e alterações atreladas. Esta ação não pode ser desfeita. Deseja continuar?</p>
                  </div>
                )}

              </div>

              {modalAcao === 'painel' ? (
                <div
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
                    zIndex: 11,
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
                    onClick={(e) => abrirModalAcao('excluir_gabarito', itemSelecionado, e)}
                  >
                    <i className="bi bi-trash"></i>
                    <span>Excluir Gabarito</span>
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
                    onClick={() => setModalAcao(null)}
                  >
                    Fechar Janela
                  </button>
                </div>
              ) : (
                <div className="card-footer bg-white py-3 px-4 px-md-5 border-top flex-shrink-0 d-flex justify-content-between align-items-center" style={{ borderBottomLeftRadius: isHoursModal ? '20px' : '16px', borderBottomRightRadius: isHoursModal ? '20px' : '16px', zIndex: 11 }}>
                  <div className="d-flex gap-3">
                    {modalAcao === 'painel_alteracao' && (
                      <>
                        <button className="btn btn-outline-secondary fw-bold px-4 shadow-sm transition-all d-inline-flex align-items-center gap-2" style={{ borderRadius: '10px' }} onClick={(e) => abrirModalAcao('editar_alteracao', null, e)}>
                          <i className="bi bi-pencil"></i>
                          <span>Editar</span>
                        </button>
                        <button className="btn btn-outline-danger fw-bold px-4 shadow-sm transition-all d-inline-flex align-items-center gap-2" style={{ borderRadius: '10px' }} onClick={(e) => abrirModalAcao('excluir_alteracao', null, e)}>
                          <i className="bi bi-trash"></i>
                          <span>Excluir</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="d-flex gap-3">
                    {modalAcao === 'painel_alteracao' ? (
                      <button className="btn btn-primary fw-bold px-5 shadow-sm transition-all d-inline-flex align-items-center gap-2" style={{ borderRadius: '10px' }} onClick={() => setModalAcao(null)}>
                        <span>Fechar Janela</span>
                      </button>
                    ) : isHoursModal ? (
                      <button type="button" className="btn btn-primary fw-bold px-5 shadow-sm transition-all" onClick={handleVoltar}>Concluir / Voltar</button>
                    ) : modalAcao === 'detalhes' || modalAcao === 'historico_alteracoes' || modalAcao === 'detalhes_alteracao' ? (
                      <button className="btn btn-primary fw-bold px-5 shadow-sm transition-all" onClick={handleVoltar}>Voltar</button>
                    ) : modalAcao === 'relatorios' ? (
                      <>
                        <button className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light" onClick={() => setModalAcao(null)}>Cancelar</button>
                        <button className="btn btn-success fw-bold px-4 shadow-sm transition-all" onClick={exportarCSV}>
                          <i className="bi bi-filetype-csv me-2"></i> Gerar CSV
                        </button>
                        <button className="btn btn-primary fw-bold px-4 shadow-sm transition-all" onClick={exportarPDF}>
                          <i className="bi bi-filetype-pdf me-2"></i> Gerar PDF
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn bg-white px-4 py-2 rounded-3 fw-bold transition-all shadow-none"
                          style={{ border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.86rem' }}
                          onClick={handleVoltar}
                        >
                          Cancelar
                        </button>
                        <button
                          className={`btn fw-bold px-4 py-2 rounded-3 shadow-sm transition-all d-inline-flex align-items-center gap-2 ${modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' ? 'btn-danger' : 'btn-primary'}`}
                          style={{ fontSize: '0.86rem' }}
                          onClick={handleSalvarAcao}
                        >
                          {modalAcao === 'novo' ? (
                            <>
                              <i className="bi bi-floppy-fill"></i>
                              <span>Salvar Cadastro</span>
                            </>
                          ) : modalAcao === 'editar' ? (
                            <>
                              <i className="bi bi-floppy-fill"></i>
                              <span>Salvar Alterações</span>
                            </>
                          ) : modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' ? (
                            'Sim, Excluir'
                          ) : (
                            'Confirmar Ação'
                          )}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </ModalWrapper>

        {imagemPreviewFullScreen && createPortal(
          <div
            style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.85)', zIndex: 1060, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(5px)' }}
            onClick={() => setImagemPreviewFullScreen(null)}
          >
            <div className="position-relative" onClick={(e) => e.stopPropagation()}>
              <button
                className="btn btn-light position-absolute rounded-circle shadow d-flex align-items-center justify-content-center"
                style={{ top: '-15px', right: '-15px', width: '35px', height: '35px', zIndex: 1061 }}
                onClick={() => setImagemPreviewFullScreen(null)}
              >
                <i className="bi bi-x-lg"></i>
              </button>
              <img src={imagemPreviewFullScreen} alt="Preview" style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: '8px', objectFit: 'contain', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }} />
            </div>
          </div>,
          document.body
        )}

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
    </>
  );
};