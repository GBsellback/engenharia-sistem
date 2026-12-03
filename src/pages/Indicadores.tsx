import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import toast from 'react-hot-toast';
import { SlidingTabs } from '../components/SlidingTabs';
import { ModalWrapper } from '../components/ModalWrapper';
import { useContextMenu } from '../components/ContextMenuContext';
import './Indicadores.css';

const CUSTO_HORA_ENGENHARIA = 60 * 1.4; // R$ 84,00/h (padrão oficial do backend)
const MESES_ABV = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_COMPLETOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const pluralize = (count: number, singular: string, plural: string): string => `${count} ${count === 1 ? singular : plural}`;

type ModuloBI = 'kanban' | 'gabaritos' | 'compras_ops' | 'melhorias' | 'infra';
type ModoPeriodo = 'all' | 'year' | 'month';

interface KanbanUserRaw {
  id: string;
  name: string;
  avatarUrl?: string;
  initials?: string;
}

interface KanbanChecklistRaw {
  id: string;
  title: string;
  completed: boolean;
  assignee?: KanbanUserRaw;
  priority?: string;
}

interface KanbanCommentRaw {
  id: string;
  user: string;
  avatar?: string;
  text: string;
  time: string;
  isSystem?: boolean;
  completionDate?: string;
}

interface KanbanTaskRaw {
  id: string;
  title: string;
  description: string;
  columnId: 'rotinas' | 'backlog' | 'execucao' | 'validacao' | 'concluido' | string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'Urgente' | string;
  tag: 'Processo' | 'Dispositivo' | 'Melhoria' | 'Rotina' | string;
  area?: string;
  assignees?: KanbanUserRaw[];
  startDate?: string;
  dueDate?: string;
  checklists?: KanbanChecklistRaw[];
  subtasks?: Array<{ id: string; title: string; completed: boolean }>;
  comments?: KanbanCommentRaw[];
  attachments?: any[];
  originId?: string;
  approved?: boolean;
  parentId?: string;
  is_rotina?: boolean | number;
  frequencia?: 'diaria' | 'semanal' | 'quinzenal' | 'mensal' | string | null;
  proxima_execucao?: string | null;
}

interface KanbanRotinaLogRaw {
  id: number | string;
  tarefa_id: string;
  tarefa_titulo?: string;
  frequencia?: string;
  area?: string;
  priority?: string;
  usuario_id?: string | null;
  usuario_nome?: string;
  data_prevista: string;
  data_execucao: string;
  no_prazo: boolean | number;
  observacao?: string | null;
}

interface AlteracaoGabaritoRaw {
  id?: number | string;
  gabarito_id?: number | string;
  revisao: string;
  motivo: string;
  data: string;
  data_conclusao?: string | null;
  status: string;
  horas: number;
  tipo_classificacao: string;
  mp_custo_transformacao: number;
  custo_total_alteracao: number;
}

interface GabaritoRaw {
  id: string;
  referencia: string;
  nome: string;
  conjunto: string;
  ref_conjunto: string;
  modelo_maquina?: string | null;
  codigo_contabil?: string | null;
  data_criacao: string;
  data_conclusao?: string | null;
  status_atual: string;
  tamanho: string;
  qtd: number;
  mp_custo_transformacao: number;
  valor_total: number;
  custo_base_total: number;
  custo_alteracoes_total: number;
  custo_manutencoes_total: number;
  horas_projeto: number;
  horas_cadastro: number;
  horas_montagem: number;
  horas_total: number;
  lista_alteracoes?: AlteracaoGabaritoRaw[];
  historico?: Array<{ status: string; data: string }>;
}

interface CompraRaw {
  id: number;
  data_solicitacao: string;
  oc_enviada: string | null;
  descricao: string;
  setor_destino: string | null;
  data_envio_aprovacao: string | null;
  data_aprovacao: string | null;
  data_oc_recebida: string | null;
  data_conclusao?: string | null;
  updated_at?: string | null;
  status: string;
}

interface OpRaw {
  id: number;
  lote: string;
  descricao: string;
  referencia: string | null;
  data_solicitacao: string;
  created_at?: string | null;
  data_conclusao?: string | null;
  updated_at?: string | null;
  status: string;
}

interface MelhoriaRaw {
  id: number;
  setor_recebedor: string;
  titulo: string;
  descricao: string;
  tem_projeto_vinculado: boolean | number;
  gabarito_referencia: string | null;
  ativo_vinculado_referencia?: string | null;
  tipo_ativo_vinculado?: string;
  custo_implementacao: number;
  ganho_estimado: number;
  periodicidade_ganho: 'Única' | 'Mensal' | 'Anual';
  tipo_impacto: string;
  status: string;
  data_registro: string;
  data_conclusao?: string | null;
  updated_at?: string | null;
}

interface ProjetoInfraRaw {
  id: number;
  referencia: string;
  titulo: string;
  descricao: string;
  status_atual: string;
  custo_material: number;
  custo_mao_obra: number;
  horas_projeto: number;
  horas_cadastro: number;
  horas_montagem: number;
  horas_total: number;
  valor_imobilizado: number;
  data_criacao: string;
  data_conclusao?: string | null;
  updated_at?: string | null;
}

interface DrilldownRow {
  id: string;
  codigo: string;
  titulo: string;
  subtitulo: string;
  categoria: string;
  valorPrincipal: string;
  valorSecundario?: string;
  data: string;
  status: string;
  statusColor: string;
  kanbanTaskId?: string;
  checklistTotal?: number;
  checklistCompleted?: number;
  priority?: string;
  dueDateState?: 'overdue' | 'today' | 'upcoming' | 'neutral' | 'none';
  dueDateLabel?: string;
  daysOverdue?: number;
}

type DrilldownTipo = 'completed' | 'wip' | 'checklists' | 'overdue';
type DrilldownQuickFilter = 'all' | 'overdue' | 'highPriority';

interface DrilldownState {
  titulo: string;
  subtitulo: string;
  resumoBadge: string;
  rotaModulo: string;
  labelBotaoModulo: string;
  tipo?: DrilldownTipo;
  colunas: {
    codigo: string;
    titulo: string;
    categoria: string;
    metrica: string;
  };
  linhas: DrilldownRow[];
}

const parseSystemDate = (raw?: string | null, anoReferencia?: number): Date | null => {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (!trimmed) return null;

  // Formato dos logs do Kanban: "DD/MM às HH:mm" (ex: "30/10 às 14:20")
  const logMatch = /^(\d{2})\/(\d{2})\s+às\s+(\d{2}):(\d{2})/i.exec(trimmed);
  if (logMatch) {
    const day = Number(logMatch[1]);
    const month = Number(logMatch[2]);
    const hours = Number(logMatch[3]);
    const minutes = Number(logMatch[4]);
    if (!anoReferencia) return null;
    const year = anoReferencia;
    const dt = new Date(year, month - 1, day, hours, minutes, 0);
    return !isNaN(dt.getTime()) &&
      dt.getFullYear() === year &&
      dt.getMonth() === month - 1 &&
      dt.getDate() === day
      ? dt
      : null;
  }

  // Formato DD/MM/YYYY (usado por /api/gabaritos)
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const dt = new Date(year, month - 1, day, 12, 0, 0);
    return !isNaN(dt.getTime()) &&
      dt.getFullYear() === year &&
      dt.getMonth() === month - 1 &&
      dt.getDate() === day
      ? dt
      : null;
  }

  // Formato YYYY-MM-DD ou ISO timestamp
  const isoDateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateOnly) {
    const year = Number(isoDateOnly[1]);
    const month = Number(isoDateOnly[2]);
    const day = Number(isoDateOnly[3]);
    const dt = new Date(year, month - 1, day, 12, 0, 0);
    return !isNaN(dt.getTime()) &&
      dt.getFullYear() === year &&
      dt.getMonth() === month - 1 &&
      dt.getDate() === day
      ? dt
      : null;
  }

  // ISO timestamp com timezone explícito (Z ou ±HH:mm): preservar data pura (00:00Z / 03:00Z) ou converter hora real para local
  const isoWithTz = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(Z|[+-]\d{2}:?\d{2})$/.exec(trimmed);
  if (isoWithTz) {
    const year = Number(isoWithTz[1]);
    const month = Number(isoWithTz[2]);
    const day = Number(isoWithTz[3]);
    const hh = Number(isoWithTz[4]);
    const mm = Number(isoWithTz[5]);
    const ss = Number(isoWithTz[6]);
    const tz = isoWithTz[7];
    if (tz === 'Z' && mm === 0 && ss === 0 && (hh === 0 || hh === 3)) {
      const dt = new Date(year, month - 1, day, 12, 0, 0);
      return !isNaN(dt.getTime()) ? dt : null;
    }
    const dt = new Date(trimmed);
    return !isNaN(dt.getTime()) ? dt : null;
  }

  // DATETIME local sem timezone (YYYY-MM-DD HH:mm:ss ou YYYY-MM-DDTHH:mm:ss)
  const isoLocal = /^(\d{4})-(\d{2})-(\d{2})[T\s](\d{2}):(\d{2})(?::(\d{2}))?/.exec(trimmed);
  if (isoLocal) {
    const year = Number(isoLocal[1]);
    const month = Number(isoLocal[2]);
    const day = Number(isoLocal[3]);
    const hh = Number(isoLocal[4]);
    const mm = Number(isoLocal[5]);
    const ss = Number(isoLocal[6] || 0);
    const dt = new Date(year, month - 1, day, hh, mm, ss);
    return !isNaN(dt.getTime()) &&
      dt.getFullYear() === year &&
      dt.getMonth() === month - 1 &&
      dt.getDate() === day
      ? dt
      : null;
  }

  return null;
};

const formatDateBR = (raw?: string | null): string => {
  const dt = parseSystemDate(raw);
  if (!dt) return '--/--/----';
  return dt.toLocaleDateString('pt-BR');
};

const toYearMonthKey = (dt: Date | null): string => {
  if (!dt) return '';
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
};

const normalizeStatusGab = (st?: string): string => (st === 'Liberado' ? 'Concluído' : (st || 'Projeto'));

const getDataConclusaoGabarito = (g: GabaritoRaw): string | null => {
  if (normalizeStatusGab(g.status_atual) !== 'Concluído') return null;
  if (g.data_conclusao?.trim()) return g.data_conclusao.trim();
  const histConcluido = [...(g.historico || [])]
    .reverse()
    .find(h => h.status === 'Concluído' || h.status === 'Liberado');
  if (histConcluido?.data?.trim()) return histConcluido.data.trim();
  return null;
};

const getDataConclusaoAlteracao = (a: AlteracaoGabaritoRaw): string | null => {
  if (!['concluido', 'liberado'].includes(normalizeStatusKey(a.status))) return null;
  return a.data_conclusao?.trim() || a.data?.trim() || null;
};

const normalizeStatusKey = (status?: string | null): string =>
  String(status || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase();

const normalizarTagKanban = (t: KanbanTaskRaw): 'Processo' | 'Dispositivo' | 'Melhoria' | 'Layout' | 'Rotina' => {
  if (Boolean(t.is_rotina) || t.columnId === 'rotinas' || t.tag === 'Rotina') return 'Rotina';
  if (t.tag === 'Dispositivo') return 'Dispositivo';
  if (t.tag === 'Melhoria') return 'Melhoria';
  if (t.tag === 'Layout') return 'Layout';
  return 'Processo';
};

const isCompraConcluida = (status?: string | null): boolean =>
  ['concluida', 'concluido', 'entregue', 'finalizada', 'finalizado'].includes(normalizeStatusKey(status));

const isCompraCancelada = (status?: string | null): boolean =>
  ['cancelada', 'cancelado'].includes(normalizeStatusKey(status));

const normalizeCompraStatus = (status?: string | null): string => {
  const key = normalizeStatusKey(status);
  if (key === 'pendente') return 'Pendente';
  if (key === 'em aprovacao') return 'Em Aprovação';
  if (key === 'aprovado' || key === 'aprovada') return 'Aprovada';
  if (key === 'comprado' || key === 'comprada') return 'Comprada';
  if (key === 'entregue') return 'Entregue';
  if (key === 'finalizado' || key === 'finalizada') return 'Finalizada';
  if (key === 'concluido' || key === 'concluida') return 'Concluída';
  if (key === 'cancelado' || key === 'cancelada') return 'Cancelada';
  return String(status || '').trim() || 'Pendente';
};

const isOpCancelada = (status?: string | null): boolean =>
  ['cancelada', 'cancelado'].includes(normalizeStatusKey(status));

const isOpFinalizada = (status?: string | null): boolean =>
  ['finalizado', 'concluido', 'concluida'].includes(normalizeStatusKey(status));

const isAlteracaoConcluida = (status?: string | null): boolean =>
  ['concluido', 'liberado'].includes(normalizeStatusKey(status));

const isAlteracaoCancelada = (status?: string | null): boolean =>
  ['cancelado', 'cancelada'].includes(normalizeStatusKey(status));

const getCustoAlteracao = (alteracao: AlteracaoGabaritoRaw): number => {
  const custo = Number(alteracao.custo_total_alteracao);
  if (Number.isFinite(custo) && custo > 0) return custo;
  const calculado = (Number(alteracao.mp_custo_transformacao) || 0) + (Number(alteracao.horas) || 0) * CUSTO_HORA_ENGENHARIA;
  return Number.isFinite(calculado) ? calculado : 0;
};

const getCustoBaseGabarito = (gabarito: GabaritoRaw): number => {
  const custoBase = Number(gabarito.custo_base_total);
  if (Number.isFinite(custoBase) && custoBase > 0) return custoBase;
  const valorTotal = Number(gabarito.valor_total);
  if (Number.isFinite(valorTotal) && valorTotal > 0) return valorTotal;
  const calculado = (Number(gabarito.mp_custo_transformacao) || 0) + getHorasBaseGabarito(gabarito) * CUSTO_HORA_ENGENHARIA;
  return Number.isFinite(calculado) ? calculado : 0;
};

const getHorasBaseGabarito = (gabarito: GabaritoRaw): number => {
  const horasPorEtapa =
    (Number(gabarito.horas_projeto) || 0) +
    (Number(gabarito.horas_cadastro) || 0) +
    (Number(gabarito.horas_montagem) || 0);
  const horasTotal = Number(gabarito.horas_total);
  return Number.isFinite(horasTotal) && (horasTotal > 0 || horasPorEtapa === 0)
    ? horasTotal
    : horasPorEtapa;
};

const getDataConclusaoCompra = (c: CompraRaw): string | null => {
  if (!isCompraConcluida(c.status)) return null;
  return c.data_conclusao?.trim() || c.data_oc_recebida?.trim() || c.updated_at?.trim() || c.data_solicitacao?.trim() || null;
};

const getDataConclusaoOp = (o: OpRaw): string | null => {
  if (!isOpFinalizada(o.status)) return null;
  return o.data_conclusao?.trim() || o.updated_at?.trim() || o.data_solicitacao?.trim() || null;
};

const getDataConclusaoMelhoria = (m: MelhoriaRaw): string | null => {
  if (m.status !== 'Implementado') return null;
  return m.data_conclusao?.trim() || m.updated_at?.trim() || m.data_registro?.trim() || null;
};

const getDataConclusaoInfra = (p: ProjetoInfraRaw): string | null => {
  if (!['concluido', 'concluida'].includes(normalizeStatusKey(p.status_atual))) return null;
  return p.data_conclusao?.trim() || p.updated_at?.trim() || p.data_criacao?.trim() || null;
};

const isInfraCancelado = (status?: string | null): boolean =>
  ['cancelado', 'cancelada'].includes(normalizeStatusKey(status));

const getDataConclusaoKanbanTask = (t: KanbanTaskRaw): string | null => {
  if (t.columnId !== 'concluido') return null;
  const anoRef =
    parseSystemDate(t.dueDate)?.getFullYear() ||
    parseSystemDate(t.startDate)?.getFullYear() ||
    new Date().getFullYear();
  const comments = t.comments || [];
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i];
    if (c.isSystem && (/conclu/i.test(c.text) || /finaliz/i.test(c.text))) {
      const rawDate = c.completionDate || c.time;
      const dt = parseSystemDate(rawDate, anoRef);
      if (dt) return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
    }
  }
  return null;
};

const formatDeltaMes = (atual: number, anterior: number, labelAnt: string): string => {
  const diff = atual - anterior;
  if (diff !== 0) {
    const sinal = diff > 0 ? '+' : '-';
    return `${sinal}${pluralize(Math.abs(diff), 'entrega', 'entregas')} vs ${labelAnt} (${anterior})`;
  }
  return `Igual a ${labelAnt} (${anterior})`;
};

const formatBRL = (val: number): string =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0);

const formatBRLCompact = (val: number): string => {
  const n = Number(val) || 0;
  if (Math.abs(n) >= 1_000_000) return `R$ ${(n / 1_000_000).toFixed(2).replace('.', ',')}M`;
  if (Math.abs(n) >= 10_000) return `R$ ${(n / 1_000).toFixed(1).replace('.', ',')}k`;
  return formatBRL(n);
};

const pct = (part: number, total: number): number => {
  if (!total || total <= 0) return 0;
  return Math.round((part / total) * 100);
};

const diasEntre = (inicio?: string | null, fim?: string | null): number | null => {
  const d1 = parseSystemDate(inicio);
  const d2 = parseSystemDate(fim);
  if (!d1 || !d2) return null;
  const diff = (d2.getTime() - d1.getTime()) / (1000 * 3600 * 24);
  return diff >= 0 ? Math.round(diff) : null;
};

const diasDesdeHoje = (inicio?: string | null): number => {
  const d1 = parseSystemDate(inicio);
  if (!d1) return 0;
  const agora = new Date();
  const hojeOnly = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate());
  const d1Only = new Date(d1.getFullYear(), d1.getMonth(), d1.getDate());
  return Math.max(0, Math.round((hojeOnly.getTime() - d1Only.getTime()) / (1000 * 3600 * 24)));
};

const statusColorHex = (status?: string): string => {
  switch (status) {
    case 'Concluído':
    case 'Liberado':
    case 'Concluída':
    case 'Entregue':
    case 'Finalizada':
    case 'Finalizado':
    case 'Implementado':
      return '#16a34a';
    case 'Aprovada':
    case 'Comprada':
      return '#0d9488';
    case 'Projeto':
    case 'Em Estudo':
    case 'Em Aprovação':
    case 'Em Andamento':
    case 'Iniciado':
      return '#0284c7';
    case 'Fabricação':
    case 'Fabricação/Execução':
    case 'Em Execução':
      return '#2563eb';
    case 'Tryout':
    case 'Pendente':
      return '#d97706';
    case 'Cancelado':
    case 'Cancelada':
      return '#dc2626';
    default:
      return '#475569';
  }
};

