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

const CUSTO_HORA_ENGENHARIA = 60 * 1.4; // R$ 84,00/h (padrão oficial do backend)
const MESES_ABV = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const MESES_COMPLETOS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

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
  data_criacao: string;
  data_conclusao?: string | null;
  status_atual: string;
  tamanho: string;
  qtd: number;
  horas: number;
  mp_custo_transformacao: number;
  valor_total: number;
  custo_base_total: number;
  custo_alteracoes_total: number;
  custo_manutencoes_total: number;
  horas_projeto: number;
  horas_cadastro: number;
  horas_execucao: number;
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
  oc_recebida: string | null;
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
  horas: number;
  horas_projeto: number;
  horas_cadastro: number;
  horas_execucao: number;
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
}

interface DrilldownState {
  titulo: string;
  subtitulo: string;
  resumoBadge: string;
  rotaModulo: string;
  labelBotaoModulo: string;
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
    const year = anoReferencia || new Date().getFullYear();
    const dt = new Date(year, month - 1, day, hours, minutes, 0);
    return isNaN(dt.getTime()) ? null : dt;
  }

  // Formato DD/MM/YYYY (usado por /api/gabaritos)
  const brMatch = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  if (brMatch) {
    const day = Number(brMatch[1]);
    const month = Number(brMatch[2]);
    const year = Number(brMatch[3]);
    const dt = new Date(year, month - 1, day, 12, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  }

  // Formato YYYY-MM-DD ou ISO timestamp
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    const dt = new Date(year, month - 1, day, 12, 0, 0);
    return isNaN(dt.getTime()) ? null : dt;
  }

  const fallback = new Date(trimmed);
  return isNaN(fallback.getTime()) ? null : fallback;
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
  return g.data_criacao || null;
};

const getDataConclusaoAlteracao = (a: AlteracaoGabaritoRaw): string | null => {
  if (a.status !== 'Concluído' && a.status !== 'Liberado') return null;
  return a.data_conclusao?.trim() || a.data || null;
};

const getDataConclusaoCompra = (c: CompraRaw): string | null => {
  if (c.status !== 'Concluída') return null;
  return c.data_conclusao?.trim() || c.data_oc_recebida?.trim() || c.data_aprovacao?.trim() || c.data_solicitacao?.trim() || null;
};

const getDataConclusaoOp = (o: OpRaw): string | null => {
  if (o.status !== 'Finalizado') return null;
  const dc = o.data_conclusao?.trim();
  if (dc && dc >= '2000-01-01') return dc;
  const ds = o.data_solicitacao?.trim();
  if (ds && ds >= '2000-01-01') return ds;
  return o.created_at?.trim() || null;
};

const getDataConclusaoMelhoria = (m: MelhoriaRaw): string | null => {
  if (m.status !== 'Implementado') return null;
  return m.data_conclusao?.trim() || m.data_registro?.trim() || null;
};

const getDataConclusaoInfra = (p: ProjetoInfraRaw): string | null => {
  if (p.status_atual !== 'Concluído') return null;
  return p.data_conclusao?.trim() || p.data_criacao?.trim() || null;
};

const getDataConclusaoKanbanTask = (t: KanbanTaskRaw): string | null => {
  if (t.columnId !== 'concluido') return null;

  // Inferir ano a partir de dueDate, startDate ou ano atual
  let anoRef = new Date().getFullYear();
  if (t.dueDate) {
    const dIso = parseSystemDate(t.dueDate);
    if (dIso) anoRef = dIso.getFullYear();
  } else if (t.startDate) {
    const sIso = parseSystemDate(t.startDate);
    if (sIso) anoRef = sIso.getFullYear();
  }

  const comments = t.comments || [];
  for (let i = comments.length - 1; i >= 0; i--) {
    const c = comments[i];
    if (c.isSystem && (/conclu/i.test(c.text) || /finaliz/i.test(c.text))) {
      if (c.time) {
        const dt = parseSystemDate(c.time, anoRef);
        if (dt) {
          return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
        }
      }
    }
  }
  return t.dueDate?.trim() || t.startDate?.trim() || null;
};

const formatDeltaMes = (atual: number, anterior: number, labelAnt: string): string => {
  const diff = atual - anterior;
  if (diff > 0) return `+${diff} entrega(s) vs ${labelAnt} (${anterior})`;
  if (diff < 0) return `${diff} entrega(s) vs ${labelAnt} (${anterior})`;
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
  return diff >= 0 ? Math.round(diff) : 0;
};

const diasDesdeHoje = (inicio?: string | null): number => {
  const d1 = parseSystemDate(inicio);
  if (!d1) return 0;
  return Math.max(0, Math.floor((Date.now() - d1.getTime()) / (1000 * 3600 * 24)));
};

