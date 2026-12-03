import React, { useState, useEffect, useMemo, useRef, useLayoutEffect } from 'react';
import { createPortal } from 'react-dom';
import { useFloating, autoUpdate, offset, flip, shift, size, useDismiss, useInteractions } from '@floating-ui/react';
import { AirbnbCalendar, DateRange } from '../components/AirbnbCalendar';
import { SlidingTabs } from '../components/SlidingTabs';
import { IsolatedTimeInput } from '../components/IsolatedTimeInput';
import { ConfirmModal } from '../components/ConfirmModal';
import { ModalWrapper } from '../components/ModalWrapper';
import { FormCustomSelect } from '../components/FormCustomSelect';
import { DatePickerField } from '../components/DatePickerField';
import { eachDayOfInterval, isWeekend } from 'date-fns';
import ExcelJS from 'exceljs';
import toast from 'react-hot-toast';
import { useContextMenu, type ContextMenuItem } from '../components/ContextMenuContext';
import './Gabaritos.css';
import './ApontamentoHoras.css';

const formatarHorasCompacto = (horas: number) =>
  `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(horas)}h`;

const ReportCheckbox = ({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (event: React.ChangeEvent<HTMLInputElement>) => void;
}) => (
  <span className="report-builder-checkbox">
    <input type="checkbox" checked={checked} onChange={onChange} />
    <span className="report-builder-checkbox-box" aria-hidden="true">
      {checked && <i className="bi bi-check2" />}
    </span>
  </span>
);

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
        <div ref={refs.setFloating} style={{ ...floatingStyles, zIndex: 9999 }} {...getFloatingProps()}>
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
  id?: string | number;
  gabarito_id?: string | number;
  revisao: string;
  motivo: string;
  data: string;
  data_conclusao?: string | null;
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
  modeloMaquina?: string;
  codigoContabil?: string;
  data: string;
  dataConclusao?: string | null;
  status: string;
  revisao?: string;
  motivo?: string;
  historico?: HistoricoGabarito[];
  listaAlteracoes?: AlteracaoItem[];
  tamanho?: string;
  qtd?: number;
  custoTransformacao?: number;
  horasProjeto?: number;
  horasCadastro?: number;
  horasMontagem?: number;
  horasTotal?: number;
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

interface ProjetoInfraestruturaItem {
  id: string | number;
  referencia: string;
  titulo: string;
  status_atual: string;
  data_criacao: string | Date;
  data_conclusao?: string | Date | null;
  horas_projeto: number;
  horas_cadastro: number;
  horas_montagem: number;
  horas_total: number;
  custo_material: number;
  custo_mao_obra: number;
  valor_imobilizado: number;
}

interface ItemFechamentoContabil {
  id: string;
  origem: 'Gabaritos Concluídos' | 'Gabaritos Parciais' | 'Alterações/Melhorias' | 'Projetos de Infraestrutura';
  fonte: 'gabarito' | 'alteracao' | 'infraestrutura';
  situacaoContabil: string;
  statusAtual: string;
  dataConclusao: string;
  referencia: string;
  titulo: string;
  aplicacao: string;
  modeloMaquina: string;
  codigoContabil: string;
  motivo: string;
  revisao: string;
  classificacao: string;
  qtd: number;
  horasProjeto: number;
  horasCadastro: number;
  horasMontagem: number;
  horasTotal: number;
  custoMaterial: number;
  custoMaoObra: number;
  valorTotal: number;
}

const numeroContabil = (value: unknown) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const normalizarDataContabilISO = (value?: string | Date | null): string => {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`;
  }
  const clean = String(value).trim().split('T')[0].split(' ')[0];
  const br = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (br) return `${br[3]}-${br[2]}-${br[1]}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : '';
};

const parseCodigosContabeis = (value: string | string[] | null | undefined): string[] => {
  const entradas = Array.isArray(value) ? value : [value || ''];
  const codigos: string[] = [];
  const vistos = new Set<string>();

  entradas.forEach((entrada) => {
    String(entrada).split(',').forEach((parte) => {
      const codigo = parte.trim();
      const chave = codigo.toLocaleLowerCase();
      if (codigo && !vistos.has(chave)) {
        vistos.add(chave);
        codigos.push(codigo);
      }
    });
  });

  return codigos;
};

const escaparHtml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