const CustomChartTooltip = ({
  active,
  payload,
  label,
  isCurrency = false,
  unitSuffix = '',
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string }>;
  label?: string;
  isCurrency?: boolean;
  unitSuffix?: string;
}) => {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div
      style={{
        backgroundColor: '#0f172a',
        color: '#ffffff',
        padding: '0.65rem 0.85rem',
        borderRadius: '0.65rem',
        border: '1px solid #334155',
        boxShadow: '0 12px 24px -6px rgba(15, 23, 42, 0.35)',
        fontSize: '0.78rem',
      }}
    >
      {label && (
        <div className="fw-bold mb-1 pb-1" style={{ borderBottom: '1px solid rgba(255,255,255,0.15)', color: '#e2e8f0' }}>
          {label}
        </div>
      )}
      <div className="d-flex flex-column gap-1">
        {payload.map((entry, idx) => {
          const val = Number(entry.value) || 0;
          const formatted = isCurrency ? formatBRL(val) : `${val.toLocaleString('pt-BR')}${unitSuffix}`;
          return (
            <div key={idx} className="d-flex align-items-center justify-content-between gap-3 tabular-nums">
              <span className="d-inline-flex align-items-center gap-1.5" style={{ color: '#cbd5e1', fontWeight: 600 }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: entry.color || '#3b82f6', display: 'inline-block', marginRight: '6px' }} />
                {entry.name}:
              </span>
              <strong style={{ color: '#ffffff' }}>{formatted}</strong>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface KpiCardBIProps {
  titulo: string;
  valor: string;
  subtitulo: string;
  detalheRodape: string;
  icone: string;
  corHex: string;
  onClick: () => void;
  refined?: boolean;
}

const KpiCardBI: React.FC<KpiCardBIProps> = ({
  titulo,
  valor,
  subtitulo,
  detalheRodape,
  icone,
  corHex,
  onClick,
  refined = false,
}) => (
  <button
    type="button"
    className={`hc-bi-kpi-card${refined ? ' hc-bi-kpi-card-refined' : ''}`}
    style={{ '--kpi-accent': corHex } as React.CSSProperties}
    onClick={onClick}
    title="Clique para abrir o detalhamento completo"
  >
    <div className="d-flex align-items-start justify-content-between gap-2 w-100" style={{ minHeight: '34px' }}>
      <span
        className="text-uppercase fw-bold"
        style={{ fontSize: '0.72rem', letterSpacing: '0.05em', color: '#475569' }}
      >
        {titulo}
      </span>
      <span
        className="d-inline-flex align-items-center justify-content-center flex-shrink-0"
        style={{
          width: '36px',
          height: '36px',
          borderRadius: '10px',
          backgroundColor: `${corHex}18`,
          border: `1px solid ${corHex}35`,
          color: corHex,
        }}
      >
        <i className={`bi ${icone}`} style={{ fontSize: '1rem' }}></i>
      </span>
    </div>

    <div className="my-1">
      <div className="fw-bold tabular-nums text-truncate" style={{ fontSize: '1.55rem', lineHeight: 1.15, color: '#0f172a' }}>
        {valor}
      </div>
      <div className="text-truncate mt-0.5" style={{ fontSize: '0.78rem', color: '#334155', fontWeight: 600 }}>
        {subtitulo}
      </div>
    </div>

    <div
      className="d-flex align-items-center justify-content-between w-100 pt-2 mt-1"
      style={{ borderTop: '1px solid #e2e8f0', fontSize: '0.73rem', fontWeight: 700, color: '#1d4ed8' }}
    >
      <span className="text-truncate" style={{ color: '#475569', fontWeight: 600 }}>{detalheRodape}</span>
      <span className="d-inline-flex align-items-center flex-shrink-0 ms-2 hc-bi-kpi-detail" style={{ color: '#2563eb' }}>
        Detalhar <i className="bi bi-arrow-up-right ms-1 hc-bi-kpi-arrow" style={{ fontSize: '0.68rem' }}></i>
      </span>
    </div>
  </button>
);

interface MesJanelaBI {
  key: string;
  label: string;
  mesAno: string;
  year: number;
  month: number;
}

interface LinhaMatrizBI {
  id: string;
  nome: string;
  corDot: string;
  valoresPorMes: Record<string, number>;
  total: number;
  onClickCelula?: (monthKey: string, monthLabel: string) => void;
}

interface MatrizConclusaoMensalProps {
  titulo: string;
  subtitulo: string;
  meses: MesJanelaBI[];
  mesAtivoKey: string | null;
  onToggleMonth: (year: number, month: number, key: string) => void;
  linhas: LinhaMatrizBI[];
  onClickTotalMes?: (monthKey: string, monthLabel: string) => void;
  linhaFinanceira?: {
    rotulo: string;
    valoresPorMes: Record<string, number>;
    total: number;
  };
}

const MatrizConclusaoMensal: React.FC<MatrizConclusaoMensalProps> = ({
  titulo,
  subtitulo,
  meses,
  mesAtivoKey,
  onToggleMonth,
  linhas,
  onClickTotalMes,
  linhaFinanceira,
}) => {
  const totalPorMes = meses.reduce<Record<string, number>>((acc, m) => {
    acc[m.key] = linhas.reduce((sum, l) => sum + (l.valoresPorMes[m.key] || 0), 0);
    return acc;
  }, {});
  const totalGeralJanela = linhas.reduce((sum, l) => sum + l.total, 0);

  return (
    <div className="hc-bi-panel">
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <div className="hc-bi-panel-title d-flex align-items-center gap-2">
            <span className="hc-bi-matrix-icon-box">
              <i className="bi bi-calendar2-check-fill"></i>
            </span>
            <span>{titulo}</span>
          </div>
          <div className="hc-bi-panel-subtitle">{subtitulo}</div>
        </div>
        <span className="hc-bi-matrix-hint">
          <i className="bi bi-info-circle" aria-hidden="true"></i>
          Clique no mês para filtrar ou no número verde para listar os concluídos
        </span>
      </div>

      <div className="hc-bi-matrix-wrap">
        <table className="hc-bi-matrix tabular-nums">
          <thead>
            <tr>
              <th style={{ width: '290px' }}>Categoria / Subcategoria</th>
              {meses.map(m => {
                const ativo = mesAtivoKey === m.key;
                return (
                  <th
                    key={m.key}
                    className={`text-center hc-month-col ${ativo ? 'hc-month-active' : ''}`}
                    onClick={() => onToggleMonth(m.year, m.month, m.key)}
                    title={ativo ? 'Clique novamente para voltar a Todo o Histórico' : `Filtrar indicadores por ${m.label}`}
                  >
                    <div>{m.label}</div>
                    {ativo && (
                      <div className="hc-bi-month-filtered">
                        FILTRADO
                      </div>
                    )}
                  </th>
                );
              })}
              <th className="text-center" style={{ backgroundColor: '#e2e8f0', color: '#0f172a' }}>
                Total ({meses.length}M)
              </th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(linha => (
              <tr key={linha.id}>
                <td>
                  <div className="d-flex align-items-center gap-2">
                    <span
                      style={{
                        width: '9px',
                        height: '9px',
                        borderRadius: '50%',
                        backgroundColor: linha.corDot,
                        flexShrink: 0,
                      }}
                    />
                    <span className="fw-bold" style={{ color: '#0f172a' }}>{linha.nome}</span>
                  </div>
                </td>
                {meses.map(m => {
                  const qtd = linha.valoresPorMes[m.key] || 0;
                  const ativo = mesAtivoKey === m.key;
                  return (
                    <td key={m.key} className={`text-center ${ativo ? 'hc-month-active' : ''}`}>
                      {qtd > 0 ? (
                        <button
                          type="button"
                          className="hc-bi-count-pill"
                          onClick={() => linha.onClickCelula?.(m.key, m.label)}
                          title={`Ver ${pluralize(qtd, 'item', 'itens')} ${qtd === 1 ? 'concluído' : 'concluídos'} de "${linha.nome}" em ${m.label}`}
                        >
                          {qtd}
                        </button>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                  );
                })}
                <td className="text-center fw-bold" style={{ backgroundColor: '#f8fafc', color: '#0f172a' }}>
                  {linha.total}
                </td>
              </tr>
            ))}

            <tr className="hc-matrix-total">
              <td>Total Concluído no Mês</td>
              {meses.map(m => {
                const totMes = totalPorMes[m.key] || 0;
                const ativo = mesAtivoKey === m.key;
                return (
                  <td key={m.key} className={`text-center ${ativo ? 'hc-month-active' : ''}`}>
                    {totMes > 0 && onClickTotalMes ? (
                      <button
                        type="button"
                        className="hc-bi-count-pill"
                        style={{ backgroundColor: '#16a34a', borderColor: '#15803d', color: '#ffffff' }}
                        onClick={() => onClickTotalMes(m.key, m.label)}
                        title={`Listar todas as ${totMes} entregas concluídas em ${m.label}`}
                      >
                        {totMes}
                      </button>
                    ) : (
                      <span>{totMes}</span>
                    )}
                  </td>
                );
              })}
              <td className="text-center" style={{ backgroundColor: '#dcfce7', color: '#166534' }}>
                {totalGeralJanela}
              </td>
            </tr>

            {linhaFinanceira && (
              <tr style={{ backgroundColor: '#f8fafc' }}>
                <td className="fw-bold" style={{ color: '#334155', fontSize: '0.76rem', borderTop: '1px dashed #cbd5e1' }}>
                  <i className="bi bi-currency-dollar me-1" style={{ color: '#16a34a' }}></i>
                  {linhaFinanceira.rotulo}
                </td>
                {meses.map(m => {
                  const val = linhaFinanceira.valoresPorMes[m.key] || 0;
                  const ativo = mesAtivoKey === m.key;
                  return (
                    <td
                      key={m.key}
                      className={`text-center fw-bold ${ativo ? 'hc-month-active' : ''}`}
                      style={{ fontSize: '0.75rem', color: val > 0 ? '#047857' : '#94a3b8', borderTop: '1px dashed #cbd5e1' }}
                    >
                      {val > 0 ? formatBRLCompact(val) : '—'}
                    </td>
                  );
                })}
                <td
                  className="text-center fw-bold"
                  style={{ fontSize: '0.77rem', color: '#047857', backgroundColor: '#f0fdf4', borderTop: '1px dashed #cbd5e1' }}
                >
                  {formatBRLCompact(linhaFinanceira.total)}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const Indicadores: React.FC = () => {
  const { showContextMenu } = useContextMenu();
  const navigate = useNavigate();
  const hoje = useMemo(() => new Date(), []);

  const [moduloAtivo, setModuloAtivo] = useState<ModuloBI>('kanban');
  const [modoPeriodo, setModoPeriodo] = useState<ModoPeriodo>('month');
  const [anoSelecionado, setAnoSelecionado] = useState<number>(hoje.getFullYear());
  const [mesSelecionado, setMesSelecionado] = useState<number>(hoje.getMonth() + 1); // 1..12
  const [janelaEvolucao, setJanelaEvolucao] = useState<3 | 6 | 12>(6);
  const [modoGrafico, setModoGrafico] = useState<'conclusoes' | 'financeiro'>('conclusoes');
  const [isPeriodPopoverOpen, setIsPeriodPopoverOpen] = useState(false);
  const [isMatrizGeralOpen, setIsMatrizGeralOpen] = useState(false);

  const [carregando, setCarregando] = useState(true);
  const [atualizando, setAtualizando] = useState(false);

  // Bases brutas dos módulos
  const [kanbanTasks, setKanbanTasks] = useState<KanbanTaskRaw[]>([]);
  const [rotinaLogs, setRotinaLogs] = useState<KanbanRotinaLogRaw[]>([]);
  const [gabaritos, setGabaritos] = useState<GabaritoRaw[]>([]);
  const [compras, setCompras] = useState<CompraRaw[]>([]);
  const [ops, setOps] = useState<OpRaw[]>([]);
  const [melhorias, setMelhorias] = useState<MelhoriaRaw[]>([]);
  const [projetosInfra, setProjetosInfra] = useState<ProjetoInfraRaw[]>([]);

  // Modal de Drill-down
  const [drilldown, setDrilldown] = useState<DrilldownState | null>(null);
  const [buscaDrilldown, setBuscaDrilldown] = useState('');
  const [filtroRapidoDrilldown, setFiltroRapidoDrilldown] = useState<DrilldownQuickFilter>('all');

  useEffect(() => {
    setFiltroRapidoDrilldown('all');
  }, [drilldown]);

  const carregarTodasBases = useCallback(async (silencioso = false) => {
    if (silencioso) setAtualizando(true);
    else setCarregando(true);

    try {
      const [resGab, resComp, resOps, resMel, resInfra, resKanban, resRotinas] = await Promise.allSettled([
        fetch('http://localhost:3000/api/gabaritos'),
        fetch('http://localhost:3000/api/compras'),
        fetch('http://localhost:3000/api/ops'),
        fetch('http://localhost:3000/api/melhorias'),
        fetch('http://localhost:3000/api/projetos-melhoria'),
        fetch('http://localhost:3000/api/kanban'),
        fetch('http://localhost:3000/api/kanban/rotinas/logs'),
      ]);

      let loadedTasks: KanbanTaskRaw[] = [];
      if (resKanban.status === 'fulfilled' && resKanban.value.ok) {
        loadedTasks = await resKanban.value.json();
        setKanbanTasks(loadedTasks);
      }

      let logsDaApi: KanbanRotinaLogRaw[] = [];
      if (resRotinas.status === 'fulfilled' && resRotinas.value.ok) {
        const dataRotinas = await resRotinas.value.json();
        logsDaApi = Array.isArray(dataRotinas) ? dataRotinas : (dataRotinas.logs || []);
      }
      setRotinaLogs(logsDaApi);
      if (resGab.status === 'fulfilled' && resGab.value.ok) {
        setGabaritos(await resGab.value.json());
      }
      if (resComp.status === 'fulfilled' && resComp.value.ok) {
        setCompras(await resComp.value.json());
      }
      if (resOps.status === 'fulfilled' && resOps.value.ok) {
        setOps(await resOps.value.json());
      }
      if (resMel.status === 'fulfilled' && resMel.value.ok) {
        setMelhorias(await resMel.value.json());
      }
      if (resInfra.status === 'fulfilled' && resInfra.value.ok) {
        setProjetosInfra(await resInfra.value.json());
      }

      if (silencioso) toast.success('Indicadores sincronizados com sucesso!');
    } catch (err) {
      console.error('Erro ao carregar dados do BI:', err);
      toast.error('Falha ao sincronizar alguns indicadores.');
    } finally {
      setCarregando(false);
      setAtualizando(false);
    }
  }, []);

  useEffect(() => {
    void carregarTodasBases(false);
  }, [carregarTodasBases]);

  const copiarCodigo = (codigo?: string) => {
    const limpo = codigo?.trim();
    if (!limpo || limpo === '-' || limpo === 'Sem ref.') return;
    navigator.clipboard.writeText(limpo)
      .then(() => toast.success(`Código "${limpo}" copiado!`))
      .catch(() => toast.error('Não foi possível copiar o código.'));
  };

  // Filtro unificado por período selecionado
  const pertenceAoPeriodo = useCallback((rawDate?: string | null): boolean => {
    if (modoPeriodo === 'all') return true;
    const dt = parseSystemDate(rawDate);
    if (!dt) return false;
    if (modoPeriodo === 'year') return dt.getFullYear() === anoSelecionado;
    return dt.getFullYear() === anoSelecionado && (dt.getMonth() + 1) === mesSelecionado;
  }, [modoPeriodo, anoSelecionado, mesSelecionado]);

  // Janela de meses para gráficos e matriz de conclusões (3M / 6M / 12M)
  const mesesEvolucao = useMemo<MesJanelaBI[]>(() => {
    const refYear = modoPeriodo === 'all' ? hoje.getFullYear() : anoSelecionado;
    const refMonth = modoPeriodo === 'month' ? mesSelecionado : (refYear === hoje.getFullYear() ? hoje.getMonth() + 1 : 12);

    const lista: MesJanelaBI[] = [];
    for (let offset = janelaEvolucao - 1; offset >= 0; offset--) {
      const dt = new Date(refYear, refMonth - 1 - offset, 1);
      const y = dt.getFullYear();
      const m = dt.getMonth() + 1;
      lista.push({
        key: `${y}-${String(m).padStart(2, '0')}`,
        label: `${MESES_ABV[m - 1]}/${String(y).slice(2)}`,
        mesAno: `${String(m).padStart(2, '0')}/${y}`,
        year: y,
        month: m,
      });
    }
    return lista;
  }, [modoPeriodo, anoSelecionado, mesSelecionado, janelaEvolucao, hoje]);

  const mesAtivoKey = useMemo(() => {
    if (modoPeriodo !== 'month') return null;
    return `${anoSelecionado}-${String(mesSelecionado).padStart(2, '0')}`;
  }, [modoPeriodo, anoSelecionado, mesSelecionado]);

  const mesAnteriorInfo = useMemo(() => {
    const dtAnt = new Date(anoSelecionado, mesSelecionado - 2, 1);
    const y = dtAnt.getFullYear();
    const m = dtAnt.getMonth() + 1;
    return {
      key: `${y}-${String(m).padStart(2, '0')}`,
      label: `${MESES_ABV[m - 1]}/${String(y).slice(2)}`,
    };
  }, [anoSelecionado, mesSelecionado]);

  const handleToggleMonth = useCallback((year: number, month: number, key: string) => {
    if (modoPeriodo === 'month' && `${anoSelecionado}-${String(mesSelecionado).padStart(2, '0')}` === key) {
      setModoPeriodo('all');
    } else {
      setAnoSelecionado(year);
      setMesSelecionado(month);
      setModoPeriodo('month');
    }
  }, [modoPeriodo, anoSelecionado, mesSelecionado]);

  // =========================================================================
  // 0. CONSOLIDAÇÃO: KANBAN DE TAREFAS
  // =========================================================================
  const biKanban = useMemo(() => {
    const hojeDateOnly = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

    const pertenceAoPeriodoTask = (t: KanbanTaskRaw): boolean => {
      if (modoPeriodo === 'all') return true;
      const dc = getDataConclusaoKanbanTask(t);
      if (dc) return pertenceAoPeriodo(dc);
      if (t.dueDate && pertenceAoPeriodo(t.dueDate)) return true;
      if (t.startDate && pertenceAoPeriodo(t.startDate)) return true;
      if (!t.dueDate && !t.startDate) {
        return anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1);
      }
      return false;
    };

    const tasksPrincipais = kanbanTasks.filter(t => !t.parentId);
    const tasksPrincipaisPeriodo = tasksPrincipais.filter(pertenceAoPeriodoTask);
    const subtarefasPeriodo = kanbanTasks.filter(t => Boolean(t.parentId) && pertenceAoPeriodoTask(t));

    const concluidos = kanbanTasks.filter(
      t => !t.parentId && t.columnId === 'concluido' && Boolean(getDataConclusaoKanbanTask(t) && pertenceAoPeriodo(getDataConclusaoKanbanTask(t)))
    );
    const subtarefasConcluidas = kanbanTasks.filter(
      t => Boolean(t.parentId) && t.columnId === 'concluido' && Boolean(getDataConclusaoKanbanTask(t) && pertenceAoPeriodo(getDataConclusaoKanbanTask(t)))
    );

    const concluidosMesAnt = kanbanTasks.filter(
      t => t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mesAnteriorInfo.key
    ).length + rotinaLogs.filter(
      l => toYearMonthKey(parseSystemDate(l.data_execucao)) === mesAnteriorInfo.key
    ).length;

    const emAberto = tasksPrincipais.filter(t => t.columnId !== 'concluido');
    const tarefasEscopoStatus = [...emAberto, ...concluidos];
    const emExecucao = emAberto.filter(t => t.columnId === 'execucao').length;
    const emValidacao = emAberto.filter(t => t.columnId === 'validacao').length;
    const taxaConclusao = pct(concluidos.length, tarefasEscopoStatus.length);

    let totalChecklists = 0;
    let checklistsConcluidos = 0;
    emAberto.forEach(t => {
      const list = (t.checklists && t.checklists.length > 0) ? t.checklists : (t.subtasks || []);
      list.forEach(c => {
        totalChecklists += 1;
        if (c.completed) checklistsConcluidos += 1;
      });
    });
    const pctChecklists = pct(checklistsConcluidos, totalChecklists);

    const atrasadas = emAberto.filter(t => {
      if (!t.dueDate) return false;
      const dt = parseSystemDate(t.dueDate);
      if (!dt) return false;
      const dtOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
      return dtOnly.getTime() < hojeDateOnly.getTime();
    });

    const vencendoHoje = emAberto.filter(t => {
      if (!t.dueDate) return false;
      const dt = parseSystemDate(t.dueDate);
      if (!dt) return false;
      const dtOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
      return dtOnly.getTime() === hojeDateOnly.getTime();
    });

    const urgentesAtivas = emAberto.filter(t => t.priority === 'Urgente');

    // 1. Lead Time Médio (Ciclo de Entrega entre startDate/dueDate e dataConclusao)
    const prazosLeadTime = concluidos
      .map(t => {
        const dc = getDataConclusaoKanbanTask(t);
        const inicio = t.startDate || t.dueDate;
        return diasEntre(inicio, dc);
      })
      .filter((d): d is number => d !== null);

    const leadTimeMedio = prazosLeadTime.length > 0
      ? (prazosLeadTime.reduce((a, b) => a + b, 0) / prazosLeadTime.length)
      : null;

    // 2. Métricas de Desempenho de Rotinas (kanban_rotina_logs)
    const mapaTarefasPorId = new Map<string, KanbanTaskRaw>();
    kanbanTasks.forEach(t => mapaTarefasPorId.set(String(t.id), t));

    const logsRotinaPeriodo = rotinaLogs.filter(l =>
      Boolean(parseSystemDate(l.data_execucao) && pertenceAoPeriodo(l.data_execucao))
    );
    const totalExecucoesRotina = logsRotinaPeriodo.length;
    const logsRotinaAvaliaveis = logsRotinaPeriodo.filter(l => Boolean(parseSystemDate(l.data_prevista)));
    const rotinasNoPrazo = logsRotinaAvaliaveis.filter(l => Boolean(l.no_prazo)).length;
    const rotinasComAtraso = logsRotinaAvaliaveis.length - rotinasNoPrazo;
    const taxaPontualidadeRotinas: number | null = logsRotinaAvaliaveis.length > 0
      ? Math.round((rotinasNoPrazo / logsRotinaAvaliaveis.length) * 100)
      : null;

    // 3. Cumprimento de Prazo (On-Time Delivery - OTD: dataConclusao <= dueDate + check-ins de rotina)
    const tarefasComPrazo = concluidos.filter(t => Boolean(parseSystemDate(t.dueDate)));
    const tarefasNoPrazo = tarefasComPrazo.filter(t => {
      const dc = getDataConclusaoKanbanTask(t);
      if (!dc || !t.dueDate) return false;
      const dtConc = parseSystemDate(dc);
      const dtPrazo = parseSystemDate(t.dueDate);
      if (!dtConc || !dtPrazo) return false;
      const dtConcOnly = new Date(dtConc.getFullYear(), dtConc.getMonth(), dtConc.getDate());
      const dtPrazoOnly = new Date(dtPrazo.getFullYear(), dtPrazo.getMonth(), dtPrazo.getDate());
      return dtConcOnly.getTime() <= dtPrazoOnly.getTime();
    });
    const totalAvaliadosOTD = tarefasComPrazo.length + logsRotinaAvaliaveis.length;
    const totalNoPrazoOTD = tarefasNoPrazo.length + rotinasNoPrazo;
    const pctOTD: number | null = totalAvaliadosOTD > 0 ? pct(totalNoPrazoOTD, totalAvaliadosOTD) : null;

    // 4. Tarefas Órfãs (Sem Responsável)
    const tarefasOrfas = emAberto.filter(t => !t.assignees || t.assignees.length === 0);

    // 5. Engajamento & Documentação
    let totalComentariosEquipe = 0;
    let totalAnexos = 0;
    emAberto.forEach(t => {
      totalComentariosEquipe += (t.comments || []).filter(c => !c.isSystem).length;
      totalAnexos += (t.attachments || []).length;
    });

    const statusDist = [
      { name: 'Rotinas (Ciclo)', stage: 'rotinas', value: emAberto.filter(t => Boolean(t.is_rotina) || t.columnId === 'rotinas').length, color: '#6366f1' },
      { name: 'Backlog (Fila)', stage: 'backlog', value: emAberto.filter(t => !t.is_rotina && t.columnId === 'backlog').length, color: '#64748b' },
      { name: 'Execução (Gemba)', stage: 'execucao', value: emAberto.filter(t => !t.is_rotina && t.columnId === 'execucao').length, color: '#2563eb' },
      { name: 'Validação', stage: 'validacao', value: emAberto.filter(t => !t.is_rotina && t.columnId === 'validacao').length, color: '#f59e0b' },
      { name: 'Concluído', stage: 'concluido', value: concluidos.length, color: '#16a34a' },
    ];

    const rotinasAtivas = emAberto.filter(t => Boolean(t.is_rotina) || t.columnId === 'rotinas');
    const rotinasAtrasadasAgora = rotinasAtivas.filter(t => {
      const prox = t.proxima_execucao || t.dueDate;
      if (!prox) return false;
      const dt = parseSystemDate(prox);
      if (!dt) return false;
      const dtOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
      return dtOnly.getTime() < hojeDateOnly.getTime();
    });

    const mapaGargalosRotina = new Map<string, {
      tarefa_id: string;
      titulo: string;
      frequencia: string;
      totalExecucoes: number;
      atrasos: number;
      noPrazo: number;
      atrasadaNoQuadro: boolean;
      proximaExecucao: string;
    }>();

    logsRotinaAvaliaveis.forEach(l => {
      const tid = String(l.tarefa_id);
      const tRef = mapaTarefasPorId.get(tid);
      const cur = mapaGargalosRotina.get(tid) || {
        tarefa_id: tid,
        titulo: tRef?.title || l.tarefa_titulo || 'Rotina Operacional',
        frequencia: String(tRef?.frequencia || l.frequencia || 'semanal'),
        totalExecucoes: 0,
        atrasos: 0,
        noPrazo: 0,
        atrasadaNoQuadro: false,
        proximaExecucao: String(tRef?.proxima_execucao || tRef?.dueDate || l.data_prevista || ''),
      };
      cur.totalExecucoes += 1;
      if (Boolean(l.no_prazo)) cur.noPrazo += 1;
      else cur.atrasos += 1;
      mapaGargalosRotina.set(tid, cur);
    });

    rotinasAtrasadasAgora.forEach(t => {
      const tid = String(t.id);
      const cur = mapaGargalosRotina.get(tid) || {
        tarefa_id: tid,
        titulo: t.title || 'Rotina sem título',
        frequencia: String(t.frequencia || 'semanal'),
        totalExecucoes: 0,
        atrasos: 0,
        noPrazo: 0,
        atrasadaNoQuadro: true,
        proximaExecucao: String(t.proxima_execucao || t.dueDate || ''),
      };
      cur.atrasadaNoQuadro = true;
      mapaGargalosRotina.set(tid, cur);
    });

    const topGargalosRotinas = Array.from(mapaGargalosRotina.values())
      .filter(g => g.atrasos > 0)
      .sort((a, b) => b.atrasos - a.atrasos || b.totalExecucoes - a.totalExecucoes)
      .slice(0, 3);

    const tagDist = [
      { tag: 'Processo', label: 'Processo', color: '#2563eb', qtd: tarefasEscopoStatus.filter(t => normalizarTagKanban(t) === 'Processo').length, concluidos: concluidos.filter(t => normalizarTagKanban(t) === 'Processo').length },
      { tag: 'Dispositivo', label: 'Dispositivo', color: '#0d9488', qtd: tarefasEscopoStatus.filter(t => normalizarTagKanban(t) === 'Dispositivo').length, concluidos: concluidos.filter(t => normalizarTagKanban(t) === 'Dispositivo').length },
      { tag: 'Melhoria', label: 'Melhoria', color: '#ea580c', qtd: tarefasEscopoStatus.filter(t => normalizarTagKanban(t) === 'Melhoria').length, concluidos: concluidos.filter(t => normalizarTagKanban(t) === 'Melhoria').length },
      { tag: 'Layout', label: 'Layout', color: '#db2777', qtd: tarefasEscopoStatus.filter(t => normalizarTagKanban(t) === 'Layout').length, concluidos: concluidos.filter(t => normalizarTagKanban(t) === 'Layout').length },
      { tag: 'Rotina', label: 'Rotina', color: '#7c3aed', qtd: tarefasEscopoStatus.filter(t => normalizarTagKanban(t) === 'Rotina').length, concluidos: concluidos.filter(t => normalizarTagKanban(t) === 'Rotina').length },
    ];

    const prioridadeDist = [
      { label: 'Urgente', color: '#dc2626', qtd: emAberto.filter(t => t.priority === 'Urgente').length },
      { label: 'Alta', color: '#ea580c', qtd: emAberto.filter(t => t.priority === 'Alta').length },
      { label: 'Média', color: '#2563eb', qtd: emAberto.filter(t => t.priority === 'Média').length },
      { label: 'Baixa', color: '#64748b', qtd: emAberto.filter(t => (t.priority || 'Baixa') === 'Baixa').length },
    ];

    const mapaAssignees = new Map<string, { user: KanbanUserRaw; ativas: number; concluidas: number }>();
    tarefasEscopoStatus.forEach(t => {
      (t.assignees || []).forEach(u => {
        const cur = mapaAssignees.get(u.id || u.name) || { user: u, ativas: 0, concluidas: 0 };
        if (t.columnId === 'concluido') {
          cur.concluidas += 1;
        } else {
          cur.ativas += 1;
        }
        mapaAssignees.set(u.id || u.name, cur);
      });
    });
    const cargaResponsaveis = Array.from(mapaAssignees.values())
      .sort((a, b) => b.ativas - a.ativas || b.concluidas - a.concluidas)
      .slice(0, 5);

    const filaAtencao = [...emAberto]
      .map(t => {
        let atrasado = false;
        let diasRestantes: number | null = null;
        if (t.dueDate) {
          const dt = parseSystemDate(t.dueDate);
          if (dt) {
            const dtOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
            const diffMs = dtOnly.getTime() - hojeDateOnly.getTime();
            diasRestantes = Math.round(diffMs / (1000 * 3600 * 24));
            atrasado = diasRestantes < 0;
          }
        }
        const prioridadePeso: Record<string, number> = { Urgente: 4, Alta: 3, Média: 2, Baixa: 1 };
        const peso = prioridadePeso[t.priority] || 1;
        return {
          task: t,
          atrasado,
          diasRestantes,
          peso,
        };
      })
      .sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || b.peso - a.peso || (a.diasRestantes ?? 999) - (b.diasRestantes ?? 999));

    const evolucao = mesesEvolucao.map(m => {
      const iniciadasMes = kanbanTasks.filter(t => !t.parentId && toYearMonthKey(parseSystemDate(t.startDate)) === m.key);
      const concluidasMes = kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === m.key);
      const subConcluidasMes = kanbanTasks.filter(t => Boolean(t.parentId) && t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === m.key);

      const procConc = concluidasMes.filter(t => normalizarTagKanban(t) === 'Processo').length;
      const dispConc = concluidasMes.filter(t => normalizarTagKanban(t) === 'Dispositivo').length;
      const melhConc = concluidasMes.filter(t => normalizarTagKanban(t) === 'Melhoria').length;
      const layoutConc = concluidasMes.filter(t => normalizarTagKanban(t) === 'Layout').length;
      const rotLogsMes = rotinaLogs.filter(l => toYearMonthKey(parseSystemDate(l.data_execucao)) === m.key).length;
      const rotConc = concluidasMes.filter(t => normalizarTagKanban(t) === 'Rotina').length + rotLogsMes;

      return {
        mes: m.label,
        key: m.key,
        DemandasIniciadas: iniciadasMes.length,
        DemandasConcluidas: concluidasMes.length + subConcluidasMes.length + rotLogsMes,
        TotalConcluido: concluidasMes.length + subConcluidasMes.length + rotLogsMes,
        ProcessoConcluido: procConc,
        DispositivoConcluido: dispConc,
        MelhoriaConcluida: melhConc,
        LayoutConcluido: layoutConc,
        RotinaConcluida: rotConc,
        SubtarefasConcluidas: subConcluidasMes.length,
      };
    });

    const totalConcluidosPeriodo = concluidos.length + subtarefasConcluidas.length + totalExecucoesRotina;

    return {
      tasksPrincipaisPeriodo,
      subtarefasPeriodo,
      concluidos,
      subtarefasConcluidas,
      tarefasEscopoStatus,
      totalConcluidosPeriodo,
      concluidosMesAnt,
      emAberto,
      emExecucao,
      emValidacao,
      taxaConclusao,
      totalChecklists,
      checklistsConcluidos,
      pctChecklists,
      atrasadas,
      vencendoHoje,
      urgentesAtivas,
      leadTimeMedio,
      pctOTD,
      tarefasOrfas,
      totalComentariosEquipe,
      totalAnexos,
      statusDist,
      tagDist,
      prioridadeDist,
      cargaResponsaveis,
      filaAtencao,
      evolucao,
      logsRotinaPeriodo,
      totalExecucoesRotina,
      totalExecucoesRotinaAvaliaveis: logsRotinaAvaliaveis.length,
      rotinasNoPrazo,
      rotinasComAtraso,
      taxaPontualidadeRotinas,
      rotinasAtivasCount: rotinasAtivas.length,
      rotinasAtrasadasAgoraCount: rotinasAtrasadasAgora.length,
      topGargalosRotinas,
    };
  }, [kanbanTasks, rotinaLogs, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key, anoSelecionado, mesSelecionado, modoPeriodo, hoje]);

  // =========================================================================
  // 1. CONSOLIDAÇÃO: GABARITOS & ALTERAÇÕES
  // =========================================================================
  const biGabaritos = useMemo(() => {
    const filtrados = gabaritos.filter(g => pertenceAoPeriodo(g.data_criacao));
    const concluidosNoPeriodo = gabaritos.filter(g => {
      const dc = getDataConclusaoGabarito(g);
      return Boolean(dc && pertenceAoPeriodo(dc));
    });
    const concluidosMesAnt = gabaritos.filter(g => toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === mesAnteriorInfo.key);

    // Alterações do período de solicitação, alterações concluídas no período e WIP ativo.
    const todasAlteracoes: Array<AlteracaoGabaritoRaw & { gabarito: GabaritoRaw }> = [];
    const todasAlteracoesPeriodo: Array<AlteracaoGabaritoRaw & { gabarito: GabaritoRaw }> = [];
    const todasAlteracoesConcluidasPeriodo: Array<AlteracaoGabaritoRaw & { gabarito: GabaritoRaw; dataConc: string }> = [];
    let altConcluidasMesAnt = 0;

    gabaritos.forEach(g => {
      (g.lista_alteracoes || []).forEach(alt => {
        todasAlteracoes.push({ ...alt, gabarito: g });
        if (pertenceAoPeriodo(alt.data)) {
          todasAlteracoesPeriodo.push({ ...alt, gabarito: g });
        }
        const dcAlt = getDataConclusaoAlteracao(alt);
        if (dcAlt) {
          if (pertenceAoPeriodo(dcAlt)) {
            todasAlteracoesConcluidasPeriodo.push({ ...alt, gabarito: g, dataConc: dcAlt });
          }
          if (toYearMonthKey(parseSystemDate(dcAlt)) === mesAnteriorInfo.key) {
            altConcluidasMesAnt += 1;
          }
        }
      });
    });

    const altMelhConcluidasPeriodo = todasAlteracoesConcluidasPeriodo.filter(a => (a.tipo_classificacao || 'Melhoria') === 'Melhoria');
    const altManutConcluidasPeriodo = todasAlteracoesConcluidasPeriodo.filter(a => a.tipo_classificacao === 'Manutenção');
    const alteracoesAtivas = todasAlteracoes.filter(a =>
      !isAlteracaoConcluida(a.status) && !isAlteracaoCancelada(a.status)
    );
    const emAndamentoGlobal = gabaritos.filter(g => normalizeStatusGab(g.status_atual) !== 'Concluído');
    const alteracoesEscopoMap = new Map<string, typeof todasAlteracoes[number]>();
    [...alteracoesAtivas, ...todasAlteracoesConcluidasPeriodo].forEach(a => {
      const key = String(a.id ?? `${a.gabarito.id}:${a.revisao}:${a.data}`);
      alteracoesEscopoMap.set(key, a);
    });
    const alteracoesEscopo = Array.from(alteracoesEscopoMap.values());

    // Escopo unificado (abertos no período + concluídos no período) para não perder nenhum item ativo/entregue
    const mapaUnificado = new Map<string, GabaritoRaw>();
    filtrados.forEach(g => mapaUnificado.set(g.id, g));
    concluidosNoPeriodo.forEach(g => mapaUnificado.set(g.id, g));
    const escopoPeriodo = Array.from(mapaUnificado.values());
    const mapaStatusGabaritos = new Map<string, GabaritoRaw>();
    emAndamentoGlobal.forEach(g => mapaStatusGabaritos.set(g.id, g));
    concluidosNoPeriodo.forEach(g => mapaStatusGabaritos.set(g.id, g));
    const escopoStatusGabaritos = Array.from(mapaStatusGabaritos.values());

    const totalProjetos = filtrados.length;
    const totalUnidadesAbertasPeriodo = filtrados
      .filter(g => normalizeStatusGab(g.status_atual) !== 'Concluído')
      .reduce((acc, g) => acc + (Number(g.qtd) || 1), 0);
    const concluidos = concluidosNoPeriodo;

    const capexBaseConcluidoPeriodo = concluidosNoPeriodo.reduce((acc, g) => acc + getCustoBaseGabarito(g), 0);
    const capexMelhoriasConcluidasPeriodo = altMelhConcluidasPeriodo.reduce((acc, a) => acc + getCustoAlteracao(a), 0);
    const capexBaseWIP = emAndamentoGlobal.reduce((acc, g) => acc + getCustoBaseGabarito(g), 0);
    const capexMelhoriasWIP = alteracoesAtivas
      .filter(a => (a.tipo_classificacao || 'Melhoria') === 'Melhoria')
      .reduce((acc, a) => acc + getCustoAlteracao(a), 0);
    const capexConcluidoPeriodo = capexBaseConcluidoPeriodo + capexMelhoriasConcluidasPeriodo;
    const capexWIP = capexBaseWIP + capexMelhoriasWIP;
    const capexBase = capexBaseConcluidoPeriodo + capexBaseWIP;
    const capexMelhorias = capexMelhoriasConcluidasPeriodo + capexMelhoriasWIP;
    const capexTotal = capexConcluidoPeriodo + capexWIP;

    const horasProjeto = escopoStatusGabaritos.reduce((acc, g) => acc + (Number(g.horas_projeto) || 0), 0);
    const horasCadastro = escopoStatusGabaritos.reduce((acc, g) => acc + (Number(g.horas_cadastro) || 0), 0);
    const horasMontagem = escopoStatusGabaritos.reduce((acc, g) => acc + (Number(g.horas_montagem) || 0), 0);
    const horasBaseConcluidasPeriodo = concluidosNoPeriodo.reduce((acc, g) => acc + getHorasBaseGabarito(g), 0);
    const horasBaseWIP = emAndamentoGlobal.reduce((acc, g) => acc + getHorasBaseGabarito(g), 0);
    const horasAlteracoesConcluidasPeriodo = todasAlteracoesConcluidasPeriodo.reduce((acc, a) => acc + (Number(a.horas) || 0), 0);
    const horasAlteracoesWIP = alteracoesAtivas.reduce((acc, a) => acc + (Number(a.horas) || 0), 0);
    const horasBaseTotal = horasBaseConcluidasPeriodo + horasBaseWIP;
    const horasIntervencoes = horasAlteracoesConcluidasPeriodo + horasAlteracoesWIP;
    const horasConcluidasPeriodo = horasBaseConcluidasPeriodo + horasAlteracoesConcluidasPeriodo;
    const horasWIP = horasBaseWIP + horasAlteracoesWIP;
    const horasTotaisEngenharia = horasConcluidasPeriodo + horasWIP;

    const altMelhorias = todasAlteracoesPeriodo.filter(a => (a.tipo_classificacao || 'Melhoria') === 'Melhoria');
    const altManutencoes = todasAlteracoesPeriodo.filter(a => a.tipo_classificacao === 'Manutenção');
    const custoManutencoesPeriodo = altManutConcluidasPeriodo.reduce((acc, a) => acc + getCustoAlteracao(a), 0);
    const custoManutencoesWIP = alteracoesAtivas
      .filter(a => a.tipo_classificacao === 'Manutenção')
      .reduce((acc, a) => acc + getCustoAlteracao(a), 0);

    const statusDist = [
      { name: 'Projeto', value: escopoStatusGabaritos.filter(g => normalizeStatusGab(g.status_atual) === 'Projeto').length, color: '#0284c7' },
      { name: 'Fabricação', value: escopoStatusGabaritos.filter(g => normalizeStatusGab(g.status_atual) === 'Fabricação').length, color: '#2563eb' },
      { name: 'Tryout', value: escopoStatusGabaritos.filter(g => normalizeStatusGab(g.status_atual) === 'Tryout').length, color: '#d97706' },
      { name: 'Concluído', value: concluidosNoPeriodo.length, color: '#16a34a' },
    ];

    const evolucao = mesesEvolucao.map(m => {
      const gabsConcMes = gabaritos.filter(g => toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === m.key);

      let melConcMes = 0;
      let manutConcMes = 0;
      let capexEntregueAltMes = 0;
      let manutencaoConcluidaMes = 0;

      gabaritos.forEach(g => {
        (g.lista_alteracoes || []).forEach(a => {
          const custoAlt = getCustoAlteracao(a);
          const dcAlt = getDataConclusaoAlteracao(a);
          if (dcAlt && toYearMonthKey(parseSystemDate(dcAlt)) === m.key) {
            if (a.tipo_classificacao === 'Manutenção') {
              manutConcMes += 1;
              manutencaoConcluidaMes += custoAlt;
            }
            else {
              melConcMes += 1;
              capexEntregueAltMes += custoAlt;
            }
          }
        });
      });

      const capexEntregueBaseMes = gabsConcMes.reduce((acc, g) => acc + getCustoBaseGabarito(g), 0);

      return {
        mes: m.label,
        key: m.key,
        Imobilizado: Number((capexEntregueBaseMes + capexEntregueAltMes).toFixed(2)),
        Manutencao: Number(manutencaoConcluidaMes.toFixed(2)),
        GabaritosConcluidos: gabsConcMes.length,
        MelhoriasConcluidas: melConcMes,
        ManutencoesConcluidas: manutConcMes,
        CapexConcluido: Number((capexEntregueBaseMes + capexEntregueAltMes).toFixed(2)),
      };
    });

    const ranking = [...escopoStatusGabaritos]
      .map(g => {
        const valorImob = getCustoBaseGabarito(g) + (g.lista_alteracoes || [])
          .filter(a => (a.tipo_classificacao || 'Melhoria') === 'Melhoria')
          .reduce((acc, a) => acc + getCustoAlteracao(a), 0);
        const hItem = getHorasBaseGabarito(g);
        return {
          ...g,
          valorImob,
          hItem,
          statusNorm: normalizeStatusGab(g.status_atual),
          dataConc: getDataConclusaoGabarito(g),
        };
      })
      .sort((a, b) => b.valorImob - a.valorImob || b.hItem - a.hItem);

    return {
      filtrados,
      escopoPeriodo,
      escopoStatusGabaritos,
      alteracoesEscopo,
      alteracoesAtivas,
      todasAlteracoes,
      todasAlteracoesPeriodo,
      todasAlteracoesConcluidasPeriodo,
      altMelhConcluidasPeriodo,
      altManutConcluidasPeriodo,
      totalProjetos,
      totalUnidadesAbertasPeriodo,
      concluidos,
      concluidosMesAnt: concluidosMesAnt.length + altConcluidasMesAnt,
      totalEntregasPeriodo: concluidosNoPeriodo.length + todasAlteracoesConcluidasPeriodo.length,
      emAndamentoGlobal,
      capexBase,
      capexMelhorias,
      capexTotal,
      capexConcluidoPeriodo,
      capexBaseWIP,
      capexMelhoriasWIP,
      capexWIP,
      horasProjeto,
      horasCadastro,
      horasMontagem,
      horasIntervencoes,
      horasTotaisEngenharia,
      horasConcluidasPeriodo,
      horasWIP,
      horasBaseTotal,
      horasBaseWIP,
      altMelhorias,
      altManutencoes,
      custoManutencoesPeriodo,
      custoManutencoesWIP,
      statusDist,
      statusDistTotal: escopoStatusGabaritos.length,
      evolucao,
      ranking,
    };
  }, [gabaritos, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key]);

  // =========================================================================
  // 2. CONSOLIDAÇÃO: COMPRAS E OPS
  // =========================================================================
  const biComprasOps = useMemo(() => {
    const comprasFiltradas = compras.filter(c => pertenceAoPeriodo(c.data_solicitacao));
    const opsFiltradas = ops.filter(o => pertenceAoPeriodo(o.data_solicitacao));

    const comprasConcluidasPeriodo = compras.filter(c => {
      const dc = getDataConclusaoCompra(c);
      return Boolean(dc && pertenceAoPeriodo(dc));
    });
    const opsFinalizadasPeriodo = ops.filter(o => {
      const dc = getDataConclusaoOp(o);
      return Boolean(dc && pertenceAoPeriodo(dc));
    });

    const entregasMesAnt =
      compras.filter(c => toYearMonthKey(parseSystemDate(getDataConclusaoCompra(c))) === mesAnteriorInfo.key).length +
      ops.filter(o => toYearMonthKey(parseSystemDate(getDataConclusaoOp(o))) === mesAnteriorInfo.key).length;

    const comprasAbertasGlobal = compras.filter(c => !isCompraConcluida(c.status) && !isCompraCancelada(c.status));
    const opsAbertasGlobal = ops.filter(o => !isOpFinalizada(o.status) && !isOpCancelada(o.status));
    const comprasAbertasPeriodo = comprasFiltradas.filter(c => !isCompraConcluida(c.status) && !isCompraCancelada(c.status));
    const opsAbertasPeriodo = opsFiltradas.filter(o => !isOpFinalizada(o.status) && !isOpCancelada(o.status));

    const comprasEscopoMap = new Map<number, CompraRaw>();
    comprasFiltradas.forEach(c => comprasEscopoMap.set(c.id, c));
    comprasConcluidasPeriodo.forEach(c => comprasEscopoMap.set(c.id, c));
    const comprasEscopoPeriodo = Array.from(comprasEscopoMap.values());

    const opsEscopoMap = new Map<number, OpRaw>();
    opsFiltradas.forEach(o => opsEscopoMap.set(o.id, o));
    opsFinalizadasPeriodo.forEach(o => opsEscopoMap.set(o.id, o));
    const opsEscopoPeriodo = Array.from(opsEscopoMap.values());

    const comprasConcluidasOuAprov = comprasEscopoPeriodo.filter(c =>
      ['aprovada', 'comprada'].includes(normalizeStatusKey(c.status)) || isCompraConcluida(c.status)
    );
    const comprasComOC = comprasEscopoPeriodo.filter(c => Boolean(c.oc_enviada?.trim()));
    const comprasAtrasadas = comprasAbertasGlobal.filter(c => diasDesdeHoje(c.data_solicitacao) > 5);
    const opsAtrasadas = opsAbertasGlobal.filter(o => diasDesdeHoje(o.data_solicitacao) > 5);

    // Lead time médio de aprovação e de recebimento de OC
    const basePrazos = comprasEscopoPeriodo;
    const prazosAprovacao = basePrazos
      .map(c => diasEntre(c.data_solicitacao, c.data_aprovacao))
      .filter((d): d is number => d !== null);
    const mediaDiasAprovacao = prazosAprovacao.length > 0
      ? (prazosAprovacao.reduce((a, b) => a + b, 0) / prazosAprovacao.length)
      : null;

    const prazosRecebimentoOC = basePrazos
      .map(c => diasEntre(c.data_solicitacao, c.data_oc_recebida))
      .filter((d): d is number => d !== null);
    const mediaDiasOC = prazosRecebimentoOC.length > 0
      ? (prazosRecebimentoOC.reduce((a, b) => a + b, 0) / prazosRecebimentoOC.length)
      : null;

    const buildStatusDistribution = <T,>(
      items: T[],
      getStatus: (item: T) => string,
      order: string[],
    ) => {
      const counts = new Map<string, number>();
      items.forEach(item => {
        const status = getStatus(item);
        counts.set(status, (counts.get(status) || 0) + 1);
      });
      return Array.from(counts.entries())
        .map(([name, value]) => ({ name, value, color: statusColorHex(name) }))
        .sort((a, b) => {
          const aOrder = order.indexOf(a.name);
          const bOrder = order.indexOf(b.name);
          if (aOrder < 0 && bOrder < 0) return a.name.localeCompare(b.name);
          if (aOrder < 0) return 1;
          if (bOrder < 0) return -1;
          return aOrder - bOrder;
        });
    };

    const statusComprasDist = buildStatusDistribution(
      comprasEscopoPeriodo,
      c => normalizeCompraStatus(c.status),
      ['Pendente', 'Em Aprovação', 'Aprovada', 'Comprada', 'Entregue', 'Concluída', 'Cancelada'],
    );
    const statusOpsDist = buildStatusDistribution(
      opsEscopoPeriodo,
      o => {
        const key = normalizeStatusKey(o.status);
        if (key === 'pendente') return 'Pendente';
        if (key === 'em andamento') return 'Em Andamento';
        if (isOpFinalizada(o.status)) return 'Finalizado';
        if (isOpCancelada(o.status)) return 'Cancelado';
        return String(o.status || '').trim() || 'Pendente';
      },
      ['Pendente', 'Em Andamento', 'Finalizado', 'Cancelado'],
    );

    // Top Setores Destino (Solicitações vs Concluídas no Período)
    const mapaSetores = new Map<string, { qtd: number; concluidas: number }>();
    comprasFiltradas.forEach(c => {
      const setor = c.setor_destino?.trim() || 'Não informado';
      const cur = mapaSetores.get(setor) || { qtd: 0, concluidas: 0 };
      cur.qtd += 1;
      mapaSetores.set(setor, cur);
    });
    comprasConcluidasPeriodo.forEach(c => {
      const setor = c.setor_destino?.trim() || 'Não informado';
      const cur = mapaSetores.get(setor) || { qtd: 0, concluidas: 0 };
      cur.concluidas += 1;
      mapaSetores.set(setor, cur);
    });

    const topSetores = Array.from(mapaSetores.entries())
      .map(([setor, info]) => ({ setor, ...info }))
      .sort((a, b) => b.concluidas - a.concluidas || b.qtd - a.qtd)
      .slice(0, 5);

    const evolucao = mesesEvolucao.map(m => ({
      mes: m.label,
      key: m.key,
      Compras: compras.filter(c => toYearMonthKey(parseSystemDate(c.data_solicitacao)) === m.key).length,
      OPs: ops.filter(o => toYearMonthKey(parseSystemDate(o.data_solicitacao)) === m.key).length,
      ComprasConcluidas: compras.filter(c => toYearMonthKey(parseSystemDate(getDataConclusaoCompra(c))) === m.key).length,
      OPsFinalizadas: ops.filter(o => toYearMonthKey(parseSystemDate(getDataConclusaoOp(o))) === m.key).length,
    }));

    // Fila prioritária global em aberto (ordenada por maior tempo de espera)
    const filaPrioritaria = [
      ...comprasAbertasGlobal
        .map(c => ({
          id: `comp-${c.id}`,
          tipo: 'Compra' as const,
          codigo: c.oc_enviada?.trim() ? `OC ${c.oc_enviada.trim()}` : `SOL #${c.id}`,
          titulo: c.descricao || 'Solicitação sem descrição',
          subtitulo: c.setor_destino?.trim() || 'Setor não informado',
          diasAberto: diasDesdeHoje(c.data_solicitacao),
          atrasado: diasDesdeHoje(c.data_solicitacao) > 5,
          data: formatDateBR(c.data_solicitacao),
          status: c.status || 'Pendente',
        })),
      ...opsAbertasGlobal
        .map(o => ({
          id: `op-${o.id}`,
          tipo: 'OP' as const,
          codigo: o.lote?.trim() ? `Lote ${o.lote.trim()}` : `OP #${o.id}`,
          titulo: o.descricao || 'OP sem descrição',
          subtitulo: o.referencia?.trim() ? `Ref: ${o.referencia.trim()}` : 'Sem referência',
          diasAberto: diasDesdeHoje(o.data_solicitacao),
          atrasado: diasDesdeHoje(o.data_solicitacao) > 5,
          data: formatDateBR(o.data_solicitacao),
          status: o.status || 'Pendente',
        })),
    ].sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || b.diasAberto - a.diasAberto);

    return {
      comprasFiltradas,
      opsFiltradas,
      comprasAbertasPeriodo,
      opsAbertasPeriodo,
      comprasAbertasGlobal,
      opsAbertasGlobal,
      comprasConcluidasPeriodo,
      opsFinalizadasPeriodo,
      totalEntregasPeriodo: comprasConcluidasPeriodo.length + opsFinalizadasPeriodo.length,
      entregasMesAnt,
      comprasConcluidasOuAprov,
      comprasComOC,
      comprasAtrasadas,
      opsAtrasadas,
      totalAtrasosSLA: comprasAtrasadas.length + opsAtrasadas.length,
      mediaDiasAprovacao,
      mediaDiasOC,
      statusComprasDist,
      statusOpsDist,
      topSetores,
      evolucao,
      filaPrioritaria,
    };
  }, [compras, ops, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key]);

  // =========================================================================
  // 3. CONSOLIDAÇÃO: MELHORIAS DE PROCESSO
  // =========================================================================
  const biMelhorias = useMemo(() => {
    const ganhoAnual = (m: MelhoriaRaw) => {
      const bruto = Number(m.ganho_estimado) || 0;
      return m.periodicidade_ganho === 'Mensal' ? bruto * 12 : bruto;
    };

    const todasAlteracoesGabarito = gabaritos.flatMap(g =>
      (g.lista_alteracoes || []).map(alteracao => ({ ...alteracao, gabarito: g }))
    );
    const alteracoesAtivasGabarito = todasAlteracoesGabarito.filter(a =>
      !isAlteracaoConcluida(a.status) && !isAlteracaoCancelada(a.status)
    );
    const alteracoesConcluidasPeriodoGabarito = todasAlteracoesGabarito.filter(a => {
      const dataConclusao = getDataConclusaoAlteracao(a);
      return Boolean(dataConclusao && pertenceAoPeriodo(dataConclusao));
    });
    const alteracoesSolicitadasPeriodoGabarito = todasAlteracoesGabarito.filter(a =>
      pertenceAoPeriodo(a.data)
    );
    const alteracoesGabaritoMap = new Map<string, typeof todasAlteracoesGabarito[number]>();
    [
      ...alteracoesAtivasGabarito,
      ...alteracoesConcluidasPeriodoGabarito,
      ...alteracoesSolicitadasPeriodoGabarito,
    ].forEach(a => {
      const key = `${a.gabarito.id}:${a.id ?? `${a.revisao}:${a.data}`}`;
      alteracoesGabaritoMap.set(key, a);
    });
    const alteracoesGabaritoEscopo = Array.from(alteracoesGabaritoMap.values());
    const resumoAlteracoesGabarito = (tipo: 'Melhoria' | 'Manutenção') => {
      const escopo = alteracoesGabaritoEscopo.filter(a =>
        (a.tipo_classificacao || 'Melhoria') === tipo
      );
      const ativas = alteracoesAtivasGabarito.filter(a =>
        (a.tipo_classificacao || 'Melhoria') === tipo
      );
      const concluidas = alteracoesConcluidasPeriodoGabarito.filter(a =>
        (a.tipo_classificacao || 'Melhoria') === tipo
      );
      const statusCounts = new Map<string, number>();
      escopo.forEach(a => {
        const status = a.status || 'Projeto';
        statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
      });
      const statusOrder = ['Projeto', 'Iniciado', 'Em Execução', 'Fabricação', 'Fabricação/Execução', 'Tryout', 'Concluído', 'Liberado', 'Cancelado'];
      return {
        tipo,
        count: escopo.length,
        hours: escopo.reduce((total, a) => total + (Number(a.horas) || 0), 0),
        cost: escopo.reduce((total, a) => total + getCustoAlteracao(a), 0),
        activeCount: ativas.length,
        activeHours: ativas.reduce((total, a) => total + (Number(a.horas) || 0), 0),
        activeCost: ativas.reduce((total, a) => total + getCustoAlteracao(a), 0),
        completedCount: concluidas.length,
        completedHours: concluidas.reduce((total, a) => total + (Number(a.horas) || 0), 0),
        completedCost: concluidas.reduce((total, a) => total + getCustoAlteracao(a), 0),
        statusCounts: Array.from(statusCounts.entries())
          .map(([status, value]) => ({ status, value, color: statusColorHex(status) }))
          .sort((a, b) => {
            const aIndex = statusOrder.indexOf(a.status);
            const bIndex = statusOrder.indexOf(b.status);
            if (aIndex < 0 && bIndex < 0) return a.status.localeCompare(b.status);
            if (aIndex < 0) return 1;
            if (bIndex < 0) return -1;
            return aIndex - bIndex;
          }),
      };
    };
    const resumoAlteracoesPorClassificacao = [
      resumoAlteracoesGabarito('Melhoria'),
      resumoAlteracoesGabarito('Manutenção'),
    ];

    const melhoriasNormalizadas = melhorias.map(m => {
      let custo = Number(m.custo_implementacao) || 0;
      const refTexto = String(m.gabarito_referencia || m.ativo_vinculado_referencia || '').trim();
      if (refTexto && projetosInfra.length > 0) {
        const refs = refTexto.split(',').map(r => r.trim().toLowerCase()).filter(Boolean);
        const vinculados = projetosInfra.filter(p =>
          refs.includes(String(p.referencia || '').trim().toLowerCase()) ||
          refs.includes(String(p.titulo || '').trim().toLowerCase())
        );
        if (vinculados.length > 0) {
          const somaProjetos = vinculados.reduce((acc, p) => acc + (Number(p.valor_imobilizado) || 0), 0);
          if (somaProjetos > custo) custo = somaProjetos;
        }
      }
      return {
        ...m,
        custo_implementacao: custo,
        ganho_estimado: Number(m.ganho_estimado) || 0,
      };
    });

    const filtradas = melhoriasNormalizadas.filter(m => pertenceAoPeriodo(m.data_registro));
    const implementadas = melhoriasNormalizadas.filter(m => {
      const dc = getDataConclusaoMelhoria(m);
      return Boolean(dc && pertenceAoPeriodo(dc));
    });
    const implementadasMesAnt = melhoriasNormalizadas.filter(
      m => toYearMonthKey(parseSystemDate(getDataConclusaoMelhoria(m))) === mesAnteriorInfo.key
    ).length;

    const mapaEscopo = new Map<number, MelhoriaRaw>();
    filtradas.forEach(m => mapaEscopo.set(m.id, m));
    implementadas.forEach(m => mapaEscopo.set(m.id, m));
    const escopoPeriodo = Array.from(mapaEscopo.values());

    const emPipeline = melhoriasNormalizadas.filter(m => m.status === 'Em Estudo' || m.status === 'Em Andamento');
    const vinculadasAtivo = escopoPeriodo.filter(m => Boolean(m.tem_projeto_vinculado) || (m.tipo_ativo_vinculado && m.tipo_ativo_vinculado !== 'nenhum'));

    const economiaEfetivadaBruta = implementadas.reduce((acc, m) => acc + ganhoAnual(m), 0);
    const custoEfetivado = implementadas.reduce((acc, m) => acc + (Number(m.custo_implementacao) || 0), 0);
    const roiLiquidoEfetivado = economiaEfetivadaBruta - custoEfetivado;

    const economiaPipelineBruta = emPipeline.reduce((acc, m) => acc + ganhoAnual(m), 0);
    const custoTotalGeral = escopoPeriodo.reduce((acc, m) => acc + (Number(m.custo_implementacao) || 0), 0);
    const ganhoTotalGeral = escopoPeriodo.reduce((acc, m) => acc + ganhoAnual(m), 0);
    const multiploRetorno = custoEfetivado > 0 ? economiaEfetivadaBruta / custoEfetivado : (custoTotalGeral > 0 ? ganhoTotalGeral / custoTotalGeral : null);

    const statusDist = [
      { name: 'Em Estudo', value: escopoPeriodo.filter(m => m.status === 'Em Estudo').length, color: '#0284c7' },
      { name: 'Em Andamento', value: escopoPeriodo.filter(m => m.status === 'Em Andamento').length, color: '#d97706' },
      { name: 'Implementado', value: implementadas.length, color: '#16a34a' },
      { name: 'Cancelado', value: escopoPeriodo.filter(m => m.status === 'Cancelado').length, color: '#dc2626' },
    ];

    const categoriasNomes = ['Redução de Custo', 'Aumento de Produtividade', 'Segurança / Ergonomia', 'Qualidade'];
    const coresCat: Record<string, string> = {
      'Redução de Custo': '#16a34a',
      'Aumento de Produtividade': '#d97706',
      'Segurança / Ergonomia': '#2563eb',
      'Qualidade': '#0284c7',
    };

    const porCategoria = categoriasNomes.map(cat => {
      const itens = escopoPeriodo.filter(m => (m.tipo_impacto || 'Redução de Custo') === cat);
      const concluidasCat = implementadas.filter(m => (m.tipo_impacto || 'Redução de Custo') === cat);
      const saldo = itens.reduce((acc, m) => acc + (ganhoAnual(m) - (Number(m.custo_implementacao) || 0)), 0);
      return {
        name: cat,
        value: itens.length,
        concluidas: concluidasCat.length,
        saldo,
        color: coresCat[cat] || '#475569',
      };
    });

    // Top Setores Beneficiados
    const mapaSetor = new Map<string, { qtd: number; concluidas: number; ganho: number }>();
    escopoPeriodo.forEach(m => {
      const s = m.setor_recebedor?.trim() || 'Não informado';
      const atual = mapaSetor.get(s) || { qtd: 0, concluidas: 0, ganho: 0 };
      atual.qtd += 1;
      if (m.status === 'Implementado') atual.concluidas += 1;
      atual.ganho += ganhoAnual(m) - (Number(m.custo_implementacao) || 0);
      mapaSetor.set(s, atual);
    });
    const topSetores = Array.from(mapaSetor.entries())
      .map(([setor, info]) => ({ setor, ...info }))
      .sort((a, b) => b.ganho - a.ganho || b.qtd - a.qtd)
      .slice(0, 5);

    const evolucao = mesesEvolucao.map(mesInfo => {
      const abertasMes = melhoriasNormalizadas.filter(m => toYearMonthKey(parseSystemDate(m.data_registro)) === mesInfo.key && m.status !== 'Cancelado');
      const impMes = melhoriasNormalizadas.filter(m => toYearMonthKey(parseSystemDate(getDataConclusaoMelhoria(m))) === mesInfo.key);
      return {
        mes: mesInfo.label,
        key: mesInfo.key,
        EconomiaAnual: Number(abertasMes.reduce((acc, m) => acc + ganhoAnual(m), 0).toFixed(2)),
        Investimento: Number(abertasMes.reduce((acc, m) => acc + (Number(m.custo_implementacao) || 0), 0).toFixed(2)),
        ReducaoCusto: impMes.filter(m => (m.tipo_impacto || 'Redução de Custo') === 'Redução de Custo').length,
        Produtividade: impMes.filter(m => m.tipo_impacto === 'Aumento de Produtividade').length,
        Seguranca: impMes.filter(m => m.tipo_impacto === 'Segurança / Ergonomia').length,
        Qualidade: impMes.filter(m => m.tipo_impacto === 'Qualidade').length,
        EconomiaEfetivadaMes: Number(impMes.reduce((acc, m) => acc + ganhoAnual(m), 0).toFixed(2)),
      };
    });

    const ranking = [...escopoPeriodo]
      .map(m => {
        const ganho = ganhoAnual(m);
        const custo = Number(m.custo_implementacao) || 0;
        return {
          ...m,
          ganhoAnualizado: ganho,
          custoNum: custo,
          roiLiquido: ganho - custo,
          dataConc: getDataConclusaoMelhoria(m),
        };
      })
      .sort((a, b) => b.roiLiquido - a.roiLiquido);

    return {
      melhoriasNormalizadas,
      filtradas,
      escopoPeriodo,
      implementadas,
      implementadasMesAnt,
      emPipeline,
      vinculadasAtivo,
      economiaEfetivadaBruta,
      custoEfetivado,
      roiLiquidoEfetivado,
      economiaPipelineBruta,
      custoTotalGeral,
      ganhoTotalGeral,
      multiploRetorno,
      statusDist,
      porCategoria,
      topSetores,
      evolucao,
      ranking,
      ganhoAnual,
      alteracoesGabaritoEscopo,
      resumoAlteracoesPorClassificacao,
    };
  }, [melhorias, gabaritos, projetosInfra, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key]);

  // =========================================================================
  // 4. CONSOLIDAÇÃO: PROJETOS DE INFRAESTRUTURA
  // =========================================================================
  const biInfra = useMemo(() => {
    const calcInfra = (p: ProjetoInfraRaw) => {
      const hProj = Number(p.horas_projeto) || 0;
      const hCad = Number(p.horas_cadastro) || 0;
      const hExec = Number(p.horas_montagem) || 0;
      const horasPorEtapa = hProj + hCad + hExec;
      const horasTotalBanco = Number(p.horas_total);
      const hTotal = Number.isFinite(horasTotalBanco) && (horasTotalBanco > 0 || horasPorEtapa === 0)
        ? horasTotalBanco
        : horasPorEtapa;
      const material = Number(p.custo_material) || 0;
      const maoObraBanco = Number(p.custo_mao_obra);
      const maoObraCalculada = hTotal * CUSTO_HORA_ENGENHARIA;
      const maoObra = Number.isFinite(maoObraBanco) && (maoObraBanco > 0 || hTotal === 0)
        ? maoObraBanco
        : maoObraCalculada;
      const valorBanco = Number(p.valor_imobilizado);
      const totalCalculado = material + maoObra;
      const total = Number.isFinite(valorBanco) && (valorBanco > 0 || totalCalculado === 0)
        ? valorBanco
        : totalCalculado;
      return { hProj, hCad, hExec, hTotal, material, maoObra, total };
    };

    const todosComCalc = projetosInfra.map(p => ({
      ...p,
      calc: calcInfra(p),
      dataConc: getDataConclusaoInfra(p),
    }));

    const filtrados = todosComCalc.filter(p => pertenceAoPeriodo(p.data_criacao));
    const concluidos = todosComCalc.filter(p => Boolean(p.dataConc && pertenceAoPeriodo(p.dataConc)));
    const concluidosMesAnt = todosComCalc.filter(p => toYearMonthKey(parseSystemDate(p.dataConc)) === mesAnteriorInfo.key).length;

    const mapaEscopo = new Map<number, (typeof todosComCalc)[number]>();
    filtrados.forEach(p => mapaEscopo.set(p.id, p));
    concluidos.forEach(p => mapaEscopo.set(p.id, p));
    const escopoPeriodo = Array.from(mapaEscopo.values());
    const mapaEscopoIndicadores = new Map<number, (typeof todosComCalc)[number]>();
    todosComCalc
      .filter(p => !p.dataConc && !isInfraCancelado(p.status_atual))
      .forEach(p => mapaEscopoIndicadores.set(p.id, p));
    concluidos.forEach(p => mapaEscopoIndicadores.set(p.id, p));
    const escopoIndicadores = Array.from(mapaEscopoIndicadores.values());

    const emAndamento = todosComCalc.filter(p => !p.dataConc && !isInfraCancelado(p.status_atual));

    const totalMaterialPeriodo = concluidos.reduce((acc, p) => acc + p.calc.material, 0);
    const totalMaoObraPeriodo = concluidos.reduce((acc, p) => acc + p.calc.maoObra, 0);
    const valorProntoCapitalizar = concluidos.reduce((acc, p) => acc + p.calc.total, 0);
    const totalMaterialWIP = emAndamento.reduce((acc, p) => acc + p.calc.material, 0);
    const totalMaoObraWIP = emAndamento.reduce((acc, p) => acc + p.calc.maoObra, 0);
    const valorEmObraWIP = emAndamento.reduce((acc, p) => acc + p.calc.total, 0);
    const totalMaterial = totalMaterialPeriodo + totalMaterialWIP;
    const totalMaoObra = totalMaoObraPeriodo + totalMaoObraWIP;
    const totalImobilizado = valorProntoCapitalizar + valorEmObraWIP;

    const horasProjTotal = escopoIndicadores.reduce((acc, p) => acc + p.calc.hProj, 0);
    const horasCadTotal = escopoIndicadores.reduce((acc, p) => acc + p.calc.hCad, 0);
    const horasExecTotal = escopoIndicadores.reduce((acc, p) => acc + p.calc.hExec, 0);
    const horasConcluidasPeriodo = concluidos.reduce((acc, p) => acc + p.calc.hTotal, 0);
    const horasWIP = emAndamento.reduce((acc, p) => acc + p.calc.hTotal, 0);
    const horasTotais = horasConcluidasPeriodo + horasWIP;

    const statusCounts = new Map<string, number>();
    escopoIndicadores.forEach(p => {
      const status = p.dataConc ? 'Concluído' : (p.status_atual || 'Projeto');
      statusCounts.set(status, (statusCounts.get(status) || 0) + 1);
    });
    const statusDist = Array.from(statusCounts.entries())
      .map(([name, value]) => ({ name, value, color: statusColorHex(name) }))
      .sort((a, b) => a.name.localeCompare(b.name));

    const evolucao = mesesEvolucao.map(m => {
      const concluidosMes = todosComCalc.filter(p => toYearMonthKey(parseSystemDate(p.dataConc)) === m.key);
      return {
        mes: m.label,
        key: m.key,
        Materiais: Number(concluidosMes.reduce((acc, x) => acc + x.calc.material, 0).toFixed(2)),
        EngenhariaInterna: Number(concluidosMes.reduce((acc, x) => acc + x.calc.maoObra, 0).toFixed(2)),
        ProjetosConcluidos: concluidosMes.length,
        CapexCapitalizadoMes: Number(concluidosMes.reduce((acc, x) => acc + x.calc.total, 0).toFixed(2)),
      };
    });

    const buildRanking = (items: typeof escopoIndicadores) => [...items]
      .sort((a, b) => b.calc.total - a.calc.total || b.calc.hTotal - a.calc.hTotal);
    const ranking = buildRanking(escopoPeriodo);
    const rankingIndicadores = buildRanking(escopoIndicadores);

    return {
      todosComCalc,
      filtrados,
      escopoPeriodo,
      escopoIndicadores,
      concluidos,
      concluidosMesAnt,
      emAndamento,
      totalMaterial,
      totalMaoObra,
      totalImobilizado,
      valorProntoCapitalizar,
      valorEmObraWIP,
      totalMaterialPeriodo,
      totalMaoObraPeriodo,
      totalMaterialWIP,
      totalMaoObraWIP,
      horasProjTotal,
      horasCadTotal,
      horasExecTotal,
      horasConcluidasPeriodo,
      horasWIP,
      horasTotais,
      statusDist,
      statusDistTotal: escopoIndicadores.length,
      evolucao,
      ranking,
      rankingIndicadores,
    };
  }, [projetosInfra, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key]);

  // Opções das Abas de Módulos (exibindo concluídos no período + total ativo)
  const opcoesModulos = useMemo(() => ([
    {
      value: 'kanban' as ModuloBI,
      label: 'Kanban',
      icon: 'bi-kanban',
      badge: biKanban.emAberto.length > 0
        ? <span className="hc-tab-count" title={`${biKanban.emAberto.length} demandas ativas no fluxo`}>{biKanban.emAberto.length}</span>
        : null,
    },
    {
      value: 'gabaritos' as ModuloBI,
      label: 'Gabaritos',
      icon: 'bi-tools',
      badge: biGabaritos.totalEntregasPeriodo > 0
        ? <span className="hc-tab-count" title={`${biGabaritos.totalEntregasPeriodo} concluídos no período / total analisado`}>{biGabaritos.totalEntregasPeriodo}</span>
        : null,
    },
    {
      value: 'compras_ops' as ModuloBI,
      label: 'Compras & OPs',
      icon: 'bi-cart3',
      badge: biComprasOps.totalEntregasPeriodo > 0
        ? <span className="hc-tab-count" title={`${biComprasOps.totalEntregasPeriodo} concluídos no período`}>{biComprasOps.totalEntregasPeriodo}</span>
        : null,
    },
    {
      value: 'melhorias' as ModuloBI,
      label: 'Melhorias',
      icon: 'bi-lightbulb',
      badge: biMelhorias.implementadas.length > 0
        ? <span className="hc-tab-count" title={`${biMelhorias.implementadas.length} implementadas no período`}>{biMelhorias.implementadas.length}</span>
        : null,
    },
    {
      value: 'infra' as ModuloBI,
      label: 'Projetos de Infra',
      icon: 'bi-buildings',
      badge: biInfra.concluidos.length > 0
        ? <span className="hc-tab-count" title={`${biInfra.concluidos.length} concluídos no período`}>{biInfra.concluidos.length}</span>
        : null,
    },
  ]), [
    biKanban.emAberto.length,
    biGabaritos.totalEntregasPeriodo,
    biComprasOps.totalEntregasPeriodo,
    biMelhorias.implementadas.length,
    biInfra.concluidos.length,
  ]);

  const infoModuloAtivo = useMemo(() => {
    switch (moduloAtivo) {
      case 'kanban':
        return { rota: '/kanban', label: 'Ir para Kanban', nome: 'Kanban de Tarefas' };
      case 'gabaritos':
        return { rota: '/gabaritos', label: 'Ir para Gabaritos', nome: 'Gabaritos & Dispositivos' };
      case 'compras_ops':
        return { rota: '/compras', label: 'Ir para Compras e OPs', nome: 'Compras e Ordens de Produção' };
      case 'melhorias':
        return { rota: '/melhorias-processo', label: 'Ir para Melhorias', nome: 'Melhorias de Processo' };
      case 'infra':
        return { rota: '/projetos-melhoria', label: 'Ir para Infraestrutura', nome: 'Projetos de Infraestrutura' };
    }
  }, [moduloAtivo]);

  const textoPeriodoAtivo = useMemo(() => {
    if (modoPeriodo === 'all') return 'Todo o Histórico';
    if (modoPeriodo === 'year') return `Ano ${anoSelecionado}`;
    return `${MESES_COMPLETOS[mesSelecionado - 1]} de ${anoSelecionado}`;
  }, [modoPeriodo, anoSelecionado, mesSelecionado]);

  // =========================================================================
  // DRILL-DOWNS DE CONCLUSÃO MENSAL POR CATEGORIA (CLIQUE NAS CÉLULAS DA MATRIZ)
  // =========================================================================
  const abrirDrilldownConclusoesMesKanban = useCallback((monthKey: string | null, monthLabel: string, subcat: 'todos' | 'Processo' | 'Dispositivo' | 'Melhoria' | 'Layout' | 'Rotina' | 'subtarefas') => {
    setBuscaDrilldown('');
    setFiltroRapidoDrilldown('all');
    setIsMatrizGeralOpen(false);
    const matchMes = (raw?: string | null) => {
      if (!raw) return false;
      return monthKey ? toYearMonthKey(parseSystemDate(raw)) === monthKey : pertenceAoPeriodo(raw);
    };

    const linhas: DrilldownRow[] = [];

    kanbanTasks.forEach(t => {
      const isSub = Boolean(t.parentId);
      if (t.columnId !== 'concluido') return;
      const dc = getDataConclusaoKanbanTask(t);
      if (!dc || !matchMes(dc)) return;

      if (subcat === 'subtarefas' && !isSub) return;
      if (subcat !== 'todos' && subcat !== 'subtarefas') {
        if (isSub) return;
        if (normalizarTagKanban(t) !== subcat) return;
      }

      const listCheck = (t.checklists && t.checklists.length > 0) ? t.checklists : (t.subtasks || []);
      const totalCheck = listCheck.length;
      const concluidosCheck = listCheck.filter(c => c.completed).length;
      const nomesResp = (t.assignees || []).map(u => u.name).filter(Boolean).join(', ') || 'Não atribuído';
      const prazo = t.dueDate ? parseSystemDate(t.dueDate) : null;
      const dataConclusao = parseSystemDate(dc);
      let dueDateState: DrilldownRow['dueDateState'] = t.dueDate ? 'neutral' : 'none';
      let daysOverdue: number | undefined;
      let dueDateLabel = t.dueDate ? `Prazo: ${formatDateBR(t.dueDate)}` : 'Sem prazo';
      if (prazo && dataConclusao) {
        const atrasoDias = Math.floor((new Date(dataConclusao.getFullYear(), dataConclusao.getMonth(), dataConclusao.getDate()).getTime() - new Date(prazo.getFullYear(), prazo.getMonth(), prazo.getDate()).getTime()) / (1000 * 3600 * 24));
        if (atrasoDias > 0) {
          dueDateState = 'overdue';
          daysOverdue = atrasoDias;
          dueDateLabel = `${atrasoDias}d atrasado · ${formatDateBR(t.dueDate)}`;
        }
      }

      linhas.push({
        id: `kanban-conc-${t.id}`,
        codigo: t.tag || (isSub ? 'Subtarefa' : 'Processo'),
        titulo: t.title || 'Demanda sem título',
        subtitulo: `Resp.: ${nomesResp} · Prioridade: ${t.priority || 'Média'}`,
        categoria: isSub ? 'Subtarefa Vinculada' : `Demanda Principal (${t.tag || 'Processo'})`,
        valorPrincipal: totalCheck > 0 ? `${concluidosCheck}/${totalCheck} checks` : 'Sem checklist',
        data: formatDateBR(dc),
        status: 'Concluído',
        statusColor: '#16a34a',
        kanbanTaskId: String(t.id),
        checklistTotal: totalCheck,
        checklistCompleted: concluidosCheck,
        priority: t.priority || 'Média',
        dueDateState,
        dueDateLabel,
        daysOverdue,
      });
    });

    if (subcat === 'todos' || subcat === 'Rotina') {
      rotinaLogs.forEach(l => {
        const dtRef = l.data_execucao;
        if (!dtRef || !matchMes(dtRef)) return;
        const tRef = kanbanTasks.find(t => String(t.id) === String(l.tarefa_id));
        const freq = tRef?.frequencia || l.frequencia || 'semanal';
        linhas.push({
          id: `kanban-rotina-log-${l.id}`,
          kanbanTaskId: tRef ? String(tRef.id) : undefined,
          codigo: 'Rotina',
          titulo: tRef?.title || l.tarefa_titulo || 'Rotina Operacional',
          subtitulo: `Check-in: ${l.usuario_nome || 'Equipe'} · Prevista: ${l.data_prevista ? formatDateBR(l.data_prevista) : '—'}`,
          categoria: `Tarefa de Rotina (↻ ${freq})`,
          valorPrincipal: l.no_prazo ? 'No Prazo' : 'Com Atraso',
          valorSecundario: tRef?.proxima_execucao ? `Próxima: ${formatDateBR(tRef.proxima_execucao)}` : 'Ciclo registrado',
          data: formatDateBR(dtRef),
          status: l.no_prazo ? 'Concluído (No Prazo)' : 'Concluído (Atraso)',
          statusColor: l.no_prazo ? '#16a34a' : '#d97706',
        });
      });
    }

    setDrilldown({
      tipo: 'completed',
      titulo: `Tarefas Concluídas no Kanban — ${monthLabel}`,
      subtitulo: subcat === 'todos' ? 'Todas as tarefas, subtarefas e rotinas finalizadas no período' : `Filtro: ${subcat}`,
      resumoBadge: pluralize(linhas.length, 'concluída', 'concluídas'),
      rotaModulo: '/kanban',
      labelBotaoModulo: 'Ir para o Kanban',
      colunas: { codigo: 'Tag', titulo: 'Demanda & Responsáveis', categoria: 'Classificação', metrica: 'Checklist / Prazo' },
      linhas,
    });
  }, [kanbanTasks, rotinaLogs, pertenceAoPeriodo]);

  const abrirDrilldownConclusoesMesGab = useCallback((monthKey: string | null, monthLabel: string, subcat: 'todos' | 'base' | 'alteracoes' | 'melhoria' | 'manutencao') => {
    setBuscaDrilldown('');
    setIsMatrizGeralOpen(false);
    const matchMes = (raw?: string | null) => {
      if (!raw) return false;
      return monthKey ? toYearMonthKey(parseSystemDate(raw)) === monthKey : pertenceAoPeriodo(raw);
    };

    const linhas: DrilldownRow[] = [];

    if (subcat === 'todos' || subcat === 'base') {
      gabaritos.forEach(g => {
        const dc = getDataConclusaoGabarito(g);
        if (dc && matchMes(dc)) {
          const valorImob = getCustoBaseGabarito(g);
          const hItem = getHorasBaseGabarito(g);
          linhas.push({
            id: `gab-conc-${g.id}`,
            codigo: g.referencia?.trim() || 'Sem ref.',
            titulo: g.nome || 'Dispositivo sem nome cadastrado',
            subtitulo: `Aberto em: ${formatDateBR(g.data_criacao)} · ${g.conjunto || 'Sem conjunto'}${g.modelo_maquina?.trim() ? ` · Máquina: ${g.modelo_maquina}` : ''}`,
            categoria: 'Gabarito Base',
            valorPrincipal: formatBRL(valorImob),
            valorSecundario: `${hItem.toFixed(1)}h totais`,
            data: formatDateBR(dc),
            status: 'Concluído',
            statusColor: '#16a34a',
          });
        }
      });
    }

    if (subcat === 'todos' || subcat === 'alteracoes' || subcat === 'melhoria' || subcat === 'manutencao') {
      gabaritos.forEach(g => {
        (g.lista_alteracoes || []).forEach((a, idx) => {
          const dc = getDataConclusaoAlteracao(a);
          const tipo = a.tipo_classificacao || 'Melhoria';
          const okTipo =
            subcat === 'todos' ||
            subcat === 'alteracoes' ||
            (subcat === 'melhoria' && tipo === 'Melhoria') ||
            (subcat === 'manutencao' && tipo === 'Manutenção');
          if (dc && matchMes(dc) && okTipo) {
            const custo = getCustoAlteracao(a);
            linhas.push({
              id: `alt-conc-${g.id}-${idx}`,
              codigo: g.referencia?.trim() || `ID #${g.id}`,
              titulo: a.motivo || 'Intervenção concluída',
              subtitulo: `${g.referencia?.trim() || 'Sem referência'} · ${g.nome || 'Gabarito'} · ${a.revisao} · Solic.: ${formatDateBR(a.data)}`,
              categoria: `Alteração (${tipo})`,
              valorPrincipal: formatBRL(custo),
              valorSecundario: `${(Number(a.horas) || 0).toFixed(1)}h apontadas`,
              data: formatDateBR(dc),
              status: 'Concluído',
              statusColor: '#16a34a',
            });
          }
        });
      });
    }

    setDrilldown({
      titulo: `Entregas Concluídas de Gabaritos — ${monthLabel}`,
      subtitulo: 'Dispositivos e intervenções efetivamente finalizados no período selecionado',
      resumoBadge: pluralize(linhas.length, 'concluído', 'concluídos'),
      rotaModulo: '/gabaritos',
      labelBotaoModulo: 'Abrir Módulo de Gabaritos',
      colunas: { codigo: 'Referência', titulo: 'Dispositivo / Intervenção', categoria: 'Subcategoria', metrica: 'Custo & Horas' },
      linhas,
    });
  }, [gabaritos, pertenceAoPeriodo]);

  const abrirDrilldownConclusoesMesComprasOps = useCallback((monthKey: string | null, monthLabel: string, subcat: 'todos' | 'compras' | 'ops' | string) => {
    setBuscaDrilldown('');
    setIsMatrizGeralOpen(false);
    const matchMes = (raw?: string | null) => {
      if (!raw) return false;
      return monthKey ? toYearMonthKey(parseSystemDate(raw)) === monthKey : pertenceAoPeriodo(raw);
    };

    const linhas: DrilldownRow[] = [];

    if (subcat === 'todos' || subcat === 'compras' || subcat.startsWith('setor:')) {
      const filtroSetor = subcat.startsWith('setor:') ? subcat.slice(6) : null;
      compras.forEach(c => {
        const dc = getDataConclusaoCompra(c);
        const setor = c.setor_destino?.trim() || 'Não informado';
        if (dc && matchMes(dc) && (!filtroSetor || setor === filtroSetor)) {
          const lead = diasEntre(c.data_solicitacao, dc);
          linhas.push({
            id: `comp-conc-${c.id}`,
            codigo: c.oc_enviada?.trim() || `SOL #${c.id}`,
            titulo: c.descricao || 'Solicitação concluída',
            subtitulo: `Solicitada em: ${formatDateBR(c.data_solicitacao)}`,
            categoria: `Compra · ${setor}`,
            valorPrincipal: lead !== null ? `Ciclo: ${pluralize(lead, 'dia', 'dias')}` : 'Concluída',
            valorSecundario: 'Solicitação concluída',
            data: formatDateBR(dc),
            status: 'Concluída',
            statusColor: '#16a34a',
          });
        }
      });
    }

    if (subcat === 'todos' || subcat === 'ops') {
      ops.forEach(o => {
        const dc = getDataConclusaoOp(o);
        if (dc && matchMes(dc)) {
          const lead = diasEntre(o.data_solicitacao, dc);
          linhas.push({
            id: `op-conc-${o.id}`,
            codigo: o.lote?.trim() || `OP #${o.id}`,
            titulo: o.descricao || 'OP finalizada',
            subtitulo: `Solicitada em: ${formatDateBR(o.data_solicitacao)}`,
            categoria: `OP · Ref: ${o.referencia?.trim() || 'Sem ref.'}`,
            valorPrincipal: lead !== null ? `Ciclo: ${pluralize(lead, 'dia', 'dias')}` : 'Finalizada',
            valorSecundario: `Registro #${o.id}`,
            data: formatDateBR(dc),
            status: 'Finalizado',
            statusColor: '#16a34a',
          });
        }
      });
    }

    setDrilldown({
      titulo: `Compras & OPs Concluídas — ${monthLabel}`,
      subtitulo: 'Solicitações de compra concluídas e ordens de produção finalizadas no período',
      resumoBadge: pluralize(linhas.length, 'concluída', 'concluídas'),
      rotaModulo: '/compras',
      labelBotaoModulo: 'Abrir Compras e OPs',
      colunas: { codigo: 'OC / Lote', titulo: 'Descrição & Abertura', categoria: 'Tipo & Setor', metrica: 'Lead Time' },
      linhas,
    });
  }, [compras, ops, pertenceAoPeriodo]);

  const abrirDrilldownConclusoesMesMelhorias = useCallback((monthKey: string | null, monthLabel: string, categoriaImpacto: string | null) => {
    setBuscaDrilldown('');
    setIsMatrizGeralOpen(false);
    const matchMes = (raw?: string | null) => {
      if (!raw) return false;
      return monthKey ? toYearMonthKey(parseSystemDate(raw)) === monthKey : pertenceAoPeriodo(raw);
    };

    const linhas: DrilldownRow[] = [];
    biMelhorias.melhoriasNormalizadas.forEach(m => {
      const dc = getDataConclusaoMelhoria(m);
      const cat = m.tipo_impacto || 'Redução de Custo';
      if (dc && matchMes(dc) && (!categoriaImpacto || cat === categoriaImpacto)) {
        const ganho = biMelhorias.ganhoAnual(m);
        const custo = Number(m.custo_implementacao) || 0;
        linhas.push({
          id: `mel-conc-${m.id}`,
          codigo: m.ativo_vinculado_referencia || m.gabarito_referencia || m.setor_recebedor || `#${m.id}`,
          titulo: m.titulo || 'Melhoria implementada',
          subtitulo: `Setor: ${m.setor_recebedor || 'Geral'} · Reg.: ${formatDateBR(m.data_registro)}`,
          categoria: cat,
          valorPrincipal: formatBRL(ganho - custo),
          valorSecundario: `Eco: ${formatBRLCompact(ganho)} · Inv: ${formatBRLCompact(custo)}`,
          data: formatDateBR(dc),
          status: 'Implementado',
          statusColor: '#16a34a',
        });
      }
    });

    setDrilldown({
      titulo: `Melhorias Implementadas — ${monthLabel}`,
      subtitulo: categoriaImpacto ? `Categoria: ${categoriaImpacto}` : 'Todas as frentes operacionais concluídas no período',
      resumoBadge: pluralize(linhas.length, 'implementada', 'implementadas'),
      rotaModulo: '/melhorias-processo',
      labelBotaoModulo: 'Abrir Melhorias de Processo',
      colunas: { codigo: 'Setor / Vínculo', titulo: 'Melhoria & Registro', categoria: 'Categoria de Impacto', metrica: 'ROI Anual Líquido' },
      linhas,
    });
  }, [pertenceAoPeriodo, biMelhorias]);

  const abrirDrilldownConclusoesMesInfra = useCallback((monthKey: string | null, monthLabel: string, faixa: 'todos' | 'ate5k' | '5ka25k' | 'acima25k') => {
    setBuscaDrilldown('');
    setIsMatrizGeralOpen(false);
    const matchMes = (raw?: string | null) => {
      if (!raw) return false;
      return monthKey ? toYearMonthKey(parseSystemDate(raw)) === monthKey : pertenceAoPeriodo(raw);
    };

    const filtradosMes = biInfra.todosComCalc.filter(p => {
      if (!p.dataConc || !matchMes(p.dataConc)) return false;
      if (faixa === 'ate5k') return p.calc.total <= 5000;
      if (faixa === '5ka25k') return p.calc.total > 5000 && p.calc.total <= 25000;
      if (faixa === 'acima25k') return p.calc.total > 25000;
      return true;
    });

    setDrilldown({
      titulo: `Projetos de Infraestrutura Concluídos — ${monthLabel}`,
      subtitulo: 'Ativos finalizados e prontos para capitalização contábil',
      resumoBadge: `${pluralize(filtradosMes.length, 'projeto', 'projetos')} · ${formatBRL(filtradosMes.reduce((a, p) => a + p.calc.total, 0))}`,
      rotaModulo: '/projetos-melhoria',
      labelBotaoModulo: 'Abrir Projetos de Infraestrutura',
      colunas: { codigo: 'Referência', titulo: 'Projeto & Abertura', categoria: 'Composição CAPEX', metrica: 'Valor Capitalizado' },
      linhas: filtradosMes.map(p => ({
        id: `infra-conc-${p.id}`,
        codigo: p.referencia?.trim() || 'Sem ref.',
        titulo: p.titulo || 'Projeto concluído',
        subtitulo: `Início: ${formatDateBR(p.data_criacao)} · ${p.descricao?.trim() || 'Sem escopo detalhado'}`,
        categoria: `Mat: ${formatBRLCompact(p.calc.material)}`,
        valorPrincipal: formatBRL(p.calc.total),
        valorSecundario: `${p.calc.hTotal.toFixed(1)}h (${formatBRLCompact(p.calc.maoObra)})`,
        data: formatDateBR(p.dataConc),
        status: 'Concluído',
        statusColor: '#16a34a',
      })),
    });
  }, [biInfra.todosComCalc, pertenceAoPeriodo]);

  // =========================================================================
  // MATRIZES MENSAIS POR SUBCATEGORIA (E MATRIZ CONSOLIDADA GERAL)
  // =========================================================================
  const matrizKanban = useMemo(() => {
    const buildCounts = (pred: (mKey: string) => number) => {
      const valoresPorMes: Record<string, number> = {};
      let total = 0;
      mesesEvolucao.forEach(m => {
        const c = pred(m.key);
        valoresPorMes[m.key] = c;
        total += c;
      });
      return { valoresPorMes, total };
    };

    const processoRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && normalizarTagKanban(t) === 'Processo' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const dispositivoRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && normalizarTagKanban(t) === 'Dispositivo' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const melhoriaRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && normalizarTagKanban(t) === 'Melhoria' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const layoutRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && normalizarTagKanban(t) === 'Layout' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const rotinaRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && normalizarTagKanban(t) === 'Rotina' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length +
      rotinaLogs.filter(l => toYearMonthKey(parseSystemDate(l.data_execucao)) === mKey).length
    );
    const subtarefasRow = buildCounts(mKey =>
      kanbanTasks.filter(t => Boolean(t.parentId) && t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );

    const linhas: LinhaMatrizBI[] = [
      { id: 'kb-processo', nome: 'Demanda Principal — Processo', corDot: '#2563eb', ...processoRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'Processo') },
      { id: 'kb-dispositivo', nome: 'Demanda Principal — Dispositivo', corDot: '#0d9488', ...dispositivoRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'Dispositivo') },
      { id: 'kb-melhoria', nome: 'Demanda Principal — Melhoria', corDot: '#ea580c', ...melhoriaRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'Melhoria') },
      { id: 'kb-layout', nome: 'Demanda Principal — Layout', corDot: '#db2777', ...layoutRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'Layout') },
      { id: 'kb-rotina', nome: 'Demanda Principal — Rotina', corDot: '#7c3aed', ...rotinaRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'Rotina') },
      { id: 'kb-subtarefas', nome: 'Subtarefas Vinculadas Concluídas', corDot: '#16a34a', ...subtarefasRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'subtarefas') },
    ];

    return { linhas };
  }, [kanbanTasks, rotinaLogs, mesesEvolucao, abrirDrilldownConclusoesMesKanban]);

  const matrizGabaritos = useMemo(() => {
    const buildCounts = (pred: (mKey: string) => number) => {
      const valoresPorMes: Record<string, number> = {};
      let total = 0;
      mesesEvolucao.forEach(m => {
        const c = pred(m.key);
        valoresPorMes[m.key] = c;
        total += c;
      });
      return { valoresPorMes, total };
    };

    const baseRow = buildCounts(mKey => gabaritos.filter(g => toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === mKey).length);
    const melRow = buildCounts(mKey => {
      let n = 0;
      gabaritos.forEach(g => (g.lista_alteracoes || []).forEach(a => {
        if ((a.tipo_classificacao || 'Melhoria') === 'Melhoria' && toYearMonthKey(parseSystemDate(getDataConclusaoAlteracao(a))) === mKey) n += 1;
      }));
      return n;
    });
    const manRow = buildCounts(mKey => {
      let n = 0;
      gabaritos.forEach(g => (g.lista_alteracoes || []).forEach(a => {
        if (a.tipo_classificacao === 'Manutenção' && toYearMonthKey(parseSystemDate(getDataConclusaoAlteracao(a))) === mKey) n += 1;
      }));
      return n;
    });

    const finValores: Record<string, number> = {};
    let finTotal = 0;
    biGabaritos.evolucao.forEach(ev => {
      finValores[ev.key] = ev.CapexConcluido;
      finTotal += ev.CapexConcluido;
    });

    const linhas: LinhaMatrizBI[] = [
      { id: 'gab-base', nome: 'Gabarito Base (Concluídos)', corDot: '#2563eb', ...baseRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'base') },
      { id: 'gab-mel', nome: 'Alterações — Melhoria Técnica', corDot: '#16a34a', ...melRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'melhoria') },
      { id: 'gab-man', nome: 'Alterações — Manutenção Corretiva', corDot: '#d97706', ...manRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'manutencao') },
    ];

    return {
      linhas,
      linhaFinanceira: { rotulo: 'CAPEX Concluído no Mês', valoresPorMes: finValores, total: finTotal },
    };
  }, [gabaritos, mesesEvolucao, biGabaritos.evolucao, abrirDrilldownConclusoesMesGab]);

  const matrizComprasOps = useMemo(() => {
    const buildCounts = (pred: (mKey: string) => number) => {
      const valoresPorMes: Record<string, number> = {};
      let total = 0;
      mesesEvolucao.forEach(m => {
        const c = pred(m.key);
        valoresPorMes[m.key] = c;
        total += c;
      });
      return { valoresPorMes, total };
    };

    const compRow = buildCounts(mKey => compras.filter(c => toYearMonthKey(parseSystemDate(getDataConclusaoCompra(c))) === mKey).length);
    const opsRow = buildCounts(mKey => ops.filter(o => toYearMonthKey(parseSystemDate(getDataConclusaoOp(o))) === mKey).length);

    const linhas: LinhaMatrizBI[] = [
      { id: 'co-compras', nome: 'Solicitações de Compra (Concluídas)', corDot: '#2563eb', ...compRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesComprasOps(k, l, 'compras') },
      { id: 'co-ops', nome: 'Ordens de Produção — OPs (Finalizadas)', corDot: '#0d9488', ...opsRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesComprasOps(k, l, 'ops') },
    ];

    return { linhas };
  }, [compras, ops, mesesEvolucao, abrirDrilldownConclusoesMesComprasOps]);

  const matrizMelhorias = useMemo(() => {
    const cats = [
      { nome: 'Redução de Custo', cor: '#16a34a' },
      { nome: 'Aumento de Produtividade', cor: '#d97706' },
      { nome: 'Segurança / Ergonomia', cor: '#2563eb' },
      { nome: 'Qualidade', cor: '#0284c7' },
    ];

    const linhas: LinhaMatrizBI[] = cats.map(c => {
      const valoresPorMes: Record<string, number> = {};
      let total = 0;
      mesesEvolucao.forEach(m => {
        const n = melhorias.filter(item =>
          (item.tipo_impacto || 'Redução de Custo') === c.nome &&
          toYearMonthKey(parseSystemDate(getDataConclusaoMelhoria(item))) === m.key
        ).length;
        valoresPorMes[m.key] = n;
        total += n;
      });
      return {
        id: `mel-${c.nome}`,
        nome: c.nome,
        corDot: c.cor,
        valoresPorMes,
        total,
        onClickCelula: (k, l) => abrirDrilldownConclusoesMesMelhorias(k, l, c.nome),
      };
    });

    const finValores: Record<string, number> = {};
    let finTotal = 0;
    biMelhorias.evolucao.forEach(ev => {
      finValores[ev.key] = ev.EconomiaEfetivadaMes;
      finTotal += ev.EconomiaEfetivadaMes;
    });

    return {
      linhas,
      linhaFinanceira: { rotulo: 'Economia Anual Efetivada no Mês', valoresPorMes: finValores, total: finTotal },
    };
  }, [melhorias, mesesEvolucao, biMelhorias.evolucao, abrirDrilldownConclusoesMesMelhorias]);

  const matrizInfra = useMemo(() => {
    const faixas: Array<{ id: 'ate5k' | '5ka25k' | 'acima25k'; nome: string; cor: string; check: (v: number) => boolean }> = [
      { id: 'ate5k', nome: 'Obras / Projetos — Até R$ 5 mil', cor: '#0284c7', check: v => v <= 5000 },
      { id: '5ka25k', nome: 'Obras / Projetos — R$ 5 mil a R$ 25 mil', cor: '#2563eb', check: v => v > 5000 && v <= 25000 },
      { id: 'acima25k', nome: 'Obras / Projetos — Acima de R$ 25 mil', cor: '#16a34a', check: v => v > 25000 },
    ];

    const linhas: LinhaMatrizBI[] = faixas.map(f => {
      const valoresPorMes: Record<string, number> = {};
      let total = 0;
      mesesEvolucao.forEach(m => {
        const n = biInfra.todosComCalc.filter(p =>
          p.dataConc &&
          toYearMonthKey(parseSystemDate(p.dataConc)) === m.key &&
          f.check(p.calc.total)
        ).length;
        valoresPorMes[m.key] = n;
        total += n;
      });
      return {
        id: `inf-${f.id}`,
        nome: f.nome,
        corDot: f.cor,
        valoresPorMes,
        total,
        onClickCelula: (k, l) => abrirDrilldownConclusoesMesInfra(k, l, f.id),
      };
    });

    const finValores: Record<string, number> = {};
    let finTotal = 0;
    biInfra.evolucao.forEach(ev => {
      finValores[ev.key] = ev.CapexCapitalizadoMes;
      finTotal += ev.CapexCapitalizadoMes;
    });

    return {
      linhas,
      linhaFinanceira: { rotulo: 'CAPEX Pronto p/ Capitalização no Mês', valoresPorMes: finValores, total: finTotal },
    };
  }, [biInfra.todosComCalc, biInfra.evolucao, mesesEvolucao, abrirDrilldownConclusoesMesInfra]);

  const matrizGeralConsolidada = useMemo<LinhaMatrizBI[]>(() => {
    const sumRow = (fn: (mKey: string) => number) => {
      const valoresPorMes: Record<string, number> = {};
      let total = 0;
      mesesEvolucao.forEach(m => {
        const v = fn(m.key);
        valoresPorMes[m.key] = v;
        total += v;
      });
      return { valoresPorMes, total };
    };

    const kanbanRow = sumRow(k =>
      kanbanTasks.filter(t => t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === k).length +
      rotinaLogs.filter(l => toYearMonthKey(parseSystemDate(l.data_execucao)) === k).length
    );
    const gabBase = sumRow(k => gabaritos.filter(g => toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === k).length);
    const gabAlt = sumRow(k => {
      let c = 0;
      gabaritos.forEach(g => (g.lista_alteracoes || []).forEach(a => {
        if (toYearMonthKey(parseSystemDate(getDataConclusaoAlteracao(a))) === k) c += 1;
      }));
      return c;
    });
    const comp = sumRow(k => compras.filter(c => toYearMonthKey(parseSystemDate(getDataConclusaoCompra(c))) === k).length);
    const op = sumRow(k => ops.filter(o => toYearMonthKey(parseSystemDate(getDataConclusaoOp(o))) === k).length);
    const mel = sumRow(k => melhorias.filter(m => toYearMonthKey(parseSystemDate(getDataConclusaoMelhoria(m))) === k).length);
    const inf = sumRow(k => biInfra.todosComCalc.filter(p => p.dataConc && toYearMonthKey(parseSystemDate(p.dataConc)) === k).length);

    return [
      { id: 'all-kanban', nome: 'Kanban — Tarefas, Subtarefas & Check-ins', corDot: '#0891b2', ...kanbanRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'todos') },
      { id: 'all-gab', nome: 'Gabaritos — Projetos Base', corDot: '#2563eb', ...gabBase, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'base') },
      { id: 'all-alt', nome: 'Gabaritos — Melhorias & Manutenções', corDot: '#d97706', ...gabAlt, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'alteracoes') },
      { id: 'all-comp', nome: 'Compras — Solicitações Concluídas', corDot: '#0284c7', ...comp, onClickCelula: (k, l) => abrirDrilldownConclusoesMesComprasOps(k, l, 'compras') },
      { id: 'all-ops', nome: 'OPs — Ordens de Produção Finalizadas', corDot: '#0d9488', ...op, onClickCelula: (k, l) => abrirDrilldownConclusoesMesComprasOps(k, l, 'ops') },
      { id: 'all-mel', nome: 'Melhorias de Processo — Implementadas', corDot: '#16a34a', ...mel, onClickCelula: (k, l) => abrirDrilldownConclusoesMesMelhorias(k, l, null) },
      { id: 'all-inf', nome: 'Projetos de Infraestrutura — Concluídos', corDot: '#7c3aed', ...inf, onClickCelula: (k, l) => abrirDrilldownConclusoesMesInfra(k, l, 'todos') },
    ];
  }, [
    mesesEvolucao,
    kanbanTasks,
    rotinaLogs,
    gabaritos,
    compras,
    ops,
    melhorias,
    biInfra.todosComCalc,
    abrirDrilldownConclusoesMesKanban,
    abrirDrilldownConclusoesMesGab,
    abrirDrilldownConclusoesMesComprasOps,
    abrirDrilldownConclusoesMesMelhorias,
    abrirDrilldownConclusoesMesInfra,
  ]);

  const renderControlesGrafico = () => (
    <div className="d-flex align-items-center gap-2 flex-wrap">
      <div className="d-flex align-items-center gap-1.5 flex-shrink-0">
        <span className="text-uppercase fw-bold text-muted" style={{ fontSize: '0.64rem', letterSpacing: '0.04em' }}>
          Gráfico:
        </span>
        <div className="d-inline-flex bg-light rounded-pill flex-shrink-0" style={{ border: '1px solid #cbd5e1', padding: '2px' }}>
          <button
            type="button"
            className="btn btn-sm rounded-pill border-0 fw-bold"
            style={{
              backgroundColor: modoGrafico === 'conclusoes' ? '#16a34a' : 'transparent',
              color: modoGrafico === 'conclusoes' ? '#ffffff' : '#334155',
              fontSize: '0.7rem',
              padding: '0.18rem 0.55rem',
              lineHeight: 1.2,
            }}
            onClick={() => setModoGrafico('conclusoes')}
            title="Visualizar entregas concluídas por mês"
          >
            Concluídos
          </button>
          <button
            type="button"
            className="btn btn-sm rounded-pill border-0 fw-bold"
            style={{
              backgroundColor: modoGrafico === 'financeiro' ? '#2563eb' : 'transparent',
              color: modoGrafico === 'financeiro' ? '#ffffff' : '#334155',
              fontSize: '0.7rem',
              padding: '0.18rem 0.55rem',
              lineHeight: 1.2,
            }}
            onClick={() => setModoGrafico('financeiro')}
            title={moduloAtivo === 'kanban' ? 'Visualizar fluxo e produtividade' : 'Visualizar histórico financeiro e demanda'}
          >
            {moduloAtivo === 'kanban' ? 'Fluxo' : 'Financeiro'}
          </button>
        </div>
      </div>

      <div className="d-none d-sm-block" style={{ width: '1px', height: '16px', backgroundColor: '#cbd5e1' }} />

      <div className="d-flex align-items-center gap-1.5 flex-shrink-0">
        <span className="text-uppercase fw-bold text-muted" style={{ fontSize: '0.64rem', letterSpacing: '0.04em' }}>
          Meses:
        </span>
        <div className="d-inline-flex bg-light rounded-pill flex-shrink-0" style={{ border: '1px solid #cbd5e1', padding: '2px' }}>
          {([3, 6, 12] as const).map(p => (
            <button
              key={p}
              type="button"
              className="btn btn-sm rounded-pill border-0 fw-bold tabular-nums"
              style={{
                backgroundColor: janelaEvolucao === p ? '#2563eb' : 'transparent',
                color: janelaEvolucao === p ? '#ffffff' : '#334155',
                fontSize: '0.69rem',
                padding: '0.18rem 0.48rem',
                lineHeight: 1.2,
              }}
              onClick={() => setJanelaEvolucao(p)}
              title={`Janela de ${p} meses`}
            >
              {p}M
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const abrirDrilldownKanban = useCallback((filtro: 'todos' | 'concluidas' | 'abertas' | 'checklists' | 'atrasadas' | 'orfas') => {
    if (filtro === 'concluidas') {
      abrirDrilldownConclusoesMesKanban(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    setFiltroRapidoDrilldown('all');

    let tarefasBase: KanbanTaskRaw[] = [];
    let tituloModal = '';
    let subtituloModal = '';

    if (filtro === 'abertas') {
      tarefasBase = biKanban.emAberto;
      tituloModal = 'Demandas Abertas & Carteira Ativa (WIP)';
      subtituloModal = `${pluralize(biKanban.emAberto.length, 'tarefa', 'tarefas')} em andamento nas colunas de Rotinas, Backlog, Execução e Validação`;
    } else if (filtro === 'orfas') {
      tarefasBase = biKanban.tarefasOrfas;
      tituloModal = 'Tarefas Órfãs (Sem Responsável Atribuído)';
      subtituloModal = `${pluralize(biKanban.tarefasOrfas.length, 'demanda ativa', 'demandas ativas')} sem nenhum membro responsável`;
    } else if (filtro === 'checklists') {
      tarefasBase = biKanban.emAberto.filter(t => {
        const list = (t.checklists && t.checklists.length > 0) ? t.checklists : (t.subtasks || []);
        return list.length > 0;
      });
      tituloModal = 'Tarefas com Checklists de Execução';
      subtituloModal = `${biKanban.checklistsConcluidos} de ${biKanban.totalChecklists} etapas concluídas (${biKanban.pctChecklists}%)`;
    } else if (filtro === 'atrasadas') {
      tarefasBase = biKanban.atrasadas;
      tituloModal = 'Demandas com Prazo Vencido (Atrasadas)';
      subtituloModal = `${pluralize(biKanban.atrasadas.length, 'tarefa aberta', 'tarefas abertas')} com data de entrega anterior a hoje`;
    } else {
      tarefasBase = biKanban.tasksPrincipaisPeriodo;
      tituloModal = 'Inventário Geral de Tarefas do Kanban';
      subtituloModal = `Todas as demandas analisadas no período: ${textoPeriodoAtivo}`;
    }

    const colunasNomes: Record<string, string> = {
      rotinas: 'Rotinas',
      backlog: 'Backlog',
      execucao: 'Execução',
      validacao: 'Validação',
      concluido: 'Concluído',
    };
    const colunasCores: Record<string, string> = {
      rotinas: '#6366f1',
      backlog: '#64748b',
      execucao: '#2563eb',
      validacao: '#f59e0b',
      concluido: '#16a34a',
    };

    const hojeDateOnly = new Date(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());

    setDrilldown({
      titulo: tituloModal,
      subtitulo: subtituloModal,
      resumoBadge: pluralize(tarefasBase.length, 'tarefa', 'tarefas'),
      rotaModulo: '/kanban',
      labelBotaoModulo: 'Ir para o Kanban',
      tipo: filtro === 'abertas' || filtro === 'orfas' ? 'wip' : filtro === 'checklists' ? 'checklists' : filtro === 'atrasadas' ? 'overdue' : undefined,
      colunas: { codigo: 'Tag', titulo: 'Demanda & Responsáveis', categoria: 'Prioridade & Área', metrica: 'Checklist / Prazo' },
      linhas: tarefasBase.map(t => {
        const listCheck = (t.checklists && t.checklists.length > 0) ? t.checklists : (t.subtasks || []);
        const totalCheck = listCheck.length;
        const concluidosCheck = listCheck.filter(c => c.completed).length;
        const nomesResp = (t.assignees || []).map(u => u.name).filter(Boolean).join(', ') || 'Não atribuído';
        const isRot = Boolean(t.is_rotina) || t.columnId === 'rotinas' || t.tag === 'Rotina';
        const colKey = isRot && t.columnId !== 'concluido' ? 'rotinas' : t.columnId;
        const stName = colunasNomes[colKey] || t.columnId;
        const stColor = colunasCores[colKey] || statusColorHex(t.columnId);

        let prazoDesc = t.dueDate ? `Prazo: ${formatDateBR(t.dueDate)}` : 'Sem prazo';
        let dueDateState: DrilldownRow['dueDateState'] = t.dueDate ? 'neutral' : 'none';
        let daysOverdue: number | undefined;
        if (t.dueDate) {
          const dt = parseSystemDate(t.dueDate);
          if (dt) {
            const dtOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
            const diffDias = Math.round((dtOnly.getTime() - hojeDateOnly.getTime()) / (1000 * 3600 * 24));
            if (t.columnId !== 'concluido') {
              if (diffDias < 0) {
                dueDateState = 'overdue';
                daysOverdue = Math.abs(diffDias);
                prazoDesc = `${daysOverdue}d atrasado · ${formatDateBR(t.dueDate)}`;
              } else if (diffDias === 0) {
                dueDateState = 'today';
                prazoDesc = `Vence hoje · ${formatDateBR(t.dueDate)}`;
              } else {
                dueDateState = 'upcoming';
                prazoDesc = `${diffDias}d restantes · ${formatDateBR(t.dueDate)}`;
              }
            }
          }
        }

        return {
          id: `kanban-${t.id}`,
          kanbanTaskId: String(t.id),
          codigo: t.tag || 'Processo',
          titulo: t.title || 'Demanda sem título',
          subtitulo: `Resp.: ${nomesResp}`,
          categoria: `${t.priority || 'Média'} · ${t.area || 'Geral'}`,
          valorPrincipal: totalCheck > 0 ? `${concluidosCheck}/${totalCheck} checks` : 'Sem checklist',
          valorSecundario: prazoDesc,
          data: t.dueDate ? formatDateBR(t.dueDate) : (t.startDate ? formatDateBR(t.startDate) : '--/--/----'),
          status: stName,
          statusColor: stColor,
          checklistTotal: totalCheck,
          checklistCompleted: concluidosCheck,
          priority: t.priority || 'Média',
          dueDateState,
          dueDateLabel: prazoDesc,
          daysOverdue,
        };
      }),
    });
  }, [biKanban, hoje, textoPeriodoAtivo, abrirDrilldownConclusoesMesKanban]);

  // Helpers para abrir Drill-downs ricos por módulo
  const abrirDrilldownGabaritos = (filtro: 'todos' | 'novos' | 'capex' | 'horas' | 'alteracoes' | 'concluidos') => {
    if (filtro === 'concluidos') {
      abrirDrilldownConclusoesMesGab(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    if (filtro === 'novos') {
      const linhas: DrilldownRow[] = biGabaritos.filtrados.map(g => ({
        id: `gab-new-${g.id}`,
        codigo: g.referencia?.trim() || 'Sem ref.',
        titulo: g.nome || 'Dispositivo sem nome cadastrado',
        subtitulo: `Criado em ${formatDateBR(g.data_criacao)} · ${g.conjunto?.trim() || 'Sem conjunto'}`,
        categoria: `${g.qtd || 1} un.`,
        valorPrincipal: formatBRL(getCustoBaseGabarito(g)),
        valorSecundario: `${getHorasBaseGabarito(g).toFixed(1)}h`,
        data: formatDateBR(g.data_criacao),
        status: normalizeStatusGab(g.status_atual),
        statusColor: statusColorHex(g.status_atual),
      }));
      setDrilldown({
        titulo: `Gabaritos Criados — ${textoPeriodoAtivo}`,
        subtitulo: 'Itens cuja data de criação está dentro do período selecionado',
        resumoBadge: pluralize(linhas.length, 'gabarito', 'gabaritos'),
        rotaModulo: '/gabaritos',
        labelBotaoModulo: 'Abrir Módulo de Gabaritos',
        colunas: { codigo: 'Referência', titulo: 'Dispositivo / Aplicação', categoria: 'Unidades', metrica: 'Custo Base & Horas' },
        linhas,
      });
      return;
    }

    if (filtro === 'alteracoes') {
      const linhas: DrilldownRow[] = biGabaritos.alteracoesEscopo.map((a, idx) => {
        const custo = getCustoAlteracao(a);
        return {
          id: `alt-${a.gabarito.id}-${a.id ?? idx}`,
          codigo: a.gabarito.referencia?.trim() || `ID #${a.gabarito.id}`,
          titulo: a.motivo || 'Intervenção sem descrição',
          subtitulo: `${a.gabarito.referencia?.trim() || 'Sem referência'} · ${a.gabarito.nome || 'Dispositivo'} · ${a.revisao}`,
          categoria: a.tipo_classificacao || 'Melhoria',
          valorPrincipal: formatBRL(custo),
          valorSecundario: `${(Number(a.horas) || 0).toFixed(1)}h apontadas`,
          data: a.data || '--/--/----',
          status: a.status || 'Projeto',
          statusColor: statusColorHex(a.status),
        };
      });
      setDrilldown({
        titulo: 'Intervenções em Gabaritos (Melhorias & Manutenções)',
        subtitulo: `Período: ${textoPeriodoAtivo}`,
        resumoBadge: pluralize(linhas.length, 'intervenção', 'intervenções'),
        rotaModulo: '/gabaritos',
        labelBotaoModulo: 'Abrir Módulo de Gabaritos',
        colunas: { codigo: 'Gabarito', titulo: 'Motivo / Revisão', categoria: 'Classificação', metrica: 'Custo & Horas' },
        linhas,
      });
      return;
    }

    if (filtro === 'capex' || filtro === 'horas') {
      const isHours = filtro === 'horas';
      const linhasBase: DrilldownRow[] = biGabaritos.escopoStatusGabaritos.map(g => ({
        id: `gab-${filtro}-${g.id}`,
        codigo: g.referencia?.trim() || 'Sem ref.',
        titulo: g.nome || 'Dispositivo sem nome cadastrado',
        subtitulo: `${g.conjunto?.trim() ? `Aplicação: ${g.conjunto}` : 'Aplicação não informada'}${g.modelo_maquina?.trim() ? ` · Máquina: ${g.modelo_maquina}` : ''}`,
        categoria: 'Gabarito Base',
        valorPrincipal: isHours ? `${getHorasBaseGabarito(g).toFixed(1)}h` : formatBRL(getCustoBaseGabarito(g)),
        valorSecundario: isHours ? formatBRL(getCustoBaseGabarito(g)) : `${getHorasBaseGabarito(g).toFixed(1)}h totais`,
        data: getDataConclusaoGabarito(g) || g.data_criacao,
        status: normalizeStatusGab(g.status_atual),
        statusColor: statusColorHex(g.status_atual),
      }));
      const alteracoesRelevantes = biGabaritos.alteracoesEscopo.filter(a =>
        isHours || (a.tipo_classificacao || 'Melhoria') === 'Melhoria'
      );
      const linhasAlteracoes: DrilldownRow[] = alteracoesRelevantes.map((a, idx) => ({
        id: `alt-${filtro}-${a.gabarito.id}-${a.id ?? idx}`,
        codigo: a.gabarito.referencia?.trim() || `ID #${a.gabarito.id}`,
        titulo: a.motivo || 'Intervenção sem descrição',
        subtitulo: `${a.gabarito.nome || 'Gabarito'} · ${a.revisao}`,
        categoria: `Alteração (${a.tipo_classificacao || 'Melhoria'})`,
        valorPrincipal: isHours ? `${(Number(a.horas) || 0).toFixed(1)}h` : formatBRL(getCustoAlteracao(a)),
        valorSecundario: isHours ? formatBRL(getCustoAlteracao(a)) : `${(Number(a.horas) || 0).toFixed(1)}h apontadas`,
        data: getDataConclusaoAlteracao(a) || a.data,
        status: a.status || 'Projeto',
        statusColor: statusColorHex(a.status),
      }));
      const linhas = [...linhasBase, ...linhasAlteracoes];
      setDrilldown({
        titulo: isHours ? 'Horas de Engenharia — Realizado + WIP' : 'CAPEX — Concluído no Período + WIP',
        subtitulo: isHours
          ? `Horas concluídas no período e horas acumuladas nos itens ativos (${textoPeriodoAtivo})`
          : `Base concluída no período e melhorias capitalizáveis ativas (${textoPeriodoAtivo})`,
        resumoBadge: isHours
          ? `${pluralize(linhas.length, 'item', 'itens')} · ${biGabaritos.horasTotaisEngenharia.toFixed(1)}h`
          : `${pluralize(linhas.length, 'item', 'itens')} · ${formatBRL(biGabaritos.capexTotal)}`,
        rotaModulo: '/gabaritos',
        labelBotaoModulo: 'Abrir Módulo de Gabaritos',
        colunas: { codigo: 'Referência', titulo: 'Dispositivo / Intervenção', categoria: 'Tipo', metrica: isHours ? 'Horas & Custo' : 'CAPEX & Horas' },
        linhas,
      });
      return;
    }

    const baseOrdenada = [...biGabaritos.ranking];

    setDrilldown({
      titulo: 'Inventário de Gabaritos Analisados',
      subtitulo: `Período: ${textoPeriodoAtivo}`,
      resumoBadge: `${pluralize(baseOrdenada.length, 'dispositivo', 'dispositivos')} · ${formatBRL(biGabaritos.capexTotal)}`,
      rotaModulo: '/gabaritos',
      labelBotaoModulo: 'Abrir Módulo de Gabaritos',
      colunas: { codigo: 'Referência', titulo: 'Dispositivo / Aplicação', categoria: 'Unidades', metrica: 'Investimento & Horas' },
      linhas: baseOrdenada.map(g => ({
        id: `gab-${g.id}`,
        codigo: g.referencia?.trim() || 'Sem ref.',
        titulo: g.nome || 'Dispositivo sem nome cadastrado',
        subtitulo: `${g.conjunto?.trim() ? `Aplicação: ${g.conjunto}` : 'Aplicação não informada'}${g.modelo_maquina?.trim() ? ` · Máquina: ${g.modelo_maquina}` : ''}`,
        categoria: `${g.qtd || 1} un.`,
        valorPrincipal: formatBRL(g.valorImob),
        valorSecundario: `${g.hItem.toFixed(1)}h totais`,
        data: g.dataConc ? `Concl.: ${formatDateBR(g.dataConc)}` : (g.data_criacao || '--/--/----'),
        status: g.statusNorm,
        statusColor: statusColorHex(g.statusNorm),
      })),
    });
  };

  const abrirDrilldownComprasOps = (filtro: 'abertas' | 'compras' | 'ops' | 'sla' | 'aprovadas' | 'concluidas') => {
    if (filtro === 'concluidas') {
      abrirDrilldownConclusoesMesComprasOps(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    if (filtro === 'abertas') {
      const linhasCompras: DrilldownRow[] = biComprasOps.comprasAbertasPeriodo.map(c => {
        const dias = diasDesdeHoje(c.data_solicitacao);
        const statusNorm = normalizeCompraStatus(c.status);
        return {
          id: `comp-ab-${c.id}`,
          codigo: c.oc_enviada?.trim() || `SOL #${c.id}`,
          titulo: c.descricao || 'Solicitação sem descrição',
          subtitulo: `Compra · Setor: ${c.setor_destino?.trim() || 'Não informado'}`,
          categoria: 'Solicitação de Compra',
          valorPrincipal: `${pluralize(dias, 'dia', 'dias')} em aberto`,
          valorSecundario: dias > 5 ? 'Acima do SLA (5d)' : 'Dentro do fluxo',
          data: formatDateBR(c.data_solicitacao),
          status: statusNorm,
          statusColor: statusColorHex(statusNorm),
        };
      });
      const linhasOps: DrilldownRow[] = biComprasOps.opsAbertasPeriodo.map(o => {
        const dias = diasDesdeHoje(o.data_solicitacao);
        const statusNorm = o.status || 'Pendente';
        return {
          id: `op-ab-${o.id}`,
          codigo: o.lote?.trim() || `OP #${o.id}`,
          titulo: o.descricao || 'OP sem descrição',
          subtitulo: `OP · Ref: ${o.referencia?.trim() || 'Sem ref.'}`,
          categoria: 'Ordem de Produção (OP)',
          valorPrincipal: `${pluralize(dias, 'dia', 'dias')} em aberto`,
          valorSecundario: dias > 5 ? 'Acima do SLA (5d)' : 'Dentro do fluxo',
          data: formatDateBR(o.data_solicitacao),
          status: statusNorm,
          statusColor: statusColorHex(statusNorm),
        };
      });
      const linhas = [...linhasCompras, ...linhasOps];
      setDrilldown({
        titulo: 'Demandas Ainda Abertas no Período (Compras & OPs)',
        subtitulo: `Solicitações de compra e OPs abertas criadas em ${textoPeriodoAtivo}`,
        resumoBadge: pluralize(linhas.length, 'demanda aberta', 'demandas abertas'),
        rotaModulo: '/compras',
        labelBotaoModulo: 'Abrir Compras e OPs',
        colunas: { codigo: 'OC / Lote', titulo: 'Descrição & Origem', categoria: 'Tipo', metrica: 'Tempo em Aberto' },
        linhas,
      });
      return;
    }

    if (filtro === 'ops') {
      setDrilldown({
        titulo: 'Ordens de Produção (OPs) Solicitadas',
        subtitulo: `Período: ${textoPeriodoAtivo}`,
        resumoBadge: pluralize(biComprasOps.opsFiltradas.length, 'OP', 'OPs'),
        rotaModulo: '/compras',
        labelBotaoModulo: 'Abrir Compras e OPs',
        colunas: { codigo: 'Lote', titulo: 'Descrição do Produto', categoria: 'Referência', metrica: 'Tempo em Aberto' },
        linhas: biComprasOps.opsFiltradas.map(o => {
          const dias = diasDesdeHoje(o.data_solicitacao);
          const finalizada = isOpFinalizada(o.status);
          const cancelada = isOpCancelada(o.status);
          const status = finalizada ? 'Finalizado' : cancelada ? 'Cancelado' : (o.status || 'Pendente');
          return {
            id: `op-${o.id}`,
            codigo: o.lote?.trim() || `OP #${o.id}`,
            titulo: o.descricao || 'OP sem descrição',
            subtitulo: `Registro #${o.id}`,
            categoria: o.referencia?.trim() || 'Sem ref.',
            valorPrincipal: finalizada ? 'Finalizada' : cancelada ? 'Cancelada' : `${pluralize(dias, 'dia', 'dias')} em aberto`,
            valorSecundario: !finalizada && !cancelada && dias > 5 ? 'Acima do SLA (5d)' : 'Dentro do fluxo',
            data: formatDateBR(o.data_solicitacao),
            status,
            statusColor: statusColorHex(status),
          };
        }),
      });
      return;
    }

    if (filtro === 'sla') {
      const atrasados = biComprasOps.filaPrioritaria.filter(item => item.atrasado);
      setDrilldown({
        titulo: 'Alertas Críticos de SLA (> 5 dias em aberto)',
        subtitulo: 'Solicitações e OPs que exigem tratativa imediata na carteira ativa',
        resumoBadge: pluralize(atrasados.length, 'pendência crítica', 'pendências críticas'),
        rotaModulo: '/compras',
        labelBotaoModulo: 'Tratar em Compras e OPs',
        colunas: { codigo: 'Código / Lote', titulo: 'Descrição', categoria: 'Origem & Setor', metrica: 'Atraso Acumulado' },
        linhas: atrasados.map(item => ({
          id: item.id,
          codigo: item.codigo,
          titulo: item.titulo,
          subtitulo: item.subtitulo,
          categoria: item.tipo,
          valorPrincipal: pluralize(item.diasAberto, 'dia', 'dias'),
          valorSecundario: 'Em aberto > 5 dias',
          data: item.data,
          status: item.status,
          statusColor: '#dc2626',
        })),
      });
      return;
    }

    const listaCompras = filtro === 'aprovadas' ? biComprasOps.comprasConcluidasOuAprov : biComprasOps.comprasAbertasPeriodo;
    setDrilldown({
      titulo: filtro === 'aprovadas' ? 'Solicitações Aprovadas & Concluídas' : 'Solicitações de Compra Ainda Abertas',
      subtitulo: `Período: ${textoPeriodoAtivo}`,
      resumoBadge: pluralize(listaCompras.length, 'solicitação', 'solicitações'),
      rotaModulo: '/compras',
      labelBotaoModulo: 'Abrir Compras e OPs',
      colunas: { codigo: 'OC Gerada', titulo: 'Descrição da Solicitação', categoria: 'Setor Destino', metrica: 'Ciclo de Aprovação' },
      linhas: listaCompras.map(c => {
        const leadAprov = diasEntre(c.data_solicitacao, c.data_aprovacao);
        return {
          id: `comp-${c.id}`,
          codigo: c.oc_enviada?.trim() || 'Sem OC',
          titulo: c.descricao || 'Solicitação sem descrição',
          subtitulo: `Solicitação #${c.id}`,
          categoria: c.setor_destino?.trim() || 'Não informado',
          valorPrincipal: leadAprov !== null ? `${pluralize(leadAprov, 'dia', 'dias')} p/ aprov.` : 'Aguardando aprov.',
          valorSecundario: c.data_oc_recebida ? `Recebida: ${formatDateBR(c.data_oc_recebida)}` : 'OC não recebida',
          data: formatDateBR(c.data_solicitacao),
          status: normalizeCompraStatus(c.status),
          statusColor: statusColorHex(normalizeCompraStatus(c.status)),
        };
      }),
    });
  };

  const abrirDrilldownMelhorias = (filtro: 'todas' | 'implementadas' | 'roi' | 'pipeline') => {
    if (filtro === 'implementadas') {
      abrirDrilldownConclusoesMesMelhorias(null, textoPeriodoAtivo, null);
      return;
    }
    setBuscaDrilldown('');
    const lista =
      filtro === 'pipeline'
        ? biMelhorias.melhoriasNormalizadas
          .filter(m => m.status === 'Em Estudo' || m.status === 'Em Andamento')
          .map(m => {
            const ganho = biMelhorias.ganhoAnual(m);
            const custo = Number(m.custo_implementacao) || 0;
            return { ...m, ganhoAnualizado: ganho, custoNum: custo, roiLiquido: ganho - custo };
          })
        : biMelhorias.ranking;

    setDrilldown({
      titulo:
        filtro === 'pipeline'
          ? 'Melhorias em Estudo & Andamento (Pipeline Ativo)'
          : 'Análise Completa de Melhorias de Processo & ROI',
      subtitulo: `Período: ${textoPeriodoAtivo}`,
      resumoBadge: pluralize(lista.length, 'melhoria', 'melhorias'),
      rotaModulo: '/melhorias-processo',
      labelBotaoModulo: 'Abrir Melhorias de Processo',
      colunas: { codigo: 'Setor / Vínculo', titulo: 'Título da Melhoria', categoria: 'Tipo de Impacto', metrica: 'Saldo Anual (ROI)' },
      linhas: lista.map(m => ({
        id: `mel-${m.id}`,
        codigo: m.ativo_vinculado_referencia || m.gabarito_referencia || m.setor_recebedor || `#${m.id}`,
        titulo: m.titulo || 'Melhoria sem título',
        subtitulo: `Setor Alvo: ${m.setor_recebedor || 'Não informado'}`,
        categoria: m.tipo_impacto || 'Geral',
        valorPrincipal: formatBRL(m.roiLiquido),
        valorSecundario: `Eco: ${formatBRL(m.ganhoAnualizado)} · Inv: ${formatBRL(m.custoNum)}`,
        data: formatDateBR(m.data_registro),
        status: m.status || 'Em Estudo',
        statusColor: statusColorHex(m.status),
      })),
    });
  };

  const abrirDrilldownInfra = (filtro: 'novos' | 'todos' | 'capex' | 'concluidos' | 'horas') => {
    if (filtro === 'concluidos') {
      abrirDrilldownConclusoesMesInfra(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    const base =
      filtro === 'novos'
        ? [...biInfra.filtrados].sort((a, b) => b.calc.total - a.calc.total)
        : filtro === 'horas'
          ? [...biInfra.rankingIndicadores].sort((a, b) => b.calc.hTotal - a.calc.hTotal)
          : biInfra.rankingIndicadores;

    setDrilldown({
      titulo:
        filtro === 'novos'
          ? `Projetos de Infraestrutura Criados — ${textoPeriodoAtivo}`
          : filtro === 'horas'
            ? 'Esforço de Engenharia em Projetos de Infraestrutura (Realizado + WIP)'
            : 'Portfólio de Projetos de Infraestrutura — CAPEX (Realizado + WIP)',
      subtitulo:
        filtro === 'novos'
          ? 'Projetos cuja data de criação está dentro do período selecionado'
          : `Projetos concluídos no período e obras em andamento ativo (${textoPeriodoAtivo})`,
      resumoBadge: `${pluralize(base.length, 'projeto', 'projetos')} · ${filtro === 'horas' ? `${biInfra.horasTotais.toFixed(1)}h` : formatBRL(base.reduce((a, p) => a + p.calc.total, 0))}`,
      rotaModulo: '/projetos-melhoria',
      labelBotaoModulo: 'Abrir Projetos de Infraestrutura',
      colunas: { codigo: 'Referência', titulo: 'Título / Escopo', categoria: 'Material vs Horas', metrica: 'Valor Imobilizado' },
      linhas: base.map(p => ({
        id: `infra-${p.id}`,
        codigo: p.referencia?.trim() || 'Sem ref.',
        titulo: p.titulo || 'Projeto sem título',
        subtitulo: p.descricao?.trim() || 'Sem escopo detalhado',
        categoria: `Mat: ${formatBRLCompact(p.calc.material)}`,
        valorPrincipal: filtro === 'horas' ? `${p.calc.hTotal.toFixed(1)}h` : formatBRL(p.calc.total),
        valorSecundario: filtro === 'horas' ? formatBRL(p.calc.total) : `${p.calc.hTotal.toFixed(1)}h (${formatBRLCompact(p.calc.maoObra)})`,
        data: p.dataConc ? formatDateBR(p.dataConc) : formatDateBR(p.data_criacao),
        status: p.status_atual || 'Projeto',
        statusColor: statusColorHex(p.status_atual),
      })),
    });
  };

  const linhasDrilldownFiltradas = useMemo(() => {
    if (!drilldown) return [];
    const busca = buscaDrilldown.trim().toLowerCase();
    return drilldown.linhas.filter(l => {
      if (filtroRapidoDrilldown === 'overdue' && l.dueDateState !== 'overdue') return false;
      if (filtroRapidoDrilldown === 'highPriority' && !['alta', 'urgente'].includes((l.priority || '').toLowerCase())) return false;
      if (!busca) return true;
      return [
        l.codigo,
        l.titulo,
        l.subtitulo,
        l.categoria,
        l.valorPrincipal,
        l.valorSecundario || '',
        l.dueDateLabel || '',
        l.status,
      ].some(value => value.toLowerCase().includes(busca));
    });
  }, [drilldown, buscaDrilldown, filtroRapidoDrilldown]);

  const drilldownTheme = drilldown?.tipo === 'completed'
    ? { icon: 'bi-check-circle', name: 'completed' }
    : drilldown?.tipo === 'wip'
      ? { icon: 'bi-layers', name: 'wip' }
      : drilldown?.tipo === 'checklists'
        ? { icon: 'bi-list-check', name: 'checklists' }
        : drilldown?.tipo === 'overdue'
          ? { icon: 'bi-exclamation-triangle', name: 'overdue' }
          : { icon: 'bi-table', name: 'default' };

  if (carregando) {
    return (
      <div className="container-fluid p-4 d-flex flex-column align-items-center justify-content-center hc-module-shell" style={{ height: '100vh' }}>
        <div className="spinner-border text-primary mb-3" role="status"></div>
        <h6 className="fw-bold mb-1" style={{ color: '#0f172a' }}>Consolidando Indicadores de Engenharia...</h6>
        <p className="small mb-0" style={{ color: '#475569' }}>Carregando Kanban, Gabaritos, Compras, OPs, Melhorias e Infraestrutura</p>
      </div>
    );
  }

  return (
    <div
      className="container-fluid p-4 d-flex flex-column overflow-auto custom-scrollbar hc-module-shell"
      style={{ height: '100vh' }}
      onContextMenu={(event) => showContextMenu(event, [
        { sectionTitle: 'Indicadores (BI)' },
        { label: 'Atualizar Indicadores', icon: <i className="bi bi-arrow-clockwise" />, onClick: () => void carregarTodasBases(true) },
        { label: 'Limpar Filtros de Período', icon: <i className="bi bi-calendar-x" />, onClick: () => setModoPeriodo('all') },
        { label: 'Imprimir / Exportar Tela', icon: <i className="bi bi-printer" />, onClick: () => window.print() },
      ])}
    >
      {/* Estilos específicos e overrides da Central de Indicadores */}
      <style>{`
        .hc-bi-matrix-wrap {
          width: 100%;
          overflow-x: auto;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          background-color: #ffffff;
        }
        .hc-bi-matrix {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .hc-bi-matrix th {
          background-color: #f8fafc;
          color: #475569;
          font-size: 0.72rem;
          font-weight: 800;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          padding: 10px 12px;
          border-bottom: 1px solid #e2e8f0;
        }
        .hc-bi-matrix td {
          padding: 10px 12px;
          border-bottom: 1px solid #f1f5f9;
          font-size: 0.84rem;
          vertical-align: middle;
        }
        .hc-bi-matrix th:first-child, .hc-bi-matrix td:first-child {
          width: 290px;
          text-align: left;
          padding-left: 16px;
        }
        .hc-bi-matrix th.hc-month-col {
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;
        }
        .hc-bi-matrix th.hc-month-col:hover {
          background-color: #f1f5f9;
          color: #1d4ed8;
        }
        .hc-bi-matrix th.hc-month-active {
          background-color: #eff6ff !important;
          color: #1d4ed8 !important;
          border-bottom: 2px solid #2563eb;
        }
        .hc-bi-matrix td.hc-month-active {
          background-color: #f8faff;
        }
        .hc-bi-count-pill {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 28px;
          height: 24px;
          padding: 0 8px;
          border-radius: 999px;
          background-color: #dcfce7;
          color: #15803d;
          border: 1px solid #86efac;
          font-weight: 800;
          font-size: 0.78rem;
          cursor: pointer;
          transition: all 0.15s ease;
          line-height: 1;
        }
        .hc-bi-count-pill:hover {
          background-color: #16a34a;
          border-color: #15803d;
          color: #ffffff;
          transform: translateY(-1px);
          box-shadow: 0 3px 8px rgba(22, 163, 74, 0.25);
        }
        .hc-matrix-total td {
          background-color: #f8fafc;
          font-weight: 800;
          color: #0f172a;
          border-top: 2px solid #cbd5e1;
          border-bottom: none;
        }
        .hc-matrix-total td.hc-month-active {
          background-color: #eff6ff;
          color: #1e3a8a;
        }
        .hc-bi-kanban-fila-grid {
          display: grid;
          grid-template-columns: 92px 115px minmax(180px, 1fr) 140px 100px;
          column-gap: 14px;
          align-items: center;
          width: 100%;
        }
        .hc-filter-card {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: nowrap;
          background-color: #ffffff;
          border: 1px solid #cbd5e1;
          box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
        }
        .hc-filter-card .sliding-tabs-capsule {
          flex-shrink: 0 !important;
        }
        .hc-filter-card .hc-tab-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 19px;
          height: 18px;
          padding: 0 5px;
          border-radius: 9999px;
          font-size: 0.70rem;
          font-weight: 800;
          line-height: 1;
        }
        .hc-filter-card .active-filter-btn .hc-tab-count {
          background-color: rgba(255, 255, 255, 0.25) !important;
          color: #ffffff !important;
          border: 1px solid rgba(255, 255, 255, 0.4) !important;
        }
      `}</style>
      {isPeriodPopoverOpen && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 1040 }}
          onClick={() => setIsPeriodPopoverOpen(false)}
        />
      )}

      {/* CABEÇALHO EXECUTIVO (ROLA NATURALMENTE COM A PÁGINA - SEM STICKY) */}
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-2.5 flex-shrink-0" style={{ position: 'static', marginBottom: '10px' }}>
        <div>
          <h4 className="fw-bold mb-0.5 d-flex align-items-center gap-2" style={{ color: '#0f172a', fontSize: '1.25rem' }}>
            <span className="hc-bi-page-title-icon">
              <i className="bi bi-graph-up-arrow"></i>
            </span>
            <span>Central de Indicadores & BI</span>
          </h4>
          <p className="hc-page-subtitle mb-0" style={{ fontSize: '0.82rem' }}>
            Análise gerencial separada por área: <strong style={{ color: '#1e293b' }}>{infoModuloAtivo.nome}</strong> · Período: <strong style={{ color: '#1d4ed8' }}>{textoPeriodoAtivo}</strong>
          </p>
        </div>

        <div className="d-flex flex-wrap align-items-center gap-2">
          {/* Botão Matriz Geral de Conclusões Mensais */}
          <button
            type="button"
            className="btn d-inline-flex align-items-center gap-1.5 px-3 hc-bi-top-button is-secondary is-completed"
            onClick={() => setIsMatrizGeralOpen(true)}
            title="Comparar concluídos por mês em todas as categorias do sistema"
          >
            <i className="bi bi-calendar2-check-fill" style={{ color: '#16a34a' }}></i>
            <span className="ms-1">Concluídos por Mês (Geral)</span>
          </button>

          {/* Botão Sincronizar */}
          <button
            type="button"
            className="btn d-inline-flex align-items-center gap-1.5 px-3 hc-bi-top-button is-secondary"
            onClick={() => void carregarTodasBases(true)}
            disabled={atualizando}
            title="Recarregar dados em tempo real"
          >
            <i className={`bi bi-arrow-clockwise text-primary ${atualizando ? 'spin' : ''}`}></i>
            <span className="ms-1">{atualizando ? 'Atualizando...' : 'Atualizar'}</span>
          </button>

          {/* Atalho para o Módulo */}
          <button
            type="button"
            className="btn d-inline-flex align-items-center gap-2 px-3 hc-bi-top-button is-primary"
            onClick={() => navigate(infoModuloAtivo.rota)}
          >
            <span>{infoModuloAtivo.label}</span>
            <i className="bi bi-box-arrow-up-right" style={{ fontSize: '0.73rem' }}></i>
          </button>
        </div>
      </div>

      {/* BARRA COMPACTA DE 1 LINHA (STICKY AO ROLAR): ABAS DE MÓDULOS + SELETOR DE PERÍODO */}
      <div
        className="hc-filter-card rounded-4 mb-3 flex-shrink-0 d-flex flex-wrap align-items-center justify-content-between gap-2"
        style={{
          minHeight: '48px',
          padding: '0.4rem 0.9rem',
          position: 'sticky',
          top: 0,
          zIndex: isPeriodPopoverOpen ? 1050 : 30,
          backgroundColor: 'rgba(255, 255, 255, 0.96)',
          backdropFilter: 'blur(8px)',
        }}
      >
        <SlidingTabs
          value={moduloAtivo}
          onChange={setModuloAtivo}
          options={opcoesModulos}
          itemPadding="px-3 py-1.5"
          gap="gap-1.5"
          className="flex-shrink-0"
          style={{ flexShrink: 0 }}
        />

        {/* Seletor de Período integrado na barra compacta de 1 linha */}
        <div className="position-relative ms-auto" style={{ zIndex: isPeriodPopoverOpen ? 1060 : 2 }}>
          <div className="hc-bi-period-control">
            <button
              type="button"
              className={`hc-bi-period-option${modoPeriodo === 'all' ? ' is-active' : ''}`}
              aria-pressed={modoPeriodo === 'all'}
              onClick={() => {
                setModoPeriodo('all');
                setIsPeriodPopoverOpen(false);
              }}
            >
              Todo o Histórico
            </button>
            <button
              type="button"
              className={`hc-bi-period-option${modoPeriodo === 'month' && anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1) ? ' is-active' : ''}`}
              aria-pressed={modoPeriodo === 'month' && anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1)}
              onClick={() => {
                setAnoSelecionado(hoje.getFullYear());
                setMesSelecionado(hoje.getMonth() + 1);
                setModoPeriodo('month');
                setIsPeriodPopoverOpen(false);
              }}
            >
              Mês Atual
            </button>
            <button
              type="button"
              className={`hc-bi-period-option is-date${(modoPeriodo === 'year' || (modoPeriodo === 'month' && !(anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1)))) ? ' is-active' : ''}`}
              aria-pressed={modoPeriodo === 'year' || (modoPeriodo === 'month' && !(anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1)))}
              onClick={() => setIsPeriodPopoverOpen(open => !open)}
            >
              <i className="bi bi-calendar3"></i>
              <span>{modoPeriodo === 'all' ? 'Escolher Mês/Ano' : textoPeriodoAtivo}</span>
              <i className={`bi bi-chevron-${isPeriodPopoverOpen ? 'up' : 'down'}`} style={{ fontSize: '0.65rem' }}></i>
            </button>
          </div>

          {isPeriodPopoverOpen && (
            <div
              className="position-absolute bg-white shadow-lg p-3 mt-2"
              style={{
                top: '100%',
                right: 0,
                width: '296px',
                borderRadius: '14px',
                border: '1px solid #cbd5e1',
                zIndex: 1060,
                animation: 'slideDownControl 0.16s ease-out',
              }}
            >
              <div className="d-flex justify-content-between align-items-center mb-2 pb-2" style={{ borderBottom: '1px solid #e2e8f0' }}>
                <button
                  type="button"
                  className="hc-quick-btn"
                  style={{ width: '30px', height: '30px' }}
                  onClick={() => setAnoSelecionado(y => y - 1)}
                >
                  <i className="bi bi-chevron-left"></i>
                </button>
                <div className="d-flex align-items-center gap-2">
                  <span className="fw-bold tabular-nums" style={{ color: '#0f172a', fontSize: '1rem' }}>{anoSelecionado}</span>
                  <button
                    type="button"
                    className="btn btn-sm py-0 px-2 rounded-pill fw-bold"
                    style={{
                      fontSize: '0.7rem',
                      backgroundColor: modoPeriodo === 'year' ? '#2563eb' : '#eff6ff',
                      color: modoPeriodo === 'year' ? '#ffffff' : '#1d4ed8',
                      border: '1px solid #bfdbfe',
                    }}
                    onClick={() => {
                      setModoPeriodo('year');
                      setIsPeriodPopoverOpen(false);
                    }}
                  >
                    Ano Inteiro
                  </button>
                </div>
                <button
                  type="button"
                  className="hc-quick-btn"
                  style={{ width: '30px', height: '30px' }}
                  onClick={() => setAnoSelecionado(y => y + 1)}
                >
                  <i className="bi bi-chevron-right"></i>
                </button>
              </div>

              <div className="row g-1.5">
                {MESES_ABV.map((nome, idx) => {
                  const mNum = idx + 1;
                  const ativo = modoPeriodo === 'month' && mesSelecionado === mNum;
                  return (
                    <div className="col-4 p-1" key={nome}>
                      <button
                        type="button"
                        className="btn btn-sm w-100 fw-bold rounded-2"
                        style={{
                          backgroundColor: ativo ? '#2563eb' : '#f8fafc',
                          color: ativo ? '#ffffff' : '#334155',
                          border: `1px solid ${ativo ? '#2563eb' : '#cbd5e1'}`,
                          fontSize: '0.78rem',
                          padding: '6px 0',
                        }}
                        onClick={() => {
                          setMesSelecionado(mNum);
                          setModoPeriodo('month');
                          setIsPeriodPopoverOpen(false);
                        }}
                      >
                        {nome}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* CORPO POR MÓDULO */}
      <div className="pb-4 d-flex flex-column" style={{ gap: '14px' }}>
        {/* =================================================================
            ABA 0: KANBAN DE TAREFAS
           ================================================================= */}
        {moduloAtivo === 'kanban' && (
          <>
            <div className="hc-bi-kpi-grid">
              <KpiCardBI
                refined
                titulo={modoPeriodo === 'month' ? `Concluídas em ${MESES_ABV[mesSelecionado - 1]}/${String(anoSelecionado).slice(2)}` : 'Tarefas & Subtarefas Concluídas'}
                valor={String(biKanban.totalConcluidosPeriodo)}
                subtitulo={`${pluralize(biKanban.concluidos.length, 'card', 'cards')} · ${pluralize(biKanban.subtarefasConcluidas.length, 'subtarefa', 'subtarefas')} · ${pluralize(biKanban.totalExecucoesRotina, 'rotina', 'rotinas')}`}
                detalheRodape={`OTD: ${biKanban.pctOTD !== null ? `${biKanban.pctOTD}% no prazo` : '—'} · Ciclo: ${biKanban.leadTimeMedio !== null ? `${biKanban.leadTimeMedio.toFixed(1)}d` : '—'}`}
                icone="bi-check2-circle"
                corHex="#16a34a"
                onClick={() => abrirDrilldownKanban('concluidas')}
              />
              <KpiCardBI
                refined
                titulo="Demandas Abertas & Carteira (WIP)"
                valor={String(biKanban.emAberto.length)}
                subtitulo={`${pluralize(biKanban.emAberto.length, 'ativa', 'ativas')} no fluxo · ${pluralize(biKanban.tarefasOrfas.length, 'órfã', 'órfãs')}`}
                detalheRodape={`${biKanban.emExecucao} em Gemba · ${biKanban.emValidacao} em Validação`}
                icone="bi-kanban-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownKanban('abertas')}
              />
              <KpiCardBI
                refined
                titulo="Execução & Documentação"
                valor={`${biKanban.pctChecklists}%`}
                subtitulo={`${biKanban.checklistsConcluidos} de ${biKanban.totalChecklists} itens concluídos`}
                detalheRodape={`${pluralize(biKanban.totalComentariosEquipe, 'comentário', 'comentários')} · ${pluralize(biKanban.totalAnexos, 'anexo', 'anexos')}`}
                icone="bi-check2-square"
                corHex="#4338ca"
                onClick={() => abrirDrilldownKanban('checklists')}
              />
              <KpiCardBI
                refined
                titulo="Risco, Prazo & Atrasos"
                valor={String(biKanban.atrasadas.length)}
                subtitulo={`${pluralize(biKanban.urgentesAtivas.length, 'urgente', 'urgentes')} · ${pluralize(biKanban.vencendoHoje.length, 'vence hoje', 'vencem hoje')}`}
                detalheRodape={biKanban.atrasadas.length > 0 ? 'Exige tratativa prioritária' : '100% dentro do prazo'}
                icone={biKanban.atrasadas.length > 0 ? 'bi-exclamation-triangle-fill' : 'bi-shield-check'}
                corHex={biKanban.atrasadas.length > 0 ? '#dc2626' : '#16a34a'}
                onClick={() => abrirDrilldownKanban('atrasadas')}
              />
            </div>

            {/* BLOCO DEDICADO: DESEMPENHO DE ROTINAS (TAREFAS RECORRENTES) */}
            <div
              className="hc-bi-panel hc-bi-routine-panel"
            >
              <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 pb-2" style={{ borderBottom: '1px solid #e2e8f0' }}>
                <div className="d-flex align-items-center gap-2">
                  <span
                    className="d-inline-flex align-items-center justify-content-center rounded-3"
                    style={{
                      width: '32px',
                      height: '32px',
                      backgroundColor: '#eef2ff',
                      color: '#4f46e5',
                      border: '1px solid #c7d2fe',
                      fontSize: '0.95rem',
                    }}
                  >
                    <i className="bi bi-arrow-repeat"></i>
                  </span>
                  <div>
                    <div className="hc-bi-panel-title d-flex align-items-center gap-2">
                      <span>Desempenho de Rotinas (Tarefas Recorrentes)</span>
                      <span
                        className="badge rounded-pill"
                        style={{
                          backgroundColor: '#eef2ff',
                          color: '#4338ca',
                          border: '1px solid #c7d2fe',
                          fontSize: '0.68rem',
                          fontWeight: 700,
                        }}
                      >
                        {textoPeriodoAtivo}
                      </span>
                    </div>
                    <div className="hc-bi-panel-subtitle">
                      Histórico consolidado de check-ins da coluna ROTINAS: pontualidade de ciclo, volume executado e gargalos de recorrência
                    </div>
                  </div>
                </div>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <span className="hc-bi-routine-badge is-active">
                    <i className="bi bi-collection me-1" aria-hidden="true"></i>
                    {pluralize(biKanban.rotinasAtivasCount, 'rotina ativa', 'rotinas ativas')}
                  </span>
                  {biKanban.rotinasAtrasadasAgoraCount > 0 ? (
                    <span className="hc-bi-routine-badge is-overdue">
                      <i className="bi bi-exclamation-triangle-fill me-1"></i>
                      {pluralize(biKanban.rotinasAtrasadasAgoraCount, 'ciclo vencido hoje', 'ciclos vencidos hoje')}
                    </span>
                  ) : (
                    <span className="hc-bi-routine-badge is-on-track">
                      <i className="bi bi-check-circle-fill me-1"></i>
                      Ciclos em dia
                    </span>
                  )}
                </div>
              </div>

              <div className="row g-3 align-items-stretch">
                {/* 1. Taxa de Pontualidade (%) */}
                <div className="col-12 col-md-4">
                  <div
                    className="h-100 rounded-3 p-3 d-flex flex-column justify-content-between"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div>
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="text-uppercase fw-bold d-inline-flex align-items-center" style={{ fontSize: '0.69rem', color: '#475569', letterSpacing: '0.04em' }}>
                          <span>1. Taxa de Pontualidade (%)</span>
                          <i
                            className="bi bi-info-circle ms-1"
                            style={{ cursor: 'help', color: '#94a3b8', fontSize: '0.74rem' }}
                            title="Fórmula: (Execuções no prazo / Total de execuções no período) × 100"
                          ></i>
                        </span>
                        <span
                          className="badge rounded-pill"
                          style={{
                            backgroundColor:
                              biKanban.taxaPontualidadeRotinas === null
                                ? '#f1f5f9'
                                : biKanban.taxaPontualidadeRotinas >= 85
                                  ? '#dcfce7'
                                  : biKanban.taxaPontualidadeRotinas >= 60
                                    ? '#fef3c7'
                                    : '#fee2e2',
                            color:
                              biKanban.taxaPontualidadeRotinas === null
                                ? '#475569'
                                : biKanban.taxaPontualidadeRotinas >= 85
                                  ? '#15803d'
                                  : biKanban.taxaPontualidadeRotinas >= 60
                                    ? '#b45309'
                                    : '#b91c1c',
                            fontSize: '0.68rem',
                            fontWeight: 700,
                          }}
                        >
                          {biKanban.taxaPontualidadeRotinas === null
                            ? 'Sem execuções'
                            : biKanban.taxaPontualidadeRotinas >= 85
                              ? 'Meta Atingida'
                              : biKanban.taxaPontualidadeRotinas >= 60
                                ? 'Atenção'
                                : 'Crítico'}
                        </span>
                      </div>
                      <div className="d-flex align-items-baseline gap-2 my-1">
                        <span
                          className="fw-extrabold tabular-nums"
                          style={{
                            fontSize: '1.85rem',
                            fontWeight: 800,
                            lineHeight: 1.1,
                            color:
                              biKanban.taxaPontualidadeRotinas === null
                                ? '#94a3b8'
                                : biKanban.taxaPontualidadeRotinas >= 85
                                  ? '#16a34a'
                                  : biKanban.taxaPontualidadeRotinas >= 60
                                    ? '#d97706'
                                    : '#dc2626',
                          }}
                        >
                          {biKanban.taxaPontualidadeRotinas !== null ? `${biKanban.taxaPontualidadeRotinas}%` : '—%'}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
                          ({biKanban.rotinasNoPrazo} / {biKanban.totalExecucoesRotinaAvaliaveis} no prazo)
                        </span>
                      </div>
                    </div>

                    <div className="progress mt-2" style={{ height: '6px', backgroundColor: '#e2e8f0', borderRadius: '999px' }}>
                      <div
                        className="progress-bar"
                        role="progressbar"
                        style={{
                          width: `${biKanban.taxaPontualidadeRotinas !== null ? biKanban.taxaPontualidadeRotinas : 0}%`,
                          backgroundColor:
                            biKanban.taxaPontualidadeRotinas === null
                              ? '#cbd5e1'
                              : biKanban.taxaPontualidadeRotinas >= 85
                              ? '#16a34a'
                              : biKanban.taxaPontualidadeRotinas >= 60
                                ? '#d97706'
                                : '#dc2626',
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* 2. Volume de Execuções (No prazo vs. Com atraso) */}
                <div className="col-12 col-md-4">
                  <div
                    className="h-100 rounded-3 p-3 d-flex flex-column justify-content-between"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span className="text-uppercase fw-bold d-inline-flex align-items-center" style={{ fontSize: '0.69rem', color: '#475569', letterSpacing: '0.04em' }}>
                        <span>2. Volume de Execuções</span>
                        <i
                          className="bi bi-info-circle ms-1"
                          style={{ cursor: 'help', color: '#94a3b8', fontSize: '0.74rem' }}
                          title="Check-ins registrados via botão '✓ Registrar Execução' no período selecionado."
                        ></i>
                      </span>
                      <span className="fw-bold tabular-nums" style={{ fontSize: '0.73rem', color: '#4f46e5' }}>
                        Total: {pluralize(biKanban.totalExecucoesRotina, 'check-in', 'check-ins')}
                      </span>
                    </div>

                    <div className="row g-2 mt-1">
                      <div className="col-6">
                        <div
                          className="rounded-3 p-2"
                          style={{
                            backgroundColor: biKanban.rotinasNoPrazo > 0 ? '#f0fdf4' : '#f8fafc',
                            border: `1px solid ${biKanban.rotinasNoPrazo > 0 ? '#bbf7d0' : '#e2e8f0'}`,
                          }}
                        >
                          <div className="d-flex align-items-center justify-content-between">
                            <span style={{ fontSize: '0.71rem', fontWeight: 700, color: biKanban.rotinasNoPrazo > 0 ? '#166534' : '#64748b' }}>
                              <i className="bi bi-check-circle-fill me-1"></i>No Prazo
                            </span>
                            <span className="tabular-nums fw-bold" style={{ fontSize: '1.15rem', color: biKanban.rotinasNoPrazo > 0 ? '#15803d' : '#64748b' }}>
                              {biKanban.rotinasNoPrazo}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="col-6">
                        <div
                          className="rounded-3 p-2"
                          style={{
                            backgroundColor: biKanban.rotinasComAtraso > 0 ? '#fef2f2' : '#f8fafc',
                            border: `1px solid ${biKanban.rotinasComAtraso > 0 ? '#fecaca' : '#e2e8f0'}`,
                          }}
                        >
                          <div className="d-flex align-items-center justify-content-between">
                            <span style={{ fontSize: '0.71rem', fontWeight: 700, color: biKanban.rotinasComAtraso > 0 ? '#991b1b' : '#64748b' }}>
                              <i className="bi bi-clock-history me-1"></i>Com Atraso
                            </span>
                            <span className="tabular-nums fw-bold" style={{ fontSize: '1.15rem', color: biKanban.rotinasComAtraso > 0 ? '#dc2626' : '#64748b' }}>
                              {biKanban.rotinasComAtraso}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* 3. Top Gargalos (Top 3 rotinas com maior número de atrasos) */}
                <div className="col-12 col-md-4">
                  <div
                    className="h-100 rounded-3 p-3 d-flex flex-column justify-content-between"
                    style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 1px 2px rgba(15, 23, 42, 0.03)',
                    }}
                  >
                    <div className="d-flex justify-content-between align-items-center mb-2">
                      <span className="text-uppercase fw-bold d-inline-flex align-items-center" style={{ fontSize: '0.69rem', color: '#475569', letterSpacing: '0.04em' }}>
                        <span>3. Top Gargalos (Mais Atrasos)</span>
                        <i
                          className="bi bi-info-circle ms-1"
                          style={{ cursor: 'help', color: '#94a3b8', fontSize: '0.74rem' }}
                          title="As 3 rotinas com maior incidência de execução após a data prevista no período."
                        ></i>
                      </span>
                      <span className="badge rounded-pill" style={{ backgroundColor: '#f1f5f9', color: '#475569', fontSize: '0.67rem', fontWeight: 700 }}>
                        Top 3 no Período
                      </span>
                    </div>

                    {biKanban.topGargalosRotinas.length === 0 ? (
                      <div
                        className="hc-bi-gargalo-empty"
                      >
                        <i className="bi bi-check-circle-fill" aria-hidden="true"></i>
                        <span>Nenhum gargalo de atraso no período</span>
                      </div>
                    ) : (
                      <div className="d-flex flex-column gap-1.5">
                        {biKanban.topGargalosRotinas.map((g, idx) => (
                          <div
                            key={g.tarefa_id}
                            className="d-flex align-items-center justify-content-between gap-2 px-2.5 py-1.5 rounded-2"
                            style={{
                              backgroundColor: '#fff5f5',
                              border: '1px solid #fecaca',
                            }}
                          >
                            <div className="d-flex align-items-center gap-2 min-w-0">
                              <span
                                className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold flex-shrink-0"
                                style={{
                                  width: '20px',
                                  height: '20px',
                                  backgroundColor: '#fee2e2',
                                  color: '#b91c1c',
                                  fontSize: '0.68rem',
                                }}
                              >
                                {idx + 1}º
                              </span>
                              <span
                                className="fw-bold text-truncate"
                                style={{ fontSize: '0.78rem', color: '#0f172a' }}
                                title={g.titulo}
                              >
                                {g.titulo}
                              </span>
                              {g.frequencia && (
                                <span
                                  className="badge rounded-pill flex-shrink-0"
                                  style={{
                                    backgroundColor: '#eef2ff',
                                    color: '#4338ca',
                                    fontSize: '0.64rem',
                                    fontWeight: 700,
                                  }}
                                >
                                  ↻ {g.frequencia}
                                </span>
                              )}
                            </div>
                            <span
                              className="badge rounded-pill flex-shrink-0 tabular-nums"
                              style={{
                                backgroundColor: '#fef2f2',
                                color: '#dc2626',
                                border: '1px solid #fecaca',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                              }}
                            >
                              {pluralize(g.atrasos, 'atraso', 'atrasos')} / {g.totalExecucoes}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* MATRIZ MENSAL DE CONCLUSÕES — KANBAN DE TAREFAS */}
            <MatrizConclusaoMensal
              titulo="Fechamento Mensal de Conclusões — Kanban de Tarefas"
              subtitulo={`Tarefas, subtarefas e check-ins concluídos em cada mês por tipo de fluxo (${janelaEvolucao} meses)`}
              meses={mesesEvolucao}
              mesAtivoKey={mesAtivoKey}
              onToggleMonth={handleToggleMonth}
              linhas={matrizKanban.linhas}
              onClickTotalMes={(k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'todos')}
            />

            {/* LINHA SUPERIOR DE GRÁFICOS */}
            <div className="row g-3">
              {/* Gráfico Esquerdo: Throughput mensal ou Entregas Concluídas */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex flex-column gap-2 mb-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <div className="hc-bi-panel-title">
                          {modoGrafico === 'conclusoes'
                            ? 'Entregas Concluídas por Mês'
                            : 'Throughput Mensal: Tarefas Iniciadas vs Demandas Concluídas'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Volume de cards finalizados por categoria nos últimos ${janelaEvolucao} meses`
                            : `Tarefas com data de início registrada vs entregas finalizadas nos últimos ${janelaEvolucao} meses`}
                        </div>
                      </div>
                      {renderControlesGrafico()}
                    </div>
                    {modoGrafico === 'conclusoes' ? (
                      <div className="d-flex align-items-center gap-2.5 flex-wrap" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#334155' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Processo
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#0d9488', display: 'inline-block' }} /> Dispositivo
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#ea580c', display: 'inline-block' }} /> Melhoria
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#db2777', display: 'inline-block' }} /> Layout
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#7c3aed', display: 'inline-block' }} /> Rotina
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#16a34a', display: 'inline-block' }} /> Subtarefas
                        </span>
                      </div>
                    ) : (
                      <div className="d-flex align-items-center gap-3" style={{ fontSize: '0.74rem', fontWeight: 700, color: '#334155' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Tarefas Iniciadas
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#16a34a', display: 'inline-block' }} /> Demandas Concluídas
                        </span>
                      </div>
                    )}
                  </div>
                  <div style={{ width: '100%', height: 230 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {modoGrafico === 'conclusoes' ? (
                        <BarChart data={biKanban.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" concl." />} cursor={{ fill: 'rgba(22, 163, 74, 0.07)' }} />
                          <Bar dataKey="ProcessoConcluido" name="Processo" stackId="conc" fill="#2563eb" radius={[0, 0, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="DispositivoConcluido" name="Dispositivo" stackId="conc" fill="#0d9488" radius={[0, 0, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="MelhoriaConcluida" name="Melhoria" stackId="conc" fill="#ea580c" radius={[0, 0, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="LayoutConcluido" name="Layout" stackId="conc" fill="#db2777" radius={[0, 0, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="RotinaConcluida" name="Rotina" stackId="conc" fill="#7c3aed" radius={[0, 0, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="SubtarefasConcluidas" name="Subtarefas" stackId="conc" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={38} />
                        </BarChart>
                      ) : (
                        <BarChart data={biKanban.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" cards" />} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
                          <Bar dataKey="DemandasIniciadas" name="Tarefas Iniciadas (data de início)" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="DemandasConcluidas" name="Demandas Concluídas" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={38} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Gráfico Direito: Distribuição por Etapa do Ciclo (PieChart) */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100">
                  <div className="mb-2">
                    <div className="hc-bi-panel-title">Distribuição por Etapa do Fluxo</div>
                    <div className="hc-bi-panel-subtitle">Cards principais nas colunas do quadro no período</div>
                  </div>

                  {biKanban.tarefasEscopoStatus.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-kanban fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Sem tarefas no período filtrado</span>
                    </div>
                  ) : (
                    <div className="row align-items-center flex-grow-1 g-2">
                      <div className="col-5" style={{ height: 185 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={biKanban.statusDist.filter(s => s.value > 0)}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={42}
                              outerRadius={68}
                              paddingAngle={3}
                            >
                              {biKanban.statusDist.filter(s => s.value > 0).map((entry, idx) => (
                                <Cell key={idx} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip content={<CustomChartTooltip unitSuffix=" cards" />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="col-7 d-flex flex-column gap-2">
                        {biKanban.statusDist.map(st => (
                          <div key={st.name} className="p-2 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div className="d-flex justify-content-between align-items-center tabular-nums">
                              <span className="fw-bold text-truncate pe-1" style={{ fontSize: '0.76rem', color: '#1e293b' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: st.color, display: 'inline-block', marginRight: '6px' }} />
                                {st.name}
                              </span>
                              <span className="fw-bold flex-shrink-0" style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                                {st.value} ({pct(st.value, biKanban.tarefasEscopoStatus.length)}%)
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 mt-2" style={{ borderTop: '1px solid #e2e8f0' }}>
                    <div className="text-uppercase fw-bold mb-2" style={{ fontSize: '0.7rem', letterSpacing: '0.04em', color: '#475569' }}>
                      Concluídos vs Total por Tag / Tipo
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                        gap: '6px',
                      }}
                    >
                      {biKanban.tagDist.map(item => (
                        <div key={item.tag} style={{ minWidth: 0 }}>
                          <div className="p-1.5 rounded-3 text-center tabular-nums" style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
                            <div className="fw-bold" style={{ fontSize: '0.92rem', color: item.color }}>
                              {item.concluidos} <span style={{ fontSize: '0.7rem', color: '#64748b', fontWeight: 700 }}>/ {item.qtd}</span>
                            </div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.66rem', color: '#334155' }}>{item.label}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="pt-2 mt-2" style={{ borderTop: '1px solid #e2e8f0' }}>
                    <div className="d-flex justify-content-between align-items-center mb-1 px-1">
                      <div className="text-center">
                        <div className="text-uppercase fw-bold" style={{ fontSize: '0.64rem', color: '#64748b' }}>Lead Time Médio</div>
                        <div className="fw-bold tabular-nums" style={{ fontSize: '0.86rem', color: '#0f172a' }}>
                          {biKanban.leadTimeMedio !== null ? `${biKanban.leadTimeMedio.toFixed(1)} dias` : '—'}
                        </div>
                      </div>
                      <div style={{ width: '1px', height: '22px', backgroundColor: '#e2e8f0' }} />
                      <div className="text-center">
                        <div className="text-uppercase fw-bold" style={{ fontSize: '0.64rem', color: '#64748b' }}>Cumprimento (OTD)</div>
                        <div
                          className="fw-bold tabular-nums"
                          style={{
                            fontSize: '0.86rem',
                            color: biKanban.pctOTD !== null ? '#16a34a' : '#0f172a',
                          }}
                        >
                          {biKanban.pctOTD !== null ? `${biKanban.pctOTD}%` : '—'}
                        </div>
                      </div>
                      <div style={{ width: '1px', height: '22px', backgroundColor: '#e2e8f0' }} />
                      <div className="text-center">
                        <div className="text-uppercase fw-bold" style={{ fontSize: '0.64rem', color: '#64748b' }}>Tarefas Órfãs</div>
                        <button
                          type="button"
                          className="btn btn-sm p-0 border-0 fw-bold tabular-nums"
                          style={{ fontSize: '0.86rem', color: biKanban.tarefasOrfas.length > 0 ? '#d97706' : '#16a34a' }}
                          onClick={() => abrirDrilldownKanban('orfas')}
                          title="Clique para ver tarefas sem responsável"
                        >
                          {biKanban.tarefasOrfas.length} un.
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* LINHA INFERIOR: PRIORIDADE & CARGA + FILA DE ATENÇÃO */}
            <div className="row g-3">
              {/* Esquerda: Prioridade & Carga por Responsável */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100 justify-content-between">
                  <div>
                    <div className="hc-bi-panel-title mb-1">Carga Operacional & Prioridade</div>
                    <div className="hc-bi-panel-subtitle mb-3">Demandas ativas por nível de criticidade e responsáveis</div>

                    <div className="text-uppercase fw-bold mb-2" style={{ fontSize: '0.68rem', letterSpacing: '0.04em', color: '#475569' }}>
                      Prioridade nas Demandas Ativas ({biKanban.emAberto.length} cards)
                    </div>
                    {biKanban.prioridadeDist.map(item => {
                      const perc = pct(item.qtd, Math.max(biKanban.emAberto.length, 1));
                      return (
                        <div key={item.label} className="mb-2">
                          <div className="d-flex justify-content-between align-items-center mb-1 tabular-nums" style={{ fontSize: '0.78rem' }}>
                            <span className="fw-bold" style={{ color: '#1e293b' }}>
                              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: item.color, display: 'inline-block', marginRight: '6px' }} />
                              {item.label}
                            </span>
                            <span className="fw-bold" style={{ color: '#0f172a' }}>{item.qtd} ({perc}%)</span>
                          </div>
                          <div style={{ height: '7px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                            <div style={{ width: `${perc}%`, height: '100%', backgroundColor: item.color, borderRadius: '999px' }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="pt-2 mt-2" style={{ borderTop: '1px solid #e2e8f0' }}>
                    <div className="text-uppercase fw-bold mb-2" style={{ fontSize: '0.7rem', letterSpacing: '0.04em', color: '#475569' }}>
                      Top Responsáveis (Demandas Ativas vs Concluídas)
                    </div>
                    {biKanban.cargaResponsaveis.length === 0 ? (
                      <div className="small text-center py-2" style={{ color: '#94a3b8' }}>Nenhum responsável atribuído</div>
                    ) : (
                      <div className="d-flex flex-column gap-2">
                        {biKanban.cargaResponsaveis.map(resp => (
                          <div key={resp.user.id || resp.user.name} className="p-2 rounded-3 d-flex align-items-center justify-content-between" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div className="d-flex align-items-center gap-2 min-w-0">
                              {resp.user.avatarUrl ? (
                                <img src={resp.user.avatarUrl} alt="" className="rounded-circle" style={{ width: '24px', height: '24px', objectFit: 'cover' }} />
                              ) : (
                                <span className="rounded-circle d-inline-flex align-items-center justify-content-center fw-bold" style={{ width: '24px', height: '24px', backgroundColor: '#e0e7ff', color: '#4338ca', fontSize: '0.68rem' }}>
                                  {resp.user.initials || resp.user.name.slice(0, 2).toUpperCase()}
                                </span>
                              )}
                              <span className="fw-bold text-truncate" style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                                {resp.user.name}
                              </span>
                            </div>
                            <div className="tabular-nums fw-bold flex-shrink-0" style={{ fontSize: '0.78rem' }}>
                              <span style={{ color: '#2563eb' }}>{pluralize(resp.ativas, 'ativa', 'ativas')}</span>
                              <span className="ms-2" style={{ color: '#16a34a' }}>· {resp.concluidas} concl.</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Direita: Fila de Atenção / Demandas Críticas em Aberto */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <div className="hc-bi-panel-title">Fila de Atenção & Demandas Críticas</div>
                      <div className="hc-bi-panel-subtitle">Cards ativos ordenados por atraso, urgência e data limite</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm fw-bold px-2.5 py-1 rounded-2"
                      style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '0.76rem' }}
                      onClick={() => abrirDrilldownKanban('abertas')}
                    >
                      Ver todas ({biKanban.emAberto.length})
                    </button>
                  </div>

                  {biKanban.filaAtencao.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-check2-circle fs-2" style={{ color: '#16a34a' }}></i>
                      <span className="small fw-bold mt-2" style={{ color: '#0f172a' }}>Nenhuma tarefa pendente no fluxo!</span>
                      <span className="small" style={{ color: '#475569' }}>Todas as demandas registradas no período estão concluídas.</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="hc-bi-kanban-fila-grid px-2 pb-1 text-uppercase" style={{ fontSize: '0.68rem', fontWeight: 800, color: '#475569', letterSpacing: '0.04em', borderBottom: '1px solid #e2e8f0' }}>
                        <div className="text-center">Prioridade</div>
                        <div>Tag / Área</div>
                        <div>Demanda & Responsável</div>
                        <div>Prazo / Vencimento</div>
                        <div className="text-center">Coluna</div>
                      </div>

                      {biKanban.filaAtencao.slice(0, 5).map(item => {
                        const t = item.task;
                        const nomesResp = (t.assignees || []).map(u => u.name).filter(Boolean).join(', ') || 'Não atribuído';
                        const isRotinaTask = Boolean(t.is_rotina) || t.columnId === 'rotinas' || t.tag === 'Rotina';
                        const colNome = isRotinaTask
                          ? 'Rotinas'
                          : t.columnId === 'execucao'
                            ? 'Execução'
                            : t.columnId === 'validacao'
                              ? 'Validação'
                              : 'Backlog';
                        const colCor = isRotinaTask
                          ? '#6366f1'
                          : t.columnId === 'execucao'
                            ? '#2563eb'
                            : t.columnId === 'validacao'
                              ? '#f59e0b'
                              : '#64748b';
                        const prioridadeCor = t.priority === 'Urgente' ? '#dc2626' : t.priority === 'Alta' ? '#ea580c' : '#2563eb';

                        return (
                          <div
                            key={t.id}
                            className="hc-bi-kanban-fila-grid p-2 rounded-3"
                            style={{
                              backgroundColor: item.atrasado ? '#fffafa' : '#f8fafc',
                              border: `1px solid ${item.atrasado ? '#fecaca' : '#e2e8f0'}`,
                            }}
                          >
                            <div className="text-center">
                              <span
                                className="badge rounded-2 px-1.5 py-1 fw-bold"
                                style={{
                                  backgroundColor: `${prioridadeCor}18`,
                                  color: prioridadeCor,
                                  border: `1px solid ${prioridadeCor}35`,
                                  fontSize: '0.68rem',
                                }}
                              >
                                {t.priority || 'Média'}
                              </span>
                            </div>
                            <div>
                              <span className="fw-bold tabular-nums text-truncate d-block" style={{ fontSize: '0.78rem', color: '#1e293b' }}>
                                {t.tag || 'Processo'}
                              </span>
                              <span className="text-truncate d-block" style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                {t.area || 'Geral'}
                              </span>
                            </div>
                            <div>
                              <div className="fw-bold text-truncate" style={{ fontSize: '0.85rem', color: '#0f172a' }} title={t.title}>
                                {t.title || 'Sem título'}
                              </div>
                              <div className="text-truncate" style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                                {nomesResp}
                              </div>
                            </div>
                            <div className="tabular-nums">
                              <div className="fw-bold" style={{ fontSize: '0.8rem', color: item.atrasado ? '#dc2626' : '#1e293b' }}>
                                {item.atrasado && <i className="bi bi-exclamation-circle-fill me-1"></i>}
                                {t.dueDate ? formatDateBR(t.dueDate) : 'Sem prazo'}
                              </div>
                              <div style={{ fontSize: '0.7rem', color: item.atrasado ? '#dc2626' : '#475569', fontWeight: 600 }}>
                                {item.atrasado
                                  ? `${Math.abs(item.diasRestantes || 0)}d em atraso`
                                  : item.diasRestantes === 0
                                    ? 'Vence hoje'
                                    : item.diasRestantes !== null
                                      ? `${item.diasRestantes}d restantes`
                                      : 'Não informado'}
                              </div>
                            </div>
                            <div className="d-flex justify-content-center">
                              <span
                                className="badge rounded-pill px-2.5 py-1 fw-bold"
                                style={{ backgroundColor: colCor, color: '#ffffff', fontSize: '0.72rem' }}
                              >
                                {colNome}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* =================================================================
            ABA 1: GABARITOS
           ================================================================= */}
        {moduloAtivo === 'gabaritos' && (
          <>
            <div className="hc-bi-kpi-grid">
              <KpiCardBI
                titulo={modoPeriodo === 'month' ? `Concluídos em ${MESES_ABV[mesSelecionado - 1]}/${String(anoSelecionado).slice(2)}` : 'Gabaritos & Alterações Concluídas'}
                valor={String(biGabaritos.totalEntregasPeriodo)}
                subtitulo={`${biGabaritos.concluidos.length} Base + ${biGabaritos.altMelhConcluidasPeriodo.length} Melh. + ${biGabaritos.altManutConcluidasPeriodo.length} Mnt.`}
                detalheRodape={
                  modoPeriodo === 'month'
                    ? formatDeltaMes(biGabaritos.totalEntregasPeriodo, biGabaritos.concluidosMesAnt, mesAnteriorInfo.label)
                    : `CAPEX concluído: ${formatBRLCompact(biGabaritos.capexConcluidoPeriodo)}`
                }
                icone="bi-check2-circle"
                corHex="#16a34a"
                onClick={() => abrirDrilldownGabaritos('concluidos')}
              />
              <KpiCardBI
                titulo="Novos Abertos & Carteira"
                valor={String(biGabaritos.totalProjetos)}
                subtitulo={`${biGabaritos.totalUnidadesAbertasPeriodo} un. abertas · ${biGabaritos.todasAlteracoesPeriodo.length} intervenções solicitadas no período`}
                detalheRodape={`${pluralize(biGabaritos.emAndamentoGlobal.length, 'gabarito em elaboração ativa', 'gabaritos em elaboração ativa')}`}
                icone="bi-tools"
                corHex="#2563eb"
                onClick={() => abrirDrilldownGabaritos('novos')}
              />
              <KpiCardBI
                titulo="Capital Imobilizado (CAPEX)"
                valor={formatBRLCompact(biGabaritos.capexTotal)}
                subtitulo={`Concluído no período: ${formatBRLCompact(biGabaritos.capexConcluidoPeriodo)} · WIP: ${formatBRLCompact(biGabaritos.capexWIP)}`}
                detalheRodape={`Base: ${formatBRLCompact(biGabaritos.capexBase)} · Melhorias: ${formatBRLCompact(biGabaritos.capexMelhorias)} · Mnt.: ${formatBRLCompact(biGabaritos.custoManutencoesPeriodo)} + WIP ${formatBRLCompact(biGabaritos.custoManutencoesWIP)}`}
                icone="bi-cash-stack"
                corHex="#0d9488"
                onClick={() => abrirDrilldownGabaritos('capex')}
              />
              <KpiCardBI
                titulo="Horas de Engenharia"
                valor={`${biGabaritos.horasTotaisEngenharia.toFixed(1)}h`}
                subtitulo={`Concluído no período: ${biGabaritos.horasConcluidasPeriodo.toFixed(1)}h · WIP: ${biGabaritos.horasWIP.toFixed(1)}h`}
                detalheRodape={`Proj: ${biGabaritos.horasProjeto.toFixed(0)}h · Cad: ${biGabaritos.horasCadastro.toFixed(0)}h · Mont: ${biGabaritos.horasMontagem.toFixed(0)}h`}
                icone="bi-stopwatch-fill"
                corHex="#0284c7"
                onClick={() => abrirDrilldownGabaritos('horas')}
              />
            </div>

            {/* MATRIZ MENSAL DE CONCLUSÕES POR SUBCATEGORIA (GABARITOS) */}
            <MatrizConclusaoMensal
              titulo="Fechamento Mensal de Conclusões — Gabaritos & Intervenções"
              subtitulo={`Quantidade efetivamente concluída por gabarito base e tipo de alteração (${janelaEvolucao} meses)`}
              meses={mesesEvolucao}
              mesAtivoKey={mesAtivoKey}
              onToggleMonth={handleToggleMonth}
              linhas={matrizGabaritos.linhas}
              linhaFinanceira={matrizGabaritos.linhaFinanceira}
              onClickTotalMes={(k, l) => abrirDrilldownConclusoesMesGab(k, l, 'todos')}
            />

            <div className="row g-3">
              {/* Evolução Mensal (Concluídos vs Financeiro) */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex flex-column gap-2 mb-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <div className="hc-bi-panel-title">
                          {modoGrafico === 'conclusoes'
                            ? 'Entregas Concluídas por Mês'
                            : 'CAPEX e Despesas de Manutenção Concluídos por Mês'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Volume concluído nos últimos ${janelaEvolucao} meses pela data efetiva de finalização`
                            : `Valores efetivamente realizados pela data de conclusão nos últimos ${janelaEvolucao} meses`}
                        </div>
                      </div>
                      {renderControlesGrafico()}
                    </div>
                    {modoGrafico === 'conclusoes' ? (
                      <div className="d-flex align-items-center gap-2.5 flex-shrink-0 flex-wrap" style={{ fontSize: '0.73rem', fontWeight: 700, color: '#334155', gap: '10px' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#16a34a', display: 'inline-block' }} /> Base
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Melhorias
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#d97706', display: 'inline-block' }} /> Manut.
                        </span>
                      </div>
                    ) : (
                      <div className="d-flex align-items-center gap-3 flex-shrink-0" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Imobilizado
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#f59e0b', display: 'inline-block' }} /> Manutenção
                        </span>
                      </div>
                    )}
                  </div>
                  <div style={{ width: '100%', height: 230 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {modoGrafico === 'conclusoes' ? (
                        <BarChart data={biGabaritos.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" concl." />} cursor={{ fill: 'rgba(22, 163, 74, 0.07)' }} />
                          <Bar dataKey="GabaritosConcluidos" name="Gabaritos Base Concluídos" stackId="conc" fill="#16a34a" radius={[0, 0, 0, 0]} maxBarSize={40} />
                          <Bar dataKey="MelhoriasConcluidas" name="Melhorias Concluídas" stackId="conc" fill="#2563eb" radius={[0, 0, 0, 0]} maxBarSize={40} />
                          <Bar dataKey="ManutencoesConcluidas" name="Manutenções Concluídas" stackId="conc" fill="#d97706" radius={[6, 6, 0, 0]} maxBarSize={40} />
                        </BarChart>
                      ) : (
                        <BarChart data={biGabaritos.evolucao} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis tickFormatter={(v) => formatBRLCompact(Number(v))} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} width={76} />
                          <Tooltip content={<CustomChartTooltip isCurrency />} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
                          <Bar dataKey="Imobilizado" name="Imobilizado (CAPEX)" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="Manutencao" name="Manutenção (OPEX)" fill="#f59e0b" radius={[6, 6, 0, 0]} maxBarSize={38} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Pipeline por Etapa */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100">
                  <div className="mb-2">
                    <div className="hc-bi-panel-title">Distribuição por Etapa do Ciclo</div>
                    <div className="hc-bi-panel-subtitle">Todos os gabaritos ativos e os concluídos no período</div>
                  </div>

                  {biGabaritos.statusDistTotal === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-pie-chart fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Sem gabaritos no período filtrado</span>
                    </div>
                  ) : (
                    <div className="row align-items-center flex-grow-1 g-2">
                      <div className="col-6" style={{ height: 195 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={biGabaritos.statusDist.filter(s => s.value > 0)}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={48}
                              outerRadius={76}
                              paddingAngle={3}
                            >
                              {biGabaritos.statusDist.filter(s => s.value > 0).map((entry, index) => (
                                <Cell key={index} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip content={<CustomChartTooltip unitSuffix=" disp." />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="col-6 d-flex flex-column gap-2">
                        {biGabaritos.statusDist.map(st => (
                          <div key={st.name} className="p-2 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div className="d-flex justify-content-between align-items-center tabular-nums">
                              <span className="d-inline-flex align-items-center gap-1.5 fw-bold" style={{ fontSize: '0.78rem', color: '#1e293b' }}>
                                <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: st.color, display: 'inline-block', marginRight: '6px' }} />
                                {st.name}
                              </span>
                              <span className="fw-bold" style={{ fontSize: '0.82rem', color: '#0f172a' }}>
                                {st.value} <span style={{ color: '#64748b', fontSize: '0.72rem' }}>({pct(st.value, biGabaritos.statusDistTotal)}%)</span>
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="row g-3">
              {/* Esforço por Categoria de Hora e Carteira WIP */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100 justify-content-between">
                  <div>
                    <div className="hc-bi-panel-title mb-1">Composição de Horas & Carteira Ativa</div>
                    <div className="hc-bi-panel-subtitle mb-3">Horas acumuladas nos itens concluídos no período e no WIP ativo</div>

                    <div className="d-flex flex-column gap-2.5 mb-3">
                      {[
                        { label: 'Horas de Projeto', val: biGabaritos.horasProjeto, color: '#2563eb' },
                        { label: 'Horas de Cadastro', val: biGabaritos.horasCadastro, color: '#475569' },
                        { label: 'Horas de Montagem', val: biGabaritos.horasMontagem, color: '#dc2626' },
                        { label: 'Horas em Intervenções', val: biGabaritos.horasIntervencoes, color: '#d97706' },
                      ].map(row => {
                        const perc = pct(row.val, biGabaritos.horasTotaisEngenharia);
                        return (
                          <div key={row.label} className="mb-2">
                            <div className="d-flex justify-content-between align-items-center mb-1 tabular-nums" style={{ fontSize: '0.78rem' }}>
                              <span className="fw-bold" style={{ color: '#1e293b' }}>{row.label}</span>
                              <span className="fw-bold" style={{ color: '#0f172a' }}>
                                {row.val.toFixed(1)}h <span style={{ color: '#64748b', fontWeight: 600 }}>({perc}%)</span>
                              </span>
                            </div>
                            <div style={{ height: '8px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                              <div style={{ width: `${perc}%`, height: '100%', backgroundColor: row.color, borderRadius: '999px', transition: 'width 0.3s ease' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  <div className="pt-2" style={{ borderTop: '1px solid #e2e8f0' }}>
                    <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                      <span className="fw-semibold" style={{ fontSize: '0.76rem', color: '#475569' }}>Concluído no período</span>
                      <span className="fw-bold tabular-nums" style={{ fontSize: '0.8rem', color: '#15803d' }}>
                        {biGabaritos.horasConcluidasPeriodo.toFixed(1)}h · {formatBRLCompact(biGabaritos.capexConcluidoPeriodo)}
                      </span>
                    </div>
                    <div className="d-flex justify-content-between align-items-center gap-2">
                      <span className="fw-semibold" style={{ fontSize: '0.76rem', color: '#475569' }}>WIP ativo</span>
                      <span className="fw-bold tabular-nums" style={{ fontSize: '0.8rem', color: '#2563eb' }}>
                        {biGabaritos.horasWIP.toFixed(1)}h · {formatBRLCompact(biGabaritos.capexWIP)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Top Gabaritos por Valor Imobilizado */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <div className="hc-bi-panel-title">Maiores Ativos Imobilizados (Gabaritos)</div>
                      <div className="hc-bi-panel-subtitle">Ranking por CAPEX (Base + Melhoria) e esforço acumulado</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm fw-bold px-2.5 py-1 rounded-2"
                      style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '0.76rem' }}
                      onClick={() => abrirDrilldownGabaritos('capex')}
                    >
                      Ver todos ({biGabaritos.ranking.length})
                    </button>
                  </div>

                  {biGabaritos.ranking.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-inbox fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Nenhum gabarito registrado neste período</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="hc-bi-ranking-grid px-2 pb-1 text-uppercase" style={{ fontSize: '0.68rem', fontWeight: 800, color: '#475569', letterSpacing: '0.04em', borderBottom: '1px solid #e2e8f0' }}>
                        <div className="text-center">#</div>
                        <div>Referência</div>
                        <div>Dispositivo / Aplicação</div>
                        <div>Investimento & Horas</div>
                        <div className="text-center">Status</div>
                      </div>

                      {biGabaritos.ranking.slice(0, 5).map((g, idx) => (
                        <div
                          key={g.id}
                          className="hc-bi-ranking-grid p-2 rounded-3"
                          style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}
                        >
                          <div className="text-center fw-bold tabular-nums" style={{ fontSize: '0.8rem', color: idx === 0 ? '#d97706' : '#475569' }}>
                            {idx + 1}º
                          </div>
                          <div>
                            {g.referencia?.trim() ? (
                              <button
                                type="button"
                                className="hc-ref-pill tabular-nums"
                                style={{ fontSize: '0.76rem', padding: '0.16rem 0.45rem' }}
                                onClick={() => copiarCodigo(g.referencia)}
                                title="Copiar referência"
                              >
                                <span className="text-truncate">{g.referencia.trim()}</span>
                                <i className="bi bi-copy hc-copy-icon"></i>
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700 }}>Sem ref.</span>
                            )}
                          </div>
                          <div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.85rem', color: '#0f172a' }} title={g.nome}>
                              {g.nome || 'Dispositivo sem nome'}
                            </div>
                            <div className="text-truncate" style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                              {g.conjunto || 'Sem conjunto'}
                            </div>
                          </div>
                          <div className="tabular-nums">
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.84rem', color: '#047857' }}>
                              {formatBRL(g.valorImob)}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#334155', fontWeight: 600 }}>
                              {g.hItem.toFixed(1)}h totais
                            </div>
                          </div>
                          <div className="d-flex justify-content-center">
                            <span
                              className="badge rounded-pill px-2.5 py-1 fw-bold"
                              style={{ backgroundColor: statusColorHex(g.statusNorm), color: '#ffffff', fontSize: '0.72rem' }}
                            >
                              {g.statusNorm}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* =================================================================
            ABA 2: COMPRAS E OPS
           ================================================================= */}
        {moduloAtivo === 'compras_ops' && (
          <>
            <div className="hc-bi-kpi-grid">
              <KpiCardBI
                titulo={modoPeriodo === 'month' ? `Concluídas em ${MESES_ABV[mesSelecionado - 1]}/${String(anoSelecionado).slice(2)}` : 'Compras & OPs Concluídas'}
                valor={String(biComprasOps.totalEntregasPeriodo)}
                subtitulo={`${pluralize(biComprasOps.comprasConcluidasPeriodo.length, 'compra', 'compras')} · ${pluralize(biComprasOps.opsFinalizadasPeriodo.length, 'OP finalizada', 'OPs finalizadas')}`}
                detalheRodape={
                  modoPeriodo === 'month'
                    ? formatDeltaMes(biComprasOps.totalEntregasPeriodo, biComprasOps.entregasMesAnt, mesAnteriorInfo.label)
                    : 'Pela data efetiva de conclusão/baixa'
                }
                icone="bi-check2-circle"
                corHex="#16a34a"
                onClick={() => abrirDrilldownComprasOps('concluidas')}
              />
              <KpiCardBI
                titulo="Demandas Ainda Abertas no Período"
                valor={String(biComprasOps.comprasAbertasPeriodo.length + biComprasOps.opsAbertasPeriodo.length)}
                subtitulo={`${pluralize(biComprasOps.comprasAbertasPeriodo.length, 'compra ativa', 'compras ativas')} · ${pluralize(biComprasOps.opsAbertasPeriodo.length, 'OP ativa', 'OPs ativas')}`}
                detalheRodape={`${pluralize(biComprasOps.comprasFiltradas.length + biComprasOps.opsFiltradas.length, 'solicitação criada', 'solicitações criadas')} no período · ${pluralize(biComprasOps.comprasComOC.length, 'compra com OC vinculada', 'compras com OC vinculadas')}`}
                icone="bi-cart-check-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownComprasOps('abertas')}
              />
              <KpiCardBI
                titulo="Alertas de SLA (> 5 dias)"
                valor={String(biComprasOps.totalAtrasosSLA)}
                subtitulo={`${pluralize(biComprasOps.comprasAtrasadas.length, 'compra', 'compras')} · ${pluralize(biComprasOps.opsAtrasadas.length, 'OP pendente', 'OPs pendentes')}`}
                detalheRodape={biComprasOps.totalAtrasosSLA > 0 ? 'Exige tratativa prioritária' : '100% dentro do prazo operacional'}
                icone={biComprasOps.totalAtrasosSLA > 0 ? 'bi-exclamation-triangle-fill' : 'bi-shield-check'}
                corHex={biComprasOps.totalAtrasosSLA > 0 ? '#dc2626' : '#16a34a'}
                onClick={() => abrirDrilldownComprasOps('sla')}
              />
              <KpiCardBI
                titulo="Lead Time Médio (Compras)"
                valor={biComprasOps.mediaDiasAprovacao !== null ? `${biComprasOps.mediaDiasAprovacao.toFixed(1)} dias` : 'S/ base'}
                subtitulo="Tempo médio até aprovação"
                detalheRodape={biComprasOps.mediaDiasOC !== null ? `Ciclo até OC recebida: ${biComprasOps.mediaDiasOC.toFixed(1)}d` : 'Aguardando baixas de OC'}
                icone="bi-hourglass-split"
                corHex="#0d9488"
                onClick={() => abrirDrilldownComprasOps('aprovadas')}
              />
            </div>

            {/* MATRIZ MENSAL DE CONCLUSÕES (COMPRAS E OPS) */}
            <MatrizConclusaoMensal
              titulo="Fechamento Mensal de Conclusões — Compras & Ordens de Produção"
              subtitulo={`Solicitações de compra concluídas e OPs finalizadas em cada mês (${janelaEvolucao} meses)`}
              meses={mesesEvolucao}
              mesAtivoKey={mesAtivoKey}
              onToggleMonth={handleToggleMonth}
              linhas={matrizComprasOps.linhas}
              onClickTotalMes={(k, l) => abrirDrilldownConclusoesMesComprasOps(k, l, 'todos')}
            />

            <div className="row g-3">
              {/* Evolução Mensal Compras vs OPs */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex flex-column gap-2 mb-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <div className="hc-bi-panel-title">
                          {modoGrafico === 'conclusoes'
                            ? 'Entregas Mensais: Compras Concluídas vs OPs Finalizadas'
                            : 'Volume Mensal de Abertura: Solicitações de Compra & OPs'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Quantidade concluída por categoria nos últimos ${janelaEvolucao} meses`
                            : `Comparativo de demandas abertas nos últimos ${janelaEvolucao} meses`}
                        </div>
                      </div>
                      {renderControlesGrafico()}
                    </div>
                    <div className="d-flex align-items-center gap-3 flex-shrink-0" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                      <span className="d-inline-flex align-items-center gap-1">
                        <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: modoGrafico === 'conclusoes' ? '#16a34a' : '#2563eb', display: 'inline-block' }} /> Compras
                      </span>
                      <span className="d-inline-flex align-items-center gap-1">
                        <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#0d9488', display: 'inline-block' }} /> OPs
                      </span>
                    </div>
                  </div>
                  <div style={{ width: '100%', height: 230 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {modoGrafico === 'conclusoes' ? (
                        <BarChart data={biComprasOps.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" concl." />} cursor={{ fill: 'rgba(22, 163, 74, 0.06)' }} />
                          <Bar dataKey="ComprasConcluidas" name="Compras Concluídas" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={36} />
                          <Bar dataKey="OPsFinalizadas" name="OPs Finalizadas" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={36} />
                        </BarChart>
                      ) : (
                        <BarChart data={biComprasOps.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" reg." />} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
                          <Bar dataKey="Compras" name="Solicitações de Compra" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={36} />
                          <Bar dataKey="OPs" name="Ordens de Produção (OPs)" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={36} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Pipeline Duplo: Compras & OPs */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100 justify-content-between">
                  <div>
                    <div className="hc-bi-panel-title mb-1">Funil Operacional (Compras vs OPs)</div>
                    <div className="hc-bi-panel-subtitle mb-3">Proporção de etapas e entregas concluídas no período</div>

                    <div className="text-uppercase fw-bold mb-1.5" style={{ fontSize: '0.68rem', letterSpacing: '0.04em', color: '#475569' }}>
                      Compras no escopo do período ({biComprasOps.comprasAbertasGlobal.length} ativas globalmente · {biComprasOps.comprasConcluidasPeriodo.length} concluídas no período)
                    </div>
                    <div className="row g-2 mb-3">
                      {biComprasOps.statusComprasDist.map(st => (
                        <div className="col-6" key={st.name}>
                          <div className="p-2 rounded-3 d-flex justify-content-between align-items-center tabular-nums" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <span className="fw-bold text-truncate" style={{ fontSize: '0.75rem', color: '#1e293b' }}>
                              <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: st.color, display: 'inline-block', marginRight: '6px' }} />
                              {st.name}
                            </span>
                            <span className="fw-bold ms-1" style={{ fontSize: '0.82rem', color: '#0f172a' }}>{st.value}</span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="text-uppercase fw-bold mb-1.5" style={{ fontSize: '0.68rem', letterSpacing: '0.04em', color: '#475569' }}>
                      OPs no escopo do período ({biComprasOps.opsAbertasGlobal.length} ativas globalmente · {biComprasOps.opsFinalizadasPeriodo.length} finalizadas no período)
                    </div>
                    <div className="row g-2">
                      {biComprasOps.statusOpsDist.map(st => (
                        <div className="col-4" key={st.name}>
                          <div className="p-2 rounded-3 text-center tabular-nums" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div className="fw-bold" style={{ fontSize: '1.05rem', color: st.color }}>{st.value}</div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.7rem', color: '#334155' }}>{st.name}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="row g-3">
              {/* Top Setores Destino */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100">
                  <div className="hc-bi-panel-title mb-1">Conclusões vs Solicitações por Setor Destino</div>
                  <div className="hc-bi-panel-subtitle mb-3">Entregas concluídas e demanda solicitada por setor no período</div>

                  {biComprasOps.topSetores.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-building fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Sem movimentação de setores no período</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2.5">
                      {biComprasOps.topSetores.map(item => {
                        const baseTotal = Math.max(item.qtd, item.concluidas, 1);
                        const perc = pct(item.concluidas, baseTotal);
                        return (
                          <div key={item.setor} className="mb-2">
                            <div className="d-flex justify-content-between align-items-center mb-1 tabular-nums" style={{ fontSize: '0.8rem' }}>
                              <span className="fw-bold text-truncate pe-2" style={{ color: '#1e293b' }}>{item.setor}</span>
                              <span className="fw-bold flex-shrink-0" style={{ color: '#166534' }}>
                                {item.concluidas} concl. <span style={{ color: '#64748b', fontWeight: 600 }}>/ {item.qtd} solic.</span>
                              </span>
                            </div>
                            <div style={{ height: '8px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                              <div style={{ width: `${perc}%`, height: '100%', backgroundColor: '#16a34a', borderRadius: '999px' }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Fila de Atenção & Pendências */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <div className="hc-bi-panel-title">Fila de Acompanhamento Ativo & SLA</div>
                      <div className="hc-bi-panel-subtitle">Compras e OPs em aberto ordenadas por maior tempo de espera</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm fw-bold px-2.5 py-1 rounded-2"
                      style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '0.76rem' }}
                      onClick={() => navigate('/compras')}
                    >
                      Gerenciar Fila
                    </button>
                  </div>

                  {biComprasOps.filaPrioritaria.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-check2-circle fs-2" style={{ color: '#16a34a' }}></i>
                      <span className="small fw-bold mt-2" style={{ color: '#0f172a' }}>Nenhuma pendência em aberto!</span>
                      <span className="small" style={{ color: '#475569' }}>Todas as solicitações de compra e OPs estão concluídas.</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="hc-bi-ranking-grid px-2 pb-1 text-uppercase" style={{ fontSize: '0.68rem', fontWeight: 800, color: '#475569', letterSpacing: '0.04em', borderBottom: '1px solid #e2e8f0' }}>
                        <div className="text-center">Tipo</div>
                        <div>Código / Lote</div>
                        <div>Descrição & Setor</div>
                        <div>Espera / Data</div>
                        <div className="text-center">Status</div>
                      </div>

                      {biComprasOps.filaPrioritaria.slice(0, 5).map(item => (
                        <div
                          key={item.id}
                          className="hc-bi-ranking-grid p-2 rounded-3"
                          style={{
                            backgroundColor: item.atrasado ? '#fffafa' : '#f8fafc',
                            border: `1px solid ${item.atrasado ? '#fecaca' : '#e2e8f0'}`,
                          }}
                        >
                          <div className="text-center">
                            <span
                              className="badge rounded-2 px-1.5 py-1 fw-bold"
                              style={{
                                backgroundColor: item.tipo === 'Compra' ? '#dbeafe' : '#ccfbf1',
                                color: item.tipo === 'Compra' ? '#1d4ed8' : '#0f766e',
                                fontSize: '0.66rem',
                              }}
                            >
                              {item.tipo === 'Compra' ? 'OC' : 'OP'}
                            </span>
                          </div>
                          <div>
                            <span className="fw-bold tabular-nums text-truncate d-block" style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                              {item.codigo}
                            </span>
                          </div>
                          <div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.85rem', color: '#0f172a' }} title={item.titulo}>
                              {item.titulo}
                            </div>
                            <div className="text-truncate" style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                              {item.subtitulo}
                            </div>
                          </div>
                          <div className="tabular-nums">
                            <div className="fw-bold" style={{ fontSize: '0.82rem', color: item.atrasado ? '#dc2626' : '#1e293b' }}>
                              {item.atrasado && <i className="bi bi-exclamation-circle-fill me-1"></i>}
                              Aberto há {pluralize(item.diasAberto, 'dia', 'dias')}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 600 }}>Solic.: {item.data}</div>
                          </div>
                          <div className="d-flex justify-content-center">
                            <span
                              className="badge rounded-pill px-2.5 py-1 fw-bold"
                              style={{ backgroundColor: statusColorHex(item.status), color: '#ffffff', fontSize: '0.72rem' }}
                            >
                              {item.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* =================================================================
            ABA 3: MELHORIAS DE PROCESSO
           ================================================================= */}
        {moduloAtivo === 'melhorias' && (
          <>
            <div className="hc-bi-kpi-grid">
              <KpiCardBI
                titulo={modoPeriodo === 'month' ? `Implementadas em ${MESES_ABV[mesSelecionado - 1]}/${String(anoSelecionado).slice(2)}` : 'Melhorias Implementadas'}
                valor={String(biMelhorias.implementadas.length)}
                subtitulo={`${pluralize(biMelhorias.filtradas.length, 'aberta', 'abertas')} no período`}
                detalheRodape={
                  modoPeriodo === 'month'
                    ? formatDeltaMes(biMelhorias.implementadas.length, biMelhorias.implementadasMesAnt, mesAnteriorInfo.label)
                    : `${pluralize(biMelhorias.vinculadasAtivo.length, 'vinculada', 'vinculadas')} a Gabaritos/Ativos`
                }
                icone="bi-check2-circle"
                corHex="#16a34a"
                onClick={() => abrirDrilldownMelhorias('implementadas')}
              />
              <KpiCardBI
                titulo="Economia Anual Efetivada"
                valor={formatBRLCompact(biMelhorias.economiaEfetivadaBruta)}
                subtitulo={`Custo de implem.: ${formatBRLCompact(biMelhorias.custoEfetivado)}`}
                detalheRodape={
                  biMelhorias.economiaEfetivadaBruta === 0 && biMelhorias.economiaPipelineBruta > 0
                    ? `Pipeline ativo: ${formatBRLCompact(biMelhorias.economiaPipelineBruta)} em estudo/andamento`
                    : 'Apenas melhorias já Implementadas'
                }
                icone="bi-graph-up-arrow"
                corHex="#0d9488"
                onClick={() => abrirDrilldownMelhorias('implementadas')}
              />
              <KpiCardBI
                titulo="Saldo Líquido Anual (ROI)"
                valor={formatBRLCompact(biMelhorias.roiLiquidoEfetivado)}
                subtitulo={
                  biMelhorias.multiploRetorno !== null
                    ? `Retorno médio de ${biMelhorias.multiploRetorno.toFixed(1)}x sobre o investido`
                    : 'Sem investimento desembolsado'
                }
                detalheRodape={`Total projetado geral: ${formatBRLCompact(biMelhorias.ganhoTotalGeral - biMelhorias.custoTotalGeral)}`}
                icone="bi-piggy-bank-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownMelhorias('roi')}
              />
              <KpiCardBI
                titulo="Potencial em Pipeline"
                valor={formatBRLCompact(biMelhorias.economiaPipelineBruta)}
                subtitulo={`${pluralize(biMelhorias.emPipeline.length, 'iniciativa em Estudo / Andamento', 'iniciativas em Estudo / Andamento')}`}
                detalheRodape="Economia anual aguardando conclusão"
                icone="bi-rocket-takeoff-fill"
                corHex="#d97706"
                onClick={() => abrirDrilldownMelhorias('pipeline')}
              />
            </div>

            {/* MATRIZ MENSAL DE MELHORIAS IMPLEMENTADAS POR CATEGORIA */}
            <MatrizConclusaoMensal
              titulo="Melhorias Implementadas por Mês e Categoria de Impacto"
              subtitulo="Quantidade de iniciativas efetivamente concluídas (status Implementado) em cada mês por frente operacional"
              meses={mesesEvolucao}
              mesAtivoKey={mesAtivoKey}
              onToggleMonth={handleToggleMonth}
              linhas={matrizMelhorias.linhas}
              linhaFinanceira={matrizMelhorias.linhaFinanceira}
              onClickTotalMes={(k, l) => abrirDrilldownConclusoesMesMelhorias(k, l, null)}
            />

            <div className="hc-bi-panel">
              <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
                <div>
                  <div className="hc-bi-panel-title">Alterações de Gabaritos — Melhoria vs. Manutenção</div>
                  <div className="hc-bi-panel-subtitle">
                    Fonte: gabarito_alteracoes. Este resumo é separado do ROI de melhorias_processo.
                    Escopo: WIP ativo + solicitações e conclusões do período selecionado.
                  </div>
                </div>
                <span className="badge rounded-pill" style={{ backgroundColor: '#eff6ff', border: '1px solid #dbeafe', color: '#1d4ed8', padding: '5px 10px', fontSize: '0.72rem' }}>
                  {pluralize(biMelhorias.alteracoesGabaritoEscopo.length, 'alteração', 'alterações')}
                </span>
              </div>

              <div className="row g-2 mb-3">
                {biMelhorias.resumoAlteracoesPorClassificacao.map(resumo => (
                  <div className="col-md-6" key={resumo.tipo}>
                    <div className="h-100 rounded-3 p-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                      <div className="d-flex justify-content-between align-items-center gap-2 mb-2">
                        <strong style={{ color: '#0f172a', fontSize: '0.88rem' }}>
                          {resumo.tipo === 'Melhoria' ? 'Melhoria Técnica (CAPEX)' : 'Manutenção Corretiva (Despesa)'}
                        </strong>
                        <span className="badge rounded-pill" style={{
                          backgroundColor: resumo.tipo === 'Melhoria' ? '#eff6ff' : '#fff7ed',
                          border: `1px solid ${resumo.tipo === 'Melhoria' ? '#dbeafe' : '#fed7aa'}`,
                          color: resumo.tipo === 'Melhoria' ? '#1d4ed8' : '#c2410c',
                          padding: '4px 9px',
                        }}>
                          {pluralize(resumo.count, 'registro', 'registros')}
                        </span>
                      </div>
                      <div className="d-flex flex-wrap gap-3 tabular-nums" style={{ fontSize: '0.76rem', color: '#475569' }}>
                        <span><strong style={{ color: '#0f172a' }}>{resumo.hours.toFixed(1)}h</strong> no escopo</span>
                        <span><strong style={{ color: '#0f172a' }}>{formatBRL(resumo.cost)}</strong> no escopo</span>
                        <span><strong style={{ color: '#2563eb' }}>{resumo.activeCount}</strong> WIP · {resumo.activeHours.toFixed(1)}h · {formatBRL(resumo.activeCost)}</span>
                        <span><strong style={{ color: '#16a34a' }}>{resumo.completedCount}</strong> concluídas no período · {resumo.completedHours.toFixed(1)}h · {formatBRL(resumo.completedCost)}</span>
                      </div>
                      <div className="d-flex flex-wrap gap-1 mt-2">
                        {resumo.statusCounts.length > 0 ? resumo.statusCounts.map(status => (
                          <span key={status.status} className="badge rounded-pill" style={{
                            backgroundColor: `${status.color}14`,
                            border: `1px solid ${status.color}35`,
                            color: status.color,
                            padding: '4px 8px',
                            fontSize: '0.68rem',
                          }}>
                            {status.status}: {status.value}
                          </span>
                        )) : (
                          <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Sem intervenções nesta classificação no escopo.</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {biMelhorias.alteracoesGabaritoEscopo.length === 0 ? (
                <div className="text-center rounded-3 py-4" style={{ backgroundColor: '#f8fafc', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.82rem' }}>
                  Nenhuma alteração de gabarito ativa ou movimentada no período selecionado.
                </div>
              ) : (
                <div className="table-responsive rounded-3" style={{ maxHeight: '360px', border: '1px solid #e2e8f0' }}>
                  <table className="table table-sm align-middle mb-0">
                    <thead style={{ position: 'sticky', top: 0, zIndex: 1, backgroundColor: '#f8fafc' }}>
                      <tr className="text-uppercase" style={{ fontSize: '0.66rem', letterSpacing: '0.04em', color: '#64748b' }}>
                        <th className="px-3 py-2">Gabarito</th>
                        <th className="py-2">Intervenção / Revisão</th>
                        <th className="py-2">Classificação</th>
                        <th className="py-2">Status</th>
                        <th className="py-2 text-end">Horas</th>
                        <th className="px-3 py-2 text-end">Custo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {biMelhorias.alteracoesGabaritoEscopo.map((alteracao, index) => {
                        const classificacao = alteracao.tipo_classificacao || 'Melhoria';
                        const status = alteracao.status || 'Projeto';
                        return (
                          <tr key={`${alteracao.gabarito.id}-${alteracao.id ?? `${alteracao.revisao}-${index}`}`}>
                            <td className="px-3 py-2">
                              <strong className="d-block" style={{ color: '#0f172a', fontSize: '0.76rem' }}>
                                {alteracao.gabarito.referencia?.trim() || `ID #${alteracao.gabarito.id}`}
                              </strong>
                              <span className="d-block text-truncate" style={{ maxWidth: '220px', color: '#64748b', fontSize: '0.7rem' }} title={alteracao.gabarito.nome}>
                                {alteracao.gabarito.nome || 'Gabarito sem nome'}
                              </span>
                            </td>
                            <td className="py-2">
                              <span className="d-block text-truncate" style={{ maxWidth: '320px', color: '#1e293b', fontSize: '0.76rem' }} title={alteracao.motivo}>
                                {alteracao.motivo || 'Sem descrição'}
                              </span>
                              <span style={{ color: '#64748b', fontSize: '0.68rem' }}>
                                {alteracao.revisao} · Solicitada em {alteracao.data || '--/--/----'}
                              </span>
                            </td>
                            <td className="py-2">
                              <span className="badge rounded-pill" style={{
                                backgroundColor: classificacao === 'Melhoria' ? '#eff6ff' : '#fff7ed',
                                border: `1px solid ${classificacao === 'Melhoria' ? '#dbeafe' : '#fed7aa'}`,
                                color: classificacao === 'Melhoria' ? '#1d4ed8' : '#c2410c',
                                padding: '4px 8px',
                                fontSize: '0.67rem',
                              }}>{classificacao}</span>
                            </td>
                            <td className="py-2">
                              <span className="badge rounded-pill" style={{
                                backgroundColor: `${statusColorHex(status)}14`,
                                border: `1px solid ${statusColorHex(status)}35`,
                                color: statusColorHex(status),
                                padding: '4px 8px',
                                fontSize: '0.67rem',
                              }}>{status}</span>
                            </td>
                            <td className="py-2 text-end tabular-nums" style={{ color: '#334155', fontSize: '0.75rem' }}>
                              {(Number(alteracao.horas) || 0).toFixed(1)}h
                            </td>
                            <td className="px-3 py-2 text-end tabular-nums fw-bold" style={{ color: '#0f172a', fontSize: '0.75rem' }}>
                              {formatBRL(getCustoAlteracao(alteracao))}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="row g-3">
              {/* Evolução Mensal (Implementadas por Categoria vs Financeiro) */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex flex-column gap-2 mb-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <div className="hc-bi-panel-title">
                          {modoGrafico === 'conclusoes'
                            ? 'Melhorias Implementadas por Mês e Frente Operacional'
                            : 'Evolução Mensal: Economia Anualizada vs Investimento'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Iniciativas concluídas nos últimos ${janelaEvolucao} meses empilhadas por tipo de impacto`
                            : `Comparativo de retorno financeiro nos últimos ${janelaEvolucao} meses`}
                        </div>
                      </div>
                      {renderControlesGrafico()}
                    </div>
                    {modoGrafico === 'conclusoes' ? (
                      <div className="d-flex align-items-center flex-shrink-0 flex-wrap" style={{ fontSize: '0.72rem', fontWeight: 700, color: '#334155', gap: '8px' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '9px', height: '9px', borderRadius: '3px', backgroundColor: '#16a34a', display: 'inline-block' }} /> Custo
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '9px', height: '9px', borderRadius: '3px', backgroundColor: '#d97706', display: 'inline-block' }} /> Produt.
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '9px', height: '9px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Segur.
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '9px', height: '9px', borderRadius: '3px', backgroundColor: '#0284c7', display: 'inline-block' }} /> Qualid.
                        </span>
                      </div>
                    ) : (
                      <div className="d-flex align-items-center gap-3 flex-shrink-0" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#16a34a', display: 'inline-block' }} /> Economia Anual
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#dc2626', display: 'inline-block' }} /> Investimento
                        </span>
                      </div>
                    )}
                  </div>
                  <div style={{ width: '100%', height: 230 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {modoGrafico === 'conclusoes' ? (
                        <BarChart data={biMelhorias.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" impl." />} cursor={{ fill: 'rgba(22, 163, 74, 0.07)' }} />
                          <Bar dataKey="ReducaoCusto" name="Redução de Custo" stackId="mel" fill="#16a34a" radius={[0, 0, 0, 0]} maxBarSize={40} />
                          <Bar dataKey="Produtividade" name="Aumento de Produtividade" stackId="mel" fill="#d97706" radius={[0, 0, 0, 0]} maxBarSize={40} />
                          <Bar dataKey="Seguranca" name="Segurança / Ergonomia" stackId="mel" fill="#2563eb" radius={[0, 0, 0, 0]} maxBarSize={40} />
                          <Bar dataKey="Qualidade" name="Qualidade" stackId="mel" fill="#0284c7" radius={[6, 6, 0, 0]} maxBarSize={40} />
                        </BarChart>
                      ) : (
                        <BarChart data={biMelhorias.evolucao} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis tickFormatter={(v) => formatBRLCompact(Number(v))} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} width={76} />
                          <Tooltip content={<CustomChartTooltip isCurrency />} cursor={{ fill: 'rgba(22, 163, 74, 0.06)' }} />
                          <Bar dataKey="EconomiaAnual" name="Economia Anualizada" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={38} />
                          <Bar dataKey="Investimento" name="Custo de Implementação" fill="#dc2626" radius={[6, 6, 0, 0]} maxBarSize={38} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Impacto por Categoria */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100">
                  <div className="mb-2">
                    <div className="hc-bi-panel-title">Frentes de Impacto Operacional</div>
                    <div className="hc-bi-panel-subtitle">Concluídas vs escopo total e saldo líquido anual por pilar</div>
                  </div>

                  {biMelhorias.escopoPeriodo.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-lightbulb fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Sem melhorias no período selecionado</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2 justify-content-center flex-grow-1">
                      {biMelhorias.porCategoria.map(cat => (
                        <div
                          key={cat.name}
                          className="p-2.5 rounded-3 d-flex justify-content-between align-items-center"
                          style={{
                            backgroundColor: '#f8fafc',
                            border: '1px solid #e2e8f0',
                            padding: '0.55rem 0.75rem',
                            cursor: cat.concluidas > 0 ? 'pointer' : 'default',
                          }}
                          onClick={() => {
                            if (cat.concluidas > 0) abrirDrilldownConclusoesMesMelhorias(null, textoPeriodoAtivo, cat.name);
                          }}
                          title={cat.concluidas > 0 ? `Ver ${pluralize(cat.concluidas, 'melhoria implementada', 'melhorias implementadas')} em ${cat.name}` : undefined}
                        >
                          <div className="min-w-0 pe-2">
                            <div className="fw-bold text-truncate d-flex align-items-center gap-2" style={{ fontSize: '0.82rem', color: '#0f172a' }}>
                              <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: cat.color, flexShrink: 0 }} />
                              <span className="text-truncate">{cat.name}</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 600 }}>
                              <strong style={{ color: '#166534' }}>{pluralize(cat.concluidas, 'implementada', 'implementadas')}</strong> · {cat.value} no escopo ({pct(cat.value, biMelhorias.escopoPeriodo.length)}%)
                            </div>
                          </div>
                          <div className="text-end tabular-nums flex-shrink-0">
                            <span className="fw-bold" style={{ fontSize: '0.85rem', color: cat.saldo >= 0 ? '#047857' : '#b91c1c' }}>
                              {formatBRLCompact(cat.saldo)}
                            </span>
                            <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 600 }}>ROI líquido</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="row g-3">
              {/* Setores Beneficiados */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100">
                  <div className="hc-bi-panel-title mb-1">Retorno por Setor Beneficiado</div>
                  <div className="hc-bi-panel-subtitle mb-3">Setores alvo ordenados por saldo financeiro anualizado</div>

                  {biMelhorias.topSetores.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-diagram-3 fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Nenhum setor registrado no período</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      {biMelhorias.topSetores.map(item => (
                        <div key={item.setor} className="p-2 rounded-3 d-flex justify-content-between align-items-center tabular-nums" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <div className="min-w-0 pe-2">
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.84rem', color: '#0f172a' }}>{item.setor}</div>
                            <div style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                              <strong style={{ color: '#166534' }}>{item.concluidas} impl.</strong> / {pluralize(item.qtd, 'registrada', 'registradas')}
                            </div>
                          </div>
                          <span className="fw-bold flex-shrink-0" style={{ fontSize: '0.86rem', color: item.ganho >= 0 ? '#047857' : '#b91c1c' }}>
                            {formatBRL(item.ganho)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Top Melhorias por ROI */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <div className="hc-bi-panel-title">Top Melhorias por Retorno Anual Líquido (ROI)</div>
                      <div className="hc-bi-panel-subtitle">Maiores ganhos anualizados descontado o custo de implementação</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm fw-bold px-2.5 py-1 rounded-2"
                      style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '0.76rem' }}
                      onClick={() => abrirDrilldownMelhorias('todas')}
                    >
                      Ver todas ({biMelhorias.ranking.length})
                    </button>
                  </div>

                  {biMelhorias.ranking.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-inbox fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Nenhuma melhoria registrada no período</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="hc-bi-ranking-grid px-2 pb-1 text-uppercase" style={{ fontSize: '0.68rem', fontWeight: 800, color: '#475569', letterSpacing: '0.04em', borderBottom: '1px solid #e2e8f0' }}>
                        <div className="text-center">#</div>
                        <div>Setor Alvo</div>
                        <div>Título & Categoria</div>
                        <div>Saldo Anual (ROI)</div>
                        <div className="text-center">Status</div>
                      </div>

                      {biMelhorias.ranking.slice(0, 5).map((m, idx) => (
                        <div key={m.id} className="hc-bi-ranking-grid p-2 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <div className="text-center fw-bold tabular-nums" style={{ fontSize: '0.8rem', color: idx === 0 ? '#d97706' : '#475569' }}>
                            {idx + 1}º
                          </div>
                          <div className="fw-bold text-truncate" style={{ fontSize: '0.8rem', color: '#1e293b' }} title={m.setor_recebedor}>
                            {m.setor_recebedor || 'Geral'}
                          </div>
                          <div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.85rem', color: '#0f172a' }} title={m.titulo}>
                              {m.titulo}
                            </div>
                            <div className="text-truncate" style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                              {m.tipo_impacto || 'Geral'}
                              {m.dataConc ? ` · Concl.: ${formatDateBR(m.dataConc)}` : ''}
                            </div>
                          </div>
                          <div className="tabular-nums">
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.84rem', color: m.roiLiquido >= 0 ? '#047857' : '#b91c1c' }}>
                              {formatBRL(m.roiLiquido)}
                            </div>
                            <div className="text-truncate" style={{ fontSize: '0.71rem', color: '#475569', fontWeight: 600 }}>
                              Inv: {formatBRLCompact(m.custoNum)}
                            </div>
                          </div>
                          <div className="d-flex justify-content-center">
                            <span
                              className="badge rounded-pill px-2.5 py-1 fw-bold"
                              style={{ backgroundColor: statusColorHex(m.status), color: '#ffffff', fontSize: '0.72rem' }}
                            >
                              {m.status}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}

        {/* =================================================================
            ABA 4: PROJETOS DE INFRAESTRUTURA
           ================================================================= */}
        {moduloAtivo === 'infra' && (
          <>
            <div className="hc-bi-kpi-grid">
              <KpiCardBI
                titulo={modoPeriodo === 'month' ? `Concluídos em ${MESES_ABV[mesSelecionado - 1]}/${String(anoSelecionado).slice(2)}` : 'Obras & Projetos Concluídos'}
                valor={String(biInfra.concluidos.length)}
                subtitulo={`Capitalizado: ${formatBRLCompact(biInfra.valorProntoCapitalizar)}`}
                detalheRodape={
                  modoPeriodo === 'month'
                    ? formatDeltaMes(biInfra.concluidos.length, biInfra.concluidosMesAnt, mesAnteriorInfo.label)
                    : `Em obra (WIP): ${formatBRLCompact(biInfra.valorEmObraWIP)}`
                }
                icone="bi-patch-check-fill"
                corHex="#16a34a"
                onClick={() => abrirDrilldownInfra('concluidos')}
              />
              <KpiCardBI
                titulo="Novos & Obras em Andamento"
                valor={String(biInfra.filtrados.length)}
                subtitulo={`${pluralize(biInfra.emAndamento.length, 'projeto em execução ativa', 'projetos em execução ativa')}`}
                detalheRodape={`Escopo ativo + concluído: ${pluralize(biInfra.escopoIndicadores.length, 'projeto', 'projetos')}`}
                icone="bi-buildings-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownInfra('novos')}
              />
              <KpiCardBI
                titulo="Valor Total Imobilizado"
                valor={formatBRLCompact(biInfra.totalImobilizado)}
                subtitulo={`Concluído: ${formatBRLCompact(biInfra.valorProntoCapitalizar)} · WIP: ${formatBRLCompact(biInfra.valorEmObraWIP)}`}
                detalheRodape={`Mat.: ${formatBRLCompact(biInfra.totalMaterial)} · M.O.: ${formatBRLCompact(biInfra.totalMaoObra)} · Ticket: ${formatBRLCompact(biInfra.escopoIndicadores.length ? biInfra.totalImobilizado / biInfra.escopoIndicadores.length : 0)}`}
                icone="bi-bank2"
                corHex="#0d9488"
                onClick={() => abrirDrilldownInfra('capex')}
              />
              <KpiCardBI
                titulo="Horas de Engenharia & Obra"
                valor={`${biInfra.horasTotais.toFixed(1)}h`}
                subtitulo={`Concluído: ${biInfra.horasConcluidasPeriodo.toFixed(1)}h · WIP: ${biInfra.horasWIP.toFixed(1)}h`}
                detalheRodape={`Proj: ${biInfra.horasProjTotal.toFixed(0)}h · Cad: ${biInfra.horasCadTotal.toFixed(0)}h · Mont: ${biInfra.horasExecTotal.toFixed(0)}h`}
                icone="bi-clock-history"
                corHex="#0284c7"
                onClick={() => abrirDrilldownInfra('horas')}
              />
            </div>

            {/* MATRIZ MENSAL DE PROJETOS DE INFRAESTRUTURA CONCLUÍDOS POR FAIXA DE CAPEX */}
            <MatrizConclusaoMensal
              titulo="Projetos de Infraestrutura Concluídos por Mês e Porte Financeiro"
              subtitulo="Quantidade de obras e instalações concluídas em cada mês, segmentadas por faixa de investimento (CAPEX)"
              meses={mesesEvolucao}
              mesAtivoKey={mesAtivoKey}
              onToggleMonth={handleToggleMonth}
              linhas={matrizInfra.linhas}
              linhaFinanceira={matrizInfra.linhaFinanceira}
              onClickTotalMes={(k, l) => abrirDrilldownConclusoesMesInfra(k, l, 'todos')}
            />

            <div className="row g-3">
              {/* Evolução Mensal (Concluídos vs CAPEX) */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex flex-column gap-2 mb-3">
                    <div className="d-flex flex-wrap justify-content-between align-items-center gap-2">
                      <div>
                        <div className="hc-bi-panel-title">
                          {modoGrafico === 'conclusoes'
                            ? 'Obras & Projetos de Infraestrutura Concluídos por Mês'
                            : 'Evolução Mensal de CAPEX (Materiais vs Engenharia Interna)'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Projetos 100% finalizados nos últimos ${janelaEvolucao} meses pela data de conclusão`
                            : `Composição do valor imobilizado nos últimos ${janelaEvolucao} meses`}
                        </div>
                      </div>
                      {renderControlesGrafico()}
                    </div>
                    {modoGrafico === 'conclusoes' ? (
                      <div className="d-flex align-items-center gap-2 flex-shrink-0" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#16a34a', display: 'inline-block' }} /> Projetos Concluídos
                        </span>
                      </div>
                    ) : (
                      <div className="d-flex align-items-center gap-3 flex-shrink-0" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#334155' }}>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Materiais
                        </span>
                        <span className="d-inline-flex align-items-center gap-1">
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#10b981', display: 'inline-block' }} /> Horas Internas
                        </span>
                      </div>
                    )}
                  </div>
                  <div style={{ width: '100%', height: 230 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      {modoGrafico === 'conclusoes' ? (
                        <BarChart data={biInfra.evolucao} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis allowDecimals={false} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} />
                          <Tooltip content={<CustomChartTooltip unitSuffix=" concl." />} cursor={{ fill: 'rgba(22, 163, 74, 0.07)' }} />
                          <Bar dataKey="ProjetosConcluidos" name="Projetos Concluídos" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={42} />
                        </BarChart>
                      ) : (
                        <BarChart data={biInfra.evolucao} margin={{ top: 8, right: 12, left: 4, bottom: 0 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                          <XAxis dataKey="mes" tick={{ fill: '#334155', fontSize: 12, fontWeight: 700 }} axisLine={{ stroke: '#cbd5e1' }} tickLine={false} />
                          <YAxis tickFormatter={(v) => formatBRLCompact(Number(v))} tick={{ fill: '#475569', fontSize: 11, fontWeight: 600 }} axisLine={false} tickLine={false} width={76} />
                          <Tooltip content={<CustomChartTooltip isCurrency />} cursor={{ fill: 'rgba(37, 99, 235, 0.06)' }} />
                          <Bar dataKey="Materiais" name="Custo de Material" stackId="capex" fill="#2563eb" radius={[0, 0, 0, 0]} maxBarSize={42} />
                          <Bar dataKey="EngenhariaInterna" name="Mão de Obra Interna (R$ 84/h)" stackId="capex" fill="#10b981" radius={[6, 6, 0, 0]} maxBarSize={42} />
                        </BarChart>
                      )}
                    </ResponsiveContainer>
                  </div>
                </div>
              </div>

              {/* Status do Portfólio de Infraestrutura */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100">
                  <div className="mb-2">
                    <div className="hc-bi-panel-title">Estágio dos Projetos de Infraestrutura</div>
                    <div className="hc-bi-panel-subtitle">Distribuição por etapa física e contábil</div>
                  </div>

                  {biInfra.statusDistTotal === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-buildings fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Sem projetos de infraestrutura neste período</span>
                    </div>
                  ) : (
                    <div className="row align-items-center flex-grow-1 g-2">
                      <div className="col-5" style={{ height: 185 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={biInfra.statusDist.filter(s => s.value > 0)}
                              dataKey="value"
                              nameKey="name"
                              innerRadius={42}
                              outerRadius={68}
                              paddingAngle={3}
                            >
                              {biInfra.statusDist.filter(s => s.value > 0).map((entry, idx) => (
                                <Cell key={idx} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip content={<CustomChartTooltip unitSuffix=" proj." />} />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                      <div className="col-7 d-flex flex-column gap-2">
                        {biInfra.statusDist.map(st => (
                          <div key={st.name} className="p-2 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                            <div className="d-flex justify-content-between align-items-center tabular-nums">
                              <span className="fw-bold text-truncate pe-1" style={{ fontSize: '0.76rem', color: '#1e293b' }}>
                                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: st.color, display: 'inline-block', marginRight: '6px' }} />
                                {st.name}
                              </span>
                              <span className="fw-bold flex-shrink-0" style={{ fontSize: '0.8rem', color: '#0f172a' }}>
                                {st.value} ({pct(st.value, biInfra.statusDistTotal)}%)
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="row g-3">
              {/* Breakdown CAPEX & Horas */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100 justify-content-between">
                  <div>
                    <div className="hc-bi-panel-title mb-1">Estrutura de Custos & Horas Técnicas</div>
                    <div className="hc-bi-panel-subtitle mb-3">Proporção entre aquisição direta e execução interna</div>

                    {[
                      { label: 'Aquisição de Materiais / Terceiros', val: biInfra.totalMaterial, perc: pct(biInfra.totalMaterial, biInfra.totalImobilizado), color: '#2563eb', texto: formatBRL(biInfra.totalMaterial) },
                      { label: 'Engenharia & Montagem Interna', val: biInfra.totalMaoObra, perc: pct(biInfra.totalMaoObra, biInfra.totalImobilizado), color: '#16a34a', texto: formatBRL(biInfra.totalMaoObra) },
                    ].map(item => (
                      <div key={item.label} className="mb-3">
                        <div className="d-flex justify-content-between align-items-center mb-1 tabular-nums" style={{ fontSize: '0.78rem' }}>
                          <span className="fw-bold" style={{ color: '#1e293b' }}>{item.label}</span>
                          <span className="fw-bold" style={{ color: '#0f172a' }}>{item.texto} ({item.perc}%)</span>
                        </div>
                        <div style={{ height: '9px', backgroundColor: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                          <div style={{ width: `${item.perc}%`, height: '100%', backgroundColor: item.color, borderRadius: '999px' }} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-2" style={{ borderTop: '1px solid #e2e8f0' }}>
                    <div className="text-uppercase fw-bold mb-2" style={{ fontSize: '0.7rem', letterSpacing: '0.04em', color: '#475569' }}>
                      Apontamento de Horas por Especialidade
                    </div>
                    <div className="row g-2">
                      {[
                        { label: 'Projeto', h: biInfra.horasProjTotal, color: '#2563eb' },
                        { label: 'Cadastro', h: biInfra.horasCadTotal, color: '#475569' },
                        { label: 'Montagem', h: biInfra.horasExecTotal, color: '#dc2626' },
                      ].map(cat => (
                        <div className="col-4" key={cat.label}>
                          <div className="p-2 rounded-3 text-center tabular-nums" style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
                            <div className="fw-bold" style={{ fontSize: '1.05rem', color: cat.color }}>{cat.h.toFixed(1)}h</div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.72rem', color: '#334155' }}>{cat.label}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Ranking de Projetos de Infraestrutura */}
              <div className="col-lg-7">
                <div className="hc-bi-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <div>
                      <div className="hc-bi-panel-title">Principais Projetos de Infraestrutura (CAPEX)</div>
                      <div className="hc-bi-panel-subtitle">Ordenados por maior valor total imobilizado</div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-sm fw-bold px-2.5 py-1 rounded-2"
                      style={{ backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '0.76rem' }}
                      onClick={() => abrirDrilldownInfra('capex')}
                    >
                      Ver todos ({biInfra.rankingIndicadores.length})
                    </button>
                  </div>

                  {biInfra.rankingIndicadores.length === 0 ? (
                    <div className="flex-grow-1 d-flex flex-column align-items-center justify-content-center py-4 text-center">
                      <i className="bi bi-inbox fs-2" style={{ color: '#94a3b8' }}></i>
                      <span className="small fw-semibold mt-2" style={{ color: '#475569' }}>Nenhum projeto registrado neste período</span>
                    </div>
                  ) : (
                    <div className="d-flex flex-column gap-2">
                      <div className="hc-bi-ranking-grid px-2 pb-1 text-uppercase" style={{ fontSize: '0.68rem', fontWeight: 800, color: '#475569', letterSpacing: '0.04em', borderBottom: '1px solid #e2e8f0' }}>
                        <div className="text-center">#</div>
                        <div>Referência</div>
                        <div>Título do Projeto</div>
                        <div>Valor & Horas</div>
                        <div className="text-center">Status</div>
                      </div>

                      {biInfra.rankingIndicadores.slice(0, 5).map((p, idx) => (
                        <div key={p.id} className="hc-bi-ranking-grid p-2 rounded-3" style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <div className="text-center fw-bold tabular-nums" style={{ fontSize: '0.8rem', color: idx === 0 ? '#d97706' : '#475569' }}>
                            {idx + 1}º
                          </div>
                          <div>
                            {p.referencia?.trim() ? (
                              <button
                                type="button"
                                className="hc-ref-pill tabular-nums"
                                style={{ fontSize: '0.76rem', padding: '0.16rem 0.45rem' }}
                                onClick={() => copiarCodigo(p.referencia)}
                                title="Copiar referência"
                              >
                                <span className="text-truncate">{p.referencia.trim()}</span>
                                <i className="bi bi-copy hc-copy-icon"></i>
                              </button>
                            ) : (
                              <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700 }}>Sem ref.</span>
                            )}
                          </div>
                          <div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.85rem', color: '#0f172a' }} title={p.titulo}>
                              {p.titulo}
                            </div>
                            <div className="text-truncate" style={{ fontSize: '0.73rem', color: '#475569', fontWeight: 600 }}>
                              {p.dataConc ? `Concl.: ${formatDateBR(p.dataConc)} · ` : ''}
                              {p.descricao?.trim() || 'Sem descrição cadastrada'}
                            </div>
                          </div>
                          <div className="tabular-nums">
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.84rem', color: '#047857' }}>
                              {formatBRL(p.calc.total)}
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#334155', fontWeight: 600 }}>
                              {p.calc.hTotal.toFixed(1)}h · Mat: {formatBRLCompact(p.calc.material)}
                            </div>
                          </div>
                          <div className="d-flex justify-content-center">
                            <span
                              className="badge rounded-pill px-2.5 py-1 fw-bold"
                              style={{ backgroundColor: statusColorHex(p.status_atual), color: '#ffffff', fontSize: '0.72rem' }}
                            >
                              {p.status_atual || 'Projeto'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* MODAL DE MATRIZ MENSAL CONSOLIDADA (TODAS AS CATEGORIAS DO SISTEMA) */}
      <ModalWrapper
        isOpen={isMatrizGeralOpen}
        onClose={() => setIsMatrizGeralOpen(false)}
        className="card border-0 shadow-lg d-flex flex-column overflow-hidden bg-white rounded-4"
        style={{
          width: 'min(94vw, 1080px)',
          maxWidth: '1080px',
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'slideDownControl 0.2s ease-out',
        }}
      >
        <div className="app-modal-header px-4 py-3 d-flex align-items-center justify-content-between bg-white flex-shrink-0" style={{ borderBottom: '1px solid #cbd5e1', flexShrink: 0 }}>
          <div className="d-flex align-items-center gap-3 min-w-0">
            <div
              className="d-flex align-items-center justify-content-center flex-shrink-0"
              style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#f0fdf4', border: '1px solid #86efac', color: '#16a34a' }}
            >
              <i className="bi bi-calendar2-check-fill fs-5"></i>
            </div>
            <div className="min-w-0">
              <h5 className="mb-0 fw-bold text-truncate" style={{ color: '#0f172a', fontSize: '1.05rem' }}>
                Fechamento Mensal Consolidado — Concluídos por Categoria
              </h5>
              <div className="text-truncate" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 500 }}>
                Visão comparativa de entregas concluídas mês a mês em Kanban, Gabaritos, Compras, OPs, Melhorias e Infraestrutura
              </div>
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            <div className="d-inline-flex bg-light rounded-pill" style={{ border: '1px solid #cbd5e1', padding: '2px' }}>
              {([3, 6, 12] as const).map(p => (
                <button
                  key={p}
                  type="button"
                  className="btn btn-sm rounded-pill border-0 fw-bold tabular-nums"
                  style={{
                    backgroundColor: janelaEvolucao === p ? '#2563eb' : 'transparent',
                    color: janelaEvolucao === p ? '#ffffff' : '#334155',
                    fontSize: '0.74rem',
                    padding: '0.2rem 0.65rem',
                  }}
                  onClick={() => setJanelaEvolucao(p)}
                >
                  {p}M
                </button>
              ))}
            </div>
            <button type="button" className="btn-close shadow-none ms-1" onClick={() => setIsMatrizGeralOpen(false)} aria-label="Fechar"></button>
          </div>
        </div>

        <div className="app-modal-body app-modal-scroll p-4 flex-grow-1 overflow-auto custom-scrollbar" style={{ backgroundColor: '#f1f5f9', flex: '1 1 auto', minHeight: 0, overflowY: 'auto' }}>
          <MatrizConclusaoMensal
            titulo={`Entregas Concluídas por Categoria (${janelaEvolucao} Meses)`}
            subtitulo="Clique em qualquer número verde para abrir a relação nominal dos itens concluídos daquela categoria no respectivo mês"
            meses={mesesEvolucao}
            mesAtivoKey={mesAtivoKey}
            onToggleMonth={handleToggleMonth}
            linhas={matrizGeralConsolidada}
            onClickTotalMes={(monthKey, monthLabel) => {
              setBuscaDrilldown('');
              setIsMatrizGeralOpen(false);
              const todasLinhas: DrilldownRow[] = [];

              gabaritos.forEach(g => {
                const dc = getDataConclusaoGabarito(g);
                if (dc && toYearMonthKey(parseSystemDate(dc)) === monthKey) {
                  const valorImob = getCustoBaseGabarito(g);
                  todasLinhas.push({
                    id: `all-gab-${g.id}`,
                    codigo: g.referencia?.trim() || 'Sem ref.',
                    titulo: g.nome || 'Gabarito concluído',
                    subtitulo: `Módulo: Gabaritos · ${g.conjunto?.trim() || 'Sem conjunto'}`,
                    categoria: 'Gabarito Base',
                    valorPrincipal: formatBRL(valorImob),
                    data: formatDateBR(dc),
                    status: 'Concluído',
                    statusColor: '#2563eb',
                  });
                }
                (g.lista_alteracoes || []).forEach((a, idx) => {
                  const dca = getDataConclusaoAlteracao(a);
                  if (dca && toYearMonthKey(parseSystemDate(dca)) === monthKey) {
                    const custo = getCustoAlteracao(a);
                    todasLinhas.push({
                      id: `all-alt-${g.id}-${idx}`,
                      codigo: g.referencia?.trim() || `ID #${g.id}`,
                      titulo: a.motivo || 'Alteração concluída',
                      subtitulo: `Módulo: Gabaritos · ${g.referencia?.trim() || 'Sem referência'} · ${g.nome || 'Gabarito'} · ${a.revisao}`,
                      categoria: `Alteração (${a.tipo_classificacao || 'Melhoria'})`,
                      valorPrincipal: formatBRL(custo),
                      data: formatDateBR(dca),
                      status: 'Concluído',
                      statusColor: '#d97706',
                    });
                  }
                });
              });

              kanbanTasks.forEach(t => {
                const dc = getDataConclusaoKanbanTask(t);
                if (dc && toYearMonthKey(parseSystemDate(dc)) === monthKey) {
                  const isSub = Boolean(t.parentId);
                  const nomesResp = (t.assignees || []).map(u => u.name).filter(Boolean).join(', ') || 'Não atribuído';
                  todasLinhas.push({
                    id: `all-kb-${t.id}`,
                    codigo: t.tag || (isSub ? 'Subtarefa' : 'Processo'),
                    titulo: t.title || 'Tarefa concluída',
                    subtitulo: `Módulo: Kanban · Resp.: ${nomesResp}`,
                    categoria: isSub ? 'Subtarefa Vinculada' : `Demanda Principal (${t.tag || 'Processo'})`,
                    valorPrincipal: `Prioridade: ${t.priority || 'Média'}`,
                    data: formatDateBR(dc),
                    status: 'Concluído',
                    statusColor: '#16a34a',
                  });
                }
              });

              rotinaLogs.forEach(l => {
                if (toYearMonthKey(parseSystemDate(l.data_execucao)) !== monthKey) return;
                const tarefa = kanbanTasks.find(t => String(t.id) === String(l.tarefa_id));
                todasLinhas.push({
                  id: `all-kb-routine-${l.id}`,
                  codigo: 'Rotina',
                  titulo: tarefa?.title || l.tarefa_titulo || 'Check-in de rotina',
                  subtitulo: `Módulo: Kanban · Execução por ${l.usuario_nome || 'Equipe'}`,
                  categoria: 'Check-in de Rotina',
                  valorPrincipal: l.no_prazo ? 'No Prazo' : 'Com Atraso',
                  data: formatDateBR(l.data_execucao),
                  status: l.no_prazo ? 'Concluído (No Prazo)' : 'Concluído (Atraso)',
                  statusColor: l.no_prazo ? '#16a34a' : '#d97706',
                });
              });

              compras.forEach(c => {
                const dc = getDataConclusaoCompra(c);
                if (dc && toYearMonthKey(parseSystemDate(dc)) === monthKey) {
                  const lead = diasEntre(c.data_solicitacao, dc);
                  todasLinhas.push({
                    id: `all-comp-${c.id}`,
                    codigo: c.oc_enviada?.trim() || `SOL #${c.id}`,
                    titulo: c.descricao || 'Compra concluída',
                    subtitulo: `Módulo: Compras · Setor: ${c.setor_destino || 'Geral'}`,
                    categoria: 'Solicitação de Compra',
                    valorPrincipal: lead !== null ? `Ciclo: ${lead}d` : 'Concluída',
                    data: formatDateBR(dc),
                    status: 'Concluída',
                    statusColor: '#0284c7',
                  });
                }
              });

              ops.forEach(o => {
                const dc = getDataConclusaoOp(o);
                if (dc && toYearMonthKey(parseSystemDate(dc)) === monthKey) {
                  const lead = diasEntre(o.data_solicitacao, dc);
                  todasLinhas.push({
                    id: `all-op-${o.id}`,
                    codigo: o.lote?.trim() || `OP #${o.id}`,
                    titulo: o.descricao || 'OP finalizada',
                    subtitulo: `Módulo: OPs · Ref: ${o.referencia || 'Sem ref.'}`,
                    categoria: 'Ordem de Produção (OP)',
                    valorPrincipal: lead !== null ? `Ciclo: ${lead}d` : 'Finalizada',
                    data: formatDateBR(dc),
                    status: 'Finalizado',
                    statusColor: '#0d9488',
                  });
                }
              });

              biMelhorias.melhoriasNormalizadas.forEach(m => {
                const dc = getDataConclusaoMelhoria(m);
                if (dc && toYearMonthKey(parseSystemDate(dc)) === monthKey) {
                  const ganho = biMelhorias.ganhoAnual(m);
                  const custo = Number(m.custo_implementacao) || 0;
                  todasLinhas.push({
                    id: `all-mel-${m.id}`,
                    codigo: m.setor_recebedor || `#${m.id}`,
                    titulo: m.titulo || 'Melhoria implementada',
                    subtitulo: `Módulo: Melhorias · ${m.tipo_impacto || 'Geral'}`,
                    categoria: 'Melhoria de Processo',
                    valorPrincipal: `ROI: ${formatBRLCompact(ganho - custo)}`,
                    data: formatDateBR(dc),
                    status: 'Implementado',
                    statusColor: '#16a34a',
                  });
                }
              });

              biInfra.todosComCalc.forEach(p => {
                if (p.dataConc && toYearMonthKey(parseSystemDate(p.dataConc)) === monthKey) {
                  todasLinhas.push({
                    id: `all-inf-${p.id}`,
                    codigo: p.referencia?.trim() || 'Sem ref.',
                    titulo: p.titulo || 'Projeto concluído',
                    subtitulo: 'Módulo: Projetos de Infraestrutura',
                    categoria: 'Projeto de Infraestrutura',
                    valorPrincipal: formatBRL(p.calc.total),
                    data: formatDateBR(p.dataConc),
                    status: 'Concluído',
                    statusColor: '#7c3aed',
                  });
                }
              });

              setDrilldown({
                titulo: `Todas as Entregas Concluídas — ${monthLabel}`,
                subtitulo: 'Relação consolidada de Kanban, Gabaritos, Alterações, Compras, OPs, Melhorias e Infraestrutura finalizados no mês',
                resumoBadge: pluralize(todasLinhas.length, 'entrega', 'entregas'),
                rotaModulo: infoModuloAtivo.rota,
                labelBotaoModulo: infoModuloAtivo.label,
                colunas: { codigo: 'Código / Ref.', titulo: 'Descrição & Módulo', categoria: 'Categoria', metrica: 'Valor / Ciclo' },
                linhas: todasLinhas,
              });
            }}
          />
        </div>

        <div
          className="app-modal-footer px-4 py-3 d-flex align-items-center justify-content-between flex-shrink-0"
          style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #cbd5e1', flexShrink: 0 }}
        >
          <span style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 600 }}>
            Período global selecionado: <strong style={{ color: '#0f172a' }}>{textoPeriodoAtivo}</strong>
          </span>
          <button
            type="button"
            className="btn btn-primary px-4 py-1.5 rounded-3 fw-bold shadow-sm"
            style={{ fontSize: '0.82rem' }}
            onClick={() => setIsMatrizGeralOpen(false)}
          >
            Fechar Matriz Geral
          </button>
        </div>
      </ModalWrapper>

      {/* MODAL DE DETALHAMENTO (DRILL-DOWN UNIFICADO) */}
      <ModalWrapper
        isOpen={Boolean(drilldown)}
        onClose={() => setDrilldown(null)}
        className="card border-0 shadow-lg d-flex flex-column overflow-hidden bg-white rounded-4 hc-bi-drilldown-modal"
        style={{
          width: 'min(94vw, 1040px)',
          maxWidth: '1040px',
          maxHeight: 'calc(100dvh - 32px)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          animation: 'slideDownControl 0.2s ease-out',
        }}
      >
        {drilldown && (
          <>
            <div className="app-modal-header hc-bi-drilldown-header px-4 py-3 d-flex align-items-center justify-content-between bg-white flex-shrink-0">
              <div className="d-flex align-items-center gap-3 min-w-0">
                <div
                  className={`d-flex align-items-center justify-content-center flex-shrink-0 hc-bi-drilldown-icon-box is-${drilldownTheme.name}`}
                >
                  <i className={`bi ${drilldownTheme.icon}`}></i>
                </div>
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h5 className="mb-0 fw-bold text-truncate hc-bi-drilldown-title">
                      {drilldown.titulo}
                    </h5>
                    <span
                      className={`badge rounded-pill fw-bold tabular-nums hc-bi-drilldown-count is-${drilldownTheme.name}`}
                    >
                      {drilldown.resumoBadge}
                    </span>
                  </div>
                  <div className="text-truncate hc-bi-drilldown-subtitle">
                    {drilldown.subtitulo}
                  </div>
                </div>
              </div>
              <button type="button" className="btn-close shadow-none ms-2 hc-bi-drilldown-close" onClick={() => setDrilldown(null)} aria-label="Fechar"></button>
            </div>

            <div className="app-modal-body hc-bi-drilldown-content">
              {drilldown.linhas.length > 0 && (
                <div className="hc-bi-drilldown-toolbar">
                  <div className="hc-bi-drilldown-search">
                    <i className="bi bi-search" aria-hidden="true"></i>
                    <input
                      type="text"
                      className="form-control shadow-none"
                      placeholder="Filtrar registros desta listagem..."
                      aria-label="Filtrar registros desta listagem"
                      value={buscaDrilldown}
                      onChange={e => setBuscaDrilldown(e.target.value)}
                    />
                  </div>
                  {drilldown.tipo && (
                    <div className="hc-bi-drilldown-segmented" role="group" aria-label="Filtros rápidos">
                      {([
                        ['all', 'Todas'],
                        ['overdue', 'Atrasadas'],
                        ['highPriority', 'Alta Prioridade'],
                      ] as const).map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          className={filtroRapidoDrilldown === value ? 'is-active' : ''}
                          aria-pressed={filtroRapidoDrilldown === value}
                          onClick={() => setFiltroRapidoDrilldown(value)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {linhasDrilldownFiltradas.length === 0 ? (
                <div className="hc-bi-drilldown-empty">
                  <i className="bi bi-inbox" aria-hidden="true"></i>
                  <h6>{drilldown.linhas.length === 0 ? 'Nenhum registro neste período' : 'Nenhum registro encontrado'}</h6>
                  <p>
                    {drilldown.linhas.length === 0
                      ? 'Este indicador não possui registros para o período selecionado.'
                      : 'Ajuste a busca ou os filtros para ver outros registros.'}
                  </p>
                </div>
              ) : (
                <div className="hc-bi-drilldown-records-viewport">
                  <div className="hc-bi-drilldown-records-content">
                    <div className="hc-bi-drilldown-grid hc-bi-drilldown-record-grid hc-bi-drilldown-column-headings">
                      <div>{drilldown.colunas.codigo}</div>
                      <div>{drilldown.colunas.titulo}</div>
                      <div>{drilldown.colunas.categoria}</div>
                      <div>{drilldown.colunas.metrica}</div>
                      <div className="text-center">Data</div>
                      <div className="text-center">Status</div>
                      <div aria-hidden="true"></div>
                    </div>

                    <div className="hc-bi-drilldown-record-list">
                      {linhasDrilldownFiltradas.map(row => {
                        const isCompleted = row.status.toLowerCase().includes('conclu') || row.statusColor.toLowerCase() === '#16a34a';
                        const rowTone = row.dueDateState === 'overdue' ? 'is-overdue' : isCompleted ? 'is-completed' : 'is-active';
                        const isNavigable = Boolean(row.kanbanTaskId);
                        const checklistTotal = row.checklistTotal || 0;
                        const checklistCompleted = row.checklistCompleted || 0;
                        const checklistProgress = checklistTotal > 0 ? Math.min(100, (checklistCompleted / checklistTotal) * 100) : 0;
                        const statusTone = row.status === 'Rotinas'
                          ? 'is-routine'
                          : row.dueDateState === 'overdue'
                            ? 'is-overdue'
                            : isCompleted
                              ? 'is-completed'
                              : 'is-default';

                        return (
                          <div
                            key={row.id}
                            className={`hc-bi-drilldown-grid hc-bi-drilldown-record-grid hc-bi-drilldown-row ${rowTone}${isNavigable ? ' is-navigable' : ''}`}
                            role={isNavigable ? 'button' : undefined}
                            tabIndex={isNavigable ? 0 : undefined}
                            aria-label={isNavigable ? `Abrir ${row.titulo} no Kanban` : undefined}
                            title={isNavigable ? 'Abrir tarefa no Kanban' : undefined}
                            onClick={isNavigable ? () => {
                              setDrilldown(null);
                              navigate('/kanban', { state: { openKanbanTaskId: row.kanbanTaskId } });
                            } : undefined}
                            onKeyDown={isNavigable ? event => {
                              if (event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
                              event.preventDefault();
                              setDrilldown(null);
                              navigate('/kanban', { state: { openKanbanTaskId: row.kanbanTaskId } });
                            } : undefined}
                          >
                            <div>
                              <button
                                type="button"
                                className="hc-bi-drilldown-code"
                                onClick={event => {
                                  event.stopPropagation();
                                  copiarCodigo(row.codigo);
                                }}
                                title="Clique para copiar"
                              >
                                {row.codigo} <i className="bi bi-copy" aria-hidden="true"></i>
                              </button>
                            </div>
                            <div>
                              <div className="hc-bi-drilldown-task-title" title={row.titulo}>{row.titulo}</div>
                              <div className="hc-bi-drilldown-task-subtitle" title={row.subtitulo}>{row.subtitulo}</div>
                            </div>
                            <div className="hc-bi-drilldown-category" title={row.categoria}>{row.categoria}</div>
                            <div className="hc-bi-drilldown-metric">
                              {row.checklistTotal !== undefined ? (
                                <>
                                  {checklistTotal > 0 ? (
                                    <div className="hc-bi-drilldown-checklist">
                                      <div className={`hc-bi-drilldown-progress${checklistCompleted === checklistTotal ? ' is-complete' : ''}`}>
                                        <span style={{ width: `${checklistProgress}%` }}></span>
                                      </div>
                                      <span>{checklistCompleted}/{checklistTotal} etapas</span>
                                    </div>
                                  ) : (
                                    <div className="hc-bi-drilldown-no-checklist">Sem checklist</div>
                                  )}
                                  <div className={`hc-bi-drilldown-due-date is-${row.dueDateState || 'none'}`}>
                                    {row.dueDateLabel || 'Sem prazo'}
                                  </div>
                                </>
                              ) : (
                                <>
                                  <div className="hc-bi-drilldown-metric-primary">{row.valorPrincipal}</div>
                                  {row.valorSecundario && <div className="hc-bi-drilldown-metric-secondary">{row.valorSecundario}</div>}
                                </>
                              )}
                            </div>
                            <div className="hc-bi-drilldown-date">{row.data}</div>
                            <div className="hc-bi-drilldown-status">
                              <span
                                className={`hc-bi-drilldown-status-badge ${statusTone}`}
                                style={{ '--hc-status-color': row.statusColor } as React.CSSProperties}
                              >
                                {row.status}
                              </span>
                            </div>
                            <div className="hc-bi-drilldown-row-action">
                              {isNavigable && <span>Abrir <span aria-hidden="true">→</span></span>}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div
              className="app-modal-footer hc-bi-drilldown-footer px-4 py-3 d-flex align-items-center justify-content-between flex-shrink-0"
            >
              <div className="hc-bi-drilldown-footer-leading">
                <button
                  type="button"
                  className="hc-bi-drilldown-module-button"
                  onClick={() => {
                    const target = drilldown.rotaModulo;
                    setDrilldown(null);
                    navigate(target);
                  }}
                >
                  <span>{drilldown.labelBotaoModulo}</span>
                  <i className="bi bi-box-arrow-up-right" aria-hidden="true"></i>
                </button>
                <span className="hc-bi-drilldown-record-count">
                  Exibindo {linhasDrilldownFiltradas.length} de {drilldown.linhas.length} {drilldown.linhas.length === 1 ? 'registro' : 'registros'}
                </span>
              </div>

              <button
                type="button"
                className="hc-bi-drilldown-close-button"
                onClick={() => setDrilldown(null)}
              >
                Fechar
              </button>
            </div>
          </>
        )}
      </ModalWrapper>
    </div>
  );
};