const statusColorHex = (status?: string): string => {
  switch (status) {
    case 'Concluído':
    case 'Liberado':
    case 'Concluída':
    case 'Finalizado':
    case 'Implementado':
      return '#16a34a';
    case 'Aprovada':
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
}

const KpiCardBI: React.FC<KpiCardBIProps> = ({
  titulo,
  valor,
  subtitulo,
  detalheRodape,
  icone,
  corHex,
  onClick,
}) => (
  <button
    type="button"
    className="hc-bi-kpi-card"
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
      <span className="d-inline-flex align-items-center flex-shrink-0 ms-2" style={{ color: '#2563eb' }}>
        Detalhar <i className="bi bi-arrow-up-right ms-1" style={{ fontSize: '0.68rem' }}></i>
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
            <i className="bi bi-calendar2-check-fill" style={{ color: '#16a34a' }}></i>
            <span>{titulo}</span>
          </div>
          <div className="hc-bi-panel-subtitle">{subtitulo}</div>
        </div>
        <span
          className="badge rounded-pill px-2.5 py-1 fw-bold"
          style={{ backgroundColor: '#f0fdf4', color: '#166534', border: '1px solid #86efac', fontSize: '0.73rem' }}
        >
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
                      <div style={{ fontSize: '0.6rem', fontWeight: 800, color: '#2563eb', marginTop: '1px' }}>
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
                          title={`Ver ${qtd} item(ns) concluído(s) de "${linha.nome}" em ${m.label}`}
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

      // Consolida logs de rotina vindos da API com eventuais logs do localStorage
      const logsMap = new Map<string, KanbanRotinaLogRaw>();
      if (resRotinas.status === 'fulfilled' && resRotinas.value.ok) {
        const dataRotinas = await resRotinas.value.json();
        const apiLogs: KanbanRotinaLogRaw[] = Array.isArray(dataRotinas) ? dataRotinas : (dataRotinas.logs || []);
        apiLogs.forEach(l => logsMap.set(String(l.id), l));
      }
      try {
        const localRaw = localStorage.getItem('agross_kanban_rotina_logs');
        if (localRaw) {
          const localLogs: KanbanRotinaLogRaw[] = JSON.parse(localRaw);
          localLogs.forEach(l => {
            const key = String(l.id);
            if (!logsMap.has(key)) {
              const dup = Array.from(logsMap.values()).some(
                ex =>
                  String(ex.tarefa_id) === String(l.tarefa_id) &&
                  String(ex.data_prevista).slice(0, 10) === String(l.data_prevista).slice(0, 10) &&
                  String(ex.data_execucao).slice(0, 16) === String(l.data_execucao).slice(0, 16)
              );
              if (!dup) logsMap.set(key, l);
            }
          });
        }
      } catch {
        // ignore storage errors
      }
      setRotinaLogs(Array.from(logsMap.values()));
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

    const tasksPrincipaisPeriodo = kanbanTasks.filter(t => !t.parentId && pertenceAoPeriodoTask(t));
    const subtarefasPeriodo = kanbanTasks.filter(t => Boolean(t.parentId) && pertenceAoPeriodoTask(t));

    const concluidos = kanbanTasks.filter(
      t => !t.parentId && t.columnId === 'concluido' && Boolean(getDataConclusaoKanbanTask(t) && pertenceAoPeriodo(getDataConclusaoKanbanTask(t)))
    );
    const subtarefasConcluidas = kanbanTasks.filter(
      t => Boolean(t.parentId) && t.columnId === 'concluido' && Boolean(getDataConclusaoKanbanTask(t) && pertenceAoPeriodo(getDataConclusaoKanbanTask(t)))
    );

    const concluidosMesAnt = kanbanTasks.filter(
      t => !t.parentId && t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mesAnteriorInfo.key
    ).length;

    const emAberto = tasksPrincipaisPeriodo.filter(t => t.columnId !== 'concluido');
    const emExecucao = tasksPrincipaisPeriodo.filter(t => t.columnId === 'execucao').length;
    const emValidacao = tasksPrincipaisPeriodo.filter(t => t.columnId === 'validacao').length;
    const taxaConclusao = pct(concluidos.length, tasksPrincipaisPeriodo.length);

    let totalChecklists = 0;
    let checklistsConcluidos = 0;
    tasksPrincipaisPeriodo.forEach(t => {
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
      pertenceAoPeriodo(l.data_execucao || l.data_prevista)
    );
    const totalExecucoesRotina = logsRotinaPeriodo.length;
    const rotinasNoPrazo = logsRotinaPeriodo.filter(l => Boolean(l.no_prazo)).length;
    const rotinasComAtraso = totalExecucoesRotina - rotinasNoPrazo;
    const taxaPontualidadeRotinas: number | null = totalExecucoesRotina > 0
      ? Math.round((rotinasNoPrazo / totalExecucoesRotina) * 100)
      : null;

    // 3. Cumprimento de Prazo (On-Time Delivery - OTD: dataConclusao <= dueDate + check-ins de rotina)
    const tarefasComPrazo = concluidos.filter(t => Boolean(t.dueDate));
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
    const totalAvaliadosOTD = tarefasComPrazo.length + totalExecucoesRotina;
    const totalNoPrazoOTD = tarefasNoPrazo.length + rotinasNoPrazo;
    const pctOTD: number | null = totalAvaliadosOTD > 0 ? pct(totalNoPrazoOTD, totalAvaliadosOTD) : null;

    // 4. Tarefas Órfãs (Sem Responsável)
    const tarefasOrfas = emAberto.filter(t => !t.assignees || t.assignees.length === 0);

    // 5. Engajamento & Documentação
    let totalComentariosEquipe = 0;
    let totalAnexos = 0;
    tasksPrincipaisPeriodo.forEach(t => {
      totalComentariosEquipe += (t.comments || []).filter(c => !c.isSystem).length;
      totalAnexos += (t.attachments || []).length;
    });

    const statusDist = [
      { name: 'Rotinas (Ciclo)', stage: 'rotinas', value: tasksPrincipaisPeriodo.filter(t => Boolean(t.is_rotina) || t.columnId === 'rotinas').length, color: '#6366f1' },
      { name: 'Backlog (Fila)', stage: 'backlog', value: tasksPrincipaisPeriodo.filter(t => !t.is_rotina && t.columnId === 'backlog').length, color: '#64748b' },
      { name: 'Execução (Gemba)', stage: 'execucao', value: tasksPrincipaisPeriodo.filter(t => !t.is_rotina && t.columnId === 'execucao').length, color: '#2563eb' },
      { name: 'Validação', stage: 'validacao', value: tasksPrincipaisPeriodo.filter(t => !t.is_rotina && t.columnId === 'validacao').length, color: '#f59e0b' },
      { name: 'Concluído', stage: 'concluido', value: concluidos.length, color: '#16a34a' },
    ];

    const rotinasAtivas = kanbanTasks.filter(t => !t.parentId && (Boolean(t.is_rotina) || t.columnId === 'rotinas'));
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

    logsRotinaPeriodo.forEach(l => {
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
      .filter(g => g.atrasos > 0 || g.atrasadaNoQuadro)
      .sort((a, b) => b.atrasos - a.atrasos || Number(b.atrasadaNoQuadro) - Number(a.atrasadaNoQuadro) || b.totalExecucoes - a.totalExecucoes)
      .slice(0, 3);

    const tagDist = [
      { tag: 'Processo', label: 'Processo', color: '#2563eb', qtd: tasksPrincipaisPeriodo.filter(t => (t.tag || 'Processo') === 'Processo').length, concluidos: concluidos.filter(t => (t.tag || 'Processo') === 'Processo').length },
      { tag: 'Dispositivo', label: 'Dispositivo', color: '#0d9488', qtd: tasksPrincipaisPeriodo.filter(t => t.tag === 'Dispositivo').length, concluidos: concluidos.filter(t => t.tag === 'Dispositivo').length },
      { tag: 'Melhoria', label: 'Melhoria', color: '#ea580c', qtd: tasksPrincipaisPeriodo.filter(t => t.tag === 'Melhoria').length, concluidos: concluidos.filter(t => t.tag === 'Melhoria').length },
      { tag: 'Layout', label: 'Layout', color: '#db2777', qtd: tasksPrincipaisPeriodo.filter(t => t.tag === 'Layout').length, concluidos: concluidos.filter(t => t.tag === 'Layout').length },
      { tag: 'Rotina', label: 'Rotina', color: '#7c3aed', qtd: Math.max(tasksPrincipaisPeriodo.filter(t => t.tag === 'Rotina' || Boolean(t.is_rotina) || t.columnId === 'rotinas').length, totalExecucoesRotina), concluidos: concluidos.filter(t => t.tag === 'Rotina').length + totalExecucoesRotina },
    ];

    const prioridadeDist = [
      { label: 'Urgente', color: '#dc2626', qtd: emAberto.filter(t => t.priority === 'Urgente').length },
      { label: 'Alta', color: '#ea580c', qtd: emAberto.filter(t => t.priority === 'Alta').length },
      { label: 'Média', color: '#2563eb', qtd: emAberto.filter(t => t.priority === 'Média').length },
      { label: 'Baixa', color: '#64748b', qtd: emAberto.filter(t => (t.priority || 'Baixa') === 'Baixa').length },
    ];

    const mapaAssignees = new Map<string, { user: KanbanUserRaw; ativas: number; concluidas: number }>();
    tasksPrincipaisPeriodo.forEach(t => {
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
      const abertasMes = kanbanTasks.filter(t => !t.parentId && toYearMonthKey(parseSystemDate(t.startDate || t.dueDate)) === m.key);
      const concluidasMes = kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === m.key);
      const subConcluidasMes = kanbanTasks.filter(t => Boolean(t.parentId) && t.columnId === 'concluido' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === m.key);

      const procConc = concluidasMes.filter(t => (t.tag || 'Processo') === 'Processo').length;
      const dispConc = concluidasMes.filter(t => t.tag === 'Dispositivo').length;
      const melhConc = concluidasMes.filter(t => t.tag === 'Melhoria').length;
      const layoutConc = concluidasMes.filter(t => t.tag === 'Layout').length;
      const rotLogsMes = rotinaLogs.filter(l => toYearMonthKey(parseSystemDate(l.data_execucao || l.data_prevista)) === m.key).length;
      const rotConc = concluidasMes.filter(t => t.tag === 'Rotina').length + rotLogsMes;

      return {
        mes: m.label,
        key: m.key,
        DemandasAbertas: abertasMes.length,
        DemandasConcluidas: concluidasMes.length + rotLogsMes,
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

    // Todas as alterações registradas no período e todas concluídas no período
    const todasAlteracoesPeriodo: Array<AlteracaoGabaritoRaw & { gabarito: GabaritoRaw }> = [];
    const todasAlteracoesConcluidasPeriodo: Array<AlteracaoGabaritoRaw & { gabarito: GabaritoRaw; dataConc: string }> = [];
    let altConcluidasMesAnt = 0;

    gabaritos.forEach(g => {
      (g.lista_alteracoes || []).forEach(alt => {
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

    // Escopo unificado (abertos no período + concluídos no período) para não perder nenhum item ativo/entregue
    const mapaUnificado = new Map<string, GabaritoRaw>();
    filtrados.forEach(g => mapaUnificado.set(g.id, g));
    concluidosNoPeriodo.forEach(g => mapaUnificado.set(g.id, g));
    const escopoPeriodo = Array.from(mapaUnificado.values());

    const totalProjetos = filtrados.length;
    const totalUnidades = filtrados.reduce((acc, g) => acc + (Number(g.qtd) || 1), 0);
    const concluidos = concluidosNoPeriodo;
    const emAndamentoGlobal = gabaritos.filter(g => normalizeStatusGab(g.status_atual) !== 'Concluído');

    const capexBase = escopoPeriodo.reduce((acc, g) => acc + (Number(g.custo_base_total ?? g.valor_total) || 0), 0);
    const capexMelhorias = escopoPeriodo.reduce((acc, g) => acc + (Number(g.custo_alteracoes_total) || 0), 0);
    const capexTotal = capexBase + capexMelhorias;
    const capexConcluidoPeriodo = concluidosNoPeriodo.reduce(
      (acc, g) => acc + (Number(g.custo_base_total ?? g.valor_total) || 0) + (Number(g.custo_alteracoes_total) || 0),
      0
    );

    const horasProjeto = escopoPeriodo.reduce((acc, g) => acc + (Number(g.horas_projeto) || 0), 0);
    const horasCadastro = escopoPeriodo.reduce((acc, g) => acc + (Number(g.horas_cadastro) || 0), 0);
    const horasMontagem = escopoPeriodo.reduce((acc, g) => acc + (Number(g.horas_execucao) || 0), 0);
    const horasBaseTotal = horasProjeto + horasCadastro + horasMontagem;
    const horasIntervencoes = todasAlteracoesPeriodo.reduce((acc, a) => acc + (Number(a.horas) || 0), 0);
    const horasTotaisEngenharia = horasBaseTotal + horasIntervencoes;

    const altMelhorias = todasAlteracoesPeriodo.filter(a => (a.tipo_classificacao || 'Melhoria') === 'Melhoria');
    const altManutencoes = todasAlteracoesPeriodo.filter(a => a.tipo_classificacao === 'Manutenção');
    const custoManutencoesPeriodo = altManutencoes.reduce(
      (acc, a) => acc + (Number(a.custo_total_alteracao) || ((Number(a.mp_custo_transformacao) || 0) + (Number(a.horas) || 0) * CUSTO_HORA_ENGENHARIA)),
      0
    );

    const statusDist = [
      { name: 'Projeto', value: escopoPeriodo.filter(g => normalizeStatusGab(g.status_atual) === 'Projeto').length, color: '#0284c7' },
      { name: 'Fabricação', value: escopoPeriodo.filter(g => normalizeStatusGab(g.status_atual) === 'Fabricação').length, color: '#2563eb' },
      { name: 'Tryout', value: escopoPeriodo.filter(g => normalizeStatusGab(g.status_atual) === 'Tryout').length, color: '#d97706' },
      { name: 'Concluído', value: concluidosNoPeriodo.length, color: '#16a34a' },
    ];

    const porteDist = [
      {
        label: 'Porte Pequeno (P)',
        sigla: 'P',
        qtd: escopoPeriodo.filter(g => g.tamanho === 'P').length,
        concluidos: concluidosNoPeriodo.filter(g => g.tamanho === 'P').length,
        color: '#0284c7',
      },
      {
        label: 'Porte Médio (M)',
        sigla: 'M',
        qtd: escopoPeriodo.filter(g => (g.tamanho || 'M') === 'M').length,
        concluidos: concluidosNoPeriodo.filter(g => (g.tamanho || 'M') === 'M').length,
        color: '#2563eb',
      },
      {
        label: 'Porte Grande (G)',
        sigla: 'G',
        qtd: escopoPeriodo.filter(g => g.tamanho === 'G').length,
        concluidos: concluidosNoPeriodo.filter(g => g.tamanho === 'G').length,
        color: '#7c3aed',
      },
    ];

    const evolucao = mesesEvolucao.map(m => {
      const gabsAbertosMes = gabaritos.filter(g => toYearMonthKey(parseSystemDate(g.data_criacao)) === m.key);
      const gabsConcMes = gabaritos.filter(g => toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === m.key);
      const investBaseMes = gabsAbertosMes.reduce((acc, g) => acc + (Number(g.custo_base_total ?? g.valor_total) || 0), 0);

      let investMelMes = 0;
      let manutMes = 0;
      let melConcMes = 0;
      let manutConcMes = 0;
      let capexEntregueAltMes = 0;

      gabaritos.forEach(g => {
        (g.lista_alteracoes || []).forEach(a => {
          const custoAlt = Number(a.custo_total_alteracao) || ((Number(a.mp_custo_transformacao) || 0) + (Number(a.horas) || 0) * CUSTO_HORA_ENGENHARIA);
          if (toYearMonthKey(parseSystemDate(a.data)) === m.key) {
            if (a.tipo_classificacao === 'Manutenção') manutMes += custoAlt;
            else investMelMes += custoAlt;
          }
          const dcAlt = getDataConclusaoAlteracao(a);
          if (dcAlt && toYearMonthKey(parseSystemDate(dcAlt)) === m.key) {
            if (a.tipo_classificacao === 'Manutenção') manutConcMes += 1;
            else {
              melConcMes += 1;
              capexEntregueAltMes += custoAlt;
            }
          }
        });
      });

      const capexEntregueBaseMes = gabsConcMes.reduce((acc, g) => acc + (Number(g.custo_base_total ?? g.valor_total) || 0), 0);

      return {
        mes: m.label,
        key: m.key,
        Imobilizado: Number((investBaseMes + investMelMes).toFixed(2)),
        Manutencao: Number(manutMes.toFixed(2)),
        GabaritosConcluidos: gabsConcMes.length,
        MelhoriasConcluidas: melConcMes,
        ManutencoesConcluidas: manutConcMes,
        CapexConcluido: Number((capexEntregueBaseMes + capexEntregueAltMes).toFixed(2)),
      };
    });

    const ranking = [...escopoPeriodo]
      .map(g => {
        const valorImob = (Number(g.custo_base_total ?? g.valor_total) || 0) + (Number(g.custo_alteracoes_total) || 0);
        const hItem = (Number(g.horas_projeto) || 0) + (Number(g.horas_cadastro) || 0) + (Number(g.horas_execucao) || 0);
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
      todasAlteracoesPeriodo,
      todasAlteracoesConcluidasPeriodo,
      altMelhConcluidasPeriodo,
      altManutConcluidasPeriodo,
      totalProjetos,
      totalUnidades,
      concluidos,
      concluidosMesAnt: concluidosMesAnt.length + altConcluidasMesAnt,
      totalEntregasPeriodo: concluidosNoPeriodo.length + todasAlteracoesConcluidasPeriodo.length,
      emAndamentoGlobal,
      capexBase,
      capexMelhorias,
      capexTotal,
      capexConcluidoPeriodo,
      horasProjeto,
      horasCadastro,
      horasMontagem,
      horasIntervencoes,
      horasTotaisEngenharia,
      altMelhorias,
      altManutencoes,
      custoManutencoesPeriodo,
      statusDist,
      porteDist,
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

    const comprasConcluidasOuAprov = comprasFiltradas.filter(c => c.status === 'Aprovada' || c.status === 'Concluída');
    const comprasComOC = comprasFiltradas.filter(c => Boolean(c.oc_enviada?.trim()));
    const comprasAtrasadas = compras.filter(c => (c.status || 'Pendente') === 'Pendente' && diasDesdeHoje(c.data_solicitacao) > 5);
    const opsAtrasadas = ops.filter(o => (o.status || 'Pendente') === 'Pendente' && diasDesdeHoje(o.data_solicitacao) > 5);

    // Lead time médio de aprovação e de recebimento de OC
    const basePrazos = comprasFiltradas.length > 0 ? comprasFiltradas : comprasConcluidasPeriodo;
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

    const statusComprasDist = [
      { name: 'Pendente', value: comprasFiltradas.filter(c => (c.status || 'Pendente') === 'Pendente').length, color: '#d97706' },
      { name: 'Em Aprovação', value: comprasFiltradas.filter(c => c.status === 'Em Aprovação').length, color: '#0284c7' },
      { name: 'Aprovada', value: comprasFiltradas.filter(c => c.status === 'Aprovada').length, color: '#0d9488' },
      { name: 'Concluída (Período)', value: comprasConcluidasPeriodo.length, color: '#16a34a' },
    ];

    const statusOpsDist = [
      { name: 'Pendente', value: opsFiltradas.filter(o => (o.status || 'Pendente') === 'Pendente').length, color: '#d97706' },
      { name: 'Em Andamento', value: opsFiltradas.filter(o => o.status === 'Em Andamento').length, color: '#0284c7' },
      { name: 'Finalizada (Período)', value: opsFinalizadasPeriodo.length, color: '#16a34a' },
    ];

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
      ...compras
        .filter(c => c.status !== 'Concluída')
        .map(c => ({
          id: `comp-${c.id}`,
          tipo: 'Compra' as const,
          codigo: c.oc_enviada?.trim() ? `OC ${c.oc_enviada.trim()}` : `SOL #${c.id}`,
          titulo: c.descricao || 'Solicitação sem descrição',
          subtitulo: c.setor_destino?.trim() || 'Setor não informado',
          diasAberto: diasDesdeHoje(c.data_solicitacao),
          atrasado: (c.status || 'Pendente') === 'Pendente' && diasDesdeHoje(c.data_solicitacao) > 5,
          data: formatDateBR(c.data_solicitacao),
          status: c.status || 'Pendente',
        })),
      ...ops
        .filter(o => o.status !== 'Finalizado')
        .map(o => ({
          id: `op-${o.id}`,
          tipo: 'OP' as const,
          codigo: o.lote?.trim() ? `Lote ${o.lote.trim()}` : `OP #${o.id}`,
          titulo: o.descricao || 'OP sem descrição',
          subtitulo: o.referencia?.trim() ? `Ref: ${o.referencia.trim()}` : 'Sem referência',
          diasAberto: diasDesdeHoje(o.data_solicitacao),
          atrasado: (o.status || 'Pendente') === 'Pendente' && diasDesdeHoje(o.data_solicitacao) > 5,
          data: formatDateBR(o.data_solicitacao),
          status: o.status || 'Pendente',
        })),
    ].sort((a, b) => Number(b.atrasado) - Number(a.atrasado) || b.diasAberto - a.diasAberto);

    return {
      comprasFiltradas,
      opsFiltradas,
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
    };
  }, [melhorias, projetosInfra, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key]);

  // =========================================================================
  // 4. CONSOLIDAÇÃO: PROJETOS DE INFRAESTRUTURA
  // =========================================================================
  const biInfra = useMemo(() => {
    const calcInfra = (p: ProjetoInfraRaw) => {
      const hProj = Number(p.horas_projeto) || 0;
      const hCad = Number(p.horas_cadastro) || 0;
      const hExec = Number(p.horas_execucao) || 0;
      const hTotal = (hProj + hCad + hExec) || (Number(p.horas) || 0);
      const material = Number(p.custo_material) || 0;
      const maoObra = hTotal * CUSTO_HORA_ENGENHARIA;
      return { hProj, hCad, hExec, hTotal, material, maoObra, total: material + maoObra };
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

    const emAndamento = todosComCalc.filter(p => p.status_atual !== 'Concluído');

    const totalMaterial = escopoPeriodo.reduce((acc, p) => acc + p.calc.material, 0);
    const totalMaoObra = escopoPeriodo.reduce((acc, p) => acc + p.calc.maoObra, 0);
    const totalImobilizado = totalMaterial + totalMaoObra;

    const valorProntoCapitalizar = concluidos.reduce((acc, p) => acc + p.calc.total, 0);
    const valorEmObraWIP = emAndamento.reduce((acc, p) => acc + p.calc.total, 0);

    const horasProjTotal = escopoPeriodo.reduce((acc, p) => acc + p.calc.hProj, 0);
    const horasCadTotal = escopoPeriodo.reduce((acc, p) => acc + p.calc.hCad, 0);
    const horasExecTotal = escopoPeriodo.reduce((acc, p) => acc + p.calc.hExec, 0);
    const horasTotais = escopoPeriodo.reduce((acc, p) => acc + p.calc.hTotal, 0);

    const statusDist = [
      { name: 'Projeto', value: escopoPeriodo.filter(p => (p.status_atual || 'Projeto') === 'Projeto').length, color: '#0284c7' },
      { name: 'Fabricação/Execução', value: escopoPeriodo.filter(p => p.status_atual === 'Fabricação/Execução').length, color: '#2563eb' },
      { name: 'Concluído', value: concluidos.length, color: '#16a34a' },
    ];

    const evolucao = mesesEvolucao.map(m => {
      const abertosMes = todosComCalc.filter(p => toYearMonthKey(parseSystemDate(p.data_criacao)) === m.key);
      const concluidosMes = todosComCalc.filter(p => toYearMonthKey(parseSystemDate(p.dataConc)) === m.key);
      return {
        mes: m.label,
        key: m.key,
        Materiais: Number(abertosMes.reduce((acc, x) => acc + x.calc.material, 0).toFixed(2)),
        EngenhariaInterna: Number(abertosMes.reduce((acc, x) => acc + x.calc.maoObra, 0).toFixed(2)),
        ProjetosConcluidos: concluidosMes.length,
        CapexCapitalizadoMes: Number(concluidosMes.reduce((acc, x) => acc + x.calc.total, 0).toFixed(2)),
      };
    });

    const ranking = [...escopoPeriodo].sort((a, b) => b.calc.total - a.calc.total || b.calc.hTotal - a.calc.hTotal);

    return {
      todosComCalc,
      filtrados,
      escopoPeriodo,
      concluidos,
      concluidosMesAnt,
      emAndamento,
      totalMaterial,
      totalMaoObra,
      totalImobilizado,
      valorProntoCapitalizar,
      valorEmObraWIP,
      horasProjTotal,
      horasCadTotal,
      horasExecTotal,
      horasTotais,
      statusDist,
      evolucao,
      ranking,
    };
  }, [projetosInfra, pertenceAoPeriodo, mesesEvolucao, mesAnteriorInfo.key]);

  // Opções das Abas de Módulos (exibindo concluídos no período + total ativo)
  const opcoesModulos = useMemo(() => ([
    {
      value: 'kanban' as ModuloBI,
      label: 'Kanban',
      icon: 'bi-kanban',
      badge: <span className="hc-tab-count" title={`${biKanban.totalConcluidosPeriodo} concluídos no período`}>{biKanban.totalConcluidosPeriodo}</span>,
    },
    {
      value: 'gabaritos' as ModuloBI,
      label: 'Gabaritos',
      icon: 'bi-tools',
      badge: <span className="hc-tab-count" title={`${biGabaritos.totalEntregasPeriodo} concluídos no período / total analisado`}>{biGabaritos.totalEntregasPeriodo}</span>,
    },
    {
      value: 'compras_ops' as ModuloBI,
      label: 'Compras & OPs',
      icon: 'bi-cart3',
      badge: <span className="hc-tab-count" title={`${biComprasOps.totalEntregasPeriodo} concluídos no período`}>{biComprasOps.totalEntregasPeriodo}</span>,
    },
    {
      value: 'melhorias' as ModuloBI,
      label: 'Melhorias',
      icon: 'bi-lightbulb',
      badge: <span className="hc-tab-count" title={`${biMelhorias.implementadas.length} implementadas no período`}>{biMelhorias.implementadas.length}</span>,
    },
    {
      value: 'infra' as ModuloBI,
      label: 'Projetos de Infra',
      icon: 'bi-buildings',
      badge: <span className="hc-tab-count" title={`${biInfra.concluidos.length} concluídos no período`}>{biInfra.concluidos.length}</span>,
    },
  ]), [
    biKanban.totalConcluidosPeriodo,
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
        if ((t.tag || 'Processo') !== subcat) return;
      }

      const listCheck = (t.checklists && t.checklists.length > 0) ? t.checklists : (t.subtasks || []);
      const totalCheck = listCheck.length;
      const concluidosCheck = listCheck.filter(c => c.completed).length;
      const nomesResp = (t.assignees || []).map(u => u.name).filter(Boolean).join(', ') || 'Não atribuído';

      linhas.push({
        id: `kanban-conc-${t.id}`,
        codigo: t.tag || (isSub ? 'Subtarefa' : 'Processo'),
        titulo: t.title || 'Demanda sem título',
        subtitulo: `Resp.: ${nomesResp} · Prazo: ${t.dueDate ? formatDateBR(t.dueDate) : 'Sem prazo'}`,
        categoria: isSub ? 'Subtarefa Vinculada' : `Demanda Principal (${t.tag || 'Processo'})`,
        valorPrincipal: totalCheck > 0 ? `${concluidosCheck}/${totalCheck} checks` : `Prioridade: ${t.priority || 'Média'}`,
        valorSecundario: `Prioridade: ${t.priority || 'Média'}`,
        data: formatDateBR(dc),
        status: 'Concluído',
        statusColor: '#16a34a',
      });
    });

    if (subcat === 'todos' || subcat === 'Rotina') {
      rotinaLogs.forEach(l => {
        const dtRef = l.data_execucao || l.data_prevista;
        if (!dtRef || !matchMes(dtRef)) return;
        const tRef = kanbanTasks.find(t => String(t.id) === String(l.tarefa_id));
        const freq = tRef?.frequencia || l.frequencia || 'semanal';
        linhas.push({
          id: `kanban-rotina-log-${l.id}`,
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
      titulo: `Tarefas Concluídas no Kanban — ${monthLabel}`,
      subtitulo: subcat === 'todos' ? 'Todas as tarefas, subtarefas e rotinas finalizadas no período' : `Filtro: ${subcat}`,
      resumoBadge: `${linhas.length} concluída(s)`,
      rotaModulo: '/kanban',
      labelBotaoModulo: 'Ir para o Kanban',
      colunas: { codigo: 'Tag', titulo: 'Demanda & Responsáveis', categoria: 'Classificação', metrica: 'Checklist / Prioridade' },
      linhas,
    });
  }, [kanbanTasks, rotinaLogs, pertenceAoPeriodo]);

  const abrirDrilldownConclusoesMesGab = useCallback((monthKey: string | null, monthLabel: string, subcat: 'todos' | 'P' | 'M' | 'G' | 'melhoria' | 'manutencao') => {
    setBuscaDrilldown('');
    setIsMatrizGeralOpen(false);
    const matchMes = (raw?: string | null) => {
      if (!raw) return false;
      return monthKey ? toYearMonthKey(parseSystemDate(raw)) === monthKey : pertenceAoPeriodo(raw);
    };

    const linhas: DrilldownRow[] = [];

    if (subcat === 'todos' || subcat === 'P' || subcat === 'M' || subcat === 'G') {
      gabaritos.forEach(g => {
        const dc = getDataConclusaoGabarito(g);
        const porte = g.tamanho || 'M';
        if (dc && matchMes(dc) && (subcat === 'todos' || porte === subcat)) {
          const valorImob = (Number(g.custo_base_total ?? g.valor_total) || 0) + (Number(g.custo_alteracoes_total) || 0);
          const hItem = (Number(g.horas_projeto) || 0) + (Number(g.horas_cadastro) || 0) + (Number(g.horas_execucao) || 0);
          linhas.push({
            id: `gab-conc-${g.id}`,
            codigo: g.referencia?.trim() || 'Sem ref.',
            titulo: g.nome || 'Dispositivo sem nome cadastrado',
            subtitulo: `Aberto em: ${formatDateBR(g.data_criacao)} · ${g.conjunto || 'Sem conjunto'}`,
            categoria: `Gabarito Base (Porte ${porte})`,
            valorPrincipal: formatBRL(valorImob),
            valorSecundario: `${hItem.toFixed(1)}h totais`,
            data: formatDateBR(dc),
            status: 'Concluído',
            statusColor: '#16a34a',
          });
        }
      });
    }

    if (subcat === 'todos' || subcat === 'melhoria' || subcat === 'manutencao') {
      gabaritos.forEach(g => {
        (g.lista_alteracoes || []).forEach((a, idx) => {
          const dc = getDataConclusaoAlteracao(a);
          const tipo = a.tipo_classificacao || 'Melhoria';
          const okTipo =
            subcat === 'todos' ||
            (subcat === 'melhoria' && tipo === 'Melhoria') ||
            (subcat === 'manutencao' && tipo === 'Manutenção');
          if (dc && matchMes(dc) && okTipo) {
            const custo = Number(a.custo_total_alteracao) || ((Number(a.mp_custo_transformacao) || 0) + (Number(a.horas) || 0) * CUSTO_HORA_ENGENHARIA);
            linhas.push({
              id: `alt-conc-${g.id}-${idx}`,
              codigo: g.referencia?.trim() || `ID #${g.id}`,
              titulo: a.motivo || 'Intervenção concluída',
              subtitulo: `${a.revisao} ·Solic.: ${formatDateBR(a.data)}`,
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
      resumoBadge: `${linhas.length} concluído(s)`,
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
            valorPrincipal: lead !== null ? `Ciclo: ${lead} dia(s)` : 'Concluída',
            valorSecundario: c.oc_recebida ? `OC Rec.: ${c.oc_recebida}` : 'Baixa efetuada',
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
            valorPrincipal: lead !== null ? `Ciclo: ${lead} dia(s)` : 'Finalizada',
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
      resumoBadge: `${linhas.length} concluída(s)`,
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
    melhorias.forEach(m => {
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
      resumoBadge: `${linhas.length} implementada(s)`,
      rotaModulo: '/melhorias-processo',
      labelBotaoModulo: 'Abrir Melhorias de Processo',
      colunas: { codigo: 'Setor / Vínculo', titulo: 'Melhoria & Registro', categoria: 'Categoria de Impacto', metrica: 'ROI Anual Líquido' },
      linhas,
    });
  }, [melhorias, pertenceAoPeriodo, biMelhorias]);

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
      resumoBadge: `${filtradosMes.length} projeto(s) · ${formatBRL(filtradosMes.reduce((a, p) => a + p.calc.total, 0))}`,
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
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && (t.tag || 'Processo') === 'Processo' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const dispositivoRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && t.tag === 'Dispositivo' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const melhoriaRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && t.tag === 'Melhoria' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const layoutRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && t.tag === 'Layout' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length
    );
    const rotinaRow = buildCounts(mKey =>
      kanbanTasks.filter(t => !t.parentId && t.columnId === 'concluido' && t.tag === 'Rotina' && toYearMonthKey(parseSystemDate(getDataConclusaoKanbanTask(t))) === mKey).length +
      rotinaLogs.filter(l => toYearMonthKey(parseSystemDate(l.data_execucao || l.data_prevista)) === mKey).length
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

    const pRow = buildCounts(mKey => gabaritos.filter(g => (g.tamanho === 'P') && toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === mKey).length);
    const mRow = buildCounts(mKey => gabaritos.filter(g => ((g.tamanho || 'M') === 'M') && toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === mKey).length);
    const gRow = buildCounts(mKey => gabaritos.filter(g => (g.tamanho === 'G') && toYearMonthKey(parseSystemDate(getDataConclusaoGabarito(g))) === mKey).length);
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
      { id: 'gab-p', nome: 'Gabarito Base — Porte Pequeno (P)', corDot: '#0284c7', ...pRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'P') },
      { id: 'gab-m', nome: 'Gabarito Base — Porte Médio (M)', corDot: '#2563eb', ...mRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'M') },
      { id: 'gab-g', nome: 'Gabarito Base — Porte Grande (G)', corDot: '#7c3aed', ...gRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'G') },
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
      rotinaLogs.filter(l => toYearMonthKey(parseSystemDate(l.data_execucao || l.data_prevista)) === k).length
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
      { id: 'all-kanban', nome: 'Kanban — Tarefas & Subtarefas Concluídas', corDot: '#0891b2', ...kanbanRow, onClickCelula: (k, l) => abrirDrilldownConclusoesMesKanban(k, l, 'todos') },
      { id: 'all-gab', nome: 'Gabaritos — Projetos Base', corDot: '#2563eb', ...gabBase, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'todos') },
      { id: 'all-alt', nome: 'Gabaritos — Melhorias & Manutenções', corDot: '#d97706', ...gabAlt, onClickCelula: (k, l) => abrirDrilldownConclusoesMesGab(k, l, 'todos') },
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

    let tarefasBase: KanbanTaskRaw[] = [];
    let tituloModal = '';
    let subtituloModal = '';

    if (filtro === 'abertas') {
      tarefasBase = biKanban.emAberto;
      tituloModal = 'Demandas Abertas & Carteira Ativa (WIP)';
      subtituloModal = `${biKanban.emAberto.length} tarefa(s) em andamento nas colunas de Backlog, Execução e Validação`;
    } else if (filtro === 'orfas') {
      tarefasBase = biKanban.tarefasOrfas;
      tituloModal = 'Tarefas Órfãs (Sem Responsável Atribuído)';
      subtituloModal = `${biKanban.tarefasOrfas.length} demanda(s) ativas sem nenhum membro responsável`;
    } else if (filtro === 'checklists') {
      tarefasBase = biKanban.tasksPrincipaisPeriodo.filter(t => {
        const list = (t.checklists && t.checklists.length > 0) ? t.checklists : (t.subtasks || []);
        return list.length > 0;
      });
      tituloModal = 'Tarefas com Checklists de Execução';
      subtituloModal = `${biKanban.checklistsConcluidos} de ${biKanban.totalChecklists} etapas concluídas (${biKanban.pctChecklists}%)`;
    } else if (filtro === 'atrasadas') {
      tarefasBase = biKanban.atrasadas;
      tituloModal = 'Demandas com Prazo Vencido (Atrasadas)';
      subtituloModal = `${biKanban.atrasadas.length} tarefa(s) abertas com data de entrega anterior a hoje`;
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
      resumoBadge: `${tarefasBase.length} tarefa(s)`,
      rotaModulo: '/kanban',
      labelBotaoModulo: 'Ir para o Kanban',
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
        if (t.dueDate) {
          const dt = parseSystemDate(t.dueDate);
          if (dt) {
            const dtOnly = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate());
            const diffDias = Math.round((dtOnly.getTime() - hojeDateOnly.getTime()) / (1000 * 3600 * 24));
            if (t.columnId !== 'concluido') {
              if (diffDias < 0) prazoDesc = `${Math.abs(diffDias)}d atrasado (${formatDateBR(t.dueDate)})`;
              else if (diffDias === 0) prazoDesc = `Vence hoje (${formatDateBR(t.dueDate)})`;
              else prazoDesc = `${diffDias}d restantes (${formatDateBR(t.dueDate)})`;
            }
          }
        }

        return {
          id: `kanban-${t.id}`,
          codigo: t.tag || 'Processo',
          titulo: t.title || 'Demanda sem título',
          subtitulo: `Resp.: ${nomesResp}`,
          categoria: `${t.priority || 'Média'} · ${t.area || 'Geral'}`,
          valorPrincipal: totalCheck > 0 ? `${concluidosCheck}/${totalCheck} checks` : (t.priority || 'Média'),
          valorSecundario: prazoDesc,
          data: t.dueDate ? formatDateBR(t.dueDate) : (t.startDate ? formatDateBR(t.startDate) : '--/--/----'),
          status: stName,
          statusColor: stColor,
        };
      }),
    });
  }, [biKanban, hoje, textoPeriodoAtivo, abrirDrilldownConclusoesMesKanban]);

  // Helpers para abrir Drill-downs ricos por módulo
  const abrirDrilldownGabaritos = (filtro: 'todos' | 'capex' | 'horas' | 'alteracoes' | 'concluidos') => {
    if (filtro === 'concluidos') {
      abrirDrilldownConclusoesMesGab(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    if (filtro === 'alteracoes') {
      const linhas: DrilldownRow[] = biGabaritos.todasAlteracoesPeriodo.map((a, idx) => {
        const custo = Number(a.custo_total_alteracao) || ((Number(a.mp_custo_transformacao) || 0) + (Number(a.horas) || 0) * CUSTO_HORA_ENGENHARIA);
        return {
          id: `alt-${a.gabarito.id}-${idx}`,
          codigo: a.gabarito.referencia?.trim() || `ID #${a.gabarito.id}`,
          titulo: a.motivo || 'Intervenção sem descrição',
          subtitulo: `${a.revisao} · ${a.gabarito.nome || 'Dispositivo'}`,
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
        resumoBadge: `${linhas.length} intervenção(ões)`,
        rotaModulo: '/gabaritos',
        labelBotaoModulo: 'Abrir Módulo de Gabaritos',
        colunas: { codigo: 'Gabarito', titulo: 'Motivo / Revisão', categoria: 'Classificação', metrica: 'Custo & Horas' },
        linhas,
      });
      return;
    }

    const baseOrdenada = [...biGabaritos.ranking].sort((a, b) => {
      if (filtro === 'horas') return b.hItem - a.hItem;
      if (filtro === 'capex') return b.valorImob - a.valorImob;
      return 0;
    });

    setDrilldown({
      titulo:
        filtro === 'capex'
          ? 'Capital Imobilizado em Gabaritos'
          : filtro === 'horas'
            ? 'Horas de Engenharia Apontadas em Gabaritos'
            : 'Inventário de Gabaritos Analisados',
      subtitulo: `Período: ${textoPeriodoAtivo}`,
      resumoBadge: `${baseOrdenada.length} dispositivo(s) · ${formatBRL(biGabaritos.capexTotal)}`,
      rotaModulo: '/gabaritos',
      labelBotaoModulo: 'Abrir Módulo de Gabaritos',
      colunas: { codigo: 'Referência', titulo: 'Dispositivo / Aplicação', categoria: 'Porte & Qtd.', metrica: 'Investimento & Horas' },
      linhas: baseOrdenada.map(g => ({
        id: `gab-${g.id}`,
        codigo: g.referencia?.trim() || 'Sem ref.',
        titulo: g.nome || 'Dispositivo sem nome cadastrado',
        subtitulo: g.conjunto?.trim() ? `Aplicação: ${g.conjunto}` : 'Aplicação não informada',
        categoria: `Porte ${g.tamanho || 'M'} · ${g.qtd || 1} un.`,
        valorPrincipal: filtro === 'horas' ? `${g.hItem.toFixed(1)}h` : formatBRL(g.valorImob),
        valorSecundario: filtro === 'horas' ? formatBRL(g.valorImob) : `${g.hItem.toFixed(1)}h totais`,
        data: g.dataConc ? `Concl.: ${formatDateBR(g.dataConc)}` : (g.data_criacao || '--/--/----'),
        status: g.statusNorm,
        statusColor: statusColorHex(g.statusNorm),
      })),
    });
  };

  const abrirDrilldownComprasOps = (filtro: 'compras' | 'ops' | 'sla' | 'aprovadas' | 'concluidas') => {
    if (filtro === 'concluidas') {
      abrirDrilldownConclusoesMesComprasOps(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    if (filtro === 'ops') {
      setDrilldown({
        titulo: 'Ordens de Produção (OPs) Solicitadas',
        subtitulo: `Período: ${textoPeriodoAtivo}`,
        resumoBadge: `${biComprasOps.opsFiltradas.length} OP(s)`,
        rotaModulo: '/compras',
        labelBotaoModulo: 'Abrir Compras e OPs',
        colunas: { codigo: 'Lote', titulo: 'Descrição do Produto', categoria: 'Referência', metrica: 'Tempo em Aberto' },
        linhas: biComprasOps.opsFiltradas.map(o => {
          const dias = diasDesdeHoje(o.data_solicitacao);
          return {
            id: `op-${o.id}`,
            codigo: o.lote?.trim() || `OP #${o.id}`,
            titulo: o.descricao || 'OP sem descrição',
            subtitulo: `Registro #${o.id}`,
            categoria: o.referencia?.trim() || 'Sem ref.',
            valorPrincipal: o.status === 'Finalizado' ? 'Concluída' : `${dias} dia(s)`,
            valorSecundario: o.status === 'Pendente' && dias > 5 ? 'Acima do SLA (5d)' : 'Dentro do fluxo',
            data: formatDateBR(o.data_solicitacao),
            status: o.status || 'Pendente',
            statusColor: statusColorHex(o.status),
          };
        }),
      });
      return;
    }

    if (filtro === 'sla') {
      const atrasados = biComprasOps.filaPrioritaria.filter(item => item.atrasado);
      setDrilldown({
        titulo: 'Alertas Críticos de SLA (> 5 dias Pendente)',
        subtitulo: 'Solicitações e OPs que exigem tratativa imediata na carteira ativa',
        resumoBadge: `${atrasados.length} pendência(s) crítica(s)`,
        rotaModulo: '/compras',
        labelBotaoModulo: 'Tratar em Compras e OPs',
        colunas: { codigo: 'Código / Lote', titulo: 'Descrição', categoria: 'Origem & Setor', metrica: 'Atraso Acumulado' },
        linhas: atrasados.map(item => ({
          id: item.id,
          codigo: item.codigo,
          titulo: item.titulo,
          subtitulo: item.subtitulo,
          categoria: item.tipo,
          valorPrincipal: `${item.diasAberto} dias`,
          valorSecundario: 'Pendente > 5 dias',
          data: item.data,
          status: item.status,
          statusColor: '#dc2626',
        })),
      });
      return;
    }

    const listaCompras = filtro === 'aprovadas' ? biComprasOps.comprasConcluidasOuAprov : biComprasOps.comprasFiltradas;
    setDrilldown({
      titulo: filtro === 'aprovadas' ? 'Solicitações Aprovadas & Concluídas' : 'Solicitações de Compra Abertas',
      subtitulo: `Período: ${textoPeriodoAtivo}`,
      resumoBadge: `${listaCompras.length} solicitação(ões)`,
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
          valorPrincipal: leadAprov !== null ? `${leadAprov} dia(s) p/ aprov.` : 'Aguardando aprov.',
          valorSecundario: c.data_oc_recebida ? `Recebida: ${formatDateBR(c.data_oc_recebida)}` : 'OC não recebida',
          data: formatDateBR(c.data_solicitacao),
          status: c.status || 'Pendente',
          statusColor: statusColorHex(c.status),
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
        ? melhorias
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
      resumoBadge: `${lista.length} melhoria(s)`,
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

  const abrirDrilldownInfra = (filtro: 'todos' | 'capex' | 'concluidos' | 'horas') => {
    if (filtro === 'concluidos') {
      abrirDrilldownConclusoesMesInfra(null, textoPeriodoAtivo, 'todos');
      return;
    }
    setBuscaDrilldown('');
    const base =
      filtro === 'horas'
        ? [...biInfra.ranking].sort((a, b) => b.calc.hTotal - a.calc.hTotal)
        : biInfra.ranking;

    setDrilldown({
      titulo:
        filtro === 'horas'
          ? 'Esforço de Engenharia em Projetos de Infraestrutura'
          : 'Portfólio de Projetos de Infraestrutura (CAPEX)',
      subtitulo: `Período: ${textoPeriodoAtivo}`,
      resumoBadge: `${base.length} projeto(s) · ${formatBRL(base.reduce((a, p) => a + p.calc.total, 0))}`,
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
    const t = buscaDrilldown.trim().toLowerCase();
    if (!t) return drilldown.linhas;
    return drilldown.linhas.filter(l =>
      l.codigo.toLowerCase().includes(t) ||
      l.titulo.toLowerCase().includes(t) ||
      l.subtitulo.toLowerCase().includes(t) ||
      l.categoria.toLowerCase().includes(t) ||
      l.status.toLowerCase().includes(t)
    );
  }, [drilldown, buscaDrilldown]);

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
    <div className="container-fluid p-4 d-flex flex-column overflow-auto custom-scrollbar hc-module-shell" style={{ height: '100vh' }}>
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
            <i className="bi bi-graph-up-arrow text-primary"></i>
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
            className="btn fw-bold shadow-sm d-inline-flex align-items-center gap-1.5 px-3"
            style={{
              borderRadius: '10px',
              backgroundColor: '#f0fdf4',
              border: '1.5px solid #86efac',
              color: '#166534',
              height: '36px',
              fontSize: '0.8rem',
            }}
            onClick={() => setIsMatrizGeralOpen(true)}
            title="Comparar concluídos por mês em todas as categorias do sistema"
          >
            <i className="bi bi-calendar2-check-fill" style={{ color: '#16a34a' }}></i>
            <span className="ms-1">Concluídos por Mês (Geral)</span>
          </button>

          {/* Botão Sincronizar */}
          <button
            type="button"
            className="btn bg-white fw-bold shadow-sm d-inline-flex align-items-center gap-1.5 px-3"
            style={{ borderRadius: '10px', border: '1px solid #cbd5e1', color: '#1e293b', height: '36px', fontSize: '0.8rem' }}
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
            className="btn btn-primary fw-bold shadow-sm d-inline-flex align-items-center gap-2 px-3"
            style={{ borderRadius: '10px', height: '36px', fontSize: '0.8rem' }}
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
          <div className="d-inline-flex align-items-center bg-light rounded-pill p-1" style={{ border: '1px solid #cbd5e1', gap: '3px' }}>
            <button
              type="button"
              className="btn btn-sm fw-bold rounded-pill px-2.5 py-1 border-0"
              style={{
                backgroundColor: modoPeriodo === 'all' ? '#2563eb' : 'transparent',
                color: modoPeriodo === 'all' ? '#ffffff' : '#334155',
                fontSize: '0.74rem',
                lineHeight: 1.2,
              }}
              onClick={() => {
                setModoPeriodo('all');
                setIsPeriodPopoverOpen(false);
              }}
            >
              Todo o Histórico
            </button>
            <button
              type="button"
              className="btn btn-sm fw-bold rounded-pill px-2.5 py-1 border-0"
              style={{
                backgroundColor: modoPeriodo === 'month' && anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1) ? '#2563eb' : 'transparent',
                color: modoPeriodo === 'month' && anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1) ? '#ffffff' : '#334155',
                fontSize: '0.74rem',
                lineHeight: 1.2,
              }}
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
              className="btn btn-sm fw-bold rounded-pill px-2.5 py-1 d-inline-flex align-items-center gap-1 border-0"
              style={{
                backgroundColor: (modoPeriodo === 'year' || (modoPeriodo === 'month' && !(anoSelecionado === hoje.getFullYear() && mesSelecionado === (hoje.getMonth() + 1)))) ? '#eff6ff' : '#ffffff',
                color: '#1d4ed8',
                fontSize: '0.74rem',
                lineHeight: 1.2,
              }}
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
                titulo={modoPeriodo === 'month' ? `Concluídas em ${MESES_ABV[mesSelecionado - 1]}/${String(anoSelecionado).slice(2)}` : 'Tarefas & Subtarefas Concluídas'}
                valor={String(biKanban.totalConcluidosPeriodo)}
                subtitulo={`${biKanban.concluidos.length} Card(s) · ${biKanban.subtarefasConcluidas.length} Subtarefa(s) · ${biKanban.totalExecucoesRotina} Rotina(s)`}
                detalheRodape={`OTD: ${biKanban.pctOTD !== null ? `${biKanban.pctOTD}% no prazo` : '—'} · Ciclo: ${biKanban.leadTimeMedio !== null ? `${biKanban.leadTimeMedio.toFixed(1)}d` : '—'}`}
                icone="bi-check2-circle"
                corHex="#16a34a"
                onClick={() => abrirDrilldownKanban('concluidas')}
              />
              <KpiCardBI
                titulo="Demandas Abertas & Carteira (WIP)"
                valor={String(biKanban.tasksPrincipaisPeriodo.length)}
                subtitulo={`${biKanban.emAberto.length} ativa(s) no fluxo · ${biKanban.tarefasOrfas.length} órfã(s)`}
                detalheRodape={`${biKanban.emExecucao} em Gemba · ${biKanban.emValidacao} em Validação`}
                icone="bi-kanban-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownKanban('abertas')}
              />
              <KpiCardBI
                titulo="Execução & Documentação"
                valor={`${biKanban.pctChecklists}%`}
                subtitulo={`${biKanban.checklistsConcluidos} de ${biKanban.totalChecklists} itens concluídos`}
                detalheRodape={`${biKanban.totalComentariosEquipe} comentários · ${biKanban.totalAnexos} anexos`}
                icone="bi-check2-square"
                corHex="#7c3aed"
                onClick={() => abrirDrilldownKanban('checklists')}
              />
              <KpiCardBI
                titulo="Risco, Prazo & Atrasos"
                valor={String(biKanban.atrasadas.length)}
                subtitulo={`${biKanban.urgentesAtivas.length} Urgente(s) · ${biKanban.vencendoHoje.length} vence(m) hoje`}
                detalheRodape={biKanban.atrasadas.length > 0 ? 'Exige tratativa prioritária' : '100% dentro do prazo'}
                icone={biKanban.atrasadas.length > 0 ? 'bi-exclamation-triangle-fill' : 'bi-shield-check'}
                corHex={biKanban.atrasadas.length > 0 ? '#dc2626' : '#16a34a'}
                onClick={() => abrirDrilldownKanban('atrasadas')}
              />
            </div>

            {/* BLOCO DEDICADO: DESEMPENHO DE ROTINAS (TAREFAS RECORRENTES) */}
            <div
              className="hc-bi-panel"
              style={{
                borderLeft: '4px solid #6366f1',
                background: 'linear-gradient(180deg, #ffffff 0%, #fafaff 100%)',
              }}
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
                        {modoPeriodo === 'month' ? `${MESES_ABV[mesSelecionado - 1]} / ${anoSelecionado}` : 'Todo o Histórico'}
                      </span>
                    </div>
                    <div className="hc-bi-panel-subtitle">
                      Histórico consolidado de check-ins da coluna ROTINAS: pontualidade de ciclo, volume executado e gargalos de recorrência
                    </div>
                  </div>
                </div>
                <div className="d-flex align-items-center gap-2 flex-wrap">
                  <span
                    className="badge rounded-pill px-2.5 py-1"
                    style={{
                      backgroundColor: '#f8fafc',
                      color: '#334155',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                    }}
                  >
                    <i className="bi bi-collection me-1 text-indigo-600" style={{ color: '#4f46e5' }}></i>
                    {biKanban.rotinasAtivasCount} rotina(s) ativa(s)
                  </span>
                  {biKanban.rotinasAtrasadasAgoraCount > 0 ? (
                    <span
                      className="badge rounded-pill px-2.5 py-1"
                      style={{
                        backgroundColor: '#fef2f2',
                        color: '#dc2626',
                        border: '1px solid #fecaca',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                      }}
                    >
                      <i className="bi bi-exclamation-triangle-fill me-1"></i>
                      {biKanban.rotinasAtrasadasAgoraCount} ciclo(s) vencido(s) hoje
                    </span>
                  ) : (
                    <span
                      className="badge rounded-pill px-2.5 py-1"
                      style={{
                        backgroundColor: '#f0fdf4',
                        color: '#15803d',
                        border: '1px solid #bbf7d0',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                      }}
                    >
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
                                ? '#64748b'
                                : biKanban.taxaPontualidadeRotinas >= 85
                                  ? '#16a34a'
                                  : biKanban.taxaPontualidadeRotinas >= 60
                                    ? '#d97706'
                                    : '#dc2626',
                          }}
                        >
                          {biKanban.taxaPontualidadeRotinas !== null ? `${biKanban.taxaPontualidadeRotinas}%` : '—'}
                        </span>
                        <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
                          ({biKanban.rotinasNoPrazo} / {biKanban.totalExecucoesRotina} no prazo)
                        </span>
                      </div>
                    </div>

                    <div className="progress mt-2" style={{ height: '8px', backgroundColor: '#e2e8f0', borderRadius: '999px' }}>
                      <div
                        className="progress-bar"
                        role="progressbar"
                        style={{
                          width: `${biKanban.taxaPontualidadeRotinas !== null ? biKanban.taxaPontualidadeRotinas : 0}%`,
                          backgroundColor:
                            (biKanban.taxaPontualidadeRotinas ?? 0) >= 85
                              ? '#16a34a'
                              : (biKanban.taxaPontualidadeRotinas ?? 0) >= 60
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
                        Total: {biKanban.totalExecucoesRotina} check-in(s)
                      </span>
                    </div>

                    <div className="row g-2 mt-1">
                      <div className="col-6">
                        <div
                          className="rounded-3 p-2"
                          style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}
                        >
                          <div className="d-flex align-items-center justify-content-between">
                            <span style={{ fontSize: '0.71rem', fontWeight: 700, color: '#166534' }}>
                              <i className="bi bi-check-circle-fill me-1"></i>No Prazo
                            </span>
                            <span className="tabular-nums fw-bold" style={{ fontSize: '1.15rem', color: '#15803d' }}>
                              {biKanban.rotinasNoPrazo}
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="col-6">
                        <div
                          className="rounded-3 p-2"
                          style={{ backgroundColor: '#fef2f2', border: '1px solid #fecaca' }}
                        >
                          <div className="d-flex align-items-center justify-content-between">
                            <span style={{ fontSize: '0.71rem', fontWeight: 700, color: '#991b1b' }}>
                              <i className="bi bi-clock-history me-1"></i>Com Atraso
                            </span>
                            <span className="tabular-nums fw-bold" style={{ fontSize: '1.15rem', color: '#dc2626' }}>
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
                        className="rounded-3 p-2.5 d-flex align-items-center gap-2"
                        style={{ backgroundColor: '#f8fafc', border: '1px dashed #cbd5e1', color: '#475569', fontSize: '0.76rem' }}
                      >
                        <i className="bi bi-shield-check text-success" style={{ fontSize: '1.05rem' }}></i>
                        <span>Nenhum atraso de rotina registrado no período selecionado.</span>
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
                                backgroundColor: '#dc2626',
                                color: '#ffffff',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                              }}
                            >
                              {g.atrasos} atraso(s) / {g.totalExecucoes}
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
              subtitulo={`Quantidade de demandas e subtarefas concluídas em cada mês por tipo de fluxo (${janelaEvolucao} meses)`}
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
                            : 'Throughput Mensal: Demandas Abertas vs Demandas Concluídas'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Volume de cards finalizados por categoria nos últimos ${janelaEvolucao} meses`
                            : `Volume de cards que entraram no fluxo vs entregas finalizadas nos últimos ${janelaEvolucao} meses`}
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
                          <span style={{ width: '10px', height: '10px', borderRadius: '3px', backgroundColor: '#2563eb', display: 'inline-block' }} /> Demandas Abertas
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
                          <Bar dataKey="DemandasAbertas" name="Demandas Abertas" fill="#2563eb" radius={[6, 6, 0, 0]} maxBarSize={38} />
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

                  {biKanban.tasksPrincipaisPeriodo.length === 0 ? (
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
                                {st.value} ({pct(st.value, biKanban.tasksPrincipaisPeriodo.length)}%)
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
                              <span style={{ color: '#2563eb' }}>{resp.ativas} ativa(s)</span>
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
                subtitulo={`${biGabaritos.totalUnidades} un. abertas · ${biGabaritos.todasAlteracoesPeriodo.length} intervenções`}
                detalheRodape={`${biGabaritos.emAndamentoGlobal.length} gabarito(s) em elaboração ativa`}
                icone="bi-tools"
                corHex="#2563eb"
                onClick={() => abrirDrilldownGabaritos('todos')}
              />
              <KpiCardBI
                titulo="Capital Imobilizado (CAPEX)"
                valor={formatBRLCompact(biGabaritos.capexTotal)}
                subtitulo={`Base: ${formatBRLCompact(biGabaritos.capexBase)} + Melh.: ${formatBRLCompact(biGabaritos.capexMelhorias)}`}
                detalheRodape={`Despesa Mnt.: ${formatBRLCompact(biGabaritos.custoManutencoesPeriodo)}`}
                icone="bi-cash-stack"
                corHex="#0d9488"
                onClick={() => abrirDrilldownGabaritos('capex')}
              />
              <KpiCardBI
                titulo="Horas de Engenharia"
                valor={`${biGabaritos.horasTotaisEngenharia.toFixed(1)}h`}
                subtitulo={`Equivalente M.O.: ${formatBRLCompact(biGabaritos.horasTotaisEngenharia * CUSTO_HORA_ENGENHARIA)}`}
                detalheRodape={`Proj: ${biGabaritos.horasProjeto.toFixed(0)}h · Cad: ${biGabaritos.horasCadastro.toFixed(0)}h · Mont: ${biGabaritos.horasMontagem.toFixed(0)}h`}
                icone="bi-stopwatch-fill"
                corHex="#0284c7"
                onClick={() => abrirDrilldownGabaritos('horas')}
              />
            </div>

            {/* MATRIZ MENSAL DE CONCLUSÕES POR SUBCATEGORIA (GABARITOS) */}
            <MatrizConclusaoMensal
              titulo="Fechamento Mensal de Conclusões — Gabaritos & Intervenções"
              subtitulo={`Quantidade efetivamente concluída em cada mês por porte dimensional e tipo de alteração (${janelaEvolucao} meses)`}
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
                            : 'Evolução de Investimento Imobilizado vs Manutenção'}
                        </div>
                        <div className="hc-bi-panel-subtitle">
                          {modoGrafico === 'conclusoes'
                            ? `Volume concluído nos últimos ${janelaEvolucao} meses pela data efetiva de finalização`
                            : `Histórico financeiro dos últimos ${janelaEvolucao} meses (CAPEX vs OPEX)`}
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
                    <div className="hc-bi-panel-subtitle">Status dos dispositivos analisados e concluídos no período</div>
                  </div>

                  {biGabaritos.escopoPeriodo.length === 0 ? (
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
                                {st.value} <span style={{ color: '#64748b', fontSize: '0.72rem' }}>({pct(st.value, biGabaritos.escopoPeriodo.length)}%)</span>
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
              {/* Esforço por Categoria de Hora + Porte Dimensional */}
              <div className="col-lg-5">
                <div className="hc-bi-panel h-100 justify-content-between">
                  <div>
                    <div className="hc-bi-panel-title mb-1">Composição de Horas & Porte Dimensional</div>
                    <div className="hc-bi-panel-subtitle mb-3">Divisão de esforço técnico (R$ 84,00/h) e concluídos por porte</div>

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
                    <div className="text-uppercase fw-bold mb-2" style={{ fontSize: '0.7rem', letterSpacing: '0.04em', color: '#475569' }}>
                      Concluídos vs Total por Porte Dimensional
                    </div>
                    <div className="row g-2">
                      {biGabaritos.porteDist.map(p => (
                        <div className="col-4" key={p.sigla}>
                          <div className="p-2 rounded-3 text-center tabular-nums" style={{ backgroundColor: '#f8fafc', border: '1px solid #cbd5e1' }}>
                            <div className="fw-bold" style={{ fontSize: '1.05rem', color: '#16a34a' }}>
                              {p.concluidos} <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 700 }}>/ {p.qtd}</span>
                            </div>
                            <div className="fw-bold text-truncate" style={{ fontSize: '0.71rem', color: '#334155' }}>Porte {p.sigla} concl.</div>
                          </div>
                        </div>
                      ))}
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
                      <div className="hc-bi-panel-subtitle">Ranking por valor consolidado (Base + Melhorias) e esforço aplicado</div>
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
                              {g.conjunto || 'Sem conjunto'} · Porte {g.tamanho || 'M'}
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
                subtitulo={`${biComprasOps.comprasConcluidasPeriodo.length} Compra(s) · ${biComprasOps.opsFinalizadasPeriodo.length} OP(s) finalizada(s)`}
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
                titulo="Demanda Aberta no Período"
                valor={String(biComprasOps.comprasFiltradas.length + biComprasOps.opsFiltradas.length)}
                subtitulo={`${biComprasOps.comprasFiltradas.length} Compra(s) · ${biComprasOps.opsFiltradas.length} OP(s) solicitada(s)`}
                detalheRodape={`${biComprasOps.comprasComOC.length} compra(s) com OC vinculada`}
                icone="bi-cart-check-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownComprasOps('compras')}
              />
              <KpiCardBI
                titulo="Alertas de SLA (> 5 dias)"
                valor={String(biComprasOps.totalAtrasosSLA)}
                subtitulo={`${biComprasOps.comprasAtrasadas.length} Compra(s) · ${biComprasOps.opsAtrasadas.length} OP(s) pendentes`}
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
                      Ciclo de Compras ({biComprasOps.comprasFiltradas.length} abertas · {biComprasOps.comprasConcluidasPeriodo.length} concluídas)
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
                      Ciclo de OPs ({biComprasOps.opsFiltradas.length} abertas · {biComprasOps.opsFinalizadasPeriodo.length} finalizadas)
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
                              {item.diasAberto} dia(s)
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
                subtitulo={`${biMelhorias.filtradas.length} aberta(s) no período`}
                detalheRodape={
                  modoPeriodo === 'month'
                    ? formatDeltaMes(biMelhorias.implementadas.length, biMelhorias.implementadasMesAnt, mesAnteriorInfo.label)
                    : `${biMelhorias.vinculadasAtivo.length} vinculada(s) a Gabaritos/Ativos`
                }
                icone="bi-check2-circle"
                corHex="#16a34a"
                onClick={() => abrirDrilldownMelhorias('implementadas')}
              />
              <KpiCardBI
                titulo="Economia Anual Efetivada"
                valor={formatBRLCompact(biMelhorias.economiaEfetivadaBruta)}
                subtitulo={`Custo de implem.: ${formatBRLCompact(biMelhorias.custoEfetivado)}`}
                detalheRodape="Apenas melhorias já Implementadas"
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
                subtitulo={`${biMelhorias.emPipeline.length} iniciativa(s) em Estudo / Andamento`}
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
                          title={cat.concluidas > 0 ? `Ver ${cat.concluidas} melhoria(s) implementada(s) em ${cat.name}` : undefined}
                        >
                          <div className="min-w-0 pe-2">
                            <div className="fw-bold text-truncate d-flex align-items-center gap-2" style={{ fontSize: '0.82rem', color: '#0f172a' }}>
                              <span style={{ width: '9px', height: '9px', borderRadius: '50%', backgroundColor: cat.color, flexShrink: 0 }} />
                              <span className="text-truncate">{cat.name}</span>
                            </div>
                            <div style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 600 }}>
                              <strong style={{ color: '#166534' }}>{cat.concluidas} implementada(s)</strong> · {cat.value} no escopo ({pct(cat.value, biMelhorias.escopoPeriodo.length)}%)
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
                              <strong style={{ color: '#166534' }}>{item.concluidas} impl.</strong> / {item.qtd} registrada(s)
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
                subtitulo={`${biInfra.emAndamento.length} projeto(s) em execução ativa`}
                detalheRodape={`Escopo analisado: ${biInfra.escopoPeriodo.length} projeto(s)`}
                icone="bi-buildings-fill"
                corHex="#2563eb"
                onClick={() => abrirDrilldownInfra('todos')}
              />
              <KpiCardBI
                titulo="Valor Total Imobilizado"
                valor={formatBRLCompact(biInfra.totalImobilizado)}
                subtitulo={`Mat.: ${formatBRLCompact(biInfra.totalMaterial)} + M.O.: ${formatBRLCompact(biInfra.totalMaoObra)}`}
                detalheRodape={`Ticket médio: ${formatBRLCompact(biInfra.escopoPeriodo.length ? biInfra.totalImobilizado / biInfra.escopoPeriodo.length : 0)}`}
                icone="bi-bank2"
                corHex="#0d9488"
                onClick={() => abrirDrilldownInfra('capex')}
              />
              <KpiCardBI
                titulo="Horas de Engenharia & Obra"
                valor={`${biInfra.horasTotais.toFixed(1)}h`}
                subtitulo={`Custo interno absorvido: ${formatBRLCompact(biInfra.totalMaoObra)}`}
                detalheRodape={`Proj: ${biInfra.horasProjTotal.toFixed(0)}h · Cad: ${biInfra.horasCadTotal.toFixed(0)}h · Exec: ${biInfra.horasExecTotal.toFixed(0)}h`}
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

                  {biInfra.escopoPeriodo.length === 0 ? (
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
                                {st.value} ({pct(st.value, biInfra.escopoPeriodo.length)}%)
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
                      Ver todos ({biInfra.ranking.length})
                    </button>
                  </div>

                  {biInfra.ranking.length === 0 ? (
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

                      {biInfra.ranking.slice(0, 5).map((p, idx) => (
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
        style={{ width: '100%', maxWidth: '1080px', maxHeight: '88vh', animation: 'slideDownControl 0.2s ease-out' }}
      >
        <div className="px-4 py-3 d-flex align-items-center justify-content-between bg-white flex-shrink-0" style={{ borderBottom: '1px solid #cbd5e1' }}>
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
                Visão comparativa de entregas concluídas mês a mês em Gabaritos, Compras, OPs, Melhorias e Infraestrutura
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

        <div className="p-4 flex-grow-1 overflow-auto custom-scrollbar" style={{ backgroundColor: '#f1f5f9' }}>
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
                  const valorImob = (Number(g.custo_base_total ?? g.valor_total) || 0) + (Number(g.custo_alteracoes_total) || 0);
                  todasLinhas.push({
                    id: `all-gab-${g.id}`,
                    codigo: g.referencia?.trim() || 'Sem ref.',
                    titulo: g.nome || 'Gabarito concluído',
                    subtitulo: `Módulo: Gabaritos · Porte ${g.tamanho || 'M'}`,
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
                    const custo = Number(a.custo_total_alteracao) || ((Number(a.mp_custo_transformacao) || 0) + (Number(a.horas) || 0) * CUSTO_HORA_ENGENHARIA);
                    todasLinhas.push({
                      id: `all-alt-${g.id}-${idx}`,
                      codigo: g.referencia?.trim() || `ID #${g.id}`,
                      titulo: a.motivo || 'Alteração concluída',
                      subtitulo: `Módulo: Gabaritos · ${a.revisao}`,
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

              melhorias.forEach(m => {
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
                subtitulo: 'Relação consolidada de Gabaritos, Alterações, Compras, OPs, Melhorias e Infraestrutura finalizados no mês',
                resumoBadge: `${todasLinhas.length} entrega(s)`,
                rotaModulo: infoModuloAtivo.rota,
                labelBotaoModulo: infoModuloAtivo.label,
                colunas: { codigo: 'Código / Ref.', titulo: 'Descrição & Módulo', categoria: 'Categoria', metrica: 'Valor / Ciclo' },
                linhas: todasLinhas,
              });
            }}
          />
        </div>

        <div
          className="px-4 py-3 d-flex align-items-center justify-content-between flex-shrink-0"
          style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #cbd5e1' }}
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
        className="card border-0 shadow-lg d-flex flex-column overflow-hidden bg-white rounded-4"
        style={{ width: '100%', maxWidth: '1040px', maxHeight: '88vh', animation: 'slideDownControl 0.2s ease-out' }}
      >
        {drilldown && (
          <>
            <div className="px-4 py-3 d-flex align-items-center justify-content-between bg-white flex-shrink-0" style={{ borderBottom: '1px solid #cbd5e1' }}>
              <div className="d-flex align-items-center gap-3 min-w-0">
                <div
                  className="d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '42px', height: '42px', borderRadius: '12px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', color: '#2563eb' }}
                >
                  <i className="bi bi-table fs-5"></i>
                </div>
                <div className="min-w-0">
                  <div className="d-flex align-items-center gap-2 flex-wrap">
                    <h5 className="mb-0 fw-bold text-truncate" style={{ color: '#0f172a', fontSize: '1.05rem' }}>
                      {drilldown.titulo}
                    </h5>
                    <span
                      className="badge rounded-pill px-2.5 py-1 fw-bold tabular-nums"
                      style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontSize: '0.73rem' }}
                    >
                      {drilldown.resumoBadge}
                    </span>
                  </div>
                  <div className="text-truncate" style={{ fontSize: '0.78rem', color: '#475569', fontWeight: 500 }}>
                    {drilldown.subtitulo}
                  </div>
                </div>
              </div>
              <button type="button" className="btn-close shadow-none ms-2" onClick={() => setDrilldown(null)} aria-label="Fechar"></button>
            </div>

            <div className="px-4 py-2.5 flex-shrink-0" style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
              <div className="position-relative">
                <i className="bi bi-search position-absolute" style={{ top: '50%', left: '14px', transform: 'translateY(-50%)', color: '#475569' }}></i>
                <input
                  type="text"
                  className="form-control shadow-none rounded-3"
                  placeholder="Filtrar registros desta listagem..."
                  style={{ paddingLeft: '40px', border: '1.5px solid #cbd5e1', color: '#0f172a', fontSize: '0.88rem', fontWeight: 500 }}
                  value={buscaDrilldown}
                  onChange={e => setBuscaDrilldown(e.target.value)}
                />
              </div>
            </div>

            <div className="p-4 flex-grow-1 overflow-auto custom-scrollbar" style={{ backgroundColor: '#f1f5f9' }}>
              {linhasDrilldownFiltradas.length === 0 ? (
                <div className="bg-white rounded-4 p-5 text-center" style={{ border: '1px solid #cbd5e1' }}>
                  <i className="bi bi-inbox fs-1" style={{ color: '#64748b' }}></i>
                  <h6 className="fw-bold mt-2 mb-1" style={{ color: '#0f172a' }}>Nenhum registro encontrado</h6>
                  <p className="small mb-0" style={{ color: '#475569' }}>Não há registros correspondentes ao filtro atual neste período.</p>
                </div>
              ) : (
                <div className="d-flex flex-column gap-2">
                  <div
                    className="hc-bi-drilldown-grid px-3 pb-1 text-uppercase"
                    style={{ fontSize: '0.7rem', fontWeight: 800, color: '#334155', letterSpacing: '0.04em' }}
                  >
                    <div>{drilldown.colunas.codigo}</div>
                    <div>{drilldown.colunas.titulo}</div>
                    <div>{drilldown.colunas.categoria}</div>
                    <div>{drilldown.colunas.metrica}</div>
                    <div className="text-center">Data</div>
                    <div className="text-center">Status</div>
                  </div>

                  {linhasDrilldownFiltradas.map(row => (
                    <div
                      key={row.id}
                      className="bg-white rounded-3 px-3 py-2.5 hc-bi-drilldown-grid"
                      style={{
                        border: '1px solid #cbd5e1',
                        borderLeft: `5px solid ${row.statusColor}`,
                        padding: '0.65rem 0.9rem',
                      }}
                    >
                      <div>
                        <button
                          type="button"
                          className="btn btn-sm p-0 border-0 bg-transparent text-start fw-bold tabular-nums text-truncate mw-100"
                          style={{ color: '#1d4ed8', fontSize: '0.82rem' }}
                          onClick={() => copiarCodigo(row.codigo)}
                          title="Clique para copiar"
                        >
                          {row.codigo} <i className="bi bi-copy ms-1" style={{ fontSize: '0.68rem', color: '#64748b' }}></i>
                        </button>
                      </div>
                      <div>
                        <div className="fw-bold text-truncate" style={{ fontSize: '0.86rem', color: '#0f172a' }} title={row.titulo}>
                          {row.titulo}
                        </div>
                        <div className="text-truncate" style={{ fontSize: '0.74rem', color: '#475569', fontWeight: 600 }} title={row.subtitulo}>
                          {row.subtitulo}
                        </div>
                      </div>
                      <div className="text-truncate fw-semibold" style={{ fontSize: '0.8rem', color: '#334155' }} title={row.categoria}>
                        {row.categoria}
                      </div>
                      <div className="tabular-nums">
                        <div className="fw-bold text-truncate" style={{ fontSize: '0.84rem', color: '#0f172a' }}>
                          {row.valorPrincipal}
                        </div>
                        {row.valorSecundario && (
                          <div className="text-truncate" style={{ fontSize: '0.72rem', color: '#475569', fontWeight: 600 }}>
                            {row.valorSecundario}
                          </div>
                        )}
                      </div>
                      <div className="text-center tabular-nums fw-semibold" style={{ fontSize: '0.78rem', color: '#475569' }}>
                        {row.data}
                      </div>
                      <div className="d-flex justify-content-center">
                        <span
                          className="badge rounded-pill px-2.5 py-1 fw-bold"
                          style={{ backgroundColor: row.statusColor, color: '#ffffff', fontSize: '0.72rem' }}
                        >
                          {row.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div
              className="px-4 py-3 d-flex align-items-center justify-content-between flex-shrink-0"
              style={{ backgroundColor: '#f8fafc', borderTop: '1px solid #cbd5e1' }}
            >
              <button
                type="button"
                className="btn bg-white px-3 py-1.5 rounded-3 fw-bold d-inline-flex align-items-center gap-2"
                style={{ border: '1px solid #cbd5e1', color: '#1d4ed8', fontSize: '0.82rem' }}
                onClick={() => {
                  const target = drilldown.rotaModulo;
                  setDrilldown(null);
                  navigate(target);
                }}
              >
                <span>{drilldown.labelBotaoModulo}</span>
                <i className="bi bi-box-arrow-up-right" style={{ fontSize: '0.72rem' }}></i>
              </button>

              <button
                type="button"
                className="btn btn-primary px-4 py-1.5 rounded-3 fw-bold shadow-sm"
                style={{ fontSize: '0.82rem' }}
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