export const Gabaritos = () => {
  const { showContextMenu } = useContextMenu();
  const [gabaritos, setGabaritos] = useState<GabaritoItem[]>([]);
  const [projetosInfraestruturaRelatorio, setProjetosInfraestruturaRelatorio] = useState<ProjetoInfraestruturaItem[]>([]);
  const [carregandoProjetosRelatorio, setCarregandoProjetosRelatorio] = useState(true);
  const [erroProjetosRelatorio, setErroProjetosRelatorio] = useState('');
  const [carregando, setCarregando] = useState(true);
  const [abaAtiva, setAbaAtiva] = useState<'base' | 'alteracoes'>('base');
  const [termoBusca, setTermoBusca] = useState('');
  const [statusFiltro, setStatusFiltro] = useState<string>('Todos');
  const [statusFiltroAlt, setStatusFiltroAlt] = useState<string>('Todos');
  const [ordemSequencia, setOrdemSequencia] = useState<'default' | 'asc' | 'desc'>('default');
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [sortMenuPosition, setSortMenuPosition] = useState<{ top: number; right: number } | null>(null);
  const sortButtonRef = useRef<HTMLButtonElement>(null);
  const sortMenuRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    if (!sortMenuOpen || !sortButtonRef.current || !sortMenuRef.current) return;
    const triggerRect = sortButtonRef.current.getBoundingClientRect();
    const menuRect = sortMenuRef.current.getBoundingClientRect();
    setSortMenuPosition({
      top: Math.max(12, Math.min(triggerRect.bottom + 6, window.innerHeight - menuRect.height - 12)),
      right: Math.max(12, window.innerWidth - triggerRect.right),
    });
  }, [sortMenuOpen]);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (sortButtonRef.current?.contains(event.target) || sortMenuRef.current?.contains(event.target)) return;
      setSortMenuOpen(false);
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSortMenuOpen(false);
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sortMenuOpen]);

  const [buscaGabaritoModal, setBuscaGabaritoModal] = useState('');
  const [dropdownAberto, setDropdownAberto] = useState(false);

  const [modalAcao, setModalAcao] = useState<'painel' | 'editar' | 'historico_alteracoes' | 'status' | 'detalhes' | 'detalhes_alteracao' | 'novo' | 'painel_alteracao' | 'editar_alteracao' | 'excluir_alteracao' | 'nova_alteracao_global' | 'excluir_gabarito' | 'relatorios' | 'horas_projeto' | 'horas_cadastro' | 'horas_montagem' | null>(null);
  const [itemSelecionado, setItemSelecionado] = useState<GabaritoItem | null>(null);
  const [retornarAoHistoricoAlteracoes, setRetornarAoHistoricoAlteracoes] = useState(false);
  const [gabaritoAlteracaoBloqueado, setGabaritoAlteracaoBloqueado] = useState(false);
  const [alteracaoSelecionada, setAlteracaoSelecionada] = useState<AlteracaoItem | null>(null);
  const [modoRascunhoHoras, setModoRascunhoHoras] = useState(false);
  const [formDataAlteracaoRascunho, setFormDataAlteracaoRascunho] = useState<any>(null);
  const [horasRascunho, setHorasRascunho] = useState<{ Projeto: number; Cadastro: number; Montagem: number }>({
    Projeto: 0,
    Cadastro: 0,
    Montagem: 0,
  });
  const [directHoursInput, setDirectHoursInput] = useState('');
  const [hoursTab, setHoursTab] = useState<'auto' | 'manual' | 'definir'>('auto');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [savingBatch, setSavingBatch] = useState(false);
  const [salvandoNovaAlteracao, setSalvandoNovaAlteracao] = useState(false);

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
  const [codigoContabilDraft, setCodigoContabilDraft] = useState('');
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarView, setCalendarView] = useState(new Date());

  const horasRascunhoPorCategoria = horasRascunho;
  const totalHorasRascunho =
    (Number(horasRascunho.Projeto) || 0) +
    (Number(horasRascunho.Cadastro) || 0) +
    (Number(horasRascunho.Montagem) || 0);

  const [tituloRelatorio, setTituloRelatorio] = useState('Relatório AGROSS');
  const [tituloRelatorioEditado, setTituloRelatorioEditado] = useState(false);
  const [filtroRel, setFiltroRel] = useState({
    fonteDados: 'gabaritos',
    gabaritoId: '',
    status: '',
    dataInicio: '',
    dataFim: ''
  });
  const [competenciaMes, setCompetenciaMes] = useState(new Date().getMonth() + 1);
  const [competenciaAno, setCompetenciaAno] = useState(new Date().getFullYear());
  const [escopoFechamento, setEscopoFechamento] = useState({
    gabaritosConcluidos: true,
    gabaritosParciais: true,
    alteracoes: true,
    infraestrutura: true,
  });
  const [itensFechamentoSelecionados, setItensFechamentoSelecionados] = useState<string[]>([]);
  const [buscaFechamento, setBuscaFechamento] = useState('');
  const [filtroSituacaoFechamento, setFiltroSituacaoFechamento] = useState<'Todos' | 'Concluídos' | 'Parciais'>('Todos');

  useEffect(() => {
    if (modalAcao !== 'relatorios' || tituloRelatorioEditado) return;
    if (filtroRel.fonteDados === 'gabaritos') {
      setTituloRelatorio('Relatório de Inventário de Gabaritos');
    } else if (filtroRel.fonteDados === 'alteracoes') {
      setTituloRelatorio('Relatório de Manutenções e Melhorias');
    } else {
      setTituloRelatorio(`Fechamento Contábil - ${String(competenciaMes).padStart(2, '0')}/${competenciaAno}`);
    }
  }, [modalAcao, filtroRel.fonteDados, competenciaMes, competenciaAno, tituloRelatorioEditado]);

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

  const [exportandoExcel, setExportandoExcel] = useState(false);

  const [colunasBase, setColunasBase] = useState({
    miniatura: true,
    referencia: true, nome: true, conjunto: true, refConjunto: true,
    modeloMaquina: true, codigoContabil: true,
    tamanho: true, qtd: true,
    horasProjeto: true, horasCadastro: true, horasMontagem: true, horasTotal: true,
    custo: true, custoMaoObra: true, valor: true, status: true,
    dataCriacao: true, dataConclusao: true
  });

  const [colunasAlt, setColunasAlt] = useState({
    gabarito: true, revisao: true, classificacao: true, motivo: true,
    dataSolicitacao: true, horas: true, custo: true, custoTotal: true,
    status: true, dataConclusao: true, modeloMaquina: true, codigoContabil: true
  });
  const chaveCompetencia = `${competenciaAno}-${String(competenciaMes).padStart(2, '0')}`;
  const ultimoDiaCompetencia = String(new Date(competenciaAno, competenciaMes, 0).getDate()).padStart(2, '0');
  const fimCompetenciaISO = `${chaveCompetencia}-${ultimoDiaCompetencia}`;
  const todosItensFechamentoContabil = useMemo<ItemFechamentoContabil[]>(() => {
    const itens: ItemFechamentoContabil[] = [];
    const classificacaoGabarito = (status: string, projeto: number, cadastro: number, montagem: number) => {
      if (status === 'Concluído') return 'Concluído';
      if (montagem > 0) return 'Parcial — Em Execução/Montagem';
      if (projeto > 0 && cadastro > 0) return 'Parcial — Projeto + Cadastro';
      if (projeto > 0 && cadastro === 0) return 'Parcial — Projeto';
      if (cadastro > 0 && projeto === 0) return 'Parcial — Cadastro';
      return 'Parcial — Em Andamento';
    };

    gabaritos.forEach((gabarito) => {
      const horasProjeto = numeroContabil(gabarito.horasProjeto);
      const horasCadastro = numeroContabil(gabarito.horasCadastro);
      const horasMontagem = numeroContabil(gabarito.horasMontagem);
      const dataCriacao = normalizarDataContabilISO(gabarito.data);
      const dataConclusao = normalizarDataContabilISO(gabarito.dataConclusao);
      const concluido = gabarito.status === 'Concluído' && dataConclusao.startsWith(chaveCompetencia);
      const parcial = gabarito.status !== 'Concluído' &&
        (horasProjeto > 0 || horasCadastro > 0 || horasMontagem > 0) &&
        Boolean(dataCriacao) && dataCriacao <= fimCompetenciaISO;

      if (concluido || parcial) {
        const custoMaterial = numeroContabil(gabarito.custoTransformacao);
        const custoMaoObra = numeroContabil(gabarito.custoExecucao);
        itens.push({
          id: `gabarito:${gabarito.id}`,
          origem: concluido ? 'Gabaritos Concluídos' : 'Gabaritos Parciais',
          fonte: 'gabarito',
          situacaoContabil: classificacaoGabarito(gabarito.status, horasProjeto, horasCadastro, horasMontagem),
          statusAtual: gabarito.status,
          dataConclusao: concluido ? dataConclusao : '',
          referencia: gabarito.referencia || '',
          titulo: gabarito.nome || '',
          aplicacao: gabarito.conjunto || '',
          modeloMaquina: gabarito.modeloMaquina || '',
          codigoContabil: parseCodigosContabeis(gabarito.codigoContabil).join(', ') || 'Sem Código Contábil',
          motivo: '',
          revisao: '',
          classificacao: '',
          qtd: numeroContabil(gabarito.qtd),
          horasProjeto,
          horasCadastro,
          horasMontagem,
          horasTotal: numeroContabil(gabarito.horasTotal) || horasProjeto + horasCadastro + horasMontagem,
          custoMaterial,
          custoMaoObra,
          valorTotal: numeroContabil(gabarito.valorTotal) || custoMaterial + custoMaoObra,
        });
      }

      (gabarito.listaAlteracoes || []).forEach((alteracao, index) => {
        const dataSolicitacao = normalizarDataContabilISO(alteracao.data);
        const dataConclusaoAlteracao = normalizarDataContabilISO(alteracao.data_conclusao);
        const alteracaoConcluida = alteracao.status === 'Concluído' && dataConclusaoAlteracao.startsWith(chaveCompetencia);
        const alteracaoParcial = alteracao.status !== 'Concluído' &&
          numeroContabil(alteracao.horas) > 0 &&
          Boolean(dataSolicitacao) && dataSolicitacao <= fimCompetenciaISO;
        if (!alteracaoConcluida && !alteracaoParcial) return;

        const custoMaterial = numeroContabil(alteracao.mp_custo_transformacao);
        const valorTotal = numeroContabil(alteracao.custo_total_alteracao);
        const horas = numeroContabil(alteracao.horas);
        itens.push({
          id: `alteracao:${gabarito.id}:${alteracao.id ?? alteracao.revisao ?? index}`,
          origem: 'Alterações/Melhorias',
          fonte: 'alteracao',
          situacaoContabil: alteracaoConcluida ? 'Concluído' : 'Parcial — Em Andamento',
          statusAtual: alteracao.status,
          dataConclusao: alteracaoConcluida ? dataConclusaoAlteracao : '',
          referencia: gabarito.referencia || '',
          titulo: gabarito.nome || '',
          aplicacao: '',
          modeloMaquina: '',
          codigoContabil: parseCodigosContabeis(gabarito.codigoContabil).join(', ') || 'Sem Código Contábil',
          motivo: alteracao.motivo || '',
          revisao: alteracao.revisao || '',
          classificacao: alteracao.tipo_classificacao || 'Melhoria',
          qtd: 1,
          horasProjeto: 0,
          horasCadastro: 0,
          horasMontagem: 0,
          horasTotal: horas,
          custoMaterial,
          custoMaoObra: Math.max(0, valorTotal - custoMaterial),
          valorTotal,
        });
      });
    });

    projetosInfraestruturaRelatorio.forEach((projeto) => {
      const horasProjeto = numeroContabil(projeto.horas_projeto);
      const horasCadastro = numeroContabil(projeto.horas_cadastro);
      const horasMontagem = numeroContabil(projeto.horas_montagem);
      const dataCriacao = normalizarDataContabilISO(projeto.data_criacao);
      const dataConclusao = normalizarDataContabilISO(projeto.data_conclusao);
      const concluido = projeto.status_atual === 'Concluído' && dataConclusao.startsWith(chaveCompetencia);
      const parcial = projeto.status_atual !== 'Concluído' &&
        (horasProjeto > 0 || horasCadastro > 0 || horasMontagem > 0) &&
        Boolean(dataCriacao) && dataCriacao <= fimCompetenciaISO;
      if (!concluido && !parcial) return;

      itens.push({
        id: `infraestrutura:${projeto.id}`,
        origem: 'Projetos de Infraestrutura',
        fonte: 'infraestrutura',
        situacaoContabil: concluido ? 'Concluído' : 'Parcial — Em Andamento',
        statusAtual: projeto.status_atual,
        dataConclusao: concluido ? dataConclusao : '',
        referencia: projeto.referencia || '',
        titulo: projeto.titulo || '',
        aplicacao: '',
        modeloMaquina: '',
        codigoContabil: 'Sem Código Contábil',
        motivo: '',
        revisao: '',
        classificacao: '',
        qtd: 1,
        horasProjeto,
        horasCadastro,
        horasMontagem,
        horasTotal: numeroContabil(projeto.horas_total) || horasProjeto + horasCadastro + horasMontagem,
        custoMaterial: numeroContabil(projeto.custo_material),
        custoMaoObra: numeroContabil(projeto.custo_mao_obra),
        valorTotal: numeroContabil(projeto.valor_imobilizado),
      });
    });

    return itens;
  }, [gabaritos, projetosInfraestruturaRelatorio, chaveCompetencia, fimCompetenciaISO]);
  const itensFechamentoContabil = useMemo(() => todosItensFechamentoContabil.filter((item) => {
    if (item.origem === 'Gabaritos Concluídos') return escopoFechamento.gabaritosConcluidos;
    if (item.origem === 'Gabaritos Parciais') return escopoFechamento.gabaritosParciais;
    if (item.origem === 'Alterações/Melhorias') return escopoFechamento.alteracoes;
    return escopoFechamento.infraestrutura;
  }), [todosItensFechamentoContabil, escopoFechamento]);
  const contagemEscopoFechamento = {
    gabaritosConcluidos: todosItensFechamentoContabil.filter((item) => item.origem === 'Gabaritos Concluídos').length,
    gabaritosParciais: todosItensFechamentoContabil.filter((item) => item.origem === 'Gabaritos Parciais').length,
    alteracoes: todosItensFechamentoContabil.filter((item) => item.origem === 'Alterações/Melhorias').length,
    infraestrutura: todosItensFechamentoContabil.filter((item) => item.origem === 'Projetos de Infraestrutura').length,
  };
  useEffect(() => {
    if (modalAcao === 'relatorios' && filtroRel.fonteDados === 'fechamento') {
      setItensFechamentoSelecionados(itensFechamentoContabil.map((item) => item.id));
    }
  }, [itensFechamentoContabil, modalAcao, filtroRel.fonteDados]);

  const itensFechamentoSelecionadosLista = itensFechamentoContabil.filter((item) =>
    itensFechamentoSelecionados.includes(item.id)
  );
  const itensFechamentoVisiveis = useMemo(() => {
    const termo = buscaFechamento.trim().toLocaleLowerCase('pt-BR');
    return itensFechamentoContabil.filter((item) => {
      const correspondeSituacao = filtroSituacaoFechamento === 'Todos' ||
        (filtroSituacaoFechamento === 'Concluídos' && item.situacaoContabil === 'Concluído') ||
        (filtroSituacaoFechamento === 'Parciais' && item.situacaoContabil !== 'Concluído');
      const textoBusca = [
        item.referencia,
        item.titulo,
        item.codigoContabil,
        item.revisao,
        item.classificacao,
        item.motivo,
      ].join(' ').toLocaleLowerCase('pt-BR');
      return correspondeSituacao && (!termo || textoBusca.includes(termo));
    });
  }, [itensFechamentoContabil, buscaFechamento, filtroSituacaoFechamento]);
  const resumoFechamento = useMemo(() => itensFechamentoSelecionadosLista.reduce((resumo, item) => {
    resumo.concluidos += item.situacaoContabil === 'Concluído' ? 1 : 0;
    resumo.parciais += item.situacaoContabil === 'Concluído' ? 0 : 1;
    resumo.horasProjeto += item.horasProjeto;
    resumo.horasCadastro += item.horasCadastro;
    resumo.horasMontagem += item.horasMontagem;
    resumo.horasTotal += item.horasTotal;
    resumo.valorTotal += item.valorTotal;
    return resumo;
  }, { concluidos: 0, parciais: 0, horasProjeto: 0, horasCadastro: 0, horasMontagem: 0, horasTotal: 0, valorTotal: 0 }), [itensFechamentoSelecionadosLista]);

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

  const calcularHoras = (inicio: string, fim: string) => {
    if (!inicio || !fim) return 0;
    const [ih, im] = inicio.split(':').map(Number);
    const [fh, fm] = fim.split(':').map(Number);
    let minutes = fh * 60 + fm - (ih * 60 + im);
    if (minutes < 0) minutes += 24 * 60;
    return Math.round((minutes / 60) * 100) / 100;
  };

  const getCategoriaDeAcaoHoras = (acao?: string | null): 'Projeto' | 'Cadastro' | 'Montagem' => {
    if (acao === 'horas_projeto') return 'Projeto';
    if (acao === 'horas_cadastro') return 'Cadastro';
    return 'Montagem';
  };

  const getHorasCategoriaGabarito = (gab: GabaritoItem | null | undefined, cat: 'Projeto' | 'Cadastro' | 'Montagem') => {
    if (!gab) return 0;
    if (cat === 'Projeto') return Number(gab.horasProjeto || 0);
    if (cat === 'Cadastro') return Number(gab.horasCadastro || 0);
    return Number(gab.horasMontagem || 0);
  };

  const atualizarHorasGabaritoDireto = async (
    modo: 'somar' | 'definir',
    horasValor: number,
    msgSucesso?: string,
    categoriaOverride?: 'Projeto' | 'Cadastro' | 'Montagem'
  ) => {
    if ((!itemSelecionado && !modoRascunhoHoras) || !modalAcao) return;
    const cat = categoriaOverride || getCategoriaDeAcaoHoras(modalAcao);

    if (modoRascunhoHoras) {
      let novoValorCat = 0;
      setHorasRascunho(curr => {
        const base = Number(curr[cat]) || 0;
        novoValorCat = modo === 'definir'
          ? Math.max(0, Math.round(horasValor * 100) / 100)
          : Math.max(0, Math.round((base + horasValor) * 100) / 100);
        return { ...curr, [cat]: novoValorCat };
      });
      setDirectHoursInput(
        (modo === 'definir'
          ? Math.max(0, Math.round(horasValor * 100) / 100)
          : Math.max(0, Math.round(((Number(horasRascunho[cat]) || 0) + horasValor) * 100) / 100)
        ).toFixed(2)
      );
      toast.success(msgSucesso || (modo === 'definir' ? `Rascunho de ${cat} ajustado!` : `Horas somadas ao rascunho de ${cat}!`));
      return;
    }

    if (!itemSelecionado) return;
    setSavingBatch(true);
    try {
      const response = await fetch(`http://localhost:3000/api/gabaritos/${itemSelecionado.id}/horas`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          categoria: cat,
          horas: horasValor,
          modo,
        }),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(payload?.erro || 'Erro ao atualizar horas do gabarito.');
      }

      const hProj = Number(payload?.horas_projeto ?? itemSelecionado.horasProjeto ?? 0);
      const hCad = Number(payload?.horas_cadastro ?? itemSelecionado.horasCadastro ?? 0);
      const hMont = Number(payload?.horas_montagem ?? itemSelecionado.horasMontagem ?? 0);
      const hTotal = Number(payload?.horas_total ?? (hProj + hCad + hMont));
      const custoExec = Number(payload?.media_projeto_execucao ?? (hTotal * 60 * 1.4));
      const valTotal = Number(payload?.valor_total ?? ((itemSelecionado.custoTransformacao || 0) + custoExec));

      setItemSelecionado(prev => prev ? {
        ...prev,
        horasProjeto: hProj,
        horasCadastro: hCad,
        horasMontagem: hMont,
        horasTotal: hTotal,
        custoExecucao: custoExec,
        valorTotal: valTotal,
        custo_base_total: valTotal,
        valorConsolidado: valTotal + (prev.custo_alteracoes_total || 0),
      } : prev);

      const valorDaCat = cat === 'Projeto' ? hProj : cat === 'Cadastro' ? hCad : hMont;
      setDirectHoursInput(valorDaCat.toFixed(2));
      carregarGabaritos();
      toast.success(msgSucesso || (modo === 'definir' ? `Saldo de ${cat} atualizado!` : `Horas adicionadas em ${cat}!`));
    } catch (error: any) {
      console.error('Erro ao salvar horas do gabarito:', error);
      toast.error(error?.message || 'Erro ao salvar horas do gabarito.');
    } finally {
      setSavingBatch(false);
    }
  };

  const saveSession = async (event?: Pick<React.FormEvent, 'preventDefault'>) => {
    event?.preventDefault();
    if ((!itemSelecionado && !modoRascunhoHoras) || !modalAcao) return;
    const hInicioDOM = (document.getElementById('input-hora-inicio-h') as HTMLInputElement)?.value;
    const mInicioDOM = (document.getElementById('input-hora-inicio-m') as HTMLInputElement)?.value;
    const hFimDOM = (document.getElementById('input-hora-fim-h') as HTMLInputElement)?.value;
    const mFimDOM = (document.getElementById('input-hora-fim-m') as HTMLInputElement)?.value;

    const finalInicio = formData.horaInicio || (hInicioDOM && mInicioDOM ? `${hInicioDOM}:${mInicioDOM}` : '00:00');
    const finalFim = formData.horaFim || (hFimDOM && mFimDOM ? `${hFimDOM}:${mFimDOM}` : '00:00');

    const hours = calcularHoras(finalInicio, finalFim);
    if (!hours || hours <= 0) {
      toast.error('O tempo informado deve ser maior que 0.', { icon: '⚠️' });
      return;
    }
    const cat = getCategoriaDeAcaoHoras(modalAcao);
    await atualizarHorasGabaritoDireto('somar', hours, `+${hours.toFixed(2)}h (${horasHHMM(hours)}) somadas em ${cat}!`);
    const hora = horaAtual();
    setFormData((current: any) => ({ ...current, horaInicio: hora, horaFim: hora }));
  };

  const registrarTurnosCompletosGabarito = async () => {
    if ((!itemSelecionado && !modoRascunhoHoras) || !modalAcao || !dateRange?.from) return;
    const cat = getCategoriaDeAcaoHoras(modalAcao);
    const endDate = dateRange.to || dateRange.from;
    const days = eachDayOfInterval({ start: dateRange.from, end: endDate }).filter(day => !isWeekend(day));
    if (days.length === 0) {
      toast.error('O período selecionado não contém dias úteis (segunda a sexta).');
      return;
    }
    const totalHorasAdicionadas = Math.round(days.length * 8.8 * 100) / 100;
    await atualizarHorasGabaritoDireto(
      'somar',
      totalHorasAdicionadas,
      `${totalHorasAdicionadas.toFixed(1)}h (${days.length} ${days.length === 1 ? 'dia útil' : 'dias úteis'}) somadas em ${cat}!`
    );
    setDateRange(undefined);
  };

  const salvarSaldoDiretoGabarito = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if ((!itemSelecionado && !modoRascunhoHoras) || !modalAcao) return;
    const normalizado = Number(String(directHoursInput).replace(',', '.'));
    if (!Number.isFinite(normalizado) || normalizado < 0) {
      toast.error('Informe um valor válido de horas (maior ou igual a zero).');
      return;
    }
    const cat = getCategoriaDeAcaoHoras(modalAcao);
    await atualizarHorasGabaritoDireto('definir', normalizado, `Saldo de ${cat} definido para ${normalizado.toFixed(2)}h!`);
  };

  const carregarGabaritos = () => {
    return fetch('http://localhost:3000/api/gabaritos')
      .then((res) => {
        if (!res.ok) throw new Error(`Falha HTTP: ${res.status} ${res.statusText}`);
        return res.json();
      })
      .then((data) => {
        try {
          const arraySeguro = Array.isArray(data) ? data : [];
          const dadosReais = arraySeguro.map((gab: any) => {
            const h = Number(gab.horas_total) || 0;
            const hProj = Number(gab.horas_projeto) || 0;
            const hCad = Number(gab.horas_cadastro) || 0;
            const hMont = Number(gab.horas_montagem) || 0;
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
              modeloMaquina: gab.modelo_maquina || '',
              codigoContabil: gab.codigo_contabil || '',
              data: gab.data_criacao || '',
              dataConclusao: gab.data_conclusao || '',
              status: gab.status_atual || 'Projeto',
              revisao: gab.revisao || 'Rev 00',
              motivo: gab.motivo || '',
              listaAlteracoes: gab.lista_alteracoes || [],
              tamanho: gab.tamanho || 'M',
              qtd: Number(gab.qtd) || 1,
              custoTransformacao: transf,
              horasProjeto: hProj,
              horasCadastro: hCad,
              horasMontagem: hMont,
              horasTotal: h,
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
          return dadosReais;
        } catch (errorMap) {
          rastrearErro('Mapeamento dos Dados do Inventário', errorMap);
          setCarregando(false);
          return null;
        }
      })
      .catch((err) => {
        rastrearErro('Conexão com a API de Gabaritos', err);
        setCarregando(false);
        return null;
      });
  };

  const carregarProjetosRelatorio = async () => {
    setCarregandoProjetosRelatorio(true);
    setErroProjetosRelatorio('');
    try {
      const response = await fetch('http://localhost:3000/api/projetos-melhoria');
      if (!response.ok) throw new Error(`Falha HTTP: ${response.status} ${response.statusText}`);
      const data: unknown = await response.json();
      if (!Array.isArray(data)) throw new Error('A API de projetos de infraestrutura retornou um formato inválido.');
      const parsed = data.map((row): ProjetoInfraestruturaItem => {
        if (typeof row !== 'object' || row === null) {
          throw new Error('A API de projetos de infraestrutura retornou um item inválido.');
        }
        const record = row as Record<string, unknown>;
        if (record.id === undefined || record.id === null) {
          throw new Error('A API de projetos de infraestrutura retornou um item sem identificador.');
        }
        return {
          id: String(record.id),
          referencia: String(record.referencia || ''),
          titulo: String(record.titulo || ''),
          status_atual: String(record.status_atual || ''),
          data_criacao: (record.data_criacao as string | Date) || '',
          data_conclusao: (record.data_conclusao as string | Date | null) || null,
          horas_projeto: numeroContabil(record.horas_projeto),
          horas_cadastro: numeroContabil(record.horas_cadastro),
          horas_montagem: numeroContabil(record.horas_montagem),
          horas_total: numeroContabil(record.horas_total),
          custo_material: numeroContabil(record.custo_material),
          custo_mao_obra: numeroContabil(record.custo_mao_obra),
          valor_imobilizado: numeroContabil(record.valor_imobilizado),
        };
      });
      setProjetosInfraestruturaRelatorio(parsed);
      setErroProjetosRelatorio('');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Falha ao carregar projetos para o fechamento contábil:', error);
      setErroProjetosRelatorio(message);
    } finally {
      setCarregandoProjetosRelatorio(false);
    }
  };

  useEffect(() => {
    carregarGabaritos();
    void carregarProjetosRelatorio();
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
        (gab.modeloMaquina && gab.modeloMaquina.toLowerCase().includes(termo)) ||
        parseCodigosContabeis(gab.codigoContabil).some(codigo => codigo.toLowerCase().includes(termo)) ||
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
    const filtrados = statusFiltro === 'Todos'
      ? gabaritosBusca
      : gabaritosBusca.filter(gab => (gab.status || 'Projeto') === statusFiltro);
    if (ordemSequencia === 'default') return filtrados;

    return [...filtrados].sort((a, b) => {
      const referenciaA = (a.referencia || '').trim();
      const referenciaB = (b.referencia || '').trim();
      if (!referenciaA) return referenciaB ? 1 : 0;
      if (!referenciaB) return -1;
      const comparacao = referenciaA.localeCompare(referenciaB, 'pt-BR', { numeric: true, sensitivity: 'base' });
      return ordemSequencia === 'asc' ? comparacao : -comparacao;
    });
  }, [gabaritosBusca, statusFiltro, ordemSequencia]);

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
        (alt.gabaritoOriginal.modeloMaquina && alt.gabaritoOriginal.modeloMaquina.toLowerCase().includes(termo)) ||
        parseCodigosContabeis(alt.gabaritoOriginal.codigoContabil).some(codigo => codigo.toLowerCase().includes(termo)) ||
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

    if (modoRascunhoHoras && (modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_montagem')) {
      setFormData(formDataAlteracaoRascunho || {});
      setFormDataAlteracaoRascunho(null);
      setModoRascunhoHoras(false);
      setModalAcao('nova_alteracao_global');
      return;
    }

    if (modalAcao === 'detalhes' || modalAcao === 'editar' || modalAcao === 'historico_alteracoes' || modalAcao === 'excluir_gabarito' || modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_montagem') {
      setModalAcao('painel');
    } else if (modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao' || modalAcao === 'detalhes_alteracao') {
      setModalAcao('painel_alteracao');
    } else if (modalAcao === 'status') {
      if (formData.isContextoAlteracao) setModalAcao('painel_alteracao');
      else setModalAcao('painel');
    } else {
      if (modalAcao === 'nova_alteracao_global') {
        setHorasRascunho({ Projeto: 0, Cadastro: 0, Montagem: 0 });
        setFormDataAlteracaoRascunho(null);
        setModoRascunhoHoras(false);
        setGabaritoAlteracaoBloqueado(false);
        if (retornarAoHistoricoAlteracoes) {
          setRetornarAoHistoricoAlteracoes(false);
          setModalAcao('historico_alteracoes');
          return;
        }
      }
      setModalAcao(null);
    }
  };

  const fecharModalAcao = () => {
    if (modoRascunhoHoras || modalAcao === 'nova_alteracao_global') {
      setHorasRascunho({ Projeto: 0, Cadastro: 0, Montagem: 0 });
      setFormDataAlteracaoRascunho(null);
      setModoRascunhoHoras(false);
    }
    setRetornarAoHistoricoAlteracoes(false);
    setGabaritoAlteracaoBloqueado(false);
    setModalAcao(null);
  };

  const isSubModal = modalAcao === 'detalhes' || modalAcao === 'detalhes_alteracao' || modalAcao === 'editar' || modalAcao === 'historico_alteracoes' || modalAcao === 'status' || modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' || modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_montagem' || (modalAcao === 'nova_alteracao_global' && retornarAoHistoricoAlteracoes);

  const abrirModalAcao = (acao: 'painel' | 'editar' | 'historico_alteracoes' | 'status' | 'detalhes' | 'detalhes_alteracao' | 'novo' | 'painel_alteracao' | 'editar_alteracao' | 'excluir_alteracao' | 'nova_alteracao_global' | 'excluir_gabarito' | 'relatorios' | 'horas_projeto' | 'horas_cadastro' | 'horas_montagem', item?: GabaritoItem | null, e?: React.MouseEvent) => {
    try {
      if (e) e.stopPropagation();

      setRetornarAoHistoricoAlteracoes(false);
      setGabaritoAlteracaoBloqueado(false);
      if (item) setItemSelecionado(item);

      setModalAcao(acao);
      setShowStatusDropdown(false);
      setShowDatePicker(false);
      setDropdownAberto(false);

      if (acao === 'novo') {
        setCodigoContabilDraft('');
        setFormData({
          tipoCadastro: 'novo',
          nome: '',
          referencia: '',
          conjunto: '',
          refConjunto: '',
          modeloMaquina: '',
          codigoContabil: [],
          tamanho: 'M',
          qtd: 1,
          custoTransformacao: '',
          miniatura_disp: null,
          miniatura_conj: null,
          previewDisp: null,
          previewConj: null,
          fileDisp: null,
          fileConj: null
        });
      } else if (acao === 'nova_alteracao_global') {
        setFormData({ gabarito_id: item?.id || '', motivo: '', tipo_classificacao: 'Melhoria' });
        setBuscaGabaritoModal(item
          ? `${item.referencia ? `${item.referencia} - ` : ''}${item.nome || `ID #${item.id}`}`
          : '');
        setGabaritoAlteracaoBloqueado(Boolean(item));
        setDropdownAberto(false);
        setHorasRascunho({ Projeto: 0, Cadastro: 0, Montagem: 0 });
        setFormDataAlteracaoRascunho(null);
        setModoRascunhoHoras(false);
      } else if (acao === 'relatorios') {
        setFiltroRel({ fonteDados: 'gabaritos', gabaritoId: '', status: '', dataInicio: '', dataFim: '' });
        setCompetenciaMes(new Date().getMonth() + 1);
        setCompetenciaAno(new Date().getFullYear());
        setEscopoFechamento({ gabaritosConcluidos: true, gabaritosParciais: true, alteracoes: true, infraestrutura: true });
        setItensFechamentoSelecionados([]);
        setTituloRelatorio('Relatório AGROSS');
        setTituloRelatorioEditado(false);
        setBuscaGabaritoModal('');
        // Reseta os filtros para TODOS true ao abrir
        setColunasBase({
          miniatura: true, referencia: true, nome: true, conjunto: true, refConjunto: true,
          modeloMaquina: true, codigoContabil: true, tamanho: true, qtd: true,
          horasProjeto: true, horasCadastro: true, horasMontagem: true, horasTotal: true,
          custo: true, custoMaoObra: true, valor: true, status: true,
          dataCriacao: true, dataConclusao: true
        });
        setColunasAlt({
          gabarito: true, revisao: true, classificacao: true, motivo: true,
          dataSolicitacao: true, horas: true, custo: true, custoTotal: true,
          status: true, dataConclusao: true, modeloMaquina: true, codigoContabil: true
        });
      } else if (acao === 'editar' && item) {
        setFormData({
          nome: item.nome,
          referencia: item.referencia,
          conjunto: item.conjunto,
          refConjunto: item.refConjunto,
          modeloMaquina: item.modeloMaquina,
          codigoContabil: parseCodigosContabeis(item.codigoContabil),
          tamanho: item.tamanho,
          qtd: item.qtd,
          custoTransformacao: item.custoTransformacao,
          miniatura_disp: item.miniatura_disp,
          miniatura_conj: item.miniatura_conj,
          previewDisp: item.miniatura_disp,
          previewConj: item.miniatura_conj
        });
        setCodigoContabilDraft('');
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
      } else if (acao === 'horas_projeto' || acao === 'horas_cadastro' || acao === 'horas_montagem') {
        setModoRascunhoHoras(false);
        setFormDataAlteracaoRascunho(null);
        setDateRange(undefined);
        setHoursTab('auto');
        const hora = horaAtual();
        setFormData({ horaInicio: hora, horaFim: hora });
        const cat = getCategoriaDeAcaoHoras(acao);
        const alvo = item || itemSelecionado;
        setDirectHoursInput(getHorasCategoriaGabarito(alvo, cat).toFixed(2));
      }
    } catch (error) {
      rastrearErro(`Abertura do Modal de Ação: ${acao}`, error);
    }
  };

  const abrirNovaAlteracaoDoHistorico = () => {
    if (!itemSelecionado) return;

    abrirModalAcao('nova_alteracao_global', itemSelecionado);
    setRetornarAoHistoricoAlteracoes(true);
    setFormData({
      gabarito_id: itemSelecionado.id,
      motivo: '',
      tipo_classificacao: 'Melhoria',
    });
    setBuscaGabaritoModal(`${itemSelecionado.referencia ? `${itemSelecionado.referencia} - ` : ''}${itemSelecionado.nome || `ID #${itemSelecionado.id}`}`);
    setDropdownAberto(false);
  };

  const abrirApontamentoRascunho = (categoria: 'Projeto' | 'Cadastro' | 'Montagem') => {
    const acao = categoria === 'Projeto' ? 'horas_projeto' : categoria === 'Cadastro' ? 'horas_cadastro' : 'horas_montagem';
    const hora = horaAtual();
    setFormDataAlteracaoRascunho({ ...formData });
    setFormData({ horaInicio: hora, horaFim: hora });
    setDateRange(undefined);
    setHoursTab('auto');
    setDirectHoursInput((Number(horasRascunho[categoria]) || 0).toFixed(2));
    setModoRascunhoHoras(true);
    setModalAcao(acao);
  };

  const abrirMenuGabarito = (event: React.MouseEvent<HTMLElement>, item: GabaritoItem) => {
    event.stopPropagation();
    const items: ContextMenuItem[] = [
      { sectionTitle: `Gabarito ${item.referencia || `#${item.id}`}` },
      { label: 'Abrir Gestão do Gabarito', icon: <i className="bi bi-box-arrow-up-right" />, onClick: () => abrirModalAcao('painel', item) },
      { label: 'Apontar Horas', icon: <i className="bi bi-stopwatch" />, onClick: () => abrirModalAcao('horas_projeto', item) },
      { label: 'Editar Cadastro', icon: <i className="bi bi-pencil" />, onClick: () => abrirModalAcao('editar', item) },
      { label: 'Nova Alteração', icon: <i className="bi bi-tools" />, onClick: () => abrirModalAcao('nova_alteracao_global', item) },
      { label: 'Ver Custos', icon: <i className="bi bi-currency-dollar" />, onClick: () => abrirModalAcao('detalhes', item) },
      { label: 'Copiar Referência', icon: <i className="bi bi-clipboard" />, onClick: () => copiarReferencia(item.referencia), disabled: !item.referencia?.trim() },
      { divider: true },
      { label: 'Avançar Etapa', icon: <i className="bi bi-arrow-right" />, disabled: !getProximoStatus(item.status), onClick: () => abrirModalAcao('status', item) },
      { divider: true },
      { label: 'Excluir Gabarito', icon: <i className="bi bi-trash" />, variant: 'danger', onClick: () => abrirModalAcao('excluir_gabarito', item) },
    ];
    showContextMenu(event, items);
  };

  const parseDecimalSeguro = (valor: string | number) => {
    if (!valor) return 0;
    if (typeof valor === 'number') return valor;
    return Number(valor.replace(/\./g, '').replace(',', '.')) || 0;
  };

  const processarDadosRelatorio = () => {
    let dadosProcessados: any[] = [];

    if (filtroRel.fonteDados === 'fechamento') return dadosProcessados;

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
    const paraIso = (raw?: string | null) => {
      if (!raw) return '';
      const clean = String(raw).trim().split('T')[0].split(' ')[0];
      const br = clean.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
      if (br) return `${br[3]}-${br[2]}-${br[1]}`;
      return /^\d{4}-\d{2}-\d{2}$/.test(clean) ? clean : '';
    };
    if (filtroRel.dataInicio) {
      dadosProcessados = dadosProcessados.filter(item => {
        const data = paraIso(item.data);
        return data && data >= filtroRel.dataInicio;
      });
    }
    if (filtroRel.dataFim) {
      dadosProcessados = dadosProcessados.filter(item => {
        const data = paraIso(item.data);
        return data && data <= filtroRel.dataFim;
      });
    }

    return dadosProcessados;
  };

  const formatarDataRelatorioBR = (raw?: string | null): string => {
    if (!raw) return '-';
    const limpo = String(raw).trim().split('T')[0].split(' ')[0];
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(limpo)) return limpo;
    const partesIso = limpo.split('-');
    if (partesIso.length === 3 && partesIso[0].length === 4) {
      return `${partesIso[2]}/${partesIso[1]}/${partesIso[0]}`;
    }
    return limpo || '-';
  };

  const converterDataExcel = (raw?: string | null): Date | string => {
    if (!raw) return '';
    const dataIso = String(raw).trim().split('T')[0].split(' ')[0];
    const br = dataIso.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : dataIso;
    const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : '';
  };

  const converterBlobParaPngBuffer = (blob: Blob): Promise<ArrayBuffer> => {
    return new Promise((resolve, reject) => {
      const objUrl = URL.createObjectURL(blob);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const maxW = 270;
          const maxH = 180;
          const ratio = Math.min(maxW / (img.naturalWidth || maxW), maxH / (img.naturalHeight || maxH), 1);
          const targetW = Math.max(1, Math.round((img.naturalWidth || 90) * ratio));
          const targetH = Math.max(1, Math.round((img.naturalHeight || 60) * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            URL.revokeObjectURL(objUrl);
            reject(new Error('Contexto 2D indisponível'));
            return;
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);
          canvas.toBlob((pngBlob) => {
            URL.revokeObjectURL(objUrl);
            if (!pngBlob) {
              reject(new Error('Falha ao converter imagem para PNG'));
              return;
            }
            pngBlob.arrayBuffer().then(resolve).catch(reject);
          }, 'image/png');
        } catch (err) {
          URL.revokeObjectURL(objUrl);
          reject(err);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Falha ao decodificar imagem'));
      };
      img.src = objUrl;
    });
  };

  const carregarImagemParaExcel = async (
    rawSrc?: string | null
  ): Promise<{ buffer: ArrayBuffer; extension: 'png' | 'jpeg' } | null> => {
    if (!rawSrc || !rawSrc.trim()) return null;
    const src = rawSrc.trim();

    try {
      if (src.startsWith('data:image/')) {
        const match = src.match(/^data:image\/([a-zA-Z0-9+.-]+);base64,(.+)$/);
        if (!match) return null;
        const subtype = match[1].toLowerCase();
        const base64Data = match[2];
        const binStr = window.atob(base64Data);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }

        if (subtype === 'png') {
          return { buffer: bytes.buffer, extension: 'png' };
        }
        if (subtype === 'jpeg' || subtype === 'jpg') {
          return { buffer: bytes.buffer, extension: 'jpeg' };
        }

        const blob = new Blob([bytes], { type: `image/${subtype}` });
        const pngBuffer = await converterBlobParaPngBuffer(blob);
        return { buffer: pngBuffer, extension: 'png' };
      }

      const resolvedUrl = src.startsWith('/') ? `http://localhost:3000${src}` : src;
      const response = await fetch(resolvedUrl);
      if (!response.ok) return null;

      const blob = await response.blob();
      const mime = (blob.type || '').toLowerCase();
      const lowerUrl = resolvedUrl.split('?')[0].toLowerCase();

      if (mime === 'image/png' || (!mime && lowerUrl.endsWith('.png'))) {
        const buffer = await blob.arrayBuffer();
        return { buffer, extension: 'png' };
      }
      if (mime === 'image/jpeg' || mime === 'image/jpg' || (!mime && (lowerUrl.endsWith('.jpg') || lowerUrl.endsWith('.jpeg')))) {
        const buffer = await blob.arrayBuffer();
        return { buffer, extension: 'jpeg' };
      }

      // Converte automaticamente WEBP ou outros formatos para PNG compatível com Excel
      const pngBuffer = await converterBlobParaPngBuffer(blob);
      return { buffer: pngBuffer, extension: 'png' };
    } catch {
      return null;
    }
  };

  const exportarFechamentoExcel = async () => {
    if (escopoFechamento.infraestrutura && carregandoProjetosRelatorio) {
      toast.error('Aguarde o carregamento dos projetos de infraestrutura antes de exportar.');
      return;
    }
    if (escopoFechamento.infraestrutura && erroProjetosRelatorio) {
      toast.error('Não é possível fechar com Projetos de Infraestrutura sem carregar os dados.');
      return;
    }
    if (itensFechamentoSelecionadosLista.length === 0) {
      toast.error('Selecione ao menos um item para gerar o fechamento.');
      return;
    }

    setExportandoExcel(true);
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Sistema Engenharia de Processos - AGROSS';
      workbook.created = new Date();
      const competenceLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
        .format(new Date(competenciaAno, competenciaMes - 1, 1));
      const currencyFmt = '"R$" #,##0.00';
      const hoursFmt = '0.00"h"';
      const dateFmt = 'dd/mm/yyyy';

      const styleHeader = (worksheet: ExcelJS.Worksheet, rowNumber: number) => {
        const row = worksheet.getRow(rowNumber);
        row.height = 32;
        row.eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E3A5F' } };
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
          cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
          cell.border = { bottom: { style: 'medium', color: { argb: 'FF3B82F6' } } };
        });
      };
      const styleTotal = (worksheet: ExcelJS.Worksheet, rowNumber: number) => {
        const row = worksheet.getRow(rowNumber);
        row.height = 25;
        row.eachCell((cell) => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
          cell.font = { name: 'Segoe UI', size: 10, bold: true, color: { argb: 'FF0F172A' } };
          cell.border = { top: { style: 'medium', color: { argb: 'FF64748B' } } };
        });
      };
      const fitColumns = (worksheet: ExcelJS.Worksheet) => {
        const lengths: number[] = [];
        worksheet.eachRow({ includeEmpty: false }, (row) => {
          row.eachCell({ includeEmpty: false }, (cell, columnNumber) => {
            const value = cell.value;
            const display = value instanceof Date
              ? formatarDataRelatorioBR(normalizarDataContabilISO(value))
              : typeof value === 'object' && value !== null && 'result' in value
                ? String((value as { result?: unknown }).result ?? '')
                : String(value ?? '');
            lengths[columnNumber] = Math.max(lengths[columnNumber] || 12, display.length + 2);
          });
        });
        lengths.forEach((length, index) => {
          if (length) worksheet.getColumn(index).width = Math.min(42, Math.max(12, length));
        });
      };
      const addTable = (
        worksheet: ExcelJS.Worksheet,
        headerRowNumber: number,
        headers: string[],
        rows: (string | number | Date)[][],
        totalColumns: [number, number],
        hourColumns: number[] = [],
        moneyColumns: number[] = [],
        dateColumns: number[] = [],
        rowFills?: string[],
      ) => {
        const headerRow = worksheet.getRow(headerRowNumber);
        headerRow.values = headers;
        styleHeader(worksheet, headerRowNumber);
        const firstDataRow = headerRowNumber + 1;
        rows.forEach((values, index) => {
          const row = worksheet.addRow(values);
          row.height = 24;
          if (rowFills?.[index]) {
            row.eachCell((cell) => {
              cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowFills[index] } };
            });
          }
        });
        const lastDataRow = firstDataRow + rows.length - 1;
        const totalRowNumber = firstDataRow + rows.length;
        worksheet.getCell(totalRowNumber, 1).value = 'TOTAL';
        for (let column = totalColumns[0]; column <= totalColumns[1]; column++) {
          worksheet.getCell(totalRowNumber, column).value = rows.length
            ? { formula: `SUM(${worksheet.getColumn(column).letter}${firstDataRow}:${worksheet.getColumn(column).letter}${lastDataRow})` }
            : 0;
        }
        styleTotal(worksheet, totalRowNumber);
        for (let row = firstDataRow; row <= totalRowNumber; row++) {
          hourColumns.forEach((column) => { worksheet.getCell(row, column).numFmt = hoursFmt; });
          moneyColumns.forEach((column) => { worksheet.getCell(row, column).numFmt = currencyFmt; });
          dateColumns.forEach((column) => { worksheet.getCell(row, column).numFmt = dateFmt; });
        }
        worksheet.autoFilter = {
          from: { row: headerRowNumber, column: 1 },
          to: { row: Math.max(headerRowNumber, lastDataRow), column: headers.length },
        };
        worksheet.views = [{ state: 'frozen', ySplit: headerRowNumber }];
        return { firstDataRow, lastDataRow, totalRowNumber };
      };
      const totalFor = (rows: ItemFechamentoContabil[], key: keyof ItemFechamentoContabil) =>
        rows.reduce((total, item) => total + numeroContabil(item[key]), 0);

      const summarySheet = workbook.addWorksheet('Resumo Contábil');
      summarySheet.mergeCells('A1:J1');
      summarySheet.getCell('A1').value = `Fechamento Contábil - ${competenceLabel}`;
      summarySheet.getCell('A1').font = { name: 'Segoe UI', size: 16, bold: true, color: { argb: 'FF1E3A5F' } };
      summarySheet.getRow(1).height = 30;
      summarySheet.getCell('A3').value = 'Competência';
      summarySheet.getCell('B3').value = competenceLabel;
      summarySheet.getCell('D3').value = 'Data de Emissão';
      summarySheet.getCell('E3').value = new Date();
      summarySheet.getCell('E3').numFmt = dateFmt;
      summarySheet.getRow(3).font = { name: 'Segoe UI', size: 10, bold: true };
      summarySheet.addRow([]);

      const summaryHeaders = [
        'Origem', 'Situação', 'Qtd.', 'Horas Projeto', 'Horas Cadastro', 'Horas Montagem',
        'Horas Totais', 'Custo Mat. Prima', 'Custo Mão de Obra', 'Valor Total (R$)',
      ];
      const groups: { origem: ItemFechamentoContabil['origem']; situacao: 'Concluído' | 'Parcial' }[] = [
        { origem: 'Gabaritos Concluídos', situacao: 'Concluído' },
        { origem: 'Gabaritos Parciais', situacao: 'Parcial' },
        { origem: 'Alterações/Melhorias', situacao: 'Concluído' },
        { origem: 'Alterações/Melhorias', situacao: 'Parcial' },
        { origem: 'Projetos de Infraestrutura', situacao: 'Concluído' },
        { origem: 'Projetos de Infraestrutura', situacao: 'Parcial' },
      ];
      const summaryRows = groups.map((group) => {
        const rows = itensFechamentoSelecionadosLista.filter((item) =>
          item.origem === group.origem &&
          (group.situacao === 'Concluído' ? item.situacaoContabil === 'Concluído' : item.situacaoContabil !== 'Concluído')
        );
        return [
          group.origem, group.situacao, totalFor(rows, 'qtd'), totalFor(rows, 'horasProjeto'),
          totalFor(rows, 'horasCadastro'), totalFor(rows, 'horasMontagem'), totalFor(rows, 'horasTotal'),
          totalFor(rows, 'custoMaterial'), totalFor(rows, 'custoMaoObra'), totalFor(rows, 'valorTotal'),
        ];
      });
      const summaryTableRange = addTable(summarySheet, 5, summaryHeaders, summaryRows, [3, 10], [4, 5, 6, 7], [8, 9, 10]);
      summarySheet.getCell(summaryTableRange.totalRowNumber, 1).value = 'TOTAL GERAL';

      const codeHeaderRow = summarySheet.rowCount + 3;
      const byCode = new Map<string, ItemFechamentoContabil[]>();
      itensFechamentoSelecionadosLista.forEach((item) => {
        const code = parseCodigosContabeis(item.codigoContabil).join(', ') || 'Sem Código Contábil';
        byCode.set(code, [...(byCode.get(code) || []), item]);
      });
      const codeRows = [...byCode.entries()]
        .sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))
        .map(([code, rows]) => [code, totalFor(rows, 'qtd'), totalFor(rows, 'horasTotal'), totalFor(rows, 'valorTotal')]);
      summarySheet.getRow(codeHeaderRow - 1).values = ['Agrupamento por Código Contábil'];
      summarySheet.getCell(codeHeaderRow - 1, 1).font = { name: 'Segoe UI', size: 12, bold: true, color: { argb: 'FF1E3A5F' } };
      addTable(summarySheet, codeHeaderRow, ['Código Contábil', 'Qtd.', 'Horas Totais', 'Valor Total'], codeRows, [2, 4], [3], [4]);
      summarySheet.autoFilter = {
        from: { row: 5, column: 1 },
        to: { row: summaryTableRange.lastDataRow, column: summaryHeaders.length },
      };
      summarySheet.views = [{ state: 'frozen', ySplit: 5 }];
      fitColumns(summarySheet);

      const gabaritoRows = itensFechamentoSelecionadosLista.filter((item) => item.fonte === 'gabarito');
      const gabaritoSheet = workbook.addWorksheet('Gabaritos Concluídos e Parciais');
      const gabaritoHeaders = [
        'Situação Contábil', 'Status Atual', 'Data Conclusão', 'Referência', 'Dispositivo',
        'Aplicação / Conjunto', 'Modelo Máquina', 'Códigos Contábeis', 'Qtd', 'Horas Projeto',
        'Horas Cadastro', 'Horas Montagem', 'Horas Totais', 'Custo Mat. Prima',
        'Custo Mão de Obra', 'Valor Total',
      ];
      const gabaritoDetailRows = gabaritoRows.map((item) => [
        item.situacaoContabil, item.statusAtual, item.dataConclusao ? converterDataExcel(item.dataConclusao) as Date : '-',
        item.referencia, item.titulo, item.aplicacao, item.modeloMaquina, item.codigoContabil, item.qtd,
        item.horasProjeto, item.horasCadastro, item.horasMontagem, item.horasTotal, item.custoMaterial,
        item.custoMaoObra, item.valorTotal,
      ]);
      const gabaritoFills = gabaritoRows.map((item) => item.situacaoContabil === 'Concluído' ? 'FFECFDF5' : 'FFFFFBEB');
      addTable(gabaritoSheet, 1, gabaritoHeaders, gabaritoDetailRows, [9, 16], [10, 11, 12, 13], [14, 15, 16], [3], gabaritoFills);

      const alteracaoRows = itensFechamentoSelecionadosLista.filter((item) => item.fonte === 'alteracao');
      const alteracaoSheet = workbook.addWorksheet('Alterações e Melhorias');
      addTable(alteracaoSheet, 1, [
        'Situação', 'Data Conclusão', 'Ref. Gabarito', 'Revisão', 'Classificação',
        'Códigos Contábeis', 'Motivo / Escopo', 'Horas', 'Custo Mat. Prima', 'Custo Total',
      ], alteracaoRows.map((item) => [
        item.situacaoContabil, item.dataConclusao ? converterDataExcel(item.dataConclusao) as Date : '-',
        item.referencia, item.revisao, item.classificacao, item.codigoContabil, item.motivo,
        item.horasTotal, item.custoMaterial, item.valorTotal,
      ]), [8, 10], [8], [9, 10], [2]);

      const infraestruturaRows = itensFechamentoSelecionadosLista.filter((item) => item.fonte === 'infraestrutura');
      const infraestruturaSheet = workbook.addWorksheet('Projetos Infraestrutura');
      addTable(infraestruturaSheet, 1, [
        'Situação Contábil', 'Status Atual', 'Data Conclusão', 'Referência', 'Título',
        'Horas Projeto', 'Horas Cadastro', 'Horas Montagem', 'Horas Totais', 'Custo Material',
        'Custo Mão de Obra', 'Valor Imobilizado',
      ], infraestruturaRows.map((item) => [
        item.situacaoContabil, item.statusAtual, item.dataConclusao ? converterDataExcel(item.dataConclusao) as Date : '-',
        item.referencia, item.titulo, item.horasProjeto, item.horasCadastro, item.horasMontagem,
        item.horasTotal, item.custoMaterial, item.custoMaoObra, item.valorTotal,
      ]), [6, 12], [6, 7, 8, 9], [10, 11, 12], [3]);

      [gabaritoSheet, alteracaoSheet, infraestruturaSheet].forEach(fitColumns);
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `Fechamento_Contabil_${chaveCompetencia}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success('Fechamento contábil (.xlsx) gerado com sucesso.');
    } catch (error) {
      rastrearErro('Exportação do Fechamento Contábil (Excel)', error);
    } finally {
      setExportandoExcel(false);
    }
  };

  const exportarExcel = async () => {
    if (exportandoExcel) return;
    if (filtroRel.fonteDados === 'fechamento') {
      await exportarFechamentoExcel();
      return;
    }
    try {
      const dados = processarDadosRelatorio();
      if (dados.length === 0) {
        toast.error('Nenhum dado encontrado com os filtros selecionados.', { icon: '🔍' });
        return;
      }

      const temColunaSelecionada = filtroRel.fonteDados === 'gabaritos'
        ? Object.values(colunasBase).some(Boolean)
        : Object.values(colunasAlt).some(Boolean);

      if (!temColunaSelecionada) {
        toast.error('Selecione ao menos uma coluna para gerar o Excel.');
        return;
      }

      setExportandoExcel(true);

      const tituloBruto = (tituloRelatorio || '').trim() || (filtroRel.fonteDados === 'gabaritos' ? 'Inventário de Gabaritos' : 'Histórico de Manutenções');
      const nomeAbaSeguro = tituloBruto.replace(/[\\/?*[\]:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 31) || 'Relatório AGROSS';
      const nomeArquivoSeguro = tituloBruto.replace(/[\\/:*?"<>|]/g, '_').trim() || 'Relatorio_AGROSS';

      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Sistema Engenharia de Processos - AGROSS';
      workbook.created = new Date();

      const worksheet = workbook.addWorksheet(nomeAbaSeguro, {
        views: [{ state: 'frozen', ySplit: 1 }]
      });

      interface ColDef {
        key: string;
        header: string;
        width: number;
        align?: 'left' | 'center' | 'right';
        numFmt?: string;
      }

      const cols: ColDef[] = [];
      let incluirMiniatura = false;

      if (filtroRel.fonteDados === 'gabaritos') {
        incluirMiniatura = Boolean(colunasBase.miniatura);
        if (colunasBase.miniatura) cols.push({ key: 'miniatura', header: 'Foto / Miniatura', width: 16, align: 'center' });
        if (colunasBase.referencia) cols.push({ key: 'referencia', header: 'Referência', width: 16, align: 'center' });
        if (colunasBase.nome) cols.push({ key: 'nome', header: 'Dispositivo', width: 32, align: 'left' });
        if (colunasBase.conjunto) cols.push({ key: 'conjunto', header: 'Aplicação', width: 28, align: 'left' });
        if (colunasBase.refConjunto) cols.push({ key: 'refConjunto', header: 'Ref. Aplicação', width: 18, align: 'center' });
        if (colunasBase.modeloMaquina) cols.push({ key: 'modeloMaquina', header: 'Modelo Máquina', width: 24, align: 'left' });
        if (colunasBase.codigoContabil) cols.push({ key: 'codigoContabil', header: 'Códigos Contábeis', width: 30, align: 'left' });
        if (colunasBase.tamanho) cols.push({ key: 'tamanho', header: 'Tamanho', width: 12, align: 'center' });
        if (colunasBase.qtd) cols.push({ key: 'qtd', header: 'Qtd', width: 10, align: 'center' });
        if (colunasBase.horasProjeto) cols.push({ key: 'horasProjeto', header: 'Horas Projeto', width: 15, align: 'center', numFmt: '0.00"h"' });
        if (colunasBase.horasCadastro) cols.push({ key: 'horasCadastro', header: 'Horas Cadastro', width: 15, align: 'center', numFmt: '0.00"h"' });
        if (colunasBase.horasMontagem) cols.push({ key: 'horasMontagem', header: 'Horas Montagem', width: 15, align: 'center', numFmt: '0.00"h"' });
        if (colunasBase.horasTotal) cols.push({ key: 'horasTotal', header: 'Horas Totais', width: 15, align: 'center', numFmt: '0.00"h"' });
        if (colunasBase.custo) cols.push({ key: 'custo', header: 'Custo Mat. Prima', width: 19, align: 'right', numFmt: '"R$" #,##0.00' });
        if (colunasBase.custoMaoObra) cols.push({ key: 'custoMaoObra', header: 'Custo Mão de Obra', width: 19, align: 'right', numFmt: '"R$" #,##0.00' });
        if (colunasBase.valor) cols.push({ key: 'valor', header: 'Valor Final', width: 19, align: 'right', numFmt: '"R$" #,##0.00' });
        if (colunasBase.status) cols.push({ key: 'status', header: 'Status', width: 16, align: 'center' });
        if (colunasBase.dataCriacao) cols.push({ key: 'dataCriacao', header: 'Data Criação', width: 16, align: 'center', numFmt: 'dd/mm/yyyy' });
        if (colunasBase.dataConclusao) cols.push({ key: 'dataConclusao', header: 'Data Conclusão', width: 16, align: 'center', numFmt: 'dd/mm/yyyy' });
      } else {
        if (colunasAlt.gabarito) cols.push({ key: 'gabarito', header: 'Gabarito / Ref.', width: 18, align: 'center' });
        if (colunasAlt.modeloMaquina) cols.push({ key: 'modeloMaquina', header: 'Modelo Máquina', width: 24, align: 'left' });
        if (colunasAlt.codigoContabil) cols.push({ key: 'codigoContabil', header: 'Códigos Contábeis', width: 30, align: 'left' });
        if (colunasAlt.revisao) cols.push({ key: 'revisao', header: 'Revisão', width: 14, align: 'center' });
        if (colunasAlt.classificacao) cols.push({ key: 'classificacao', header: 'Classificação', width: 18, align: 'center' });
        if (colunasAlt.motivo) cols.push({ key: 'motivo', header: 'Motivo / Escopo', width: 42, align: 'left' });
        if (colunasAlt.dataSolicitacao) cols.push({ key: 'dataSolicitacao', header: 'Data Solicitação', width: 16, align: 'center', numFmt: 'dd/mm/yyyy' });
        if (colunasAlt.horas) cols.push({ key: 'horas', header: 'Horas', width: 14, align: 'center', numFmt: '0.00"h"' });
        if (colunasAlt.custo) cols.push({ key: 'custo', header: 'Custo Mat. Prima', width: 19, align: 'right', numFmt: '"R$" #,##0.00' });
        if (colunasAlt.custoTotal) cols.push({ key: 'custoTotal', header: 'Custo Total', width: 19, align: 'right', numFmt: '"R$" #,##0.00' });
        if (colunasAlt.status) cols.push({ key: 'status', header: 'Status', width: 16, align: 'center' });
        if (colunasAlt.dataConclusao) cols.push({ key: 'dataConclusao', header: 'Data Conclusão', width: 16, align: 'center', numFmt: 'dd/mm/yyyy' });
      }

      worksheet.columns = cols.map((c) => ({
        header: c.header,
        key: c.key,
        width: c.width,
      }));

      // Estilização do cabeçalho (fundo escuro #1e293b, texto branco em negrito, centralizado e AutoFilter)
      const headerRow = worksheet.getRow(1);
      headerRow.height = 30;
      headerRow.eachCell((cell) => {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FF1E293B' },
        };
        cell.font = {
          name: 'Segoe UI',
          size: 10.5,
          bold: true,
          color: { argb: 'FFFFFFFF' },
        };
        cell.alignment = {
          horizontal: 'center',
          vertical: 'middle',
          wrapText: true,
        };
        cell.border = {
          top: { style: 'thin', color: { argb: 'FF1E293B' } },
          left: { style: 'thin', color: { argb: 'FF334155' } },
          bottom: { style: 'medium', color: { argb: 'FF2563EB' } },
          right: { style: 'thin', color: { argb: 'FF334155' } },
        };
      });

      worksheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: cols.length },
      };

      const miniaturaColIndex = cols.findIndex((c) => c.key === 'miniatura');
      const cacheImagens = new Map<string, number | null>();

      for (let idx = 0; idx < dados.length; idx++) {
        const item = dados[idx];
        const rowValues: Record<string, any> = {};
        let urlFotoItem = '';

        if (filtroRel.fonteDados === 'gabaritos') {
          urlFotoItem = item.miniatura_disp || item.miniatura_conj || '';
          if (colunasBase.miniatura) rowValues.miniatura = '';
          if (colunasBase.referencia) rowValues.referencia = item.referencia || '-';
          if (colunasBase.nome) rowValues.nome = item.nome || '-';
          if (colunasBase.conjunto) rowValues.conjunto = item.conjunto || '-';
          if (colunasBase.refConjunto) rowValues.refConjunto = item.refConjunto || '-';
          if (colunasBase.modeloMaquina) rowValues.modeloMaquina = item.modeloMaquina || '-';
          if (colunasBase.codigoContabil) rowValues.codigoContabil = parseCodigosContabeis(item.codigoContabil).join(', ') || '-';
          if (colunasBase.tamanho) rowValues.tamanho = item.tamanho || '-';
          if (colunasBase.qtd) rowValues.qtd = Number(item.qtd) || 0;
          if (colunasBase.horasProjeto) rowValues.horasProjeto = Number(item.horasProjeto) || 0;
          if (colunasBase.horasCadastro) rowValues.horasCadastro = Number(item.horasCadastro) || 0;
          if (colunasBase.horasMontagem) rowValues.horasMontagem = Number(item.horasMontagem) || 0;
          if (colunasBase.horasTotal) rowValues.horasTotal = Number(item.horasTotal) || 0;
          if (colunasBase.custo) rowValues.custo = Number(item.custoTransformacao) || 0;
          if (colunasBase.custoMaoObra) rowValues.custoMaoObra = Number(item.custoExecucao) || 0;
          if (colunasBase.valor) rowValues.valor = Number(item.valorTotal) || 0;
          if (colunasBase.status) rowValues.status = item.status || '-';
          if (colunasBase.dataCriacao) rowValues.dataCriacao = converterDataExcel(item.data);
          if (colunasBase.dataConclusao) rowValues.dataConclusao = converterDataExcel(item.dataConclusao);
        } else {
          const gabOrig = item.gabaritoOriginal || {};
          if (colunasAlt.gabarito) rowValues.gabarito = gabOrig.referencia || '-';
          if (colunasAlt.modeloMaquina) rowValues.modeloMaquina = gabOrig.modeloMaquina || '-';
          if (colunasAlt.codigoContabil) rowValues.codigoContabil = parseCodigosContabeis(gabOrig.codigoContabil).join(', ') || '-';
          if (colunasAlt.revisao) rowValues.revisao = item.revisao || '-';
          if (colunasAlt.classificacao) rowValues.classificacao = item.tipo_classificacao || '-';
          if (colunasAlt.motivo) rowValues.motivo = (item.motivo || '-').replace(/\r?\n/g, ' ');
          if (colunasAlt.dataSolicitacao) rowValues.dataSolicitacao = converterDataExcel(item.data);
          if (colunasAlt.horas) rowValues.horas = Number(item.horas) || 0;
          if (colunasAlt.custo) rowValues.custo = Number(item.mp_custo_transformacao) || 0;
          if (colunasAlt.custoTotal) rowValues.custoTotal = Number(item.custo_total_alteracao) || 0;
          if (colunasAlt.status) rowValues.status = item.status || '-';
          if (colunasAlt.dataConclusao) rowValues.dataConclusao = converterDataExcel(item.data_conclusao);
        }

        const excelRow = worksheet.addRow(rowValues);
        const alturaCodigos = Math.ceil(String(rowValues.codigoContabil || '').length / 34) * 15;
        excelRow.height = Math.max(incluirMiniatura ? 68 : 24, alturaCodigos);

        const isEven = idx % 2 === 1;
        cols.forEach((colDef, colIdx) => {
          const cell = excelRow.getCell(colIdx + 1);
          cell.alignment = {
            horizontal: colDef.align || 'left',
            vertical: 'middle',
            wrapText: colDef.key === 'nome' || colDef.key === 'conjunto' || colDef.key === 'motivo' || colDef.key === 'codigoContabil',
          };
          cell.font = {
            name: 'Segoe UI',
            size: 10,
            bold: colDef.key === 'referencia' || colDef.key === 'gabarito' || colDef.key === 'valor',
            color: { argb: 'FF0F172A' },
          };
          if (colDef.numFmt) {
            cell.numFmt = colDef.numFmt;
          }
          if (isEven) {
            cell.fill = {
              type: 'pattern',
              pattern: 'solid',
              fgColor: { argb: 'FFF8FAFC' },
            };
          }
          cell.border = {
            top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
            right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
          };
        });

        if (incluirMiniatura && miniaturaColIndex >= 0) {
          const fotoCell = excelRow.getCell(miniaturaColIndex + 1);
          let imageId: number | null = null;

          if (urlFotoItem) {
            if (cacheImagens.has(urlFotoItem)) {
              imageId = cacheImagens.get(urlFotoItem) ?? null;
            } else {
              const loaded = await carregarImagemParaExcel(urlFotoItem);
              if (loaded) {
                imageId = workbook.addImage({
                  buffer: loaded.buffer as any,
                  extension: loaded.extension,
                });
              }
              cacheImagens.set(urlFotoItem, imageId);
            }
          }

          if (imageId !== null) {
            const zeroBasedRowIndex = excelRow.number - 1;
            worksheet.addImage(imageId, {
              tl: { col: miniaturaColIndex + 0.11, row: zeroBasedRowIndex + 0.14 },
              ext: { width: 90, height: 60 },
              editAs: 'oneCell',
            } as any);
          } else {
            fotoCell.value = 'Sem foto';
            fotoCell.font = {
              name: 'Segoe UI',
              size: 9,
              italic: true,
              color: { argb: 'FF94A3B8' },
            };
          }
        }
      }

      const bufferOut = await workbook.xlsx.writeBuffer();
      const blob = new Blob([bufferOut], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${nomeArquivoSeguro}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 2000);

      toast.success('Planilha Excel (.xlsx) gerada com sucesso!');
    } catch (error) {
      rastrearErro('Exportação de Relatório (Excel)', error);
    } finally {
      setExportandoExcel(false);
    }
  };

  const exportarFechamentoPDF = () => {
    if (escopoFechamento.infraestrutura && carregandoProjetosRelatorio) {
      toast.error('Aguarde o carregamento dos projetos de infraestrutura antes de exportar.');
      return;
    }
    if (escopoFechamento.infraestrutura && erroProjetosRelatorio) {
      toast.error('Não é possível fechar com Projetos de Infraestrutura sem carregar os dados.');
      return;
    }
    if (itensFechamentoSelecionadosLista.length === 0) {
      toast.error('Selecione ao menos um item para gerar o fechamento.');
      return;
    }

    const moedaPdf = (value: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value || 0);
    const horasPdf = (value: number) => `${(value || 0).toFixed(2)}h`;
    const texto = (value: unknown) => escaparHtml(String(value ?? '-'));
    const tabelaPdf = (titulo: string, headers: string[], rows: string[][]) => `
      <section>
        <h2>${texto(titulo)}</h2>
        <table>
          <thead><tr>${headers.map((header) => `<th>${texto(header)}</th>`).join('')}</tr></thead>
          <tbody>
            ${rows.length ? rows.map((row) => `<tr>${row.map((cell) => `<td>${texto(cell)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${headers.length}" class="empty">Nenhum item nesta categoria.</td></tr>`}
          </tbody>
        </table>
      </section>
    `;
    const competenciaLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' })
      .format(new Date(competenciaAno, competenciaMes - 1, 1));
    const kpis = [
      ['Concluídos', String(resumoFechamento.concluidos)],
      ['Parciais', String(resumoFechamento.parciais)],
      ['Horas Projeto', horasPdf(resumoFechamento.horasProjeto)],
      ['Horas Cadastro', horasPdf(resumoFechamento.horasCadastro)],
      ['Horas Montagem', horasPdf(resumoFechamento.horasMontagem)],
      ['Total R$', moedaPdf(resumoFechamento.valorTotal)],
    ];
    const gabaritos = itensFechamentoSelecionadosLista.filter((item) => item.fonte === 'gabarito');
    const alteracoes = itensFechamentoSelecionadosLista.filter((item) => item.fonte === 'alteracao');
    const infraestrutura = itensFechamentoSelecionadosLista.filter((item) => item.fonte === 'infraestrutura');
    const html = `
      <!doctype html>
      <html><head><meta charset="utf-8"><title>Fechamento Contábil - ${texto(competenciaLabel)}</title>
        <style>
          @page { size: landscape; margin: 10mm; }
          body { font-family: Arial, sans-serif; color: #0f172a; font-size: 9px; }
          h1 { margin: 0 0 4px; color: #1e3a5f; font-size: 20px; }
          .meta { margin: 0 0 14px; color: #64748b; font-size: 10px; }
          .kpis { display: grid; grid-template-columns: repeat(6, 1fr); gap: 8px; margin: 12px 0 18px; }
          .kpi { padding: 9px; border: 1px solid #dbeafe; border-radius: 7px; background: #eff6ff; }
          .kpi label { display: block; color: #64748b; font-size: 8px; text-transform: uppercase; }
          .kpi strong { display: block; margin-top: 3px; color: #1e3a5f; font-size: 13px; }
          section { margin-top: 18px; page-break-inside: avoid; }
          h2 { margin: 0 0 7px; color: #1e3a5f; font-size: 13px; }
          table { width: 100%; border-collapse: collapse; table-layout: auto; font-size: 8px; }
          th, td { padding: 5px 4px; border: 1px solid #cbd5e1; vertical-align: top; }
          th { background: #1e3a5f; color: white; text-align: left; }
          tr:nth-child(even) td { background: #f8fafc; }
          .empty { color: #64748b; text-align: center; }
          @media print { section { page-break-inside: avoid; } }
        </style>
      </head><body>
        <h1>Fechamento Contábil - ${texto(competenciaLabel)}</h1>
        <p class="meta">Competência: ${texto(competenciaLabel)} · Emitido em ${new Date().toLocaleDateString('pt-BR')}</p>
        <div class="kpis">${kpis.map(([label, value]) => `<div class="kpi"><label>${texto(label)}</label><strong>${texto(value)}</strong></div>`).join('')}</div>
        ${tabelaPdf('Gabaritos (Concluídos e Parciais)', [
          'Situação Contábil', 'Status Atual', 'Data Conclusão', 'Referência', 'Dispositivo',
          'Aplicação / Conjunto', 'Códigos Contábeis', 'Qtd', 'Horas Projeto', 'Horas Cadastro',
          'Horas Montagem', 'Horas Totais', 'Custo Mat. Prima', 'Custo Mão de Obra', 'Valor Total',
        ], gabaritos.map((item) => [
          item.situacaoContabil, item.statusAtual, item.dataConclusao ? formatarDataRelatorioBR(item.dataConclusao) : '-',
          item.referencia, item.titulo, item.aplicacao, item.codigoContabil, String(item.qtd),
          horasPdf(item.horasProjeto), horasPdf(item.horasCadastro), horasPdf(item.horasMontagem),
          horasPdf(item.horasTotal), moedaPdf(item.custoMaterial), moedaPdf(item.custoMaoObra), moedaPdf(item.valorTotal),
        ]))}
        ${tabelaPdf('Alterações e Melhorias', [
          'Situação Contábil', 'Data Conclusão', 'Ref. Gabarito', 'Revisão', 'Classificação',
          'Códigos Contábeis', 'Motivo / Escopo', 'Horas', 'Custo Mat. Prima', 'Custo Total',
        ], alteracoes.map((item) => [
          item.situacaoContabil, item.dataConclusao ? formatarDataRelatorioBR(item.dataConclusao) : '-',
          item.referencia, item.revisao, item.classificacao, item.codigoContabil, item.motivo,
          horasPdf(item.horasTotal), moedaPdf(item.custoMaterial), moedaPdf(item.valorTotal),
        ]))}
        ${tabelaPdf('Projetos Infraestrutura', [
          'Situação Contábil', 'Status Atual', 'Data Conclusão', 'Referência', 'Título',
          'Horas Projeto', 'Horas Cadastro', 'Horas Montagem', 'Horas Totais',
          'Custo Material', 'Custo Mão de Obra', 'Valor Imobilizado',
        ], infraestrutura.map((item) => [
          item.situacaoContabil, item.statusAtual, item.dataConclusao ? formatarDataRelatorioBR(item.dataConclusao) : '-',
          item.referencia, item.titulo, horasPdf(item.horasProjeto), horasPdf(item.horasCadastro),
          horasPdf(item.horasMontagem), horasPdf(item.horasTotal), moedaPdf(item.custoMaterial),
          moedaPdf(item.custoMaoObra), moedaPdf(item.valorTotal),
        ]))}
      </body></html>
    `;
    const iframe = document.createElement('iframe');
    iframe.style.position = 'absolute';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);
    const documentFrame = iframe.contentWindow?.document;
    if (!documentFrame) {
      document.body.removeChild(iframe);
      toast.error('Não foi possível preparar a impressão do fechamento contábil.');
      return;
    }
    iframe.onload = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 3000);
    };
    documentFrame.open();
    documentFrame.write(html);
    documentFrame.close();
  };

  const exportarPDF = () => {
    if (filtroRel.fonteDados === 'fechamento') {
      exportarFechamentoPDF();
      return;
    }
    try {
      const dados = processarDadosRelatorio();
      if (dados.length === 0) {
        toast.error('Nenhum dado encontrado com os filtros selecionados.', { icon: '🔍' });
        return;
      }

      const temColunaSelecionada = filtroRel.fonteDados === 'gabaritos'
        ? Object.values(colunasBase).some(Boolean)
        : Object.values(colunasAlt).some(Boolean);
      if (!temColunaSelecionada) {
        toast.error('Selecione ao menos uma coluna para gerar o PDF.');
        return;
      }

      const titulo = tituloRelatorio.trim() !== '' ? tituloRelatorio : (filtroRel.fonteDados === 'gabaritos' ? 'Inventário de Gabaritos' : 'Histórico de Alterações');

      let cabecalhoHtml = '<tr>';
      let linhasHtml = '';
      const colunasAtivas = filtroRel.fonteDados === 'gabaritos' ? colunasBase : colunasAlt;
      const quantidadeColunas = Object.values(colunasAtivas).filter(Boolean).length;
      const orientacaoPdf = quantidadeColunas > 8 ? 'landscape' : 'portrait';
      const celula = (valor: unknown, alinhamento = '') =>
        `<td${alinhamento ? ` style="text-align:${alinhamento};"` : ''}>${escaparHtml(String(valor ?? '-'))}</td>`;
      const cabecalho = (ativo: boolean, texto: string, alinhamento = '') => {
        if (ativo) cabecalhoHtml += `<th${alinhamento ? ` style="text-align:${alinhamento};"` : ''}>${texto}</th>`;
      };

      if (filtroRel.fonteDados === 'gabaritos') {
        cabecalho(colunasBase.miniatura, 'Foto / Miniatura', 'center');
        cabecalho(colunasBase.referencia, 'Referência');
        cabecalho(colunasBase.nome, 'Dispositivo');
        cabecalho(colunasBase.conjunto, 'Aplicação');
        cabecalho(colunasBase.refConjunto, 'Ref. Aplicação');
        cabecalho(colunasBase.modeloMaquina, 'Modelo Máquina');
        cabecalho(colunasBase.codigoContabil, 'Códigos Contábeis');
        cabecalho(colunasBase.tamanho, 'Tamanho', 'center');
        cabecalho(colunasBase.qtd, 'Quantidades', 'center');
        cabecalho(colunasBase.horasProjeto, 'Horas Projeto', 'center');
        cabecalho(colunasBase.horasCadastro, 'Horas Cadastro', 'center');
        cabecalho(colunasBase.horasMontagem, 'Horas Montagem', 'center');
        cabecalho(colunasBase.horasTotal, 'Horas Totais', 'center');
        cabecalho(colunasBase.custo, 'Custo Mat. Prima', 'right');
        cabecalho(colunasBase.custoMaoObra, 'Custo Mão de Obra', 'right');
        cabecalho(colunasBase.valor, 'Valor Final', 'right');
        cabecalho(colunasBase.status, 'Status', 'center');
        cabecalho(colunasBase.dataCriacao, 'Data Criação', 'center');
        cabecalho(colunasBase.dataConclusao, 'Data Conclusão', 'center');

        linhasHtml = dados.map(g => {
          let row = '<tr>';
          if (colunasBase.miniatura) {
            const foto = g.miniatura_disp || g.miniatura_conj;
            row += `<td style="text-align:center;">${foto ? `<img src="${escaparHtml(foto)}" alt="" style="max-width:64px;max-height:44px;object-fit:contain;">` : '-'}</td>`;
          }
          if (colunasBase.referencia) row += celula(g.referencia);
          if (colunasBase.nome) row += celula(g.nome);
          if (colunasBase.conjunto) row += celula(g.conjunto);
          if (colunasBase.refConjunto) row += celula(g.refConjunto);
          if (colunasBase.modeloMaquina) row += celula(g.modeloMaquina);
          if (colunasBase.codigoContabil) row += celula(parseCodigosContabeis(g.codigoContabil).join(', '));
          if (colunasBase.tamanho) row += celula(g.tamanho, 'center');
          if (colunasBase.qtd) row += celula(g.qtd, 'center');
          if (colunasBase.horasProjeto) row += celula(`${Number(g.horasProjeto) || 0}h`, 'center');
          if (colunasBase.horasCadastro) row += celula(`${Number(g.horasCadastro) || 0}h`, 'center');
          if (colunasBase.horasMontagem) row += celula(`${Number(g.horasMontagem) || 0}h`, 'center');
          if (colunasBase.horasTotal) row += celula(`${Number(g.horasTotal) || 0}h`, 'center');
          if (colunasBase.custo) row += celula(`R$ ${(Number(g.custoTransformacao) || 0).toFixed(2)}`, 'right');
          if (colunasBase.custoMaoObra) row += celula(`R$ ${(Number(g.custoExecucao) || 0).toFixed(2)}`, 'right');
          if (colunasBase.valor) row += celula(`R$ ${(Number(g.valorTotal) || 0).toFixed(2)}`, 'right');
          if (colunasBase.status) row += `<td style="text-align:center;"><span class="badge-status">${escaparHtml(g.status || '-')}</span></td>`;
          if (colunasBase.dataCriacao) row += celula(formatarDataRelatorioBR(g.data));
          if (colunasBase.dataConclusao) row += celula(formatarDataRelatorioBR(g.dataConclusao));
          row += '</tr>';
          return row;
        }).join('');

      } else {
        cabecalho(colunasAlt.gabarito, 'Gabarito / Ref.');
        cabecalho(colunasAlt.modeloMaquina, 'Modelo Máquina');
        cabecalho(colunasAlt.codigoContabil, 'Códigos Contábeis');
        cabecalho(colunasAlt.revisao, 'Revisão', 'center');
        cabecalho(colunasAlt.classificacao, 'Classificação');
        cabecalho(colunasAlt.motivo, 'Motivo / Escopo');
        cabecalho(colunasAlt.dataSolicitacao, 'Data Solicitação', 'center');
        cabecalho(colunasAlt.horas, 'Horas', 'center');
        cabecalho(colunasAlt.custo, 'Custo Mat. Prima', 'right');
        cabecalho(colunasAlt.custoTotal, 'Custo Total', 'right');
        cabecalho(colunasAlt.status, 'Status', 'center');
        cabecalho(colunasAlt.dataConclusao, 'Data Conclusão', 'center');

        linhasHtml = dados.map(alt => {
          let row = '<tr>';
          if (colunasAlt.gabarito) row += celula(alt.gabaritoOriginal?.referencia);
          if (colunasAlt.modeloMaquina) row += celula(alt.gabaritoOriginal?.modeloMaquina);
          if (colunasAlt.codigoContabil) row += celula(parseCodigosContabeis(alt.gabaritoOriginal?.codigoContabil).join(', '));
          if (colunasAlt.revisao) row += celula(alt.revisao, 'center');
          if (colunasAlt.classificacao) row += celula(alt.tipo_classificacao);
          if (colunasAlt.motivo) row += celula(alt.motivo);
          if (colunasAlt.dataSolicitacao) row += celula(formatarDataRelatorioBR(alt.data), 'center');
          if (colunasAlt.horas) row += celula(`${Number(alt.horas) || 0}h`, 'center');
          if (colunasAlt.custo) row += celula(`R$ ${(Number(alt.mp_custo_transformacao) || 0).toFixed(2)}`, 'right');
          if (colunasAlt.custoTotal) row += celula(`R$ ${(Number(alt.custo_total_alteracao) || 0).toFixed(2)}`, 'right');
          if (colunasAlt.status) row += `<td style="text-align:center;"><span class="badge-status">${escaparHtml(alt.status || '-')}</span></td>`;
          if (colunasAlt.dataConclusao) row += celula(formatarDataRelatorioBR(alt.data_conclusao), 'center');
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
                @page { size: ${orientacaoPdf}; margin: 10mm; }
                body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 20px; font-size: 11px; }
                .header { border-bottom: 3px solid #3b82f6; padding-bottom: 15px; margin-bottom: 25px; }
                h1 { color: #0f172a; margin: 0 0 5px 0; font-size: 26px; text-transform: uppercase; letter-spacing: 1px; }
                .meta { color: #64748b; font-size: 12px; margin: 0; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: ${quantidadeColunas > 12 ? '8px' : '11px'}; table-layout: auto; }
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

  const adicionarCodigosContabeis = (valores: string[]) => {
    const novosCodigos = parseCodigosContabeis(valores);
    if (novosCodigos.length > 0) {
      setFormData((current: any) => ({
        ...current,
        codigoContabil: parseCodigosContabeis([
          ...parseCodigosContabeis(current.codigoContabil),
          ...novosCodigos,
        ]),
      }));
    }
    setCodigoContabilDraft('');
  };

  const handleSalvarAcao = async () => {
    const salvandoNovaAlteracaoAgora = modalAcao === 'nova_alteracao_global';
    if (salvandoNovaAlteracaoAgora && salvandoNovaAlteracao) return;
    if (salvandoNovaAlteracaoAgora) setSalvandoNovaAlteracao(true);

    try {
      const codigosContabeis = parseCodigosContabeis([
        ...parseCodigosContabeis(formData.codigoContabil),
        codigoContabilDraft,
      ]).join(', ');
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
      const transformacaoNumber = parseDecimalSeguro(formData.custoTransformacao);

      let body: any = {
        nome: formData.nome || '',
        referencia: formData.referencia || '',
        conjunto: formData.conjunto || '',
        ref_conjunto: formData.refConjunto || '',
        modelo_maquina: formData.modeloMaquina || '',
        codigo_contabil: codigosContabeis || null,
        tamanho: formData.tamanho || 'M',
        qtd: Number(formData.qtd) || 1,
        mp_custo_transformacao: transformacaoNumber,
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
        body = {
          motivo: formData.motivo,
          horas: totalHorasRascunho,
          mp_custo_transformacao: formData.mpCustoAlteracao,
          tipo_classificacao: formData.tipo_classificacao,
        };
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

      if (modalAcao === 'nova_alteracao_global' && retornarAoHistoricoAlteracoes) {
        const resultadoAlteracao = await response.json();
        const gabaritosAtualizados = await carregarGabaritos();
        const gabaritoAtualizado = gabaritosAtualizados?.find((gabarito) =>
          String(gabarito.id) === String(formData.gabarito_id)
        );

        if (gabaritoAtualizado) {
          setItemSelecionado(gabaritoAtualizado);
        } else if (itemSelecionado) {
          const novaAlteracao: AlteracaoItem = {
            id: resultadoAlteracao.id,
            gabarito_id: formData.gabarito_id,
            revisao: resultadoAlteracao.revisao || revisaoSugeridaNovaAlteracao || 'Rev 01',
            motivo: formData.motivo || '',
            data: new Date().toISOString().slice(0, 10).split('-').reverse().join('/'),
            status: formData.tipo_classificacao === 'Manutenção' ? 'Iniciado' : 'Projeto',
            horas: Number(resultadoAlteracao.horas ?? totalHorasRascunho),
            mp_custo_transformacao: parseDecimalSeguro(formData.mpCustoAlteracao),
            custo_total_alteracao: Number(resultadoAlteracao.custo_total_alteracao)
              || parseDecimalSeguro(formData.mpCustoAlteracao) + totalHorasRascunho * 60 * 1.4,
            tipo_classificacao: formData.tipo_classificacao || 'Melhoria',
          };
          const itemComAlteracao = {
            ...itemSelecionado,
            listaAlteracoes: [novaAlteracao, ...(itemSelecionado.listaAlteracoes || [])],
          };
          setItemSelecionado(itemComAlteracao);
          setGabaritos((current) => current.map((gabarito) =>
            String(gabarito.id) === String(itemComAlteracao.id) ? itemComAlteracao : gabarito
          ));
        }

        setRetornarAoHistoricoAlteracoes(false);
        setGabaritoAlteracaoBloqueado(false);
        setHorasRascunho({ Projeto: 0, Cadastro: 0, Montagem: 0 });
        setFormDataAlteracaoRascunho(null);
        setModoRascunhoHoras(false);
        setModalAcao('historico_alteracoes');
        toast.success(`Alteração ${resultadoAlteracao.revisao || revisaoSugeridaNovaAlteracao} registrada.`);
        return;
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
        if (modalAcao === 'nova_alteracao_global') {
          setHorasRascunho({ Projeto: 0, Cadastro: 0, Montagem: 0 });
          setFormDataAlteracaoRascunho(null);
          setModoRascunhoHoras(false);
          setGabaritoAlteracaoBloqueado(false);
        }
        setModalAcao(null);
      }

    } catch (error) {
      rastrearErro(`Gravação no Banco (Modal: ${modalAcao})`, error);
    } finally {
      if (salvandoNovaAlteracaoAgora) setSalvandoNovaAlteracao(false);
    }
  };

  const calculoEmTempoReal = () => {
    const h = modalAcao === 'editar' && itemSelecionado
      ? Number(itemSelecionado.horasTotal ?? (Number(itemSelecionado.horasProjeto || 0) + Number(itemSelecionado.horasCadastro || 0) + Number(itemSelecionado.horasMontagem || 0)))
      : 0;
    const transf = parseDecimalSeguro(formData.custoTransformacao);
    const custoExec = 60 * 1.4 * h;
    const total = transf + custoExec;
    return { horas: h, custoExec, total };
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

  const isHoursModal = modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_montagem';
  const isReportBuilder = modalAcao === 'relatorios';

  // Lógica para alternar todos os dados nas colunas
  const handleToggleAllColumns = (e: React.ChangeEvent<HTMLInputElement>) => {
    const isChecked = e.target.checked;
    if (filtroRel.fonteDados === 'gabaritos') {
      setColunasBase({
        miniatura: isChecked,
        referencia: isChecked, nome: isChecked, conjunto: isChecked, refConjunto: isChecked,
        modeloMaquina: isChecked, codigoContabil: isChecked, tamanho: isChecked, qtd: isChecked,
        horasProjeto: isChecked, horasCadastro: isChecked, horasMontagem: isChecked, horasTotal: isChecked,
        custo: isChecked, custoMaoObra: isChecked, valor: isChecked, status: isChecked,
        dataCriacao: isChecked, dataConclusao: isChecked
      });
    } else {
      setColunasAlt({
        gabarito: isChecked, revisao: isChecked, classificacao: isChecked, motivo: isChecked,
        dataSolicitacao: isChecked, horas: isChecked, custo: isChecked, custoTotal: isChecked,
        status: isChecked, dataConclusao: isChecked, modeloMaquina: isChecked, codigoContabil: isChecked
      });
    }
  };

  const isAllColumnsSelected = filtroRel.fonteDados === 'gabaritos'
    ? Object.values(colunasBase).every(Boolean)
    : Object.values(colunasAlt).every(Boolean);
  const opcoesColunasBase: { key: keyof typeof colunasBase; label: string }[] = [
    { key: 'miniatura', label: 'Foto / Miniatura' },
    { key: 'referencia', label: 'Referência' },
    { key: 'nome', label: 'Dispositivo' },
    { key: 'conjunto', label: 'Aplicação' },
    { key: 'refConjunto', label: 'Ref. Aplicação' },
    { key: 'modeloMaquina', label: 'Modelo Máquina' },
    { key: 'codigoContabil', label: 'Códigos Contábeis' },
    { key: 'tamanho', label: 'Tamanho' },
    { key: 'qtd', label: 'Quantidades' },
    { key: 'horasProjeto', label: 'Horas Projeto' },
    { key: 'horasCadastro', label: 'Horas Cadastro' },
    { key: 'horasMontagem', label: 'Horas Montagem' },
    { key: 'horasTotal', label: 'Horas Totais' },
    { key: 'custo', label: 'Custo Mat. Prima' },
    { key: 'custoMaoObra', label: 'Custo Mão de Obra' },
    { key: 'valor', label: 'Valor Final' },
    { key: 'status', label: 'Status' },
    { key: 'dataCriacao', label: 'Data Criação' },
    { key: 'dataConclusao', label: 'Data Conclusão' },
  ];
  const opcoesColunasAlt: { key: keyof typeof colunasAlt; label: string }[] = [
    { key: 'gabarito', label: 'Gabarito / Ref.' },
    { key: 'modeloMaquina', label: 'Modelo Máquina' },
    { key: 'codigoContabil', label: 'Códigos Contábeis' },
    { key: 'revisao', label: 'Revisão' },
    { key: 'classificacao', label: 'Classificação' },
    { key: 'motivo', label: 'Motivo / Escopo' },
    { key: 'dataSolicitacao', label: 'Data Solicitação' },
    { key: 'horas', label: 'Horas' },
    { key: 'custo', label: 'Custo Mat. Prima' },
    { key: 'custoTotal', label: 'Custo Total' },
    { key: 'status', label: 'Status' },
    { key: 'dataConclusao', label: 'Data Conclusão' },
  ];
  const statusDisponiveisRelatorio = filtroRel.fonteDados === 'gabaritos'
    ? ['Projeto', 'Fabricação', 'Tryout', 'Concluído']
    : ['Projeto', 'Iniciado', 'Fabricação', 'Tryout', 'Concluído'];

  if (carregando) {
    return <div className="p-5 text-center fw-bold text-muted">Carregando inventário...</div>;
  }

  const isManutencao = alteracaoSelecionada?.tipo_classificacao === 'Manutenção';
  const stepsAlt = isManutencao ? ['Iniciado', 'Em Execução', 'Concluído'] : ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
  const currentStatusAlt = alteracaoSelecionada?.status || (isManutencao ? 'Iniciado' : 'Projeto');
  let currentIndexAlt = stepsAlt.indexOf(currentStatusAlt);
  if (currentIndexAlt === -1) currentIndexAlt = 0;
  const gabaritoNovaAlteracao = gabaritos.find((gabarito) => String(gabarito.id) === String(formData.gabarito_id))
    || (itemSelecionado && String(itemSelecionado.id) === String(formData.gabarito_id) ? itemSelecionado : null);
  const ehManutencaoNovaAlteracao = formData.tipo_classificacao === 'Manutenção';
  const quantidadeAlteracoesDaClassificacao = (gabaritoNovaAlteracao?.listaAlteracoes || []).filter((alteracao) =>
    ehManutencaoNovaAlteracao
      ? alteracao.tipo_classificacao === 'Manutenção'
      : alteracao.tipo_classificacao === 'Melhoria' || !alteracao.tipo_classificacao
  ).length;
  const revisaoSugeridaNovaAlteracao = gabaritoNovaAlteracao
    ? `${ehManutencaoNovaAlteracao ? 'Mnt' : 'Rev'} ${String(quantidadeAlteracoesDaClassificacao + 1).padStart(2, '0')}`
    : '';

  return (
    <>
      <style>{`
        .gabaritos-sort-trigger {
          transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
        }
        .gabaritos-sort-trigger:not(.is-active):hover {
          background: #f8fafc !important;
          border-color: #cbd5e1 !important;
        }
        .gabaritos-sort-option {
          width: 100%;
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 8px 10px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          color: #334155;
          font-size: 13px;
          text-align: left;
          cursor: pointer;
          transition: background-color 0.12s ease, color 0.12s ease;
        }
        .gabaritos-sort-option:not(.is-selected):hover {
          background: #f1f5f9;
        }
        .gabaritos-sort-option.is-selected {
          background: #eff6ff;
          color: #1d4ed8;
          font-weight: 600;
        }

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
        onContextMenu={(event) => showContextMenu(event, [
          { sectionTitle: 'Inventário de Gabaritos' },
          { label: '+ Novo Gabarito', icon: <i className="bi bi-plus-lg" />, onClick: () => abrirModalAcao('novo') },
          { label: 'Nova Alteração', icon: <i className="bi bi-tools" />, onClick: () => abrirModalAcao('nova_alteracao_global') },
          { label: 'Emitir Relatório', icon: <i className="bi bi-printer" />, onClick: () => abrirModalAcao('relatorios') },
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div className="position-relative" style={{ flex: 1, minWidth: 0 }}>
              <i className="bi bi-search position-absolute" style={{ top: '50%', left: '14px', transform: 'translateY(-50%)', color: '#475569' }}></i>
              <input
                type="text"
                className="form-control hc-search-input shadow-none rounded-3"
                placeholder="Pesquisar por referência, dispositivo, aplicação, máquina ou status..."
                style={{
                  height: '38px',
                  boxSizing: 'border-box',
                  paddingLeft: '42px',
                  paddingRight: termoBusca ? '105px' : '16px',
                  paddingTop: '0',
                  paddingBottom: '0',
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
            {abaAtiva === 'base' && (
              <>
                <button
                  ref={sortButtonRef}
                  type="button"
                  className={`gabaritos-sort-trigger${ordemSequencia !== 'default' ? ' is-active' : ''}`}
                  aria-haspopup="menu"
                  aria-expanded={sortMenuOpen}
                  onClick={() => {
                    if (!sortMenuOpen) setSortMenuPosition(null);
                    setSortMenuOpen(!sortMenuOpen);
                  }}
                  onContextMenu={(event) => event.stopPropagation()}
                  style={{
                    height: '38px',
                    padding: '0 12px',
                    borderRadius: '10px',
                    background: ordemSequencia !== 'default' ? '#eff6ff' : '#ffffff',
                    border: `1px solid ${ordemSequencia !== 'default' ? '#bfdbfe' : '#e2e8f0'}`,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    fontSize: '13px',
                    color: ordemSequencia !== 'default' ? '#1d4ed8' : '#334155',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  <i className="bi bi-arrow-down-up" style={{ color: '#64748b' }} aria-hidden="true"></i>
                  <span style={{ color: '#64748b', fontWeight: 500 }}>Ordenar:</span>
                  <strong style={{ color: ordemSequencia !== 'default' ? '#1d4ed8' : '#0f172a', fontWeight: 600 }}>
                    {ordemSequencia === 'asc' ? 'Crescente' : ordemSequencia === 'desc' ? 'Decrescente' : 'Padrão'}
                  </strong>
                  <i
                    className="bi bi-chevron-down"
                    style={{
                      color: '#64748b',
                      transition: 'transform 0.18s ease',
                      transform: sortMenuOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    }}
                    aria-hidden="true"
                  ></i>
                </button>
                {sortMenuOpen && createPortal(
                  <div
                    ref={sortMenuRef}
                    role="menu"
                    onContextMenu={(event) => event.stopPropagation()}
                    style={{
                      position: 'fixed',
                      top: sortMenuPosition?.top ?? 0,
                      right: sortMenuPosition?.right ?? 12,
                      zIndex: 9999,
                      minWidth: '210px',
                      padding: '6px',
                      border: '1px solid #e2e8f0',
                      borderRadius: '12px',
                      background: '#ffffff',
                      boxShadow: '0 10px 25px rgba(15, 23, 42, 0.12)',
                      visibility: sortMenuPosition ? 'visible' : 'hidden',
                    }}
                  >
                    {([
                      { value: 'default', label: 'Padrão' },
                      { value: 'asc', label: 'Crescente' },
                      { value: 'desc', label: 'Decrescente' },
                    ] as const).map(option => {
                      const isSelected = ordemSequencia === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isSelected}
                          className={`gabaritos-sort-option${isSelected ? ' is-selected' : ''}`}
                          onClick={() => {
                            setOrdemSequencia(option.value);
                            setSortMenuOpen(false);
                          }}
                        >
                          <span>{option.label}</span>
                          {isSelected && <span aria-hidden="true">✓</span>}
                        </button>
                      );
                    })}
                  </div>,
                  document.body,
                )}
              </>
            )}
          </div>
          <div
            style={{
              display: 'flex',
              flexWrap: 'nowrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '8px',
              paddingTop: '10px',
              borderTop: '1px solid #cbd5e1',
              minWidth: 0,
              overflowX: 'auto',
              overflowY: 'hidden',
            }}
          >
            <div className="d-flex align-items-center gap-2 flex-shrink-0" style={{ flexWrap: 'nowrap' }}>
              <SlidingTabs
                value={abaAtiva}
                onChange={(value) => {
                  setAbaAtiva(value);
                  setSortMenuOpen(false);
                }}
                options={opcoesAbaPrincipal}
              />
              <SlidingTabs
                value={abaAtiva === 'base' ? statusFiltro : statusFiltroAlt}
                onChange={(val) => abaAtiva === 'base' ? setStatusFiltro(val) : setStatusFiltroAlt(val)}
                options={abaAtiva === 'base' ? opcoesFiltroStatusBase : opcoesFiltroStatusAlt}
              />
            </div>
            <div className="d-flex flex-nowrap align-items-center gap-3 ms-auto" style={{ flexShrink: 0 }}>
              {(termoBusca || ordemSequencia !== 'default' || (abaAtiva === 'base' ? statusFiltro !== 'Todos' : statusFiltroAlt !== 'Todos')) && (
                <button
                  type="button"
                  className="btn btn-sm p-0 border-0 bg-transparent fw-bold"
                  style={{ color: '#1d4ed8', fontSize: '0.8rem' }}
                  onClick={() => {
                    setTermoBusca('');
                    setStatusFiltro('Todos');
                    setStatusFiltroAlt('Todos');
                    setOrdemSequencia('default');
                  }}
                >
                  <i className="bi bi-arrow-counterclockwise me-1"></i>Limpar filtros
                </button>
              )}
              <div className="small fw-bold tabular-nums text-nowrap" style={{ color: '#334155' }}>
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
                  const totalHorasItem = Number(item.horasTotal ?? ((item.horasProjeto || 0) + (item.horasCadastro || 0) + (item.horasMontagem || 0)));

                  return (
                    <div
                      key={item.id}
                      className="rounded-4 hc-row-card flex-shrink-0"
                      style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                      onClick={(e) => abrirModalAcao('painel', item, e)}
                      onContextMenu={(event) => abrirMenuGabarito(event, item)}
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
                          {parseCodigosContabeis(item.codigoContabil).length > 0 && (
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                              {parseCodigosContabeis(item.codigoContabil).map(codigo => (
                                <span
                                  key={codigo}
                                  style={{
                                    padding: '1px 6px',
                                    borderRadius: '6px',
                                    background: '#eff6ff',
                                    border: '1px solid #bfdbfe',
                                    color: '#1d4ed8',
                                    fontSize: '10px',
                                    fontWeight: 600,
                                  }}
                                >
                                  {codigo}
                                </span>
                              ))}
                            </div>
                          )}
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
          onClose={fecharModalAcao}
          className={`card border-0 shadow-lg d-flex flex-column overflow-hidden ${isHoursModal ? 'app-hours-modal-dialog' : ''} ${modalAcao === 'painel' ? 'unified-management-modal' : ''} ${modalAcao === 'nova_alteracao_global' ? 'alt-modal-dialog' : ''}`}
          style={{
            width: modalAcao === 'relatorios'
              ? 'min(95vw, 1140px)'
              : `min(94vw, ${modalAcao === 'nova_alteracao_global' ? '1060px' : modalAcao === 'painel_alteracao' ? '960px' : (modalAcao === 'status' || modalAcao === 'editar_alteracao') ? '800px' : isHoursModal ? '940px' : (modalAcao === 'detalhes' || modalAcao === 'detalhes_alteracao' || modalAcao === 'novo' || modalAcao === 'editar' || modalAcao === 'painel' || modalAcao === 'historico_alteracoes') ? '1100px' : '500px'})`,
            maxWidth: modalAcao === 'relatorios' ? '1140px' : modalAcao === 'nova_alteracao_global' ? '1060px' : modalAcao === 'painel_alteracao' ? '960px' : (modalAcao === 'status' || modalAcao === 'editar_alteracao') ? '800px' : isHoursModal ? '940px' : (modalAcao === 'detalhes' || modalAcao === 'detalhes_alteracao' || modalAcao === 'novo' || modalAcao === 'editar' || modalAcao === 'painel' || modalAcao === 'historico_alteracoes') ? '1100px' : '500px',
            maxHeight: 'calc(100dvh - 32px)',
            height: modalAcao === 'relatorios' ? 'min(90dvh, 720px)' : undefined,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            borderRadius: isHoursModal ? '20px' : '16px',
            animation: 'slideDownControl 0.2s ease-out',
          }}
        >
          {modalAcao && (
            <>
              <div
                className={
                  modalAcao === 'painel'
                    ? 'app-modal-header bg-white border-b border-slate-200/80 flex items-center justify-between shrink-0 rounded-t-2xl'
                    : modalAcao === 'relatorios'
                      ? 'app-modal-header card-header report-builder-modal-header'
                    : 'app-modal-header card-header bg-white py-3 px-4 px-md-5 border-bottom d-flex justify-content-between align-items-center flex-shrink-0'
                }
                style={
                  modalAcao === 'painel'
                    ? {
                        padding: '14px 20px',
                        backgroundColor: '#ffffff',
                        borderBottom: '1px solid #e2e8f0',
                        borderTopLeftRadius: '16px',
                        borderTopRightRadius: '16px',
                        flexShrink: 0,
                      }
                    : modalAcao === 'relatorios'
                      ? {
                          padding: '12px 20px',
                          backgroundColor: '#ffffff',
                          borderBottom: '1px solid #e2e8f0',
                          borderTopLeftRadius: '16px',
                          borderTopRightRadius: '16px',
                          flexShrink: 0,
                        }
                    : {
                        borderTopLeftRadius: isHoursModal ? '20px' : '16px',
                        borderTopRightRadius: isHoursModal ? '20px' : '16px',
                        flexShrink: 0,
                      }
                }
              >
                <div className="d-flex align-items-center flex-grow-1 min-w-0 me-3">
                  {isSubModal && (
                    <button
                      type="button"
                      className={`btn btn-light rounded-circle me-3 d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light flex-shrink-0${isHoursModal ? ' horas-modal-header-action' : ''}${modalAcao === 'detalhes' ? ' gabarito-cost-header-btn' : ''}`}
                      onClick={handleVoltar}
                      style={{ width: '36px', height: '36px' }}
                      title="Voltar para tela anterior"
                    >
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
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                      <div style={{ width: '40px', height: '40px', borderRadius: '10px', background: '#fefce8', border: '1px solid #fde68a', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ca8a04', flexShrink: 0 }}>
                        <i className="bi bi-tools" style={{ fontSize: '1.05rem' }}></i>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <h5 style={{ margin: 0, color: '#0f172a', fontSize: '1.12rem', fontWeight: 800, letterSpacing: '-0.02em' }}>Gestão da Alteração</h5>
                          <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 9px', borderRadius: '999px', background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', fontSize: '11px', fontWeight: 700 }}>
                            {alteracaoSelecionada.revisao}
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'center', padding: '3px 9px', borderRadius: '999px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '11px', fontWeight: 700 }}>
                            {alteracaoSelecionada.status || 'Iniciado'}
                          </span>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', color: '#64748b', fontSize: '12px' }}>
                          <button
                            type="button"
                            title="Clique para copiar referência"
                            onClick={() => copiarReferencia(itemSelecionado.referencia)}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: 0, border: 0, background: 'transparent', color: '#475569', fontSize: '12px', fontWeight: 600, cursor: 'pointer' }}
                          >
                            <i className="bi bi-upc" style={{ color: '#ca8a04' }}></i>
                            <span>{itemSelecionado.referencia}</span>
                            <i className="bi bi-copy" style={{ color: '#94a3b8', fontSize: '10px' }}></i>
                          </button>
                          <span style={{ color: '#cbd5e1' }}>·</span>
                          <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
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
                  ) : modalAcao === 'relatorios' ? (
                    <div className="report-builder-header-content">
                      <div className="report-builder-header-icon">
                        <i className="bi bi-file-earmark-bar-graph" aria-hidden="true"></i>
                      </div>
                      <div>
                        <h5>Construtor de Relatórios Customizados</h5>
                        <p>Monte seu relatório dinamicamente escolhendo filtros e colunas.</p>
                      </div>
                    </div>
                  ) : modalAcao === 'detalhes' && itemSelecionado ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '10px',
                          background: '#f0fdf4',
                          border: '1px solid #bbf7d0',
                          color: '#15803d',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0,
                        }}
                      >
                        <i className="bi bi-bar-chart-steps" style={{ fontSize: '1.1rem', lineHeight: 1 }}></i>
                      </div>
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <h5 className="mb-0 fw-bold text-truncate" style={{ color: '#0f172a', fontSize: '1.12rem', letterSpacing: '-0.015em' }}>
                          Detalhamento e Relatório de Custos Base
                        </h5>
                        <div className="text-truncate" style={{ color: '#64748b', fontSize: '0.82rem', fontWeight: 500, marginTop: '2px' }}>
                          {itemSelecionado.referencia?.trim() ? `${itemSelecionado.referencia.trim()} · ` : ''}{itemSelecionado.nome || 'Dispositivo sem nome cadastrado'}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <h5 className="fw-bold text-dark mb-0 d-flex align-items-center" style={{ fontSize: '1.25rem' }}>
                        {modalAcao === 'nova_alteracao_global' && <><i className="bi bi-tools me-2 text-warning"></i> Registrar Nova Alteração Geral</>}
                        {modalAcao === 'historico_alteracoes' && <><i className="bi bi-clock-history me-2 text-warning"></i> Histórico de Alterações e Melhorias</>}
                        {modalAcao === 'status' && <><i className="bi bi-check2-circle me-2 text-success"></i> Atualizar Etapa {formData.isContextoAlteracao ? 'da Alteração' : 'do Projeto'}</>}
                        {modalAcao === 'detalhes_alteracao' && <><i className="bi bi-bar-chart-steps me-2 text-info"></i> Detalhamento e Relatório de Custos da Solicitação</>}
                        {modalAcao === 'editar_alteracao' && <><i className="bi bi-pencil-square me-2 text-primary"></i> Editar Solicitação</>}
                        {modalAcao === 'excluir_alteracao' && <><i className="bi bi-trash-fill me-2 text-danger"></i> Excluir Solicitação</>}
                        {modalAcao === 'excluir_gabarito' && <><i className="bi bi-trash-fill me-2 text-danger"></i> Excluir Gabarito Base</>}
                        {modalAcao === 'horas_projeto' && <><i className="bi bi-rulers me-2 text-primary"></i> Apontamento de Horas (Projeto)</>}
                        {modalAcao === 'horas_cadastro' && <><i className="bi bi-keyboard me-2 text-secondary"></i> Apontamento de Horas (Cadastro)</>}
                        {modalAcao === 'horas_montagem' && <><i className="bi bi-fire me-2 text-danger"></i> Apontamento de Horas (Montagem)</>}
                      </h5>
                      {(modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao') && <div className="text-muted mt-1">{itemSelecionado?.referencia} - {alteracaoSelecionada?.revisao}</div>}
                      {modalAcao !== 'nova_alteracao_global' && modalAcao !== 'editar_alteracao' && modalAcao !== 'excluir_alteracao' && modalAcao !== 'excluir_gabarito' && <div className="text-muted mt-1">{modoRascunhoHoras && isHoursModal ? 'Rascunho da nova alteração' : `${itemSelecionado?.referencia || ''} - ${itemSelecionado?.nome || ''}`}</div>}
                      {modalAcao === 'nova_alteracao_global' && <div className="text-muted mt-1">Vincule uma alteração a um gabarito existente.</div>}
                    </div>
                  )}
                </div>
                <button type="button" className={`btn-close flex-shrink-0${modalAcao === 'nova_alteracao_global' ? ' alt-modal-close' : ''}${isHoursModal ? ' horas-modal-header-action' : ''}${modalAcao === 'detalhes' ? ' gabarito-cost-close-btn' : ''}`} onClick={fecharModalAcao} style={{ cursor: 'pointer' }} aria-label="Fechar modal"></button>
              </div>

              <div
                className={
                  modalAcao === 'painel'
                    ? 'app-modal-body app-modal-scroll um-panel-body'
                    : (modalAcao === 'novo' || modalAcao === 'editar')
                      ? 'app-modal-body app-modal-scroll p-4 p-md-5 overflow-y-auto custom-scrollbar'
                      : `app-modal-body app-modal-scroll card-body ${modalAcao === 'nova_alteracao_global' ? 'gabarito-alteracao-modal-body' : isHoursModal ? 'app-hours-modal-body p-3 p-md-4' : 'p-3'} ${isReportBuilder ? 'accounting-report-body' : ''} bg-light custom-scrollbar`
                }
                style={{
                  position: 'relative',
                  zIndex: 20,
                  padding: isReportBuilder ? '14px 20px' : modalAcao === 'painel' ? '16px 20px' : modalAcao === 'detalhes' ? '18px 20px' : modalAcao === 'nova_alteracao_global' ? '20px 24px' : modalAcao === 'painel_alteracao' ? '16px' : undefined,
                  backgroundColor: (modalAcao === 'painel' || modalAcao === 'novo' || modalAcao === 'editar' || modalAcao === 'detalhes') ? '#f8fafc' : undefined,
                  flex: '1 1 auto',
                  minHeight: 0,
                  display: isReportBuilder ? 'grid' : undefined,
                  gridTemplateColumns: isReportBuilder ? '320px minmax(0, 1fr)' : undefined,
                  gap: isReportBuilder ? '16px' : undefined,
                  overflow: isReportBuilder ? 'hidden' : undefined,
                  overflowY: modalAcao === 'nova_alteracao_global' || isReportBuilder ? 'hidden' : 'auto',
                }}
              >

                {/* 1. MODAL: RELATÓRIOS CONSTRUTOR ADAPTATIVO */}
                {modalAcao === 'relatorios' && (
                  <div className="accounting-report-layout">

                    <div className="accounting-report-config">
                      <div>
                        <div className="report-builder-card bg-white rounded-4 shadow-sm border d-flex flex-column">
                          <div className="report-builder-section-heading">
                            <span className="report-builder-section-icon"><i className="bi bi-funnel-fill" aria-hidden="true"></i></span>
                            <span>ORIGEM E CONFIGURAÇÃO</span>
                          </div>

                          <div>
                            <label className="report-builder-field-label">Título do Documento</label>
                            <input
                              type="text"
                              className="form-control report-builder-input shadow-none border-secondary border-opacity-25 rounded-3"
                              placeholder="Ex: Relatório de Custos Q3"
                              value={tituloRelatorio}
                              onChange={e => {
                                setTituloRelatorio(e.target.value);
                                setTituloRelatorioEditado(true);
                              }}
                            />
                          </div>

                          <div className="mt-2">
                            <label className="report-builder-field-label">Base de Dados</label>
                            <div
                              className={`report-builder-database-option${filtroRel.fonteDados === 'gabaritos' ? ' is-active' : ''}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => {
                                setFiltroRel((current) => ({ ...current, fonteDados: 'gabaritos', status: '' }));
                                setDropdownAberto(false);
                              }}
                            >
                              <div className="report-builder-database-option-label"><i className="bi bi-box" aria-hidden="true"></i><span>Inventário Geral</span></div>
                            </div>

                            <div
                              className={`report-builder-database-option${filtroRel.fonteDados === 'alteracoes' ? ' is-active' : ''}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => {
                                setFiltroRel((current) => ({ ...current, fonteDados: 'alteracoes', status: '' }));
                                setDropdownAberto(false);
                              }}
                            >
                              <div className="report-builder-database-option-label"><i className="bi bi-tools" aria-hidden="true"></i><span>Histórico Manutenções</span></div>
                            </div>

                            <div
                              className={`report-builder-database-option${filtroRel.fonteDados === 'fechamento' ? ' is-active' : ''}`}
                              style={{ cursor: 'pointer' }}
                              onClick={() => {
                                setFiltroRel((current) => ({ ...current, fonteDados: 'fechamento', status: '' }));
                                setDropdownAberto(false);
                              }}
                            >
                              <div className="report-builder-database-option-label"><i className="bi bi-journal-check" aria-hidden="true"></i><span>Fechamento Contábil (Mensal)</span></div>
                            </div>
                          </div>

                          {filtroRel.fonteDados !== 'fechamento' && (
                            <div className="report-builder-left-filters">
                              <div>
                                <label className="report-builder-field-label">Data Mínima</label>
                                <div className="d-flex align-items-center gap-2">
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <DatePickerField
                                      value={filtroRel.dataInicio}
                                      onChange={(value) => setFiltroRel((current) => ({ ...current, dataInicio: value }))}
                                      allowClear={false}
                                      placeholder="dd/mm/aaaa"
                                    />
                                  </div>
                                  {filtroRel.dataInicio && (
                                    <button
                                      type="button"
                                      aria-label="Limpar data mínima"
                                      title="Limpar data"
                                      className="btn btn-light border d-flex align-items-center justify-content-center"
                                      style={{ width: '36px', height: '36px', borderRadius: '9px', flexShrink: 0, color: '#64748b' }}
                                      onClick={() => setFiltroRel((current) => ({ ...current, dataInicio: '' }))}
                                    >
                                      <i className="bi bi-x-lg" style={{ fontSize: '12px' }} />
                                    </button>
                                  )}
                                </div>
                              </div>

                              <div>
                                <label className="report-builder-field-label">Apenas do Item</label>
                                <SmartPopover isOpen={dropdownAberto} onClose={() => setDropdownAberto(false)} matchWidth={true} trigger={
                                  <div className="position-relative w-100">
                                    <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                                    <input
                                      type="text"
                                      className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 ${dropdownAberto ? 'focus-active' : ''}`}
                                      style={{ paddingLeft: '35px', height: '36px' }}
                                      placeholder="Buscar por referência, nome, modelo ou código..."
                                      tabIndex={0}
                                      value={buscaGabaritoModal}
                                      onChange={(event) => {
                                        setBuscaGabaritoModal(event.target.value);
                                        setDropdownAberto(true);
                                        setShowDatePicker(false);
                                        setFiltroRel((current) => ({ ...current, gabaritoId: '' }));
                                      }}
                                      onFocus={() => {
                                        setDropdownAberto(true);
                                        setShowDatePicker(false);
                                      }}
                                    />
                                  </div>
                                }>
                                  <div className="bg-white border border-secondary border-opacity-25 rounded-3 shadow-lg custom-scrollbar py-1" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                    {gabaritosFiltradosModal.map((gabarito) => {
                                      const isSelected = filtroRel.gabaritoId === gabarito.id;
                                      return (
                                        <div
                                          key={gabarito.id}
                                          className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`}
                                          onClick={() => {
                                            setFiltroRel((current) => ({ ...current, gabaritoId: gabarito.id }));
                                            setBuscaGabaritoModal(gabarito.referencia);
                                            setDropdownAberto(false);
                                          }}
                                        >
                                          {gabarito.referencia}
                                        </div>
                                      );
                                    })}
                                    {gabaritosFiltradosModal.length === 0 && (
                                      <div className="p-3 text-muted small text-center">Nenhum encontrado.</div>
                                    )}
                                  </div>
                                </SmartPopover>
                              </div>
                            </div>
                          )}

                          {filtroRel.fonteDados === 'fechamento' && (
                            <div className="accounting-report-setup">
                              <div>
                                <div className="report-builder-field-label">Competência</div>
                                <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '8px' }}>
                                  <FormCustomSelect
                                    id="fechamento-mes"
                                    options={meses.map((mes, index) => ({ value: String(index + 1), label: mes }))}
                                    value={String(competenciaMes)}
                                    onChange={(value) => setCompetenciaMes(Number(value))}
                                    placeholder="Mês"
                                  />
                                  <FormCustomSelect
                                    id="fechamento-ano"
                                    options={Array.from({ length: 11 }, (_, index) => {
                                      const year = new Date().getFullYear() - 10 + index;
                                      return { value: String(year), label: String(year) };
                                    })}
                                    value={String(competenciaAno)}
                                    onChange={(value) => setCompetenciaAno(Number(value))}
                                    placeholder="Ano"
                                  />
                                </div>
                              </div>

                              <div>
                                <div className="report-builder-field-label">Escopo do Fechamento</div>
                                <div className="accounting-report-scope-grid">
                                  {[
                                    { key: 'gabaritosConcluidos', label: 'Concluídos', count: contagemEscopoFechamento.gabaritosConcluidos },
                                    { key: 'gabaritosParciais', label: 'Parciais', count: contagemEscopoFechamento.gabaritosParciais },
                                    { key: 'alteracoes', label: 'Alterações', count: contagemEscopoFechamento.alteracoes },
                                    { key: 'infraestrutura', label: 'Infraestrutura', count: contagemEscopoFechamento.infraestrutura },
                                  ].map((option) => (
                                    <label key={option.key} className="accounting-report-scope-row">
                                      <span className="d-flex align-items-center gap-2">
                                        <ReportCheckbox
                                          checked={escopoFechamento[option.key as keyof typeof escopoFechamento]}
                                          onChange={(event) => setEscopoFechamento((current) => ({
                                            ...current,
                                            [option.key]: event.target.checked,
                                          }))}
                                        />
                                        <span>{option.label}</span>
                                      </span>
                                      <span className="accounting-report-count">{option.count}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="accounting-report-content">
                      <div>
                        <div className="report-builder-card bg-white rounded-4 shadow-sm border">
                          <div className="report-builder-section-heading">
                            <span className="report-builder-section-icon"><i className="bi bi-sliders" aria-hidden="true"></i></span>
                            <span>{filtroRel.fonteDados === 'fechamento' ? 'RESUMO PRÉVIO E ITENS' : 'FILTROS E COLUNAS EXIBIDAS'}</span>
                          </div>

                          {filtroRel.fonteDados === 'fechamento' ? (
                            <div className="accounting-report-panel">
                              {erroProjetosRelatorio && escopoFechamento.infraestrutura && (
                                <div className="alert alert-danger py-2 px-3 mb-0 small d-flex justify-content-between align-items-center">
                                  <span>Não foi possível carregar Projetos de Infraestrutura: {erroProjetosRelatorio}</span>
                                  <button type="button" className="btn btn-sm btn-outline-danger ms-2" onClick={() => void carregarProjetosRelatorio()}>
                                    Tentar novamente
                                  </button>
                                </div>
                              )}
                              <div className="accounting-report-kpis">
                                <div className="accounting-report-kpi accounting-report-kpi-items">
                                  <span>Itens</span>
                                  <div className="accounting-report-kpi-item-counts">
                                    <div><strong>{resumoFechamento.concluidos}</strong><span>Concluídos</span></div>
                                    <div><strong>{resumoFechamento.parciais}</strong><span>Parciais</span></div>
                                  </div>
                                </div>
                                <div className="accounting-report-kpi">
                                  <span>Horas por Etapa</span>
                                  <div className="accounting-report-hours-stages">
                                    <div><span>Proj.</span><strong>{formatarHorasCompacto(resumoFechamento.horasProjeto)}</strong></div>
                                    <div><span>Cad.</span><strong>{formatarHorasCompacto(resumoFechamento.horasCadastro)}</strong></div>
                                    <div><span>Mont.</span><strong>{formatarHorasCompacto(resumoFechamento.horasMontagem)}</strong></div>
                                  </div>
                                </div>
                                <div className="accounting-report-kpi accounting-report-kpi-hours">
                                  <span>Total de Horas</span>
                                  <strong>{resumoFechamento.horasTotal.toFixed(2)}h</strong>
                                </div>
                                <div className="accounting-report-kpi accounting-report-kpi-value">
                                  <span>Valor Total</span>
                                  <strong>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(resumoFechamento.valorTotal)}</strong>
                                </div>
                              </div>

                              <div className="accounting-report-list-heading">
                                <strong>Itens do Fechamento</strong>
                                <span>{itensFechamentoSelecionadosLista.length} de {itensFechamentoContabil.length} selecionados</span>
                              </div>
                              <div className="accounting-report-list-toolbar">
                                <div className="accounting-report-list-controls">
                                  <label className="accounting-report-search">
                                    <i className="bi bi-search" aria-hidden="true"></i>
                                    <input
                                      type="search"
                                      value={buscaFechamento}
                                      onChange={(event) => setBuscaFechamento(event.target.value)}
                                      placeholder="Filtrar por referência, nome ou código..."
                                      aria-label="Filtrar itens do fechamento"
                                    />
                                  </label>
                                  <div className="accounting-report-quick-filters" role="group" aria-label="Filtrar por situação">
                                    {(['Todos', 'Concluídos', 'Parciais'] as const).map((filter) => (
                                      <button
                                        key={filter}
                                        type="button"
                                        className={`accounting-report-filter-pill${filtroSituacaoFechamento === filter ? ' is-active' : ''}`}
                                        aria-pressed={filtroSituacaoFechamento === filter}
                                        onClick={() => setFiltroSituacaoFechamento(filter)}
                                      >
                                        {filter}
                                      </button>
                                    ))}
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  className="accounting-report-select-all"
                                  disabled={!itensFechamentoVisiveis.length}
                                  onClick={() => setItensFechamentoSelecionados((current) => {
                                    const idsVisiveis = new Set(itensFechamentoVisiveis.map((item) => item.id));
                                    const todosVisiveisSelecionados = [...idsVisiveis].every((id) => current.includes(id));
                                    return todosVisiveisSelecionados
                                      ? current.filter((id) => !idsVisiveis.has(id))
                                      : [...new Set([...current, ...idsVisiveis])];
                                  })}
                                >
                                  {itensFechamentoVisiveis.length > 0 && itensFechamentoVisiveis.every((item) => itensFechamentoSelecionados.includes(item.id))
                                    ? 'Desmarcar todos'
                                    : 'Selecionar todos'}
                                </button>
                              </div>

                              <div className="accounting-report-list custom-scrollbar">
                                {carregandoProjetosRelatorio && escopoFechamento.infraestrutura && (
                                  <div className="px-3 py-3 text-muted small border-bottom">
                                    <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                                    Carregando projetos de infraestrutura...
                                  </div>
                                )}
                                {itensFechamentoVisiveis.map((item) => {
                                  const checked = itensFechamentoSelecionados.includes(item.id);
                                  const tituloBase = item.fonte === 'alteracao'
                                    ? item.titulo || item.referencia
                                    : [item.referencia, item.titulo].filter((value, index, values) => value && values.indexOf(value) === index).join(' · ');
                                  const tituloItem = item.fonte === 'alteracao'
                                    ? `${tituloBase || 'Item sem referência'} · ${item.revisao || '—'} (${item.classificacao || 'Melhoria'})`
                                    : tituloBase || 'Item sem referência';
                                  const horasPorEtapa = [
                                    item.horasProjeto > 0 ? `Proj: ${formatarHorasCompacto(item.horasProjeto)}` : '',
                                    item.horasCadastro > 0 ? `Cad: ${formatarHorasCompacto(item.horasCadastro)}` : '',
                                    item.horasMontagem > 0 ? `Mont: ${formatarHorasCompacto(item.horasMontagem)}` : '',
                                  ].filter(Boolean);
                                  const detalhamentoHoras = horasPorEtapa.length
                                    ? horasPorEtapa.join(' · ')
                                    : item.horasTotal > 0 ? `Horas: ${formatarHorasCompacto(item.horasTotal)}` : '';
                                  const origemItem = item.fonte === 'gabarito' ? 'Gabarito' : item.fonte === 'alteracao' ? 'Alteração' : 'Infraestrutura';
                                  const temCodigoContabil = Boolean(item.codigoContabil) && item.codigoContabil !== 'Sem Código Contábil';
                                  const badgeStyle = item.situacaoContabil === 'Concluído'
                                    ? { background: '#dcfce7', color: '#15803d' }
                                    : item.situacaoContabil === 'Parcial — Projeto'
                                      ? { background: '#eff6ff', color: '#1d4ed8' }
                                      : item.situacaoContabil === 'Parcial — Projeto + Cadastro'
                                        ? { background: '#eff6ff', color: '#1d4ed8' }
                                      : item.situacaoContabil === 'Parcial — Cadastro'
                                        ? { background: '#f1f5f9', color: '#475569' }
                                        : item.situacaoContabil.includes('Montagem')
                                          ? { background: '#fef3c7', color: '#b45309' }
                                          : { background: '#f1f5f9', color: '#475569' };
                                  return (
                                    <label key={item.id} className="accounting-report-item">
                                      <ReportCheckbox
                                        checked={checked}
                                        onChange={(event) => setItensFechamentoSelecionados((current) =>
                                          event.target.checked
                                            ? [...current, item.id]
                                            : current.filter((id) => id !== item.id)
                                        )}
                                      />
                                      <span className="accounting-report-item-copy">
                                        <strong>{tituloItem}</strong>
                                        <span className="accounting-report-item-meta">
                                          <span>
                                            {origemItem}
                                            {detalhamentoHoras ? ` · ${detalhamentoHoras}` : ''}
                                            {` · Valor: ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(item.valorTotal)}`}
                                          </span>
                                          {temCodigoContabil ? (
                                            <span className="accounting-report-code">Cód: {item.codigoContabil}</span>
                                          ) : (item.fonte === 'gabarito' || item.fonte === 'alteracao') ? (
                                            <span className="accounting-report-code-missing">Sem cód. contábil</span>
                                          ) : null}
                                        </span>
                                      </span>
                                      <span className="accounting-report-badge" style={badgeStyle}>{item.situacaoContabil}</span>
                                    </label>
                                  );
                                })}
                                {!itensFechamentoVisiveis.length && !carregandoProjetosRelatorio && (
                                  <div className="p-4 text-center text-muted small">
                                    Nenhum item corresponde à busca ou aos filtros selecionados.
                                  </div>
                                )}
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="report-builder-status">
                                <label className="report-builder-field-label">Filtro de Status</label>
                                <div className="d-flex flex-wrap gap-2">
                                  {['Todos', ...statusDisponiveisRelatorio].map((opt) => {
                                    const val = opt === 'Todos' ? '' : opt;
                                    const isSelected = filtroRel.status === val;
                                    return (
                                      <button
                                        key={opt}
                                        type="button"
                                        className={`btn btn-sm rounded-pill fw-bold px-3 transition-all ${isSelected ? 'btn-primary shadow-sm text-white' : 'btn-light border text-secondary hover-bg-light'}`}
                                        onClick={() => setFiltroRel((current) => ({ ...current, status: val }))}
                                      >
                                        {opt}
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>

                          {/* SELEÇÃO DE COLUNAS */}
                          <div className="d-flex justify-content-between align-items-center mb-3">
                            <label className="report-builder-field-label mb-0">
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
                              <label className="form-check-label report-builder-field-label mb-0" htmlFor="selectAllToggle" style={{ cursor: 'pointer' }}>
                                Selecionar Todos
                              </label>
                            </div>
                          </div>

                          <div className="report-builder-column-grid">
                            {(filtroRel.fonteDados === 'gabaritos' ? opcoesColunasBase : opcoesColunasAlt).map((opcao) => {
                              const baseAtiva = filtroRel.fonteDados === 'gabaritos';
                              const selecionada = baseAtiva
                                ? colunasBase[opcao.key as keyof typeof colunasBase]
                                : colunasAlt[opcao.key as keyof typeof colunasAlt];
                              return (
                                <div className="form-check form-switch m-0" key={`${filtroRel.fonteDados}-${opcao.key}`}>
                                  <input
                                    className="form-check-input shadow-none"
                                    type="checkbox"
                                    id={`relatorio-coluna-${filtroRel.fonteDados}-${opcao.key}`}
                                    checked={selecionada}
                                    onChange={(e) => {
                                      if (baseAtiva) {
                                        const key = opcao.key as keyof typeof colunasBase;
                                        setColunasBase({ ...colunasBase, [key]: e.target.checked });
                                      } else {
                                        const key = opcao.key as keyof typeof colunasAlt;
                                        setColunasAlt({ ...colunasAlt, [key]: e.target.checked });
                                      }
                                    }}
                                  />
                                  <label
                                    className="form-check-label text-muted small fw-medium"
                                    htmlFor={`relatorio-coluna-${filtroRel.fonteDados}-${opcao.key}`}
                                  >
                                    {opcao.label}
                                  </label>
                                </div>
                              );
                            })}
                          </div>
                            </>
                          )}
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
                            <div className="col-6">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Modelo da Máquina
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
                                placeholder="Ex: AGROSS 4500"
                                value={formData.modeloMaquina || ''}
                                onChange={e => setFormData({ ...formData, modeloMaquina: e.target.value })}
                                onFocus={e => { e.target.style.borderColor = '#2563eb'; e.target.style.boxShadow = '0 0 0 3px rgba(37, 99, 235, 0.12)'; }}
                                onBlur={e => { e.target.style.borderColor = '#cbd5e1'; e.target.style.boxShadow = 'none'; }}
                              />
                            </div>
                            <div className="col-6">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Códigos Contábeis
                              </label>
                              <div
                                style={{
                                  minHeight: '38px',
                                  padding: '4px 8px',
                                  borderRadius: '10px',
                                  border: '1px solid #e2e8f0',
                                  background: '#ffffff',
                                  display: 'flex',
                                  flexWrap: 'wrap',
                                  alignItems: 'center',
                                  gap: '6px',
                                  transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
                                }}
                                onClick={(e) => {
                                  const input = e.currentTarget.querySelector('input');
                                  input?.focus();
                                }}
                              >
                                {parseCodigosContabeis(formData.codigoContabil).map((codigo) => (
                                  <span
                                    key={codigo}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '6px',
                                      background: '#eff6ff',
                                      color: '#1d4ed8',
                                      border: '1px solid #bfdbfe',
                                      borderRadius: '6px',
                                      padding: '2px 8px',
                                      fontSize: '12px',
                                      fontWeight: 600,
                                      lineHeight: 1.4,
                                    }}
                                  >
                                    {codigo}
                                    <button
                                      type="button"
                                      aria-label={`Remover código contábil ${codigo}`}
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setFormData((current: any) => ({
                                          ...current,
                                          codigoContabil: parseCodigosContabeis(current.codigoContabil).filter(item => item !== codigo),
                                        }));
                                      }}
                                      style={{
                                        border: 0,
                                        padding: 0,
                                        background: 'transparent',
                                        color: '#1d4ed8',
                                        fontSize: '15px',
                                        lineHeight: 1,
                                        cursor: 'pointer',
                                      }}
                                    >
                                      ×
                                    </button>
                                  </span>
                                ))}
                                <input
                                  type="text"
                                  aria-label="Adicionar código contábil"
                                  placeholder={parseCodigosContabeis(formData.codigoContabil).length ? 'Adicionar código...' : 'Ex: 1.2.3.004'}
                                  value={codigoContabilDraft}
                                  onChange={(e) => {
                                    const partes = e.target.value.split(',');
                                    if (partes.length > 1) {
                                      adicionarCodigosContabeis(partes.slice(0, -1));
                                      setCodigoContabilDraft(partes[partes.length - 1].trimStart());
                                    } else {
                                      setCodigoContabilDraft(e.target.value);
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ',') {
                                      e.preventDefault();
                                      adicionarCodigosContabeis([codigoContabilDraft]);
                                    } else if (e.key === 'Backspace' && !codigoContabilDraft) {
                                      const codigos = parseCodigosContabeis(formData.codigoContabil);
                                      if (codigos.length > 0) {
                                        setFormData((current: any) => ({
                                          ...current,
                                          codigoContabil: codigos.slice(0, -1),
                                        }));
                                      }
                                    }
                                  }}
                                  style={{
                                    flex: '1 1 100px',
                                    minWidth: '90px',
                                    height: '26px',
                                    padding: 0,
                                    border: 0,
                                    outline: 0,
                                    background: 'transparent',
                                    color: '#0f172a',
                                    fontSize: '0.82rem',
                                  }}
                                />
                                <button
                                  type="button"
                                  aria-label="Adicionar código contábil"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    adicionarCodigosContabeis([codigoContabilDraft]);
                                  }}
                                  style={{
                                    flex: '0 0 24px',
                                    width: '24px',
                                    height: '24px',
                                    padding: 0,
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '6px',
                                    background: '#f8fafc',
                                    color: '#475569',
                                    fontSize: '16px',
                                    lineHeight: 1,
                                    cursor: 'pointer',
                                  }}
                                >
                                  +
                                </button>
                              </div>
                            </div>

                            {/* UPLOADS */}
                            <div className="col-6 mt-1">
                              <label className="form-label mb-1.5 fw-bold" style={{ fontSize: '0.74rem', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                                Miniatura: Dispositivo
                              </label>
                              <div
                                className="um-upload-dropzone d-flex align-items-center justify-content-center p-2.5 rounded-3 position-relative"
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
                                className="um-upload-dropzone d-flex align-items-center justify-content-center p-2.5 rounded-3 position-relative"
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
                              <FormCustomSelect
                                options={[
                                  { value: 'PP', label: 'Muito Pequeno (PP)' },
                                  { value: 'P', label: 'Pequeno (P)' },
                                  { value: 'M', label: 'Médio (M)' },
                                  { value: 'G1', label: 'Grande (G1)' },
                                  { value: 'G2', label: 'Extra Grande (G2)' },
                                ]}
                                value={formData.tamanho || 'M'}
                                onChange={value => setFormData((current: any) => ({ ...current, tamanho: value }))}
                                placeholder="Selecione o tamanho"
                              />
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

                            <div className="col-12">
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
                              <div className="d-flex justify-content-between align-items-center gap-3">
                                <span className="fw-semibold" style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                  Horas Apontadas:
                                </span>
                                <span className="fw-bold text-end" style={{ fontSize: '0.82rem', color: '#334155' }}>
                                  {modalAcao === 'editar'
                                    ? `${formValoresMatematicos.horas.toFixed(1)}h (${horasHHMM(formValoresMatematicos.horas)})`
                                    : '0.0h (aponte após criar o gabarito)'}
                                </span>
                              </div>
                              <div className="d-flex justify-content-between align-items-center">
                                <span className="fw-semibold" style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                  Custo de Execução:
                                </span>
                                <span className="fw-bold" style={{ fontSize: '0.88rem', color: '#334155' }}>
                                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.custoExec)}
                                </span>
                              </div>
                              <div className="d-flex justify-content-between align-items-center">
                                <span className="fw-semibold" style={{ fontSize: '0.8rem', color: '#64748b' }}>
                                  MP + Transf.:
                                </span>
                                <span className="fw-bold" style={{ fontSize: '0.88rem', color: '#334155' }}>
                                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(parseDecimalSeguro(formData.custoTransformacao))}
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
                                  {modalAcao === 'editar' ? 'Valor Total Imobilizado:' : 'Valor Lançado:'}
                                </span>
                                <span className="fs-5" style={{ color: '#15803d', fontWeight: 800 }}>
                                  {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.total)}
                                </span>
                              </div>
                              {modalAcao === 'editar' && (
                                <small style={{ color: '#64748b', fontSize: '0.7rem', lineHeight: 1.35 }}>
                                  As horas são gerenciadas exclusivamente pelo Apontamento de Horas.
                                </small>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* 4. MODAL: NOVA ALTERAÇÃO GLOBAL */}
                {modalAcao === 'nova_alteracao_global' && (
                  <div className="gabarito-alteracao-form-grid" style={{ display: 'grid', gridTemplateColumns: '1.05fr 1fr', gap: '24px', alignItems: 'stretch', height: '100%' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', minWidth: 0 }}>
                      <div className="alert alert-warning border-warning mb-0 shadow-sm" style={{ padding: '8px 12px', fontSize: '12px', lineHeight: 1.35 }}>
                        <i className="bi bi-info-circle-fill me-2"></i>
                        {gabaritoAlteracaoBloqueado && itemSelecionado
                          ? <>Gabarito <strong>{itemSelecionado.referencia ? `${itemSelecionado.referencia} - ` : ''}{itemSelecionado.nome || `ID #${itemSelecionado.id}`}</strong> pré-selecionado. {retornarAoHistoricoAlteracoes ? 'A linha do tempo será atualizada após salvar.' : 'A listagem será atualizada após salvar.'}</>
                          : <>Selecione o gabarito base que receberá a manutenção. O sistema criará um novo registro independente na tabela e retornará a etapa de trabalho para <strong>Projeto</strong>.</>}
                      </div>

                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Selecione o Gabarito</label>
                          {gabaritoAlteracaoBloqueado && itemSelecionado ? (
                            <div
                              className="alt-modal-gabarito-locked"
                              title={`${itemSelecionado.referencia ? `${itemSelecionado.referencia} - ` : ''}${itemSelecionado.nome || `ID #${itemSelecionado.id}`}`}
                              style={{
                                minHeight: '42px',
                                padding: '0 12px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '10px',
                                borderRadius: '8px',
                                fontSize: '13.5px',
                                fontWeight: 600,
                              }}
                            >
                              <i className="bi bi-lock-fill" aria-hidden="true" style={{ flexShrink: 0, color: '#2563eb' }}></i>
                              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {itemSelecionado.referencia ? `${itemSelecionado.referencia} - ` : ''}
                                {itemSelecionado.nome || `ID #${itemSelecionado.id}`}
                              </span>
                            </div>
                          ) : (
                            <SmartPopover isOpen={dropdownAberto} onClose={() => setDropdownAberto(false)} matchWidth={true} trigger={
                              <div className="position-relative w-100">
                                <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                                <input type="text" className={`form-control shadow-sm border border-secondary border-opacity-25 rounded-3 alt-modal-gabarito-input ${dropdownAberto ? 'focus-active' : ''}`} style={{ paddingLeft: '35px', height: '42px', fontSize: '13.5px' }} placeholder="Escreva para buscar referência ou nome..." tabIndex={0} value={buscaGabaritoModal} onChange={e => { setBuscaGabaritoModal(e.target.value); setDropdownAberto(true); setShowStatusDropdown(false); setShowDatePicker(false); setFiltroRel({ ...filtroRel, gabaritoId: '' }); }} onFocus={() => { setDropdownAberto(true); }} />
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
                          )}
                        </div>

                        <div>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Classificação Contábil da Alteração</label>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                            <div>
                              <div
                                role="button"
                                tabIndex={0}
                                aria-pressed={formData.tipo_classificacao !== 'Manutenção'}
                                onClick={() => setFormData({ ...formData, tipo_classificacao: 'Melhoria' })}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    setFormData({ ...formData, tipo_classificacao: 'Melhoria' });
                                  }
                                }}
                                className={`alt-modal-classification-card rounded-3 border d-flex align-items-center h-100${formData.tipo_classificacao !== 'Manutenção' ? ' is-selected' : ''}`}
                                style={{
                                  padding: '12px 14px',
                                  cursor: 'pointer',
                                }}
                              >
                                <div className="alt-modal-classification-icon me-2 d-flex justify-content-center align-items-center rounded-circle flex-shrink-0" style={{ width: '32px', height: '32px' }}>
                                  <i className="bi bi-graph-up-arrow" style={{ fontSize: '0.85rem' }}></i>
                                </div>
                                <div>
                                  <div className="alt-modal-classification-title fw-bold mb-0" style={{ fontSize: '0.85rem' }}>Melhoria</div>
                                  <div className="alt-modal-classification-description text-muted" style={{ fontSize: '0.7rem', lineHeight: '1.1' }}>Capitalizado no Imobilizado - Aumenta vida útil.</div>
                                </div>
                              </div>
                            </div>
                            <div>
                              <div
                                role="button"
                                tabIndex={0}
                                aria-pressed={formData.tipo_classificacao === 'Manutenção'}
                                onClick={() => setFormData({ ...formData, tipo_classificacao: 'Manutenção' })}
                                onKeyDown={(event) => {
                                  if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    setFormData({ ...formData, tipo_classificacao: 'Manutenção' });
                                  }
                                }}
                                className={`alt-modal-classification-card rounded-3 border d-flex align-items-center h-100${formData.tipo_classificacao === 'Manutenção' ? ' is-selected' : ''}`}
                                style={{
                                  padding: '12px 14px',
                                  cursor: 'pointer',
                                }}
                              >
                                <div className="alt-modal-classification-icon me-2 d-flex justify-content-center align-items-center rounded-circle flex-shrink-0" style={{ width: '32px', height: '32px' }}>
                                  <i className="bi bi-tools" style={{ fontSize: '0.85rem' }}></i>
                                </div>
                                <div>
                                  <div className="alt-modal-classification-title fw-bold mb-0" style={{ fontSize: '0.85rem' }}>Manutenção</div>
                                  <div className="alt-modal-classification-description text-muted" style={{ fontSize: '0.7rem', lineHeight: '1.1' }}>Despesa padrão - Reparo para função original.</div>
                                </div>
                              </div>
                            </div>
                          </div>
                          {gabaritoAlteracaoBloqueado && revisaoSugeridaNovaAlteracao && (
                            <div key={formData.tipo_classificacao || 'Melhoria'} className="alt-modal-revision-suggestion" style={{ marginTop: '8px', color: '#64748b', fontSize: '12px' }}>
                              Próxima revisão sugerida:{' '}
                              <strong style={{ color: '#1d4ed8' }}>{revisaoSugeridaNovaAlteracao}</strong>
                            </div>
                          )}
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0 }}>
                          <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem' }}>Descreva os detalhes e o motivo da manutenção/melhoria</label>
                          <textarea
                            className="form-control shadow-sm border border-secondary border-opacity-25 rounded-3 p-2 alt-modal-description"
                            style={{ fontSize: '0.85rem', flex: '1 1 auto', minHeight: '96px', resize: 'none' }}
                            rows={2}
                            placeholder="Ex: Reforço da solda no pino base..."
                            tabIndex={0}
                            value={formData.motivo || ''}
                            onChange={e => setFormData({ ...formData, motivo: e.target.value })}
                          ></textarea>
                        </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'space-between', minWidth: 0 }}>
                          <div>
                            <label className="text-muted fw-bold mb-1" style={{ fontSize: '0.8rem', display: 'block' }}>Custo Material/Transf. (R$)</label>
                            <div className="alt-modal-cost-field" style={{ height: '42px', display: 'flex', alignItems: 'center', borderRadius: '8px', overflow: 'hidden', background: '#ffffff' }}>
                              <span className="alt-modal-cost-prefix" style={{ height: '100%', display: 'flex', alignItems: 'center', padding: '0 12px', background: '#f8fafc', borderRight: '1px solid rgba(108, 117, 125, 0.18)', fontSize: '0.85rem', fontWeight: 600 }}>R$</span>
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                className="form-control border-0 shadow-none"
                                style={{ height: '100%', width: '100%', padding: '0 12px', fontSize: '13.5px' }}
                                placeholder="Ex: 350.00"
                                value={formData.mpCustoAlteracao || ''}
                                onChange={e => setFormData({ ...formData, mpCustoAlteracao: e.target.value })}
                              />
                            </div>
                          </div>

                          <section className="alt-modal-hours-section" style={{ padding: '10px', border: '1px solid #e2e8f0', borderRadius: '12px', background: '#ffffff' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#334155', fontSize: '0.76rem', fontWeight: 700, letterSpacing: '0.04em' }}>
                                <i className="bi bi-stopwatch" style={{ color: '#2563eb', fontSize: '1rem' }}></i>
                                APONTAMENTO DE HORAS
                              </div>
                              <span className={`alt-modal-hours-total${totalHorasRascunho > 0 ? ' is-positive' : ''}`}>
                                Total: {totalHorasRascunho.toFixed(1)}h ({horasHHMM(totalHorasRascunho)})
                              </span>
                            </div>

                            <div className="gabarito-alteracao-hours-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '12px' }}>
                              {([
                                { categoria: 'Projeto' as const, label: 'Projeto', icon: 'bi-rulers', color: '#1d4ed8', background: '#eff6ff', border: '#bfdbfe', total: horasRascunhoPorCategoria.Projeto },
                                { categoria: 'Cadastro' as const, label: 'Cadastro', icon: 'bi-keyboard', color: '#475569', background: '#f8fafc', border: '#e2e8f0', total: horasRascunhoPorCategoria.Cadastro },
                                { categoria: 'Montagem' as const, label: 'Montagem', icon: 'bi-fire', color: '#be123c', background: '#fff1f2', border: '#fecdd3', total: horasRascunhoPorCategoria.Montagem },
                              ]).map(card => (
                                <div
                                  key={card.categoria}
                                  className={`alt-modal-hours-card alt-modal-hours-card--${card.categoria.toLowerCase()}`}
                                  role="group"
                                  aria-label={`Apontamento de horas: ${card.label}`}
                                  tabIndex={0}
                                  onClick={() => abrirApontamentoRascunho(card.categoria)}
                                  onKeyDown={(event) => {
                                    if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
                                      event.preventDefault();
                                      abrirApontamentoRascunho(card.categoria);
                                    }
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: card.color, fontSize: '0.82rem', fontWeight: 700 }}>
                                    <i className={`bi ${card.icon}`}></i>
                                    {card.label}
                                  </div>
                                  <div style={{ color: '#0f172a', fontSize: '16px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                                    {card.total.toFixed(1)}h <span style={{ color: '#64748b', fontWeight: 500 }}>({horasHHMM(card.total)})</span>
                                  </div>
                                  <button
                                    type="button"
                                    className="alt-modal-hours-action"
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      abrirApontamentoRascunho(card.categoria);
                                    }}
                                  >
                                    <i className="bi bi-plus-circle"></i>
                                    Apontar
                                  </button>
                                </div>
                              ))}
                            </div>
                          </section>

                          {(() => {
                            const mp = parseDecimalSeguro(formData.mpCustoAlteracao);
                            const maoDeObra = totalHorasRascunho * 60 * 1.4;
                            const total = maoDeObra + mp;
                            return (
                              <div className="alt-modal-estimate-card" style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '14px 16px', display: 'flex', flexDirection: 'column', gap: '7px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', color: '#475569', fontSize: '12px', fontWeight: 600 }}>
                                  <span>Mão de Obra e Execução (60 * 1.4 * Horas)</span>
                                  <span style={{ color: '#0f172a', whiteSpace: 'nowrap' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(maoDeObra)}</span>
                                </div>
                                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', color: '#475569', fontSize: '12px', fontWeight: 600 }}>
                                  <span>Custo MP + Transf.</span>
                                  <span style={{ color: '#0f172a', whiteSpace: 'nowrap' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(mp)}</span>
                                </div>
                                <div style={{ borderTop: '1px solid #cbd5e1', paddingTop: '7px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
                                  <span style={{ color: '#1d4ed8', fontSize: '15px', fontWeight: 700 }}>CUSTO ESTIMADO DA ALTERAÇÃO</span>
                                  <span key={total.toFixed(2)} className="alt-modal-estimate-value" style={{ color: '#1d4ed8', fontSize: '16px', fontWeight: 700, whiteSpace: 'nowrap' }}>{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(total)}</span>
                                </div>
                              </div>
                            );
                          })()}
                    </div>
                  </div>
                )}

                {/* 2.5 MODAL: APONTAMENTO DIRETO DE HORAS (PROJETO, CADASTRO, MONTAGEM) */}
                {(modalAcao === 'horas_projeto' || modalAcao === 'horas_cadastro' || modalAcao === 'horas_montagem') && (modoRascunhoHoras || itemSelecionado) && (() => {
                  const categoriaModal = getCategoriaDeAcaoHoras(modalAcao);
                  const hProjAtual = modoRascunhoHoras ? Number(horasRascunho.Projeto || 0) : Number(itemSelecionado?.horasProjeto || 0);
                  const hCadAtual = modoRascunhoHoras ? Number(horasRascunho.Cadastro || 0) : Number(itemSelecionado?.horasCadastro || 0);
                  const hMontAtual = modoRascunhoHoras ? Number(horasRascunho.Montagem || 0) : Number(itemSelecionado?.horasMontagem || 0);
                  const totalAcumulado = categoriaModal === 'Projeto' ? hProjAtual : categoriaModal === 'Cadastro' ? hCadAtual : hMontAtual;
                  const totalGeralHoras = hProjAtual + hCadAtual + hMontAtual;
                  const custoMaoObraCalc = totalGeralHoras * 60 * 1.4;
                  const custoMatCalc = modoRascunhoHoras
                    ? parseDecimalSeguro(formDataAlteracaoRascunho?.mpCustoAlteracao || 0)
                    : Number(itemSelecionado?.custoTransformacao || 0);
                  const valorTotalCalc = custoMaoObraCalc + custoMatCalc;

                  const diasUteisSelecionadosCount = dateRange?.from
                    ? eachDayOfInterval({ start: dateRange.from, end: dateRange.to || dateRange.from }).filter(day => !isWeekend(day)).length
                    : 0;

                  const alternarEtapaHoras = (novaCat: 'Projeto' | 'Cadastro' | 'Montagem') => {
                    const novaAcao = novaCat === 'Projeto' ? 'horas_projeto' : novaCat === 'Cadastro' ? 'horas_cadastro' : 'horas_montagem';
                    setModalAcao(novaAcao);
                    const valNovaCat = novaCat === 'Projeto' ? hProjAtual : novaCat === 'Cadastro' ? hCadAtual : hMontAtual;
                    setDirectHoursInput(valNovaCat.toFixed(2));
                  };

                  return (
                    <div className="row g-3 g-md-4 align-items-stretch app-hours-grid-row" style={{ minHeight: '400px' }}>
                      {/* Lado Esquerdo: Abas Turno Completo / Somar Horas / Ajustar Saldo */}
                      <div className="col-12 col-md-7 border-end pe-md-4 d-flex flex-column">
                        <SlidingTabs
                          value={hoursTab}
                          onChange={(tab) => {
                            setHoursTab(tab);
                            if (tab === 'definir') {
                              setDirectHoursInput(totalAcumulado.toFixed(2));
                            }
                          }}
                          fullWidth
                          className="horas-modal-tabs mb-3 flex-shrink-0"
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
                              onClick={() => void registrarTurnosCompletosGabarito()}
                              disabled={!dateRange?.from || savingBatch}
                              style={{ height: '46px', fontSize: '0.92rem' }}
                            >
                              <i className="bi bi-lightning-charge-fill"></i>
                              {savingBatch
                                ? 'Atualizando saldo...'
                                : (diasUteisSelecionadosCount > 0
                                  ? `Somar ${diasUteisSelecionadosCount} ${diasUteisSelecionadosCount === 1 ? 'dia útil' : 'dias úteis'} (+${(diasUteisSelecionadosCount * 8.8).toFixed(1)}h)`
                                  : 'Selecione os dias trabalhados')}
                            </button>
                          </div>
                        )}

                        {hoursTab === 'manual' && (
                          <div className="bg-white border rounded-4 shadow-sm p-3 p-md-4 flex-grow-1 d-flex flex-column justify-content-between overflow-y-auto custom-scrollbar">
                            <div>
                              <div className="mb-3">
                                <span className="text-muted fw-bold d-block mb-1.5" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>
                                  ATALHO RÁPIDO DE TURNO
                                </span>
                                <div className="d-flex gap-2 flex-wrap">
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none horas-modal-utility-action"
                                    style={{ fontSize: '0.78rem' }}
                                    onClick={() => {
                                      setFormData((curr: any) => ({ ...curr, horaInicio: '07:10', horaFim: '11:40' }));
                                    }}
                                  >
                                    <span>☀️</span> Turno Manhã <span className="text-muted fw-normal">(07:10 às 11:40 · 4,5h)</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none horas-modal-utility-action"
                                    style={{ fontSize: '0.78rem' }}
                                    onClick={() => {
                                      setFormData((curr: any) => ({ ...curr, horaInicio: '12:50', horaFim: '17:08' }));
                                    }}
                                  >
                                    <span>⛅</span> Turno Tarde <span className="text-muted fw-normal">(12:50 às 17:08 · 4,3h)</span>
                                  </button>
                                  <button
                                    type="button"
                                    className="btn btn-sm btn-light border rounded-pill text-secondary fw-bold px-3 py-1.5 hover-border-primary transition-all d-flex align-items-center gap-1.5 shadow-none horas-modal-utility-action"
                                    style={{ fontSize: '0.78rem' }}
                                    onClick={() => {
                                      void atualizarHorasGabaritoDireto('somar', 8.8, `+8,8h (1 dia útil completo) somadas em ${categoriaModal}!`);
                                    }}
                                    disabled={savingBatch}
                                  >
                                    <span>⚡</span> +1 Dia Útil <span className="text-muted fw-normal">(+8,8h)</span>
                                  </button>
                                </div>
                              </div>

                              <div className="row g-3 mb-3 align-items-end">
                                <IsolatedTimeInput
                                  label="HORA INÍCIO"
                                  inputId="input-hora-inicio"
                                  value={formData.horaInicio}
                                  onChange={(val: string) => setFormData((current: any) => ({ ...current, horaInicio: val }))}
                                  tabIndex={1}
                                  nextFocusId="input-hora-fim-h"
                                />
                                <IsolatedTimeInput
                                  label="HORA FIM"
                                  inputId="input-hora-fim"
                                  value={formData.horaFim}
                                  onChange={(val: string) => setFormData((current: any) => ({ ...current, horaFim: val }))}
                                  tabIndex={2}
                                  nextFocusId="btn-salvar-apt"
                                />
                              </div>

                              <div className="p-3 rounded-3 border d-flex justify-content-between align-items-center" style={{ backgroundColor: '#f8fafc', borderColor: '#e2e8f0' }}>
                                <div>
                                  <span className="text-muted fw-bold d-block" style={{ fontSize: '0.7rem', letterSpacing: '0.4px' }}>HORAS A SOMAR EM {categoriaModal.toUpperCase()}</span>
                                  <span className="text-muted" style={{ fontSize: '0.78rem' }}>O valor calculado será adicionado diretamente ao saldo da etapa.</span>
                                </div>
                                <span className="fw-bold text-primary fs-5 tabular-nums ms-3 text-nowrap">
                                  +{calcularHoras(formData.horaInicio, formData.horaFim).toFixed(2)}h ({horasHHMM(calcularHoras(formData.horaInicio, formData.horaFim))})
                                </span>
                              </div>
                            </div>

                            <button
                              id="btn-salvar-apt"
                              type="button"
                              tabIndex={3}
                              disabled={savingBatch}
                              className="btn btn-primary rounded-pill fw-bold shadow-sm transition-all w-100 flex-shrink-0 mt-3 horas-modal-primary-action"
                              style={{ height: '48px', fontSize: '0.96rem' }}
                              onClick={() => void saveSession()}
                            >
                              <i className="bi bi-plus-circle me-2"></i>
                              {savingBatch ? 'Salvando horas...' : `Somar Horas em ${categoriaModal}`}
                            </button>
                          </div>
                        )}

                        {hoursTab === 'definir' && (
                          <form
                            onSubmit={salvarSaldoDiretoGabarito}
                            className="bg-white border rounded-4 shadow-sm p-3 p-md-4 flex-grow-1 d-flex flex-column justify-content-between"
                          >
                            <div className="d-flex flex-column gap-3">
                              <div>
                                <span className="text-muted fw-bold d-block mb-1" style={{ fontSize: '0.72rem', letterSpacing: '0.5px', textTransform: 'uppercase' }}>
                                  Definir Saldo Total de {categoriaModal} (Horas Decimais)
                                </span>
                                <p className="text-muted mb-2" style={{ fontSize: '0.8rem' }}>
                                  Use este campo para corrigir, zerar ou definir diretamente o total acumulado desta etapa no banco de dados.
                                </p>
                                <div className="input-group">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    className="form-control fw-bold tabular-nums shadow-none horas-modal-focused-input"
                                    style={{ height: '48px', fontSize: '1.1rem', borderRadius: '12px 0 0 12px', borderColor: '#cbd5e1' }}
                                    value={directHoursInput}
                                    onChange={(e) => setDirectHoursInput(e.target.value)}
                                    placeholder="0.00"
                                  />
                                  <span
                                    className="input-group-text fw-bold text-secondary"
                                    style={{ backgroundColor: '#f8fafc', borderColor: '#cbd5e1', borderRadius: '0 12px 12px 0' }}
                                  >
                                    horas ({horasHHMM(Number(String(directHoursInput).replace(',', '.')) || 0)})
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
                              <i className="bi bi-check2-circle me-2"></i>
                              {savingBatch ? 'Atualizando saldo...' : `Salvar Saldo de ${categoriaModal}`}
                            </button>
                          </form>
                        )}
                      </div>

                      {/* Lado Direito: Resumo das 3 Etapas + Impacto Financeiro em Tempo Real */}
                      <div className="col-12 col-md-5 ps-md-2 d-flex flex-column justify-content-between gap-3 min-w-0">
                        <div className="bg-white border rounded-4 p-3 d-flex justify-content-between align-items-center shadow-sm flex-shrink-0">
                          <div>
                            <span className="text-muted fw-bold d-block text-uppercase" style={{ fontSize: '0.72rem', letterSpacing: '0.5px' }}>
                              Saldo da Etapa ({categoriaModal})
                            </span>
                            <div className="d-flex align-items-baseline gap-2 mt-0.5">
                              <span key={`${categoriaModal}-${totalAcumulado.toFixed(2)}`} className="text-dark fw-bold fs-4 tabular-nums horas-modal-reactive-value">
                                {totalAcumulado.toFixed(1)}h
                              </span>
                              <span className="text-muted fw-semibold tabular-nums" style={{ fontSize: '0.85rem' }}>
                                ({horasHHMM(totalAcumulado)})
                              </span>
                            </div>
                          </div>
                          <div className="bg-light rounded-circle d-flex align-items-center justify-content-center shadow-sm border border-secondary border-opacity-10" style={{ width: '48px', height: '48px' }}>
                            <i key={`${categoriaModal}-${totalAcumulado.toFixed(2)}`} className={`bi fs-4 horas-modal-reactive-icon ${modalAcao === 'horas_projeto' ? 'bi-rulers text-primary' :
                              modalAcao === 'horas_cadastro' ? 'bi-keyboard text-secondary' :
                                'bi-fire text-danger'
                              }`}></i>
                          </div>
                        </div>

                        {/* Seletor Rápido das 3 Etapas */}
                        <div className="bg-white border rounded-4 shadow-sm p-3 d-flex flex-column gap-2 flex-grow-1 justify-content-between">
                          <div>
                            <div className="d-flex justify-content-between align-items-center mb-2 pb-2 border-bottom">
                              <span className="fw-bold text-secondary text-uppercase" style={{ fontSize: '0.74rem', letterSpacing: '0.5px' }}>
                                <i className="bi bi-layers me-1.5 text-primary"></i>Distribuição por Etapa
                              </span>
                              <span className={`badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 rounded-pill px-2.5 py-1 fw-bold tabular-nums horas-modal-total-pill${totalGeralHoras > 0 ? ' is-positive' : ''}`} style={{ fontSize: '0.72rem' }}>
                                Total: {totalGeralHoras.toFixed(1)}h ({horasHHMM(totalGeralHoras)})
                              </span>
                            </div>

                            <div className="d-flex flex-column gap-2 mt-2">
                              {([
                                { cat: 'Projeto' as const, label: 'Projeto', icon: 'bi-rulers', horas: hProjAtual, accent: '#2563eb' },
                                { cat: 'Cadastro' as const, label: 'Cadastro', icon: 'bi-keyboard', horas: hCadAtual, accent: '#475569' },
                                { cat: 'Montagem' as const, label: 'Montagem', icon: 'bi-fire', horas: hMontAtual, accent: '#dc2626' },
                              ]).map((etapa) => {
                                const ativa = categoriaModal === etapa.cat;
                                return (
                                  <button
                                    key={etapa.cat}
                                    type="button"
                                    className={`horas-modal-stage-row horas-modal-stage-row--${etapa.cat.toLowerCase()}${ativa ? ' is-active' : ''}`}
                                    onClick={() => alternarEtapaHoras(etapa.cat)}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'space-between',
                                      padding: '10px 12px',
                                      borderRadius: '10px',
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                    }}
                                  >
                                    <div className="d-flex align-items-center gap-2">
                                      <i className={`bi ${etapa.icon}`} style={{ color: etapa.accent, fontSize: '0.95rem' }}></i>
                                      <span style={{ fontWeight: 700, fontSize: '0.84rem', color: '#0f172a' }}>{etapa.label}</span>
                                      {ativa && (
                                        <span className="horas-modal-stage-badge" style={{ fontSize: '0.66rem', fontWeight: 700, padding: '1px 6px', borderRadius: '999px', backgroundColor: etapa.accent, color: '#ffffff' }}>
                                          Ativa
                                        </span>
                                      )}
                                    </div>
                                    <span className="tabular-nums fw-bold" style={{ fontSize: '0.88rem', color: '#0f172a' }}>
                                      {etapa.horas.toFixed(1)}h <span className="text-muted fw-normal" style={{ fontSize: '0.76rem' }}>({horasHHMM(etapa.horas)})</span>
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>

                          {/* Card de Impacto Financeiro */}
                          <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                              <span>Mão de Obra (R$ 84/h):</span>
                              <span className="tabular-nums fw-bold text-dark">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(custoMaoObraCalc)}
                              </span>
                            </div>
                            <div className="d-flex justify-content-between align-items-center" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
                              <span>MP + Transformação:</span>
                              <span className="tabular-nums fw-bold text-dark">
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(custoMatCalc)}
                              </span>
                            </div>
                            <div className="d-flex justify-content-between align-items-center pt-2 border-top" style={{ borderColor: '#cbd5e1' }}>
                              <span style={{ fontSize: '0.78rem', fontWeight: 800, color: '#15803d', textTransform: 'uppercase' }}>
                                {modoRascunhoHoras ? 'Custo da Alteração:' : 'Valor Total Base:'}
                              </span>
                              <span key={valorTotalCalc.toFixed(2)} className="tabular-nums horas-modal-reactive-cost" style={{ fontSize: '0.96rem', fontWeight: 800, color: '#15803d' }}>
                                {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valorTotalCalc)}
                              </span>
                            </div>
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
                    `}} />
                    </div>
                  );
                })()}

                {/* 5. MODAL: DETALHES DE CUSTOS */}
                {modalAcao === 'detalhes' && itemSelecionado && (() => {
                  const horasProjeto = Number(itemSelecionado.horasProjeto || 0);
                  const horasCadastro = Number(itemSelecionado.horasCadastro || 0);
                  const horasMontagem = Number(itemSelecionado.horasMontagem || 0);
                  const totalHoras = horasProjeto + horasCadastro + horasMontagem;
                  const custoHoras = totalHoras * 84;
                  const custoMP = Number(itemSelecionado.custoTransformacao || 0);
                  const custoMelhorias = Number(itemSelecionado.custo_alteracoes_total || 0);
                  const custoManutencoes = Number(itemSelecionado.custo_manutencoes_total || 0);
                  const valorTotalImobilizado = custoMP + custoHoras + custoMelhorias;
                  const codigosContabeis = parseCodigosContabeis(itemSelecionado.codigoContabil);
                  const aplicacaoTexto = [
                    itemSelecionado.conjunto?.trim(),
                    itemSelecionado.refConjunto?.trim() ? `Ref: ${itemSelecionado.refConjunto.trim()}` : '',
                  ].filter(Boolean).join(' · ');
                  const formatarMoeda = (valor: number) =>
                    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(valor);

                  return (
                    <div className="row g-3 align-items-stretch">
                      <div className="col-md-6">
                        <div
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '14px',
                            padding: '16px 18px',
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                          }}
                        >
                          <h6
                            className="fw-bold mb-3 text-uppercase d-flex align-items-center gap-2"
                            style={{ letterSpacing: '0.04em', fontSize: '0.74rem', color: '#475569' }}
                          >
                            <i className="bi bi-box-seam" style={{ color: '#2563eb', fontSize: '0.9rem' }}></i>
                            <span>Especificações do Dispositivo</span>
                          </h6>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', flexShrink: 0 }}>Modelo da Máquina:</span>
                              <span className="text-truncate" style={{ fontSize: '0.84rem', fontWeight: 700, color: itemSelecionado.modeloMaquina?.trim() ? '#0f172a' : '#94a3b8', textAlign: 'right' }}>
                                {itemSelecionado.modeloMaquina?.trim() || 'Não informado'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', flexShrink: 0 }}>Códigos Contábeis:</span>
                              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'flex-end', gap: '5px' }}>
                                {codigosContabeis.length > 0 ? codigosContabeis.map((codigo) => (
                                  <span
                                    key={codigo}
                                    style={{
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      padding: '2px 8px',
                                      borderRadius: '6px',
                                      background: '#eff6ff',
                                      border: '1px solid #bfdbfe',
                                      color: '#1d4ed8',
                                      fontSize: '0.74rem',
                                      fontWeight: 700,
                                      fontVariantNumeric: 'tabular-nums',
                                    }}
                                  >
                                    {codigo}
                                  </span>
                                )) : (
                                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#94a3b8' }}>Não informado</span>
                                )}
                              </div>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', flexShrink: 0 }}>Aplicação / Conjunto:</span>
                              <span className="text-truncate" style={{ fontSize: '0.84rem', fontWeight: 700, color: aplicacaoTexto ? '#0f172a' : '#94a3b8', textAlign: 'right' }} title={aplicacaoTexto || undefined}>
                                {aplicacaoTexto || 'Não informado'}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingTop: '2px' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b', flexShrink: 0 }}>Dispositivos Produzidos (QTD):</span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                                {itemSelecionado.qtd || 1} un
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="col-md-6">
                        <div
                          style={{
                            background: '#ffffff',
                            border: '1px solid #e2e8f0',
                            borderRadius: '14px',
                            padding: '16px 18px',
                            height: '100%',
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'space-between',
                            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                          }}
                        >
                          <h6
                            className="fw-bold mb-3 text-uppercase d-flex align-items-center gap-2"
                            style={{ letterSpacing: '0.04em', fontSize: '0.74rem', color: '#475569' }}
                          >
                            <i className="bi bi-stopwatch" style={{ color: '#d97706', fontSize: '0.9rem' }}></i>
                            <span>Tempo de Execução e Horas</span>
                          </h6>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, justifyContent: 'space-between' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b' }}>Horas de Projeto:</span>
                              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{horasProjeto.toFixed(1)} h</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b' }}>Horas de Cadastro:</span>
                              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{horasCadastro.toFixed(1)} h</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#64748b' }}>Horas de Montagem:</span>
                              <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>{horasMontagem.toFixed(1)} h</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: '6px', borderBottom: '1px solid #e2e8f0' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#1d4ed8' }}>Total de Horas:</span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#1d4ed8', fontVariantNumeric: 'tabular-nums' }}>{totalHoras.toFixed(1)} h</span>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '2px' }}>
                              <span style={{ fontSize: '0.82rem', fontWeight: 600, color: '#475569' }}>
                                Custo Horas <span style={{ color: '#94a3b8', fontWeight: 500 }}>(R$ 84,00/h)</span>:
                              </span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 800, color: '#0f172a', fontVariantNumeric: 'tabular-nums' }}>
                                {formatarMoeda(custoHoras)}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="col-12">
                        <div
                          style={{
                            border: '1px solid #e2e8f0',
                            borderRadius: '14px',
                            background: '#ffffff',
                            padding: '16px 18px',
                            boxShadow: '0 1px 2px rgba(15, 23, 42, 0.04)',
                          }}
                        >
                          <h6
                            className="fw-bold mb-3 text-uppercase d-flex align-items-center gap-2"
                            style={{ letterSpacing: '0.04em', fontSize: '0.74rem', color: '#475569' }}
                          >
                            <i className="bi bi-cash-coin" style={{ color: '#15803d', fontSize: '0.92rem' }}></i>
                            <span>Composição do Valor Total do Imobilizado</span>
                          </h6>

                          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#475569' }}>MP + Custo de Transformação</span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                                {formatarMoeda(custoMP)}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#475569' }}>
                                Mão de Obra Base — Engenharia & Montagem <span style={{ color: '#94a3b8', fontWeight: 500 }}>(R$ 84,00/h)</span>
                              </span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#0f172a', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                                {formatarMoeda(custoHoras)}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                              <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#475569' }}>Total Investido em Melhorias (Capitalizado)</span>
                              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#15803d', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                                {formatarMoeda(custoMelhorias)}
                              </span>
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', paddingTop: '2px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#475569' }}>Total Gasto em Manutenções</span>
                                <span
                                  style={{
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    padding: '2px 8px',
                                    borderRadius: '999px',
                                    background: '#fffbeb',
                                    border: '1px solid #fde68a',
                                    color: '#b45309',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    lineHeight: 1.3,
                                  }}
                                >
                                  Despesa · Não capitalizado
                                </span>
                              </div>
                              <span style={{ fontSize: '0.9rem', fontWeight: 700, color: '#b45309', fontVariantNumeric: 'tabular-nums', textAlign: 'right' }}>
                                {formatarMoeda(custoManutencoes)}
                              </span>
                            </div>
                          </div>

                          <div
                            style={{
                              background: '#f0fdf4',
                              border: '1px solid #bbf7d0',
                              borderRadius: '10px',
                              padding: '12px 16px',
                              marginTop: '12px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '12px',
                              flexWrap: 'wrap',
                            }}
                          >
                            <span style={{ fontSize: '0.86rem', fontWeight: 800, color: '#166534', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                              Valor Total Imobilizado (CAPEX)
                            </span>
                            <span style={{ fontSize: '20px', fontWeight: 800, color: '#15803d', fontVariantNumeric: 'tabular-nums', lineHeight: 1.1 }}>
                              {formatarMoeda(valorTotalImobilizado)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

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

                {/* 6. MODAL: PAINEL BASE (GESTÃO DO GABARITO — ADAPTATIVO) */}
                {modalAcao === 'painel' && itemSelecionado && (
                  <div
                    className="um-panel-grid"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
                      gap: '16px',
                      alignItems: 'stretch',
                    }}
                  >
                    {/* ESQUERDA: FICHA TÉCNICA DO DISPOSITIVO */}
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
                      {/* Quadro 1: Referência Cadastrada e Data de Registro */}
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

                      {/* Quadro 2: Aplicação, Fotos e Quantidade */}
                      <section
                        className="um-panel-card um-panel-card--application"
                        style={{
                          backgroundColor: '#ffffff',
                          border: '1px solid #e2e8f0',
                          borderRadius: '12px',
                          padding: '14px 16px',
                          flex: '1 1 auto',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '14px',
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
                          {itemSelecionado.modeloMaquina && (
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
                                Máquina: <strong style={{ color: '#334155' }}>{itemSelecionado.modeloMaquina}</strong>
                              </span>
                            </div>
                          )}
                          {parseCodigosContabeis(itemSelecionado.codigoContabil).length > 0 && (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px', marginTop: '6px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 700, letterSpacing: '0.04em', color: '#64748b', textTransform: 'uppercase' }}>
                                Códigos Contábeis
                              </span>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                                {parseCodigosContabeis(itemSelecionado.codigoContabil).map(codigo => (
                                  <span
                                    key={codigo}
                                    style={{
                                      display: 'inline-flex',
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      background: '#eff6ff',
                                      border: '1px solid #bfdbfe',
                                      color: '#1d4ed8',
                                      fontSize: '11px',
                                      fontWeight: 600,
                                    }}
                                  >
                                    {codigo}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {/* Seção 2: Miniaturas Visuais */}
                        <div
                          className="um-photo-grid um-panel-left-photo-grid"
                          style={{
                            display: 'grid',
                            gridTemplateColumns: '1fr 1fr',
                            gap: '12px',
                            flex: '1 1 auto',
                            minHeight: 0,
                          }}
                        >
                          {/* Miniatura Dispositivo */}
                          <div className="um-panel-left-photo-card" style={{ display: 'flex', flexDirection: 'column', flex: '1 1 0', minWidth: 0, minHeight: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                marginBottom: '6px',
                                gap: '6px',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  color: '#475569',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <i className="bi bi-tools" style={{ color: '#2563eb' }}></i>
                                <span>Disp. Gabarito</span>
                              </span>
                            </div>

                            <div
                              className="um-photo-thumb um-panel-left-photo-thumb"
                              style={{
                                height: '155px',
                                minHeight: '140px',
                                flex: '1 1 auto',
                                width: '100%',
                                borderRadius: '10px',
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
                                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '10px', display: 'block', cursor: 'zoom-in' }}
                                  />
                                  <div className="um-photo-actions-overlay">
                                    <div className="um-photo-actions-buttons">
                                      <button
                                        type="button"
                                        className="um-photo-action-button"
                                        title="Trocar foto do gabarito"
                                        aria-label="Trocar foto do gabarito"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          document.getElementById(`upload-quick-disp-${itemSelecionado.id}`)?.click();
                                        }}
                                      >
                                        <i className="bi bi-camera"></i>
                                        <span>Trocar</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="um-photo-action-button um-photo-action-button--remove"
                                        title="Remover foto do gabarito"
                                        aria-label="Remover foto do gabarito"
                                        onClick={(event) => {
                                          event.stopPropagation();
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
                                        <span>Remover</span>
                                      </button>
                                    </div>
                                    <span className="um-photo-zoom-hint" title="Clique para ampliar em tela cheia">
                                      <i className="bi bi-arrows-fullscreen"></i>
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-camera-fill" style={{ color: '#2563eb', fontSize: '16px', lineHeight: 1 }}></i>
                                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#2563eb' }}>
                                    Adicionar foto
                                  </span>
                                </>
                              )}
                              <input
                                type="file"
                                id={`upload-quick-disp-${itemSelecionado.id}`}
                                className="d-none"
                                accept="image/*"
                                onClick={(event) => event.stopPropagation()}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) uploadFotoGabarito(file, 'disp', itemSelecionado.id);
                                }}
                              />
                            </div>
                          </div>

                          {/* Miniatura Conjunto */}
                          <div className="um-panel-left-photo-card" style={{ display: 'flex', flexDirection: 'column', flex: '1 1 0', minWidth: 0, minHeight: 0 }}>
                            <div
                              style={{
                                display: 'flex',
                                alignItems: 'center',
                                marginBottom: '6px',
                                gap: '6px',
                              }}
                            >
                              <span
                                style={{
                                  fontSize: '11px',
                                  fontWeight: 700,
                                  textTransform: 'uppercase',
                                  letterSpacing: '0.04em',
                                  color: '#475569',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  whiteSpace: 'nowrap',
                                }}
                              >
                                <i className="bi bi-bounding-box-circles" style={{ color: '#0891b2' }}></i>
                                <span>Conjunto</span>
                              </span>
                            </div>

                            <div
                              className="um-photo-thumb um-panel-left-photo-thumb"
                              style={{
                                height: '155px',
                                minHeight: '140px',
                                flex: '1 1 auto',
                                width: '100%',
                                borderRadius: '10px',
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
                                    style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '10px', display: 'block', cursor: 'zoom-in' }}
                                  />
                                  <div className="um-photo-actions-overlay">
                                    <div className="um-photo-actions-buttons">
                                      <button
                                        type="button"
                                        className="um-photo-action-button"
                                        title="Trocar foto do conjunto"
                                        aria-label="Trocar foto do conjunto"
                                        onClick={(event) => {
                                          event.stopPropagation();
                                          document.getElementById(`upload-quick-conj-${itemSelecionado.id}`)?.click();
                                        }}
                                      >
                                        <i className="bi bi-camera"></i>
                                        <span>Trocar</span>
                                      </button>
                                      <button
                                        type="button"
                                        className="um-photo-action-button um-photo-action-button--remove"
                                        title="Remover foto do conjunto"
                                        aria-label="Remover foto do conjunto"
                                        onClick={(event) => {
                                          event.stopPropagation();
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
                                        <span>Remover</span>
                                      </button>
                                    </div>
                                    <span className="um-photo-zoom-hint" title="Clique para ampliar em tela cheia">
                                      <i className="bi bi-arrows-fullscreen"></i>
                                    </span>
                                  </div>
                                </>
                              ) : (
                                <>
                                  <i className="bi bi-camera-fill" style={{ color: '#0891b2', fontSize: '16px', lineHeight: 1 }}></i>
                                  <span style={{ fontSize: '11px', fontWeight: 600, color: '#0891b2' }}>
                                    Adicionar foto
                                  </span>
                                </>
                              )}
                              <input
                                type="file"
                                id={`upload-quick-conj-${itemSelecionado.id}`}
                                className="d-none"
                                accept="image/*"
                                onClick={(event) => event.stopPropagation()}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (file) uploadFotoGabarito(file, 'conj', itemSelecionado.id);
                                }}
                              />
                            </div>
                          </div>
                        </div>

                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '12px',
                            paddingTop: '10px',
                            borderTop: '1px solid #f1f5f9',
                          }}
                        >
                          <span
                            style={{
                              fontSize: '10px',
                              fontWeight: 700,
                              textTransform: 'uppercase',
                              letterSpacing: '0.04em',
                              color: '#64748b',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                            }}
                          >
                            <i className="bi bi-boxes" style={{ color: '#2563eb' }}></i>
                            <span>Qtd Prod.</span>
                          </span>
                          <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: '5px' }}>
                            <strong className="tabular-nums" style={{ fontSize: '15px', fontWeight: 800, color: '#0f172a', lineHeight: 1 }}>
                              {itemSelecionado.qtd || 1}
                            </strong>
                            <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#64748b' }}>un · Dispositivo(s)</span>
                          </span>
                        </div>
                      </section>

                      {/* Quadro 3: Valor Total Imobilizado Card Financeiro */}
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
                      {/* Quadro 1: Histórico de Status Interativo */}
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
                              {Number(itemSelecionado.horasTotal ?? ((itemSelecionado.horasProjeto || 0) + (itemSelecionado.horasCadastro || 0) + (itemSelecionado.horasMontagem || 0))).toFixed(1)}h
                            </strong>
                            <span style={{ color: '#64748b' }}>
                              ({horasHHMM(Number(itemSelecionado.horasTotal ?? ((itemSelecionado.horasProjeto || 0) + (itemSelecionado.horasCadastro || 0) + (itemSelecionado.horasMontagem || 0))))})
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
                            onClick={(e) => abrirModalAcao('horas_montagem', itemSelecionado, e)}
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
                                {Number(itemSelecionado.horasMontagem || 0).toFixed(1)}h
                              </span>
                              <span className="tabular-nums" style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>
                                {horasHHMM(itemSelecionado.horasMontagem || 0)}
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
                  <div className="gabarito-alteracao-panel-grid" style={{ display: 'grid', gridTemplateColumns: '0.95fr 1.05fr', gap: '16px', alignItems: 'stretch', minHeight: '430px' }}>
                    <style dangerouslySetInnerHTML={{ __html: `
                      @media (max-width: 820px) {
                        .gabarito-alteracao-panel-grid { grid-template-columns: 1fr !important; min-height: 0 !important; }
                        .gabarito-alteracao-description { min-height: 110px !important; }
                      }
                      .gabarito-alteracao-action:hover {
                        border-color: #cbd5e1 !important;
                        background: #f8fafc !important;
                      }
                    ` }} />

                    <section style={{ padding: '18px', background: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '14px', display: 'flex', flexDirection: 'column', gap: '16px', minWidth: 0 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '12px', flexWrap: 'wrap' }}>
                        <div>
                          <div style={{ marginBottom: '6px', fontSize: '11px', fontWeight: 700, color: '#64748b', letterSpacing: '0.04em' }}>SOLICITAÇÃO / REVISÃO</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', padding: '4px 10px', borderRadius: '999px', background: '#fffbeb', border: '1px solid #fde68a', color: '#b45309', fontSize: '12px', fontWeight: 700 }}>
                              {alteracaoSelecionada.revisao}
                            </span>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '999px', background: alteracaoSelecionada.tipo_classificacao === 'Manutenção' ? '#fffbeb' : '#eff6ff', border: `1px solid ${alteracaoSelecionada.tipo_classificacao === 'Manutenção' ? '#fde68a' : '#bfdbfe'}`, color: alteracaoSelecionada.tipo_classificacao === 'Manutenção' ? '#b45309' : '#1d4ed8', fontSize: '12px', fontWeight: 600 }}>
                              <i className={`bi ${alteracaoSelecionada.tipo_classificacao === 'Manutenção' ? 'bi-tools' : 'bi-graph-up-arrow'}`}></i>
                              {alteracaoSelecionada.tipo_classificacao || 'Melhoria'}
                            </span>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <div style={{ marginBottom: '6px', fontSize: '11px', fontWeight: 700, color: '#64748b', letterSpacing: '0.04em' }}>DATA REGISTRO</div>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '8px', background: '#fffbeb', border: '1px solid #fde68a', color: '#475569', fontSize: '12px', fontWeight: 600, whiteSpace: 'nowrap' }}>
                            <i className="bi bi-calendar-event" style={{ color: '#b45309' }}></i>
                            <span>{alteracaoSelecionada.data || '--/--/----'}</span>
                          </span>
                        </div>
                      </div>

                      <div>
                        <div style={{ marginBottom: '6px', fontSize: '11px', fontWeight: 700, color: '#64748b', letterSpacing: '0.04em' }}>GABARITO VINCULADO</div>
                        <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                          <button
                            type="button"
                            onClick={() => itemSelecionado.miniatura_disp && setImagemPreviewFullScreen(itemSelecionado.miniatura_disp)}
                            title={itemSelecionado.miniatura_disp ? 'Clique para ampliar a foto' : undefined}
                            style={{ width: '46px', height: '46px', flexShrink: 0, overflow: 'hidden', borderRadius: '9px', border: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: itemSelecionado.miniatura_disp ? 'zoom-in' : 'default', padding: 0 }}
                          >
                            {itemSelecionado.miniatura_disp
                              ? <img src={itemSelecionado.miniatura_disp} alt="Miniatura" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                              : <i className="bi bi-tools" style={{ color: '#2563eb', fontSize: '1.1rem' }}></i>}
                          </button>
                          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '3px' }}>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#0f172a', fontSize: '14px', fontWeight: 700 }}>{itemSelecionado.referencia || 'Sem referência'}</span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#64748b', fontSize: '12px', fontWeight: 500 }}>{itemSelecionado.nome || 'Dispositivo sem nome'}</span>
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', flex: '1 1 auto', minHeight: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '6px', color: '#64748b', fontSize: '11px', fontWeight: 700, letterSpacing: '0.04em' }}>
                          <i className="bi bi-card-text" style={{ color: '#2563eb', fontSize: '13px' }}></i>
                          DESCRIÇÃO DA ALTERAÇÃO / ESCOPO
                        </div>
                        <div className="gabarito-alteracao-description" style={{ padding: '12px 14px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', minHeight: '110px', flex: 1, fontSize: '13.5px', lineHeight: 1.5, color: '#1e293b', overflowY: 'auto', whiteSpace: 'pre-wrap' }}>
                          {alteracaoSelecionada.motivo || 'Nenhum motivo registrado.'}
                        </div>
                      </div>
                    </section>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', height: '100%', minWidth: 0 }}>
                      <section style={{ padding: '18px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#ffffff', flexShrink: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '16px', flexWrap: 'wrap' }}>
                          <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', margin: 0, color: '#334155', fontSize: '13px', fontWeight: 700 }}>
                            <i className="bi bi-bezier2" style={{ color: '#d97706' }}></i>
                            LINHA DE EVOLUÇÃO DA SOLICITAÇÃO
                          </h3>
                          <span style={{ padding: '4px 9px', borderRadius: '999px', background: '#fffbeb', border: '1px solid #fde68a', color: '#92400e', fontSize: '11px', fontWeight: 700, whiteSpace: 'nowrap' }}>
                            {alteracaoSelecionada.status || 'Iniciado'}
                          </span>
                        </div>
                        <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', padding: '18px 10px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#ffffff' }}>
                          <div style={{ position: 'absolute', top: '35px', left: `${50 / stepsAlt.length}%`, right: `${50 / stepsAlt.length}%`, height: '3px', borderRadius: '3px', background: '#e2e8f0' }} />
                          <div style={{ position: 'absolute', top: '35px', left: `${50 / stepsAlt.length}%`, width: `${(currentIndexAlt / Math.max(stepsAlt.length - 1, 1)) * (100 - 100 / stepsAlt.length)}%`, height: '3px', borderRadius: '3px', background: currentIndexAlt === stepsAlt.length - 1 ? '#10b981' : '#3b82f6', transition: 'width 0.3s ease' }} />
                          {stepsAlt.map((step, index) => {
                            const isFinishedAll = currentIndexAlt === stepsAlt.length - 1;
                            const isPassed = index <= currentIndexAlt;
                            const isCurrent = index === currentIndexAlt && !isFinishedAll;
                            const iconColor = isPassed
                              ? { background: '#10b981', border: '#10b981', color: '#ffffff' }
                              : isCurrent
                                ? { background: '#2563eb', border: '#2563eb', color: '#ffffff' }
                                : { background: '#ffffff', border: '#cbd5e1', color: '#64748b' };
                            let dataDoStep: string | null = null;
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
                              if (validas.length > 0) dataDoStep = validas[validas.length - 1].data;
                            }
                            return (
                              <button
                                key={step}
                                type="button"
                                onClick={(e) => void atualizarStatusAlteracaoDireto(step, e)}
                                title={`Definir etapa: ${step} (Atalho Rápido)`}
                                aria-label={`Definir etapa: ${step}`}
                                aria-current={alteracaoSelecionada.status === step ? 'step' : undefined}
                                style={{ zIndex: 1, width: `${100 / stepsAlt.length}%`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '5px', padding: '0 3px', border: 0, background: 'transparent', color: '#475569', cursor: 'pointer' }}
                              >
                                <span style={{ width: '34px', height: '34px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${iconColor.border}`, background: iconColor.background, color: iconColor.color, fontSize: '13px', fontWeight: 800, boxShadow: '0 1px 3px rgba(15, 23, 42, 0.12)' }}>
                                  {isPassed && !isCurrent ? <i className="bi bi-check-lg"></i> : index + 1}
                                </span>
                                <span style={{ color: isPassed ? '#047857' : isCurrent ? '#1d4ed8' : '#64748b', fontSize: '11px', fontWeight: 700, textAlign: 'center' }}>{step}</span>
                                {dataDoStep && (
                                  <span style={{ color: '#64748b', fontSize: '10px', whiteSpace: 'nowrap' }}>
                                    <i className={`bi ${index === stepsAlt.length - 1 && isPassed ? 'bi-calendar-check' : 'bi-calendar-event'}`} style={{ marginRight: '4px' }}></i>
                                    {dataDoStep}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </section>

                      <section style={{ padding: '18px', border: '1px solid #e2e8f0', borderRadius: '14px', background: '#ffffff', flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: '190px' }}>
                        <h3 style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', margin: '0 0 14px', color: '#334155', fontSize: '13px', fontWeight: 700 }}>
                          <i className="bi bi-lightning-charge-fill" style={{ color: '#d97706' }}></i>
                          AÇÕES E GERENCIAMENTO
                        </h3>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '12px' }}>
                          <button
                            type="button"
                            className="gabarito-alteracao-action"
                            onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}
                            title="Avançar fase ou alterar data manualmente"
                            style={{ padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px', color: '#1e293b', textAlign: 'left', cursor: 'pointer', transition: 'border-color 0.18s ease, background 0.18s ease' }}
                          >
                            <i className="bi bi-check2-circle" style={{ color: '#2563eb', fontSize: '18px' }}></i>
                            <span style={{ fontSize: '13px', fontWeight: 700 }}>Atualizar Etapa</span>
                            <span style={{ color: '#64748b', fontSize: '11px' }}>Avançar fase</span>
                          </button>
                          <button
                            type="button"
                            className="gabarito-alteracao-action"
                            onClick={(e) => abrirModalAcao('detalhes_alteracao', itemSelecionado, e)}
                            title="Ver relatório financeiro da alteração"
                            style={{ padding: '16px', borderRadius: '12px', border: '1px solid #e2e8f0', background: '#ffffff', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '8px', color: '#1e293b', textAlign: 'left', cursor: 'pointer', transition: 'border-color 0.18s ease, background 0.18s ease' }}
                          >
                            <i className="bi bi-currency-dollar" style={{ color: '#059669', fontSize: '18px' }}></i>
                            <span style={{ fontSize: '13px', fontWeight: 700 }}>Custos da Solicitação</span>
                            <span style={{ color: '#64748b', fontSize: '11px' }}>Relatório financeiro</span>
                          </button>
                        </div>
                      </section>
                    </div>
                  </div>
                )}

                {/* 8. MODAL: HISTORICO LINHA DO TEMPO */}
                {modalAcao === 'historico_alteracoes' && itemSelecionado && (
                  <div className="row g-4">
                    <div className="col-12">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', marginBottom: '12px', flexWrap: 'wrap' }}>
                        <h6 className="fw-bold text-secondary mb-0 text-uppercase" style={{ letterSpacing: '0.5px' }}>Linha do Tempo de Intervenções</h6>
                        <button
                          type="button"
                          onClick={abrirNovaAlteracaoDoHistorico}
                          style={{
                            height: '34px',
                            padding: '0 14px',
                            border: '1px solid #fde68a',
                            borderRadius: '9px',
                            background: '#fffbeb',
                            color: '#92400e',
                            fontSize: '12.5px',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            gap: '6px',
                            cursor: 'pointer',
                            flexShrink: 0,
                          }}
                        >
                          <i className="bi bi-plus-lg" aria-hidden="true"></i>
                          Nova Alteração
                        </button>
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
                            <button
                              type="button"
                              onClick={abrirNovaAlteracaoDoHistorico}
                              style={{
                                height: '36px',
                                marginTop: '14px',
                                padding: '0 14px',
                                border: '1px solid #cbd5e1',
                                borderRadius: '9px',
                                background: '#ffffff',
                                color: '#334155',
                                fontSize: '12.5px',
                                fontWeight: 600,
                                cursor: 'pointer',
                              }}
                            >
                              <i className="bi bi-plus-lg me-2" aria-hidden="true"></i>
                              Registrar Primeira Alteração
                            </button>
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
                <div className={`app-modal-footer card-footer bg-white py-3 px-4 px-md-5 border-top flex-shrink-0 d-flex justify-content-between align-items-center${modalAcao === 'relatorios' ? ' report-builder-footer' : ''}${isHoursModal ? ' app-hours-modal-footer' : ''}`} style={{ padding: modalAcao === 'painel_alteracao' ? '14px 20px' : undefined, borderTop: modalAcao === 'painel_alteracao' ? '1px solid #f1f5f9' : undefined, background: '#ffffff', borderBottomLeftRadius: isHoursModal ? '20px' : '16px', borderBottomRightRadius: isHoursModal ? '20px' : '16px', flexShrink: 0, zIndex: 11 }}>
                  <div className="d-flex gap-3 align-items-center" style={{ minWidth: 0 }}>
                    {modalAcao === 'relatorios' && (
                      <span style={{ color: '#64748b', fontSize: '0.82rem', whiteSpace: 'nowrap' }}>
                        {filtroRel.fonteDados === 'fechamento'
                          ? `${itensFechamentoSelecionadosLista.length} itens serão exportados · ${new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(resumoFechamento.valorTotal)}`
                          : `${processarDadosRelatorio().length} registros serão exportados`}
                      </span>
                    )}
                    {modalAcao === 'painel_alteracao' && (
                      <>
                        <button className="btn btn-outline-secondary fw-bold shadow-sm transition-all d-inline-flex align-items-center" style={{ height: '36px', padding: '0 14px', borderRadius: '9px', fontSize: '13px', gap: '8px' }} onClick={(e) => abrirModalAcao('editar_alteracao', null, e)}>
                          <i className="bi bi-pencil"></i>
                          <span>Editar</span>
                        </button>
                        <button className="btn btn-outline-danger fw-bold shadow-sm transition-all d-inline-flex align-items-center" style={{ height: '36px', padding: '0 14px', borderRadius: '9px', fontSize: '13px', gap: '8px' }} onClick={(e) => abrirModalAcao('excluir_alteracao', null, e)}>
                          <i className="bi bi-trash"></i>
                          <span>Excluir</span>
                        </button>
                      </>
                    )}
                  </div>

                  <div className="d-flex gap-2 gap-md-3 flex-wrap justify-content-end">
                    {modalAcao === 'painel_alteracao' ? (
                      <button className="btn btn-primary fw-bold shadow-sm transition-all d-inline-flex align-items-center justify-content-center" style={modalAcao === 'painel_alteracao' ? { height: '36px', padding: '0 18px', borderRadius: '9px', fontSize: '13px', fontWeight: 600, gap: '8px' } : { borderRadius: '10px' }} onClick={() => setModalAcao(null)}>
                        <span>Fechar Janela</span>
                      </button>
                    ) : isHoursModal ? (
                      <button type="button" className="btn btn-primary fw-bold px-5 shadow-sm transition-all horas-modal-footer-action" onClick={handleVoltar}>Concluir / Voltar</button>
                    ) : modalAcao === 'detalhes' || modalAcao === 'historico_alteracoes' || modalAcao === 'detalhes_alteracao' ? (
                      <button type="button" className="btn btn-primary fw-bold px-5 shadow-sm transition-all gabarito-cost-footer-btn" onClick={handleVoltar}>Voltar</button>
                    ) : modalAcao === 'relatorios' ? (
                      <>
                        <button className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light" disabled={exportandoExcel || (filtroRel.fonteDados === 'fechamento' && itensFechamentoSelecionadosLista.length === 0)} onClick={() => setModalAcao(null)}>Cancelar</button>
                        <button
                          type="button"
                          className="btn btn-success fw-bold px-4 shadow-sm transition-all d-inline-flex align-items-center justify-content-center"
                          disabled={exportandoExcel || (filtroRel.fonteDados === 'fechamento' && itensFechamentoSelecionadosLista.length === 0)}
                          onClick={() => void exportarExcel()}
                        >
                          {exportandoExcel ? (
                            <>
                              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
                              <span>Gerando Excel...</span>
                            </>
                          ) : (
                            <>
                              <i className="bi bi-file-earmark-spreadsheet me-2"></i>
                              <span>Gerar Excel</span>
                            </>
                          )}
                        </button>
                        <button className="btn btn-primary fw-bold px-4 shadow-sm transition-all" disabled={exportandoExcel || (filtroRel.fonteDados === 'fechamento' && itensFechamentoSelecionadosLista.length === 0)} onClick={exportarPDF}>
                          <i className="bi bi-filetype-pdf me-2"></i> Gerar PDF
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className={`btn bg-white px-4 py-2 rounded-3 fw-bold transition-all shadow-none${modalAcao === 'nova_alteracao_global' ? ' alt-modal-cancel' : ''}`}
                          style={{ border: '1px solid #cbd5e1', color: '#334155', fontSize: '0.86rem' }}
                          onClick={handleVoltar}
                        >
                          Cancelar
                        </button>
                        <button
                          type="button"
                          className={`btn fw-bold px-4 py-2 rounded-3 shadow-sm transition-all d-inline-flex align-items-center gap-2 ${modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' ? 'btn-danger' : 'btn-primary'}${modalAcao === 'nova_alteracao_global' ? ' alt-modal-confirm' : ''}`}
                          disabled={modalAcao === 'nova_alteracao_global' && salvandoNovaAlteracao}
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
                          ) : modalAcao === 'nova_alteracao_global' && salvandoNovaAlteracao ? (
                            <>
                              <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                              <span>Salvando...</span>
                            </>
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
            style={{ position: 'fixed', inset: 0, padding: '16px', backgroundColor: 'rgba(15, 23, 42, 0.85)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(5px)', boxSizing: 'border-box' }}
            onClick={() => setImagemPreviewFullScreen(null)}
          >
            <div className="position-relative" onClick={(e) => e.stopPropagation()}>
              <button
                className="btn btn-light position-absolute rounded-circle shadow d-flex align-items-center justify-content-center"
                style={{ top: '-14px', right: '-14px', width: '35px', height: '35px', zIndex: 10000 }}
                onClick={() => setImagemPreviewFullScreen(null)}
              >
                <i className="bi bi-x-lg"></i>
              </button>
              <img src={imagemPreviewFullScreen} alt="Preview" style={{ maxWidth: 'min(92vw, 1200px)', maxHeight: 'calc(100dvh - 48px)', borderRadius: '8px', objectFit: 'contain', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }} />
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