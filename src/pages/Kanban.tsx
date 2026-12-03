import React, { useState, useMemo, useRef, useEffect, useCallback } from "react";
import { useLocation, useNavigate } from 'react-router-dom';
import { createPortal } from "react-dom";
import toast from 'react-hot-toast';
import { useContextMenu, type ContextMenuItem } from '../components/ContextMenuContext';
import { SlidingTabs } from '../components/SlidingTabs';
import { AirbnbCalendar } from '../components/AirbnbCalendar';
import {

  useFloating,
  autoUpdate,
  offset,
  flip,
  shift,
  size,
  useDismiss,
  useInteractions,
} from "@floating-ui/react";

// =========================================================================
// 1. INFRAESTRUTURA: SMART POPOVER (PORTAL + DISMISS + FLOATING UI)
// =========================================================================
const SmartPopover = ({
  isOpen,
  onClose,
  trigger,
  children,
  matchWidth = false,
  fullWidthTrigger = false,
  placement = "bottom-start",
  zIndex = 9999,
}: {
  isOpen: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  matchWidth?: boolean;
  fullWidthTrigger?: boolean;
  placement?: any;
  zIndex?: number;
}) => {
  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: (open) => {
      if (!open) onClose();
    },
    placement: placement,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ padding: 16 }),
      shift({ padding: 16 }),
      size({
        padding: 20,
        apply({ rects, elements, availableHeight }) {
          Object.assign(elements.floating.style, {
            maxHeight: `${availableHeight}px`,
            display: 'flex',
            flexDirection: 'column',
            ...(matchWidth ? { width: `${rects.reference.width}px` } : {})
          });
        },
      }),
    ].filter(Boolean) as any,
  });

  const dismiss = useDismiss(context, { escapeKey: true, outsidePress: true });
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  return (
    <>
      <div
        ref={refs.setReference}
        {...getReferenceProps()}
        className={matchWidth || fullWidthTrigger ? "w-100" : ""}
        style={matchWidth || fullWidthTrigger ? { width: "100%" } : undefined}
      >
        {trigger}
      </div>
      {isOpen &&
        createPortal(
          <div
            ref={refs.setFloating}
            style={{ ...floatingStyles, zIndex }}
            {...getFloatingProps()}
          >
            {children}
          </div>,
          document.body,
        )}
    </>
  );
};

// =========================================================================
// 2. TIPAGENS, CONSTANTES E FUNÇÕES GLOBAIS
// =========================================================================
export interface User {
  id: string;
  name: string;
  avatarUrl: string;
  initials: string;
  role?: string;
  avatarColor?: string | null;
}
export interface Tag {
  id: string;
  label: string;
  color: string;
}
export interface ChecklistItem {
  id: string;
  title: string;
  completed: boolean;
  assignee?: User;
  priority?: string;
}
export interface Comment {
  id: string;
  userId?: string;
  user: string;
  initials?: string;
  avatarColor?: string | null;
  avatar: string;
  text: string;
  time: string;
  isSystem?: boolean;
  completionDate?: string;
  edited?: boolean;
  reactions?: string[];
  attachedFile?: Attachment;
}
export interface Attachment {
  id: string;
  name: string;
  size: string;
  url?: string;
}
export interface Column {
  id: string;
  title: string;
  color: string;
  wipLimit?: number;
}

export type RotinaFrequencia = "diaria" | "semanal" | "quinzenal" | "mensal";

export interface RotinaLogLocal {
  id: number | string;
  tarefa_id: string;
  tarefa_titulo: string;
  frequencia: RotinaFrequencia | string;
  usuario_id: string | null;
  usuario_nome: string;
  data_prevista: string;
  data_execucao: string;
  no_prazo: boolean;
  observacao?: string | null;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  columnId: string;
  priority: "Baixa" | "Média" | "Alta" | "Urgente";
  tag: "Processo" | "Dispositivo" | "Melhoria" | "Layout" | "Rotina";
  area: string;
  assignees: User[];
  startDate: string;
  dueDate: string;
  checklists: ChecklistItem[];
  comments: Comment[];
  attachments: Attachment[];
  originId?: string;
  approved?: boolean;
  parentId?: string;
  is_rotina?: boolean;
  frequencia?: RotinaFrequencia | null;
  proxima_execucao?: string | null;
}

const COLUMNS: Column[] = [
  { id: "rotinas", title: "Rotinas", color: "#6366f1" },
  { id: "backlog", title: "Backlog (Fila)", color: "#64748b" },
  { id: "execucao", title: "Execução (Gemba)", color: "#3b82f6", wipLimit: Infinity },
  { id: "validacao", title: "Validação", color: "#8b5cf6" },
  { id: "concluido", title: "Concluído", color: "#10b981" },
];

const FREQUENCIA_LABELS: Record<string, string> = {
  diaria: "Diária",
  semanal: "Semanal",
  quinzenal: "Quinzenal",
  mensal: "Mensal",
};

const formatarFrequenciaLabel = (freq?: string | null) => {
  if (!freq) return "Semanal";
  const key = freq.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return FREQUENCIA_LABELS[key] || freq;
};

const calcularProximaDataCiclo = (dataBaseStr: string, frequencia?: string | null): string => {
  const now = new Date();
  const hojeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const cleanBase = dataBaseStr ? dataBaseStr.split("T")[0] : hojeStr;
  const refStr = cleanBase >= hojeStr ? cleanBase : hojeStr;
  const [y, m, d] = refStr.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  const key = String(frequencia || "semanal").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

  if (key === "diaria") {
    dt.setDate(dt.getDate() + 1);
  } else if (key === "quinzenal") {
    dt.setDate(dt.getDate() + 15);
  } else if (key === "mensal") {
    dt.setMonth(dt.getMonth() + 1);
  } else {
    dt.setDate(dt.getDate() + 7);
  }

  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

const salvarLogRotinaStorage = (log: RotinaLogLocal) => {
  try {
    const raw = localStorage.getItem("agross_kanban_rotina_logs");
    const list: RotinaLogLocal[] = raw ? JSON.parse(raw) : [];
    const exists = list.some((item) => String(item.id) === String(log.id));
    const updated = exists ? list : [log, ...list];
    localStorage.setItem("agross_kanban_rotina_logs", JSON.stringify(updated.slice(0, 1000)));
  } catch {
    // ignore storage errors
  }
};

const meses = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];
const diasSemana = ["D", "S", "T", "Q", "Q", "S", "S"];

const formatarDataVisual = (dataStr: string) => {
  if (!dataStr) return "--/--/----";
  const cleanDate = dataStr.split("T")[0];
  const [ano, mes, dia] = cleanDate.split("-");
  return `${dia}/${mes}/${ano}`;
};

const safeDate = (dateStr: string) =>
  dateStr ? new Date(dateStr + "T00:00:00") : new Date();

const parseIsoDateLocal = (dateStr?: string | null): Date | undefined => {
  if (!dateStr) return undefined;
  const clean = String(dateStr).split("T")[0];
  const parts = clean.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return undefined;
  return new Date(parts[0], parts[1] - 1, parts[2]);
};

const formatDateToIsoLocal = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const obterHoraAtual = () => {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${d}/${m} às ${h}:${min}`;
};

const obterDataHoraLocalISO = () => {
  const now = new Date();
  return `${formatDateToIsoLocal(now)}T${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
};

const getPriorityIconColor = (prio?: string) => {
  switch (prio) {
    case "Urgente": return "#ef4444";
    case "Alta": return "#f59e0b";
    case "Média": return "#0ea5e9";
    default: return "#94a3b8";
  }
};

// -------------------------------------------------------------------------
// UTILITÁRIOS E COMPONENTES DE AVATAR (DESIGN SYSTEM PREMIUM)
// -------------------------------------------------------------------------
const AVATAR_GRADIENTS = [
  "linear-gradient(135deg, #6366f1 0%, #4338ca 100%)", // Indigo
  "linear-gradient(135deg, #10b981 0%, #047857 100%)", // Emerald
  "linear-gradient(135deg, #3b82f6 0%, #1d4ed8 100%)", // Blue
  "linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)", // Violet
  "linear-gradient(135deg, #f59e0b 0%, #b45309 100%)", // Amber
  "linear-gradient(135deg, #ec4899 0%, #be185d 100%)", // Pink
  "linear-gradient(135deg, #06b6d4 0%, #0e7490 100%)", // Cyan
  "linear-gradient(135deg, #f43f5e 0%, #be123c 100%)", // Rose
  "linear-gradient(135deg, #14b8a6 0%, #0f766e 100%)", // Teal
  "linear-gradient(135deg, #0284c7 0%, #0369a1 100%)", // Sky
];

const getUserGradient = (idOrName?: string) => {
  if (!idOrName) return AVATAR_GRADIENTS[0];
  let hash = 0;
  for (let i = 0; i < idOrName.length; i++) {
    hash = idOrName.charCodeAt(i) + ((hash << 5) - hash);
  }
  const index = Math.abs(hash) % AVATAR_GRADIENTS.length;
  return AVATAR_GRADIENTS[index];
};

const formatInitials = (initials?: string, name?: string) => {
  if (initials && initials.trim()) {
    const clean = initials.trim().toUpperCase();
    return clean.slice(0, 3);
  }
  if (name && name.trim()) {
    const parts = name.trim().split(/\s+/);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  return "U";
};

export const UserAvatar: React.FC<{
  user: User;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
  showTooltip?: boolean;
  onClick?: (e: React.MouseEvent) => void;
}> = ({ user, size = 28, className = "", style = {}, showTooltip = true, onClick }) => {
  const [imageError, setImageError] = useState(false);
  const [isHovered, setIsHovered] = useState(false);

  const customColor = useMemo(() => {
    if (user.avatarColor) return user.avatarColor;
    try {
      const saved = localStorage.getItem(`agross_user_profile_meta_${user.id}`);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed?.avatarColor) return parsed.avatarColor as string;
      }
    } catch {
      // ignore
    }
    return null;
  }, [user.id, user.avatarColor]);

  const gradient = useMemo(
    () => customColor || getUserGradient(user.id || user.name),
    [customColor, user.id, user.name]
  );
  const displayInitials = useMemo(() => formatInitials(user.initials, user.name), [user.initials, user.name]);

  const hasValidPhoto = Boolean(user.avatarUrl && !user.avatarUrl.includes("ui-avatars.com") && !imageError);
  const fontSize = size <= 22 ? "9px" : size <= 26 ? "10px" : size <= 32 ? "11px" : "12px";

  return (
    <div
      className={`board-avatar-wrapper position-relative ${className}`}
      style={{ display: "inline-flex", verticalAlign: "middle" }}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      onClick={onClick}
    >
      <div
        className="board-avatar shadow-sm position-relative d-flex align-items-center justify-content-center text-white"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "50%",
          background: gradient,
          border: "2px solid #ffffff",
          fontSize,
          fontWeight: 700,
          letterSpacing: "-0.2px",
          overflow: "hidden",
          userSelect: "none",
          flexShrink: 0,
          boxShadow: "0 1px 3px rgba(0,0,0,0.12), 0 1px 2px rgba(0,0,0,0.06)",
          transition: "transform 0.18s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.18s cubic-bezier(0.4, 0, 0.2, 1)",
          cursor: "pointer",
          ...style,
        }}
      >
        {hasValidPhoto ? (
          <img
            src={user.avatarUrl}
            alt={user.name}
            onError={() => setImageError(true)}
            style={{ width: "100%", height: "100%", objectFit: "cover" }}
          />
        ) : (
          <span style={{ textShadow: "0 1px 2px rgba(0,0,0,0.25)" }}>{displayInitials}</span>
        )}
      </div>

      {showTooltip && isHovered && (
        <div
          className="position-absolute shadow-lg d-flex align-items-center gap-2 avatar-tooltip-animate"
          style={{
            bottom: "calc(100% + 7px)",
            right: "0",
            backgroundColor: "#0f172a",
            color: "#f8fafc",
            padding: "5px 10px",
            borderRadius: "8px",
            whiteSpace: "nowrap",
            zIndex: 99999,
            pointerEvents: "none",
            boxShadow: "0 10px 20px -3px rgba(0, 0, 0, 0.3), 0 4px 6px -4px rgba(0, 0, 0, 0.2)",
            border: "1px solid rgba(255, 255, 255, 0.1)",
          }}
        >
          <div
            style={{
              width: "18px",
              height: "18px",
              borderRadius: "50%",
              background: gradient,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.55rem",
              fontWeight: 700,
              color: "#fff",
              flexShrink: 0,
            }}
          >
            {displayInitials}
          </div>
          <div className="d-flex flex-column" style={{ lineHeight: "1.15" }}>
            <span className="fw-bold" style={{ fontSize: "0.74rem" }}>
              {user.name}
            </span>
            <span className="text-white-50" style={{ fontSize: "0.62rem" }}>
              Responsável
            </span>
          </div>
          <div
            style={{
              position: "absolute",
              top: "100%",
              right: "10px",
              borderWidth: "5px",
              borderStyle: "solid",
              borderColor: "#0f172a transparent transparent transparent",
            }}
          />
        </div>
      )}
    </div>
  );
};

const resolveCommentAuthorUser = (
  c: Comment,
  allUsers: User[],
  fallbackLogged?: User
): User => {
  const byId =
    c.userId !== undefined && c.userId !== null && String(c.userId).trim() !== ""
      ? allUsers.find((u) => String(u.id) === String(c.userId))
      : undefined;
  const normAuthor = String(c.user || "").trim().toLowerCase();
  const byName =
    !byId && normAuthor
      ? allUsers.find(
          (u) =>
            String(u.name || "").trim().toLowerCase() === normAuthor ||
            String(u.initials || "").trim().toLowerCase() === normAuthor
        )
      : undefined;
  const matched =
    byId ||
    byName ||
    (fallbackLogged &&
    ((c.userId && String(fallbackLogged.id) === String(c.userId)) ||
      String(fallbackLogged.name || "").trim().toLowerCase() === normAuthor ||
      String(fallbackLogged.initials || "").trim().toLowerCase() === normAuthor)
      ? fallbackLogged
      : undefined);

  if (matched) {
    return {
      ...matched,
      avatarUrl: matched.avatarUrl || c.avatar || "",
    };
  }

  return {
    id: c.userId || c.user || "0",
    name: c.user || "Usuário",
    initials: c.initials || formatInitials(undefined, c.user || "U"),
    avatarUrl: c.avatar || "",
    avatarColor: c.avatarColor || null,
  };
};

const isCommentOwnedByUser = (c: Comment, currentUser: User): boolean => {
  if (c.isSystem) return false;
  if (c.userId !== undefined && c.userId !== null && String(c.userId).trim() !== "") {
    return String(c.userId) === String(currentUser.id);
  }
  const authorNorm = String(c.user || "").trim().toLowerCase();
  if (!authorNorm) return false;
  return (
    authorNorm === String(currentUser.name || "").trim().toLowerCase() ||
    authorNorm === String(currentUser.initials || "").trim().toLowerCase()
  );
};

export const AssigneeAvatarGroup: React.FC<{
  assignees: User[];
  maxVisible?: number;
  size?: number;
  onAssignClick?: (e: React.MouseEvent) => void;
  showEmpty?: boolean;
}> = ({ assignees, maxVisible = 3, size = 28, onAssignClick, showEmpty = true }) => {
  if (!assignees || assignees.length === 0) {
    if (!showEmpty) return null;
    return (
      <div
        className="board-avatar-unassigned d-flex align-items-center justify-content-center cursor-pointer transition-all shadow-sm"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: "50%",
          border: "1.5px dashed rgba(148, 163, 184, 0.45)",
          backgroundColor: "#f8fafc",
          color: "#94a3b8",
          transition: "all 0.2s ease",
        }}
        title="Sem responsável atribuído"
        onClick={onAssignClick}
      >
        <i className="bi bi-person text-secondary" style={{ fontSize: `${Math.round(size * 0.45)}px`, opacity: 0.7 }}></i>
      </div>
    );
  }

  const visible = assignees.slice(0, maxVisible);
  const remaining = assignees.length - maxVisible;

  return (
    <div className="d-flex align-items-center" style={{ paddingLeft: visible.length > 1 ? "4px" : "0", flexShrink: 0 }}>
      {visible.map((user, idx) => (
        <div
          key={user.id || idx}
          style={{
            marginLeft: idx > 0 ? "-8px" : "0",
            zIndex: visible.length - idx,
            transition: "transform 0.18s ease, z-index 0.18s ease",
          }}
          className="avatar-stack-item"
        >
          <UserAvatar user={user} size={size} />
        </div>
      ))}
      {remaining > 0 && (
        <div
          className="shadow-sm d-flex align-items-center justify-content-center text-secondary fw-bold"
          style={{
            width: `${size}px`,
            height: `${size}px`,
            borderRadius: "50%",
            backgroundColor: "#f1f5f9",
            border: "2px solid #ffffff",
            fontSize: "0.62rem",
            marginLeft: "-8px",
            zIndex: 0,
            boxShadow: "0 1px 3px rgba(0,0,0,0.1)",
          }}
          title={`+${remaining} outros responsáveis`}
        >
          +{remaining}
        </div>
      )}
    </div>
  );
};

// -------------------------------------------------------------------------
// Sanitização para Deep Compare Restrito (Regra 2)
// Extrai APENAS campos de dados puros, ignorando propriedades dinâmicas de UI
// (como isOpen, isEditing, isExpanded), referências de memória ou comentários.
// -------------------------------------------------------------------------
interface SanitizedSubtaskData {
  id: string;
  title: string;
  description: string;
  columnId: string;
  priority: string;
  tag: string;
  area: string;
  assigneeIds: string[];
  startDate: string;
  dueDate: string;
  parentId: string;
}

const extractSanitizedSubtask = (t: Partial<Task> | any): SanitizedSubtaskData => {
  return {
    id: String(t?.id || ""),
    title: String(t?.title || "").trim(),
    description: String(t?.description || "").trim(),
    columnId: String(t?.columnId || "backlog"),
    priority: String(t?.priority || "Média"),
    tag: String(t?.tag || "Rotina"),
    area: String(t?.area || "Engenharia"),
    assigneeIds: (t?.assignees || []).map((a: any) => String(a.id)).sort(),
    startDate: t?.startDate ? String(t.startDate).split("T")[0] : "",
    dueDate: t?.dueDate ? String(t.dueDate).split("T")[0] : "",
    parentId: String(t?.parentId || "")
  };
};

const extractSanitizedSubtasksList = (tasks: Task[]): SanitizedSubtaskData[] => {
  return (tasks || [])
    .map(extractSanitizedSubtask)
    .sort((a, b) => a.id.localeCompare(b.id));
};

interface SanitizedMainCardData {
  id: string;
  title: string;
  description: string;
  columnId: string;
  priority: string;
  tag: string;
  area: string;
  assigneeIds: string[];
  startDate: string;
  dueDate: string;
  is_rotina: boolean;
  frequencia: string;
  proxima_execucao: string;
  checklists: {
    id: string;
    title: string;
    completed: boolean;
    assigneeId: string | null;
    priority: string | null;
  }[];
  attachments: {
    id: string;
    name: string;
    url: string;
  }[];
}

const extractSanitizedMainCard = (t: Partial<Task> | any, descOverride?: string): SanitizedMainCardData => {
  const isRot = Boolean(t?.is_rotina) || t?.columnId === "rotinas";
  return {
    id: String(t?.id || ""),
    title: String(t?.title || "").trim(),
    description: String(descOverride !== undefined ? descOverride : (t?.description || "")).trim(),
    columnId: String(t?.columnId || "backlog"),
    priority: String(t?.priority || "Média"),
    tag: String(t?.tag || "Processo"),
    area: String(t?.area || "Engenharia").trim(),
    assigneeIds: (t?.assignees || []).map((a: any) => String(a?.id || a)).filter(Boolean).sort(),
    startDate: t?.startDate ? String(t.startDate).split("T")[0] : "",
    dueDate: t?.dueDate ? String(t.dueDate).split("T")[0] : "",
    is_rotina: isRot,
    frequencia: isRot ? String(t?.frequencia || "semanal") : "",
    proxima_execucao: isRot ? String(t?.proxima_execucao || t?.dueDate || "").split("T")[0] : "",
    checklists: (t?.checklists || []).map((c: any) => ({
      id: String(c.id || ""),
      title: String(c.title || "").trim(),
      completed: !!c.completed,
      assigneeId: c.assignee?.id ? String(c.assignee.id) : null,
      priority: c.priority ? String(c.priority) : null
    })).sort((a: any, b: any) => a.id.localeCompare(b.id)),
    attachments: (t?.attachments || []).map((a: any) => ({
      id: String(a?.id || ""),
      name: String(a?.name || "").trim(),
      url: String(a?.url || "").trim()
    })).sort((a: any, b: any) => a.id.localeCompare(b.id))
  };
};

// =========================================================================
// 2.5. COMPONENTE DE ITEM DE SUBTAREFA (DRAFT ISOLADO & UI PURA - REGRA 1 & 3)
// =========================================================================
interface SubtaskItemProps {
  subTask: Task;
  columns: Column[];
  loggedUser: User;
  isExpanded: boolean;
  onToggleExpand: () => void;
  isEditing: boolean;
  onStartEdit: () => void;
  onCancelEdit: () => void;
  onConfirmEdit: (subtaskId: string, updates: Partial<Task>) => void | Promise<void>;
  onDelete: (subtaskId: string) => void | Promise<void>;
  onOpenDetails: (subTask: Task) => void;
  onContextMenu: (e: React.MouseEvent, subTask: Task) => void;
  getPriorityIconColor: (priority?: string) => string;
  formatarDataVisual: (dataStr: string) => string;
}

const SubtaskItem: React.FC<SubtaskItemProps> = ({
  subTask,
  columns,
  loggedUser,
  isExpanded,
  onToggleExpand,
  isEditing,
  onStartEdit,
  onCancelEdit,
  onConfirmEdit,
  onDelete,
  onOpenDetails,
  onContextMenu,
  getPriorityIconColor,
  formatarDataVisual,
}) => {
  // Estado local isolado de rascunho (Regra 3)
  const [draftTitle, setDraftTitle] = useState(subTask.title || "");
  const [draftDesc, setDraftDesc] = useState(subTask.description || "");

  // Sincroniza rascunho quando o título/descrição externos mudam ou ao iniciar edição
  useEffect(() => {
    setDraftTitle(subTask.title || "");
    setDraftDesc(subTask.description || "");
  }, [subTask.title, subTask.description, isEditing]);

  const handleSaveTitle = () => {
    const trimmedTitle = draftTitle.trim();
    if (trimmedTitle && trimmedTitle !== subTask.title) {
      onConfirmEdit(subTask.id, { title: trimmedTitle });
    }
    onCancelEdit();
  };

  const handleSaveDesc = () => {
    const trimmedDesc = draftDesc.trim();
    if (trimmedDesc !== (subTask.description || "").trim()) {
      onConfirmEdit(subTask.id, { description: trimmedDesc });
    }
  };

  const subCol = columns.find((c) => c.id === subTask.columnId) || columns[0];

  return (
    <div
      className={`border rounded-3 transition-all ${isExpanded ? "border-primary border-opacity-50 bg-white shadow-sm" : "border-secondary border-opacity-10 bg-white hover-bg-light"
        }`}
    >
      {/* Linha Principal da Subtarefa */}
      <div
        className="d-flex align-items-center justify-content-between py-2 px-3 cursor-pointer group"
        onClick={(e) => {
          // Apenas altera variável de renderização (UI pura), sem tocar no estado de dados
          e.preventDefault();
          e.stopPropagation();
          onToggleExpand();
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onContextMenu(e, subTask);
        }}
      >
        <div
          className="d-flex align-items-center gap-3 pe-3"
          style={{ flex: "1 1 auto", minWidth: 0, wordBreak: "break-word", overflowWrap: "anywhere" }}
        >
          {/* Botão de Expandir/Recolher (UI isolada) */}
          <i
            className={`bi bi-chevron-${isExpanded ? "down" : "right"} text-muted transition-all`}
            style={{ fontSize: "0.75rem" }}
            title={isExpanded ? "Recolher detalhes" : "Abrir detalhes da subtarefa"}
          ></i>

          <div
            className="rounded-circle shadow-sm"
            style={{ width: "10px", height: "10px", backgroundColor: subCol.color, flexShrink: 0 }}
          ></div>

          {isEditing ? (
            <div className="d-flex align-items-center gap-2 w-100" onClick={(e) => e.stopPropagation()}>
              <input
                type="text"
                className="form-control form-control-sm py-1 px-2 fw-bold text-dark border-primary shadow-sm"
                style={{ fontSize: "0.9rem", height: "30px" }}
                value={draftTitle}
                autoFocus
                onChange={(e) => setDraftTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleSaveTitle();
                  } else if (e.key === "Escape") {
                    e.preventDefault();
                    setDraftTitle(subTask.title || "");
                    onCancelEdit();
                  }
                }}
              />
              <button
                type="button"
                className="btn btn-sm btn-success py-0 px-2 rounded"
                style={{ height: "30px" }}
                onClick={(e) => {
                  e.stopPropagation();
                  handleSaveTitle();
                }}
                title="Confirmar alteração"
              >
                <i className="bi bi-check-lg"></i>
              </button>
              <button
                type="button"
                className="btn btn-sm btn-light py-0 px-2 rounded border"
                style={{ height: "30px" }}
                onClick={(e) => {
                  e.stopPropagation();
                  setDraftTitle(subTask.title || "");
                  onCancelEdit();
                }}
                title="Cancelar"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>
          ) : (
            <div className="d-flex align-items-center gap-2" style={{ minWidth: 0 }}>
              <span
                className="fw-bold text-dark group-hover-text-primary transition-all"
                style={{ fontSize: "0.9rem", whiteSpace: "normal" }}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  onStartEdit();
                }}
                title="Duplo clique para renomear"
              >
                {subTask.title}
              </span>
              <i
                className="bi bi-pencil text-muted hover-text-primary transition-all cursor-pointer p-1"
                style={{ fontSize: "0.75rem", opacity: 0.6 }}
                title="Editar título"
                onClick={(e) => {
                  e.stopPropagation();
                  onStartEdit();
                }}
              ></i>
            </div>
          )}
        </div>

        {/* Metadados e Ações da Subtarefa */}
        <div className="d-flex align-items-center gap-3 flex-shrink-0" style={{ flex: "0 0 auto", fontSize: "0.75rem" }}>
          {subTask.dueDate && (
            <div className="d-flex align-items-center gap-1 text-muted" style={{ width: "80px" }}>
              <i className="bi bi-calendar-event"></i>
              <span className="text-truncate">{formatarDataVisual(subTask.dueDate)}</span>
            </div>
          )}

          <div
            className="d-flex align-items-center gap-1 text-muted cursor-pointer hover-bg-light px-1 py-0.5 rounded transition-all"
            style={{ width: "80px" }}
            onClick={(e) => {
              e.stopPropagation();
              const priorities: Task["priority"][] = ["Baixa", "Média", "Alta", "Urgente"];
              const nextIdx = (priorities.indexOf(subTask.priority) + 1) % priorities.length;
              onConfirmEdit(subTask.id, { priority: priorities[nextIdx] });
            }}
            title="Alternar prioridade"
          >
            <i className="bi bi-flag-fill" style={{ color: getPriorityIconColor(subTask.priority) }}></i>
            <span className="text-truncate">{subTask.priority}</span>
          </div>

          <div style={{ width: "65px", display: "flex", justifyContent: "flex-end" }}>
            <AssigneeAvatarGroup assignees={subTask.assignees} size={24} maxVisible={2} showEmpty={true} />
          </div>

          <div
            style={{ width: "95px", display: "flex", justifyContent: "flex-end" }}
            onClick={(e) => {
              e.stopPropagation();
              const currentIdx = columns.findIndex((c) => c.id === subTask.columnId);
              const nextCol = columns[(currentIdx + 1) % columns.length];
              onConfirmEdit(subTask.id, {
                columnId: nextCol.id,
                comments: [
                  ...subTask.comments,
                  {
                    id: String(Date.now()),
                    user: loggedUser.name,
                    avatar: loggedUser.avatarUrl,
                    text: `moveu a subtarefa para a coluna "${nextCol.title}"`,
                    time: obterHoraAtual(),
                    isSystem: true,
                  },
                ],
              });
            }}
            title="Alternar etapa"
          >
            <span className="badge bg-light border text-secondary px-2 py-1 text-truncate w-100 cursor-pointer hover-bg-primary hover-text-white transition-all">
              {subCol.title}
            </span>
          </div>

          {/* Botão para Abrir Detalhes Completos da Subtarefa */}
          <div
            className="d-flex align-items-center justify-content-center border-start ps-2 ms-1"
            title="Abrir card completo da subtarefa"
            onClick={(e) => {
              e.stopPropagation();
              onOpenDetails(subTask);
            }}
          >
            <i className="bi bi-arrows-angle-expand text-muted hover-text-primary cursor-pointer px-1 transition-all" style={{ fontSize: "0.8rem" }}></i>
          </div>

          <div className="d-flex align-items-center justify-content-center">
            <i
              className="bi bi-x text-muted hover-text-danger cursor-pointer px-1 transition-all fs-5"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(subTask.id);
              }}
              title="Excluir subtarefa"
            ></i>
          </div>
        </div>
      </div>

      {/* Painel Expandido de Detalhes da Subtarefa (Isolamento de UI) */}
      {isExpanded && (
        <div className="px-3 pb-3 pt-2 border-top bg-light rounded-bottom-3" style={{ fontSize: "0.85rem" }}>
          <div className="mb-2">
            <label className="text-muted small fw-bold text-uppercase d-block mb-1" style={{ fontSize: "0.68rem" }}>
              Descrição da Subtarefa
            </label>
            <textarea
              className="form-control form-control-sm border bg-white rounded-2"
              rows={2}
              placeholder="Adicionar detalhes ou instruções para esta subtarefa..."
              value={draftDesc}
              onChange={(e) => setDraftDesc(e.target.value)}
              onBlur={handleSaveDesc}
              style={{ fontSize: "0.82rem", resize: "vertical" }}
            />
          </div>

          <div className="d-flex justify-content-between align-items-center mt-2">
            <span className="text-muted" style={{ fontSize: "0.72rem" }}>
              <i className="bi bi-info-circle me-1"></i>
              Clique fora do campo para salvar a descrição automaticamente.
            </span>
            <button
              type="button"
              className="btn btn-sm btn-outline-primary d-flex align-items-center gap-1 py-1 px-2 fw-bold"
              style={{ fontSize: "0.75rem" }}
              onClick={(e) => {
                e.stopPropagation();
                onOpenDetails(subTask);
              }}
            >
              <i className="bi bi-box-arrow-up-right"></i> Abrir Detalhes Completos
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 3. COMPONENTE MODAL DE DETALHES DA TAREFA
// =========================================================================
const TaskModal = ({
  taskPath,
  onBack,
  task: incomingTask,
  onClose,
  onUpdate: globalUpdate,
  onDelete,
  columns,
  allUsers,
  showToast,
  onViewAttachment,
  loggedUser,
  tasks,
  onSelectTask,
  onCreateTask,
  initialSessionSubtasks,
  onSaveSessionSubtasks,
  onSyncComments,
}: {
  taskPath: Task[];
  onBack: () => void;
  task: Task;
  onClose: () => void;
  onUpdate: (updatedTask: Task) => Promise<void> | void;
  onDelete: (id: string) => Promise<void> | void;
  columns: Column[];
  allUsers: User[];
  showToast: any;
  onViewAttachment: (att: Attachment) => void;
  loggedUser: User;
  tasks: Task[];
  onSelectTask: (task: Task) => void;
  onCreateTask: (task: Task) => Promise<void> | void;
  initialSessionSubtasks?: Task[];
  onSaveSessionSubtasks?: (taskId: string, subtasks: Task[]) => void;
  onSyncComments?: (taskId: string, comments: Comment[]) => void;
}) => {

  const [task, setTask] = useState<Task>(incomingTask);
  const [showConfirmClose, setShowConfirmClose] = useState(false);
  const [pendingCloseAction, setPendingCloseAction] = useState<"close" | "back" | "breadcrumb" | null>(null);
  const [pendingBreadcrumbTask, setPendingBreadcrumbTask] = useState<Task | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isUploadingFile, setIsUploadingFile] = useState(false);
  const [isDragOverAttachments, setIsDragOverAttachments] = useState(false);

  const [isActivityOpen] = useState(true);
  const [newChecklistTitle, setNewChecklistTitle] = useState("");
  const [newChecklistAssignee, setNewChecklistAssignee] = useState<User | undefined>(undefined);
  const [newChecklistPriority, setNewChecklistPriority] = useState<string>("Baixa");
  const [openNewSubAssigneePop, setOpenNewSubAssigneePop] = useState(false);
  const [openNewSubPriorityPop, setOpenNewSubPriorityPop] = useState(false);

  const [dropdownStatus, setDropdownStatus] = useState(false);
  const [dropdownAssignee, setDropdownAssignee] = useState(false);
  const [dropdownPriority, setDropdownPriority] = useState(false);
  const [dropdownTag, setDropdownTag] = useState(false);

  const [openChecklistAssignee, setOpenChecklistAssignee] = useState<string | null>(
    null,
  );
  const [openChecklistPriority, setOpenChecklistPriority] = useState<string | null>(
    null,
  );

  const [newComment, setNewComment] = useState("");
  const [isFullScreen] = useState(true);
  const [showClosedChecklists, setShowClosedChecklists] = useState(false);

  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; subTaskId: string } | null>(null);

  // 1. Initial snapshot (Deep clone)
  const [initialSubtasks, setInitialSubtasks] = useState<Task[]>(() => {
    if (initialSessionSubtasks) {
      return JSON.parse(JSON.stringify(initialSessionSubtasks));
    }
    const fromTasks = tasks.filter(t => t.parentId === incomingTask.id);
    return JSON.parse(JSON.stringify(fromTasks));
  });

  // 2. Current subtasks state (Strictly managed inside the card modal)
  const [currentSubtasks, setCurrentSubtasks] = useState<Task[]>(() => {
    const fromTasks = tasks.filter(t => t.parentId === incomingTask.id);
    return JSON.parse(JSON.stringify(fromTasks));
  });

  // 3. Draft states (Isolamento de Estado de Rascunho)
  const [newSubtaskDraft, setNewSubtaskDraft] = useState("");

  // Estados isolados exclusivamente para a interface (Regra 1 - Crucial)
  // O rastreador isDirty/hasUnsavedChanges NUNCA observa estes estados!
  const [expandedTaskIds, setExpandedTaskIds] = useState<string[]>([]);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);

  const handleToggleExpandSubtask = (subtaskId: string) => {
    setExpandedTaskIds(prev =>
      prev.includes(subtaskId) ? prev.filter(id => id !== subtaskId) : [...prev, subtaskId]
    );
  };

  // Imutabilidade Estrita nas Subtarefas com Persistência Imediata (Regra 1)
  const handleAddSubtask = async (newSubtask: Task) => {
    setCurrentSubtasks(prev => [...prev, { ...newSubtask }]);
    setInitialSubtasks(prev => [...prev, { ...newSubtask }]);
    await onCreateTask(newSubtask);
    if (onSaveSessionSubtasks) {
      onSaveSessionSubtasks(task.id, [...currentSubtasks, newSubtask]);
    }
  };

  const handleEditSubtask = async (subtaskId: string, editedData: Partial<Task>) => {
    let updatedObj: Task | null = null;
    setCurrentSubtasks(prev =>
      prev.map(item => {
        if (item.id === subtaskId) {
          updatedObj = { ...item, ...editedData };
          return updatedObj;
        }
        return item;
      })
    );
    setInitialSubtasks(prev =>
      prev.map(item => (item.id === subtaskId ? { ...item, ...editedData } : item))
    );

    if (updatedObj) {
      await globalUpdate(updatedObj);
      if (onSaveSessionSubtasks) {
        onSaveSessionSubtasks(
          task.id,
          currentSubtasks.map(item => (item.id === subtaskId ? { ...item, ...editedData } : item))
        );
      }
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    setCurrentSubtasks(prev => prev.filter(item => item.id !== subtaskId));
    setInitialSubtasks(prev => prev.filter(item => item.id !== subtaskId));
    await onDelete(subtaskId);
    if (onSaveSessionSubtasks) {
      onSaveSessionSubtasks(task.id, currentSubtasks.filter(item => item.id !== subtaskId));
    }
  };

  // Confirmação de Nova Subtarefa: apenas ao teclar Enter ou clicar em "Adicionar" (Regra 3)
  const handleConfirmAddSubtask = async () => {
    const val = newSubtaskDraft.trim();
    if (!val) return;
    const newSub: Task = {
      id: 'sub-' + Date.now(),
      title: val,
      description: '',
      columnId: 'backlog',
      priority: 'Média',
      tag: 'Rotina',
      area: 'Engenharia',
      assignees: [],
      startDate: new Date().toISOString().split("T")[0],
      dueDate: '',
      checklists: [],
      comments: [{
        id: String(Date.now()),
        user: loggedUser.name,
        avatar: loggedUser.avatarUrl,
        text: `criou a subtarefa "${val}"`,
        time: obterHoraAtual(),
        isSystem: true
      }],
      attachments: [],
      parentId: task.id
    };
    setNewSubtaskDraft("");
    await handleAddSubtask(newSub);
  };

  useEffect(() => {
    const handleClick = () => setContextMenu(null);
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, []);

  const breadcrumb = taskPath;

  const historyEndRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "auto" });
    }
  }, []);

  useEffect(() => {
    if (task.comments.length > prevCommentsLength.current) {
      if (chatEndRef.current) {
        chatEndRef.current.scrollIntoView({ behavior: "smooth" });
      }
    }
    prevCommentsLength.current = task.comments.length;
  }, [task.comments]);

  useEffect(() => {
    if (showHistoryModal && historyEndRef.current) {
      setTimeout(() => {
        historyEndRef.current?.scrollIntoView({ behavior: "auto" });
      }, 10);
    }
  }, [showHistoryModal, task.comments.length]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (titleRef.current) {
      titleRef.current.style.height = "auto";
      titleRef.current.style.height = titleRef.current.scrollHeight + "px";
    }
  }, [task.title, isFullScreen]);

  const chatEndRef = useRef<HTMLDivElement>(null);
  const prevCommentsLength = useRef(task.comments.length);

  const logActivity = (actionText: string): Comment => ({
    id: String(Date.now() + Math.random()),
    user: loggedUser.name,
    avatar: loggedUser.avatarUrl,
    text: actionText,
    time: obterHoraAtual(),
    isSystem: true
  });

  const handleDuplicateChecklist = (sub: ChecklistItem) => {
    const duplicated: ChecklistItem = {
      id: String(Date.now()),
      title: sub.title,
      completed: false,
      assignee: sub.assignee,
      priority: sub.priority
    };

    onUpdate({
      ...task,
      checklists: [...task.checklists, duplicated],
      comments: [...task.comments, logActivity(`duplicou a subtarefa "${sub.title}"`)]
    });
  };

  const [localDesc, setLocalDesc] = useState(task.description);

  useEffect(() => {
    setLocalDesc(task.description);
  }, [task.id, task.description]);

  // Sanitização na Comparação (Deep Compare Restrito - Regra 2)
  // Compara APENAS campos de dados puros (id, title, status, description, assignees, dates),
  // ignorando completamente flags de interface (isOpen, isEditing, isExpanded), comentários e lixo de memória.
  const hasSubtasksChanged = useMemo(() => {
    const initList = extractSanitizedSubtasksList(initialSubtasks);
    const currList = extractSanitizedSubtasksList(currentSubtasks);
    return JSON.stringify(initList) !== JSON.stringify(currList);
  }, [initialSubtasks, currentSubtasks]);

  const hasMainCardChange = useMemo(() => {
    const initCard = extractSanitizedMainCard(incomingTask);
    const currCard = extractSanitizedMainCard(task, localDesc);
    return JSON.stringify(initCard) !== JSON.stringify(currCard);
  }, [incomingTask, task, localDesc]);

  const hasAnyChange = hasMainCardChange || hasSubtasksChanged;
  const hasUnsavedChanges = hasAnyChange;

  const subtasksChanges = useMemo(() => {
    if (!hasSubtasksChanged) return [];
    const changes: string[] = [];
    const initialMap = new Map(initialSubtasks.map(s => [s.id, s]));
    const currentMap = new Map(currentSubtasks.map(s => [s.id, s]));

    // Adições
    for (const sub of currentSubtasks) {
      if (!initialMap.has(sub.id)) {
        changes.push(`Subtarefa adicionada: "${sub.title || 'Sem título'}"`);
      }
    }

    // Exclusões
    for (const initSub of initialSubtasks) {
      if (!currentMap.has(initSub.id)) {
        changes.push(`Subtarefa excluída: "${initSub.title || 'Sem título'}"`);
      }
    }

    // Modificações
    for (const sub of currentSubtasks) {
      const initSub = initialMap.get(sub.id);
      if (initSub) {
        if ((sub.title || "").trim() !== (initSub.title || "").trim()) {
          changes.push(`Título da subtarefa alterado: "${sub.title}"`);
        }
        if (sub.columnId !== initSub.columnId) {
          const colTitle = columns.find(c => c.id === sub.columnId)?.title || sub.columnId;
          changes.push(`Status da subtarefa "${sub.title}": movido para ${colTitle}`);
        }
        if (sub.priority !== initSub.priority) {
          changes.push(`Prioridade da subtarefa "${sub.title}": ${initSub.priority} -> ${sub.priority}`);
        }
        const subAssignees = JSON.stringify(sub.assignees?.map(a => a.id).sort() || []);
        const initAssignees = JSON.stringify(initSub.assignees?.map(a => a.id).sort() || []);
        if (subAssignees !== initAssignees) {
          changes.push(`Responsáveis da subtarefa "${sub.title}" alterados`);
        }
      }
    }

    if (changes.length === 0 && hasSubtasksChanged) {
      changes.push("Subtarefas modificadas");
    }

    return changes;
  }, [hasSubtasksChanged, initialSubtasks, currentSubtasks, columns]);

  const currentChanges = useMemo(() => {
    const changes: string[] = [];
    const initDesc = (incomingTask?.description || "").trim();
    const currDesc = (localDesc || "").trim();
    if (initDesc !== currDesc) {
      changes.push("Descrição detalhada modificada");
    }

    const initTitle = (incomingTask?.title || "").trim();
    const currTitle = (task?.title || "").trim();
    if (initTitle !== currTitle) {
      changes.push(`Título alterado para "${task.title || 'Sem título'}"`);
    }

    if (incomingTask.columnId !== task.columnId) {
      const oldCol = columns.find(c => c.id === incomingTask.columnId)?.title || incomingTask.columnId;
      const newCol = columns.find(c => c.id === task.columnId)?.title || task.columnId;
      changes.push(`Status alterado: de "${oldCol}" para "${newCol}"`);
    }

    if (incomingTask.priority !== task.priority) {
      changes.push(`Prioridade: de "${incomingTask.priority}" para "${task.priority}"`);
    }

    if (incomingTask.tag !== task.tag) {
      changes.push(`Categoria: de "${incomingTask.tag}" para "${task.tag}"`);
    }

    if ((incomingTask.area || "").trim() !== (task.area || "").trim()) {
      changes.push(`Área alterada: "${task.area || 'Nenhuma'}"`);
    }

    const initStart = incomingTask.startDate ? String(incomingTask.startDate).split("T")[0] : "";
    const currStart = task.startDate ? String(task.startDate).split("T")[0] : "";
    if (initStart !== currStart) {
      changes.push(`Data de início: ${currStart ? currStart.split('-').reverse().join('/') : 'removida'}`);
    }

    const initDue = incomingTask.dueDate ? String(incomingTask.dueDate).split("T")[0] : "";
    const currDue = task.dueDate ? String(task.dueDate).split("T")[0] : "";
    if (initDue !== currDue) {
      changes.push(`Data de vencimento: ${currDue ? currDue.split('-').reverse().join('/') : 'removida'}`);
    }

    const initAssigneeIds = (incomingTask.assignees || []).map((a: any) => String(a?.id || a)).filter(Boolean).sort();
    const currAssigneeIds = (task.assignees || []).map((a: any) => String(a?.id || a)).filter(Boolean).sort();
    if (JSON.stringify(initAssigneeIds) !== JSON.stringify(currAssigneeIds)) {
      changes.push(`Responsáveis da tarefa alterados (${task.assignees.length} selecionado(s))`);
    }

    // Checklists
    const initChecklists = incomingTask.checklists || [];
    const currChecklists = task.checklists || [];
    if (currChecklists.length > initChecklists.length) {
      changes.push(`${currChecklists.length - initChecklists.length} novo(s) item(ns) de checklist`);
    } else if (currChecklists.length < initChecklists.length) {
      changes.push(`${initChecklists.length - currChecklists.length} item(ns) de checklist removido(s)`);
    } else {
      const initMap = new Map(initChecklists.map(c => [c.id, c]));
      let modifiedCount = 0;
      for (const curr of currChecklists) {
        const init = initMap.get(curr.id);
        if (init && (
          init.title.trim() !== curr.title.trim() ||
          init.completed !== curr.completed ||
          init.assignee?.id !== curr.assignee?.id ||
          init.priority !== curr.priority
        )) {
          modifiedCount++;
        }
      }
      if (modifiedCount > 0) {
        changes.push(`${modifiedCount} item(ns) de checklist modificado(s)`);
      }
    }

    // Anexos
    const initAtts = incomingTask.attachments || [];
    const currAtts = task.attachments || [];
    const initAttIds = new Set(initAtts.map(a => a.id));
    const currAttIds = new Set(currAtts.map(a => a.id));

    const addedAtts = currAtts.filter(a => !initAttIds.has(a.id));
    const removedAtts = initAtts.filter(a => !currAttIds.has(a.id));

    if (addedAtts.length > 0) {
      for (const a of addedAtts) {
        changes.push(`Arquivo anexado: "${a.name}"`);
      }
    }
    if (removedAtts.length > 0) {
      for (const a of removedAtts) {
        changes.push(`Arquivo removido: "${a.name}"`);
      }
    }

    // Subtarefas
    changes.push(...subtasksChanges);

    // Safety fallback: se hasAnyChange for true, nunca deixa a lista vazia
    if (changes.length === 0 && (hasMainCardChange || hasSubtasksChanged)) {
      changes.push("Modificações nos dados da tarefa");
    }

    return changes;
  }, [incomingTask, localDesc, task, columns, subtasksChanges, hasMainCardChange, hasSubtasksChanged]);

  useEffect(() => {
    if (!hasAnyChange) {
      setTask(incomingTask);
    }
  }, [incomingTask, hasAnyChange]);

  const [openCommentMenuId, setOpenCommentMenuId] = useState<string | null>(null);
  const [commentContextMenu, setCommentContextMenu] = useState<{ x: number; y: number; commentId: string } | null>(null);
  const [hoveredCommentMenuOpt, setHoveredCommentMenuOpt] = useState<string | null>(null);
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingCommentText, setEditingCommentText] = useState("");
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [isSavingCommentAction, setIsSavingCommentAction] = useState(false);

  // Tecla Escape para fechar fluxos inline de comentário, alerta de confirmação ou modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (commentContextMenu) {
          setCommentContextMenu(null);
          return;
        }
        if (openCommentMenuId) {
          setOpenCommentMenuId(null);
          return;
        }
        if (editingCommentId) {
          setEditingCommentId(null);
          setEditingCommentText("");
          return;
        }
        if (deletingCommentId) {
          setDeletingCommentId(null);
          return;
        }
        if (showConfirmClose) {
          setShowConfirmClose(false);
        } else {
          handleCloseAttempt();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [showConfirmClose, hasUnsavedChanges, commentContextMenu, openCommentMenuId, editingCommentId, deletingCommentId]);

  const onUpdate = (updatedTask: Task) => {
    if (updatedTask.id === task.id) {
      setTask(updatedTask);
    } else {
      globalUpdate(updatedTask);
    }
  };

  const handleSaveAll = async (): Promise<boolean> => {
    setIsSaving(true);
    try {
      // 1. Atualizar tarefa principal com a descrição local e anexos
      const taskToSave: Task = { ...task, description: localDesc };
      await globalUpdate(taskToSave);
      setTask(taskToSave);

      // 2. Persistir alterações pendentes nas subtarefas (garantia contra desincronização)
      const initialMap = new Map(initialSubtasks.map(s => [s.id, s]));
      const currentMap = new Map(currentSubtasks.map(s => [s.id, s]));

      // Adicionadas pendentes
      for (const sub of currentSubtasks) {
        if (!initialMap.has(sub.id)) {
          await onCreateTask(sub);
        }
      }

      // Deletadas pendentes
      for (const initSub of initialSubtasks) {
        if (!currentMap.has(initSub.id)) {
          await onDelete(initSub.id);
        }
      }

      // Modificadas pendentes
      for (const sub of currentSubtasks) {
        const initSub = initialMap.get(sub.id);
        if (initSub && JSON.stringify(extractSanitizedSubtask(sub)) !== JSON.stringify(extractSanitizedSubtask(initSub))) {
          await globalUpdate(sub);
        }
      }

      // 3. Atualizar snapshot inicial
      const newSnapshot = JSON.parse(JSON.stringify(currentSubtasks));
      setInitialSubtasks(newSnapshot);
      if (onSaveSessionSubtasks) {
        onSaveSessionSubtasks(task.id, newSnapshot);
      }
      showToast("Sucesso", "Alterações salvas com sucesso.", "success");
      return true;
    } catch (error) {
      console.error("Erro ao salvar tarefa:", error);
      showToast("Erro", "Falha ao salvar alterações no banco de dados.", "danger");
      return false;
    } finally {
      setIsSaving(false);
    }
  };

  const handleDiscardAll = () => {
    // Se foram anexados arquivos novos durante a sessão que estão sendo descartados,
    // deletar os arquivos físicos temporários do servidor
    const initAttUrls = new Set((incomingTask.attachments || []).map(a => a.url).filter(Boolean));
    for (const att of task.attachments || []) {
      if (att.url && !initAttUrls.has(att.url)) {
        try {
          const urlParts = att.url.split('/');
          const filename = decodeURIComponent(urlParts[urlParts.length - 1]);
          fetch(`http://localhost:3000/api/upload/${filename}`, { method: 'DELETE' }).catch(() => { });
        } catch (e) {
          // ignore
        }
      }
    }

    // Reverter campos principais locais
    setLocalDesc(incomingTask.description || "");
    setTask(incomingTask);

    // Reverter subtarefas para o snapshot inicial
    setCurrentSubtasks(JSON.parse(JSON.stringify(initialSubtasks)));

    // Reverter subtarefas modificadas no estado global
    for (const initSub of initialSubtasks) {
      const globalSub = tasks.find(t => t.id === initSub.id);
      if (globalSub && JSON.stringify(globalSub) !== JSON.stringify(initSub)) {
        globalUpdate(initSub);
      }
    }

    // Limpar drafts e estados de UI
    setNewSubtaskDraft("");
    setEditingTaskId(null);
    setExpandedTaskIds([]);
    showToast("Aviso", "Alterações descartadas.", "info");
  };

  const handleCloseAttempt = (e?: any) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (hasUnsavedChanges) {
      setPendingCloseAction("close");
      setShowConfirmClose(true);
    } else {
      onClose();
    }
  };

  const handleBackAttempt = (e?: any) => {
    if (e && e.stopPropagation) e.stopPropagation();
    if (hasUnsavedChanges) {
      setPendingCloseAction("back");
      setShowConfirmClose(true);
    } else {
      onBack();
    }
  };

  const handleBreadcrumbAttempt = (b: Task) => {
    if (hasUnsavedChanges) {
      setPendingCloseAction("breadcrumb");
      setPendingBreadcrumbTask(b);
      setShowConfirmClose(true);
    } else {
      onSelectTask(b);
    }
  };

  const executePendingAction = async (save: boolean) => {
    if (save) {
      const success = await handleSaveAll();
      if (!success) {
        return; // Mantém o modal aberto para o usuário tentar novamente caso dê erro
      }
    } else {
      handleDiscardAll();
    }
    setShowConfirmClose(false);
    if (pendingCloseAction === "close") onClose();
    if (pendingCloseAction === "back") onBack();
    if (pendingCloseAction === "breadcrumb" && pendingBreadcrumbTask) onSelectTask(pendingBreadcrumbTask);
  };

  const [openStartDatePicker, setOpenStartDatePicker] = useState(false);
  const [openDueDatePicker, setOpenDueDatePicker] = useState(false);
  const [openRotinaDatePicker, setOpenRotinaDatePicker] = useState(false);
  const [calendarViewStart, setCalendarViewStart] = useState(
    safeDate(task.startDate),
  );
  const [calendarViewDue, setCalendarViewDue] = useState(
    safeDate(task.dueDate),
  );

  const openChecklists = task.checklists.filter((s) => !s.completed);
  const closedChecklists = task.checklists.filter((s) => s.completed);
  const subtasks = currentSubtasks;
  const progressPercent =
    subtasks.length === 0
      ? 0
      : Math.round(
        (subtasks.filter((s) => s.columnId === "concluido").length /
          subtasks.length) *
        100,
      );

  const renderCalendar = (type: "start" | "due") => {
    const calendarView = type === "start" ? calendarViewStart : calendarViewDue;
    const setCalendarView =
      type === "start" ? setCalendarViewStart : setCalendarViewDue;
    const selectedDateStr = type === "start" ? task.startDate : task.dueDate;

    const year = calendarView.getFullYear();
    const month = calendarView.getMonth();
    const daysCount = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();

    const days = [];
    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`}></div>);
    }
    for (let d = 1; d <= daysCount; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isSelected = selectedDateStr === dateStr;
      days.push(
        <div
          key={`day-${d}`}
          className="d-flex justify-content-center align-items-center"
          style={{ height: "36px" }}
        >
          <button
            type="button"
            className={`btn btn-sm rounded-circle fw-bold transition-all ${isSelected ? "bg-primary text-white shadow-sm" : "bg-transparent text-secondary hover-bg-light"}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              if (type === "start") {
                onUpdate({
                  ...task,
                  startDate: dateStr,
                  comments: [...task.comments, logActivity(`definiu a data de início para ${formatarDataVisual(dateStr)}`)]
                });
                setOpenStartDatePicker(false);
              } else {
                onUpdate({
                  ...task,
                  dueDate: dateStr,
                  comments: [...task.comments, logActivity(`definiu o prazo de conclusão para ${formatarDataVisual(dateStr)}`)]
                });
                setOpenDueDatePicker(false);
              }
            }}
            style={{
              width: "32px",
              height: "32px",
              padding: 0,
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {d}
          </button>
        </div>,
      );
    }

    return (
      <div
        className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3"
        style={{ width: "280px", animation: "slideDownControl 0.2s ease-out" }}
      >
        <div className="d-flex justify-content-between align-items-center mb-3">
          <button
            type="button"
            className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light"
            style={{ width: "32px", height: "32px", background: "transparent" }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCalendarView(new Date(year, month - 1, 1));
            }}
          >
            <i className="bi bi-chevron-left small"></i>
          </button>
          <span className="fw-bold fs-6 text-dark text-capitalize">
            {meses[month]} {year}
          </span>
          <button
            type="button"
            className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light"
            style={{ width: "32px", height: "32px", background: "transparent" }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCalendarView(new Date(year, month + 1, 1));
            }}
          >
            <i className="bi bi-chevron-right small"></i>
          </button>
        </div>
        <div
          className="d-grid"
          style={{
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: "4px",
            marginBottom: "8px",
          }}
        >
          {diasSemana.map((d, i) => (
            <div
              key={`dw-${i}`}
              className="text-center text-dark fw-bold"
              style={{ fontSize: "0.8rem" }}
            >
              {d}
            </div>
          ))}
        </div>
        <div
          className="d-grid"
          style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: "4px" }}
        >
          {days}
        </div>
      </div>
    );
  };

  const handleUpdateChecklist = (subId: string, updates: Partial<ChecklistItem>, logMsg?: string) => {
    onUpdate({
      ...task,
      checklists: task.checklists.map((s) =>
        s.id === subId ? { ...s, ...updates } : s,
      ),
      comments: logMsg ? [...task.comments, logActivity(logMsg)] : task.comments
    });
  };

  const handleRemoveAttachment = (attId: string, e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();

    const attToRemove = task.attachments.find((a) => a.id === attId);
    if (!attToRemove) return;

    const updatedAttachments = task.attachments.filter((a) => a.id !== attId);

    const updatedComments = task.comments.map(c => {
      if (c.attachedFile?.id === attId) {
        return { ...c, attachedFile: undefined, text: `anexou um documento (Arquivo Excluído 🗑️)` };
      }
      return c;
    });

    const deleteLog: Comment = {
      id: String(Date.now() + Math.random()),
      user: loggedUser.name,
      avatar: loggedUser.avatarUrl,
      text: `removeu o anexo "${attToRemove.name}"`,
      time: obterHoraAtual(),
      isSystem: true
    };

    onUpdate({
      ...task,
      attachments: updatedAttachments,
      comments: [...updatedComments, deleteLog]
    });

    showToast("Removido", `Anexo "${attToRemove.name}" removido da tarefa.`, "info");
  };

  const handleScroll = () => {
    // setIsScrolled(e.currentTarget.scrollTop > 80);
  };

  const handleStatusChange = (newColId: string) => {
    const newCol = columns.find((c) => c.id === newColId);
    const statusLog = logActivity(`moveu a tarefa para a coluna "${newCol?.title}"`);
    onUpdate({
      ...task,
      columnId: newColId,
      comments: [...task.comments, {
        ...statusLog,
        ...(newColId === "concluido" ? { completionDate: obterDataHoraLocalISO() } : {}),
      }]
    });
    setDropdownStatus(false);
  };

  const handleCreateChecklist = () => {
    if (!newChecklistTitle.trim()) return;
    onUpdate({
      ...task,
      checklists: [
        ...task.checklists,
        {
          id: String(Date.now()),
          title: newChecklistTitle,
          completed: false,
          assignee: newChecklistAssignee,
          priority: newChecklistPriority !== "Baixa" ? newChecklistPriority : undefined
        }
      ],
      comments: [...task.comments, logActivity(`criou o item "${newChecklistTitle}"`)]
    });
    setNewChecklistTitle("");
    setNewChecklistAssignee(undefined);
    setNewChecklistPriority("Baixa");
  };

  const toggleChecklist = (subId: string) => {
    const sub = task.checklists.find((s) => s.id === subId);
    const isCompleting = !sub?.completed;

    onUpdate({
      ...task,
      checklists: task.checklists.map((s) => s.id === subId ? { ...s, completed: !s.completed } : s),
      comments: [...task.comments, logActivity(`marcou a subtarefa "${sub?.title}" como ${isCompleting ? 'concluída' : 'pendente'}`)]
    });
  };

  const addComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const comment: Comment = {
      id: String(Date.now()),
      userId: String(loggedUser.id),
      user: loggedUser.name,
      initials: loggedUser.initials,
      avatarColor: loggedUser.avatarColor || null,
      avatar: loggedUser.avatarUrl || "",
      text: newComment.trim(),
      time: obterHoraAtual(),
      isSystem: false,
    };
    const updated = { ...task, description: localDesc, comments: [...task.comments, comment] };
    setTask(updated);
    setNewComment("");
    await globalUpdate(updated);
  };

  const handleSaveEditedComment = async (commentObj: Comment) => {
    const trimmed = editingCommentText.trim();
    if (!trimmed) {
      showToast("Aviso", "O comentário não pode ficar vazio.", "warning");
      return;
    }
    if (!isCommentOwnedByUser(commentObj, loggedUser)) {
      showToast("Acesso negado", "Você só pode editar seus próprios comentários.", "danger");
      return;
    }
    if (trimmed === commentObj.text.trim()) {
      setEditingCommentId(null);
      setEditingCommentText("");
      return;
    }

    setIsSavingCommentAction(true);
    const optimisticComments = task.comments.map((item) =>
      item.id === commentObj.id
        ? { ...item, userId: String(loggedUser.id), text: trimmed, edited: true }
        : item
    );

    try {
      const res = await fetch(`http://localhost:3000/api/kanban/comentarios/${encodeURIComponent(commentObj.id)}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "x-user-id": String(loggedUser.id),
        },
        body: JSON.stringify({
          taskId: task.id,
          text: trimmed,
          usuario_id: loggedUser.id,
        }),
      });

      if (res.status === 403 || res.status === 401) {
        const errData = await res.json().catch(() => ({}));
        showToast("Acesso negado", errData.error || "Sem permissão para editar este comentário.", "danger");
        return;
      }

      if (res.ok) {
        const data = await res.json().catch(() => null);
        const syncedComments: Comment[] = Array.isArray(data?.comments) ? data.comments : optimisticComments;
        setTask((prev) => ({ ...prev, comments: syncedComments }));
        onSyncComments?.(task.id, syncedComments);
      } else if (res.status === 404) {
        // Fallback caso o processo Node ainda não tenha sido reiniciado após adicionar a rota
        setTask((prev) => ({ ...prev, comments: optimisticComments }));
        await globalUpdate({ ...incomingTask, comments: optimisticComments });
      } else {
        throw new Error("Falha ao atualizar comentário.");
      }

      setEditingCommentId(null);
      setEditingCommentText("");
    } catch (err) {
      console.error("Erro ao editar comentário:", err);
      showToast("Erro", "Não foi possível salvar a edição do comentário.", "danger");
    } finally {
      setIsSavingCommentAction(false);
    }
  };

  const handleConfirmDeleteComment = async (commentObj: Comment) => {
    if (!isCommentOwnedByUser(commentObj, loggedUser)) {
      showToast("Acesso negado", "Você só pode excluir seus próprios comentários.", "danger");
      return;
    }

    setIsSavingCommentAction(true);
    const remainingComments = task.comments.filter((item) => item.id !== commentObj.id);

    try {
      const res = await fetch(
        `http://localhost:3000/api/kanban/comentarios/${encodeURIComponent(commentObj.id)}?taskId=${encodeURIComponent(task.id)}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "x-user-id": String(loggedUser.id),
          },
          body: JSON.stringify({
            taskId: task.id,
            usuario_id: loggedUser.id,
          }),
        }
      );

      if (res.status === 403 || res.status === 401) {
        const errData = await res.json().catch(() => ({}));
        showToast("Acesso negado", errData.error || "Sem permissão para excluir este comentário.", "danger");
        return;
      }

      if (res.ok) {
        const data = await res.json().catch(() => null);
        const syncedComments: Comment[] = Array.isArray(data?.comments) ? data.comments : remainingComments;
        setTask((prev) => ({ ...prev, comments: syncedComments }));
        onSyncComments?.(task.id, syncedComments);
      } else if (res.status === 404) {
        setTask((prev) => ({ ...prev, comments: remainingComments }));
        await globalUpdate({ ...incomingTask, comments: remainingComments });
      } else {
        throw new Error("Falha ao excluir comentário.");
      }

      setDeletingCommentId(null);
      showToast("Comentário excluído", "O comentário foi removido com sucesso.", "success");
    } catch (err) {
      console.error("Erro ao excluir comentário:", err);
      showToast("Erro", "Não foi possível excluir o comentário.", "danger");
    } finally {
      setIsSavingCommentAction(false);
    }
  };

  const toggleReaction = async (commentId: string) => {
    const currentUser = loggedUser.name;
    const updatedComments = task.comments.map(c => {
      if (c.id === commentId) {
        const hasReacted = c.reactions?.includes(currentUser);
        const newReactions = hasReacted
          ? c.reactions?.filter(r => r !== currentUser)
          : [...(c.reactions || []), currentUser];
        return { ...c, reactions: newReactions };
      }
      return c;
    });
    const updated = { ...task, description: localDesc, comments: updatedComments };
    setTask(updated);
    await globalUpdate(updated);
  };

  const toggleAssignee = (user: User) => {
    const exists = task.assignees.find((a) => a.id === user.id);
    if (exists) {
      onUpdate({
        ...task,
        assignees: task.assignees.filter((a) => a.id !== user.id),
        comments: [...task.comments, logActivity(`removeu ${user.name} dos responsáveis`)]
      });
    } else {
      onUpdate({
        ...task,
        assignees: [...task.assignees, user],
        comments: [...task.comments, logActivity(`atribuiu esta tarefa para ${user.name}`)]
      });
    }
  };

  const handleViewAttachment = (att: Attachment) => {
    if (att.url) {
      onViewAttachment(att);
    } else {
      showToast("Erro", "Este arquivo antigo não possui dados. Anexe-o novamente.", "danger");
    }
  };

  const processFilesUpload = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsUploadingFile(true);
    const newAttachments: Attachment[] = [];
    const logComments: Comment[] = [];

    try {
      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);

        const response = await fetch("http://localhost:3000/api/upload", {
          method: "POST",
          body: formData,
        });

        if (!response.ok) {
          throw new Error(`Erro ao enviar arquivo: ${file.name}`);
        }

        const data = await response.json();
        const sizeFormatted = file.size < 1024 * 1024
          ? (file.size / 1024).toFixed(1) + " KB"
          : (file.size / (1024 * 1024)).toFixed(1) + " MB";

        const newAtt: Attachment = {
          id: String(Date.now() + Math.random().toString().slice(2, 7)),
          name: file.name,
          size: sizeFormatted,
          url: data.url,
        };

        newAttachments.push(newAtt);

        const uploadLog: Comment = {
          id: String(Date.now() + Math.random()),
          user: loggedUser.name,
          avatar: loggedUser.avatarUrl,
          text: `anexou o documento "${newAtt.name}"`,
          time: obterHoraAtual(),
          isSystem: true,
          attachedFile: newAtt
        };
        logComments.push(uploadLog);
      }

      const updatedTask: Task = {
        ...task,
        attachments: [...task.attachments, ...newAttachments],
        comments: [...task.comments, ...logComments]
      };

      onUpdate(updatedTask);

      showToast(
        "Sucesso",
        files.length === 1
          ? `Arquivo "${files[0].name}" anexado!`
          : `${files.length} arquivos anexados!`,
        "success"
      );
    } catch (error: any) {
      console.error("Falha no upload de arquivos:", error);
      showToast("Erro", error.message || "Falha ao enviar arquivo(s) para o servidor.", "danger");
    } finally {
      setIsUploadingFile(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFilesUpload(e.target.files);
    }
  };

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverAttachments(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFilesUpload(e.dataTransfer.files);
    }
  };

  const getStatusVisuals = (colId: string) => {
    const col = columns.find((c) => c.id === colId);
    if (!col) return { title: "Desconhecido", bg: "#e2e8f0", color: "#64748b" };
    return { title: col.title, bg: col.color, color: "#fff" };
  };

  return (
    <div
      className="app-modal-backdrop kanban-modal-backdrop"
      style={{
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
      }}
      onClick={handleCloseAttempt}
    >
      <style>{`
        .task-modal-bg { background-color: #ffffff; }
        .task-modal-thin-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
        .task-modal-thin-scroll::-webkit-scrollbar-track { background: transparent; }
        .task-modal-thin-scroll::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 999px; }
        .task-modal-thin-scroll::-webkit-scrollbar-thumb:hover { background-color: #94a3b8; }
        .task-modal-close-btn { border-radius: 8px; padding: 6px; margin-right: 4px; width: 32px; height: 32px; border: none; background: transparent; color: #64748b; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: background-color 0.15s ease, color 0.15s ease; }
        .task-modal-close-btn:hover { background-color: #f1f5f9; color: #0f172a; }
        .task-desc-textarea { min-height: 90px; resize: vertical; border-radius: 10px !important; border: 1px solid #e2e8f0 !important; background-color: #f8fafc !important; font-size: 0.92rem; color: #0f172a; word-break: break-word; overflow-wrap: anywhere; transition: border-color 0.15s ease, background-color 0.15s ease, box-shadow 0.15s ease; }
        .task-desc-textarea:focus { background-color: #ffffff !important; border-color: #3b82f6 !important; box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.12) !important; outline: none; }
        .comment-more-btn { width: 24px; height: 24px; border-radius: 6px; border: none; background: transparent; color: #94a3b8; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; transition: background-color 0.15s ease, color 0.15s ease; }
        .comment-more-btn:hover, .comment-more-btn.active { background-color: #e2e8f0; color: #334155; }
        .seamless-input { border: 1px solid transparent; background: transparent; padding: 4px 8px; border-radius: 6px; transition: all 0.2s; width: 100%; outline: none; }
        .seamless-input:hover { border-color: #e2e8f0; background: #f8fafc; }
        .seamless-input:focus { border-color: #3b82f6; background: #fff; box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1); }
        .clickup-status-btn { display: inline-flex; align-items: center; padding: 4px 12px; border-radius: 4px; font-weight: 700; font-size: 0.75rem; text-transform: uppercase; cursor: pointer; border: none; }
        .avatar-overlap { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; margin-left: -8px; display: flex; align-items: center; justify-content: center; font-size: 0.7rem; font-weight: bold; color: #fff; }
        .avatar-overlap:first-child { margin-left: 0; }
        .activity-feed { font-size: 0.85rem; color: #64748b; }
        .activity-feed .bullet { width: 6px; height: 6px; background-color: #cbd5e1; border-radius: 50%; margin-right: 12px; margin-top: 6px; flex-shrink: 0; }
        .hover-border-secondary:hover { border-color: rgba(100, 116, 139, 0.2) !important; }
        .focus-within-border-primary:focus-within { border-color: #3b82f6 !important; box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1); }
      
        .reaction-container { position: relative; display: inline-block; }
        .reaction-tooltip { 
          visibility: hidden; opacity: 0; 
          position: absolute; bottom: 130%; right: 0; 
          background-color: #1e293b; color: #f8fafc; 
          padding: 8px 14px; border-radius: 8px; 
          white-space: nowrap; z-index: 1050;
          transition: all 0.2s ease-out;
          box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.3);
        }
        .reaction-container:hover .reaction-tooltip { visibility: visible; opacity: 1; bottom: 115%; }
        .reaction-tooltip::after {
          content: ""; position: absolute; top: 100%; right: 15px;
          border-width: 5px; border-style: solid;
          border-color: #1e293b transparent transparent transparent;
        }
      `}</style>

      <div
        className={`task-modal-bg kanban-task-modal-dialog shadow-lg d-flex flex-row overflow-hidden rounded-4`}
        style={{
          width: isFullScreen ? "min(94vw, 1400px)" : "min(90vw, 1200px)",
          maxWidth: "1400px",
          height: "calc(100dvh - 32px)",
          maxHeight: "calc(100dvh - 32px)",
          animation: "slideDownControl 0.2s",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="d-flex flex-column position-relative bg-white task-modal-thin-scroll"
          style={{
            flex: isActivityOpen ? "70" : "100",
            height: "100%",
            minHeight: 0,
            overflowY: "auto",
            borderRight: isActivityOpen ? "1px solid #e2e8f0" : "none",
            transition: "all 0.3s ease",
          }}
          onScroll={handleScroll}
        >
          <div
            className="position-sticky top-0 bg-white border-bottom shadow-sm px-4 py-2 d-flex justify-content-between align-items-center transition-all z-3"
            style={{ opacity: 1, pointerEvents: "auto" }}
          >
            <div className="d-flex align-items-center gap-1 overflow-hidden flex-wrap flex-grow-1">
              {breadcrumb.length > 1 && (
                <button
                  className="btn btn-sm btn-light border-secondary border-opacity-25 rounded-pill shadow-sm me-2 d-flex align-items-center gap-1 hover-bg-secondary hover-text-white transition-all fw-bold text-dark"
                  onClick={handleBackAttempt}
                  style={{ fontSize: "0.75rem" }}
                >
                  <i className="bi bi-arrow-left"></i> Voltar
                </button>
              )}
              {breadcrumb.map((b: Task, idx: number) => (
                <React.Fragment key={b.id}>
                  {idx > 0 && <i className="bi bi-chevron-right text-muted mx-1" style={{ fontSize: '0.7rem' }}></i>}
                  <div
                    className="d-flex align-items-center gap-2 cursor-pointer hover-text-primary transition-all group"
                    onClick={() => idx < breadcrumb.length - 1 && handleBreadcrumbAttempt(b)}
                    title={idx < breadcrumb.length - 1 ? "Voltar para tarefa pai" : ""}
                  >
                    {idx === 0 && (
                      <div
                        className="rounded-circle shadow-sm flex-shrink-0"
                        style={{ width: "10px", height: "10px", backgroundColor: getStatusVisuals(b.columnId).bg }}
                      ></div>
                    )}
                    <span
                      className={`fw-bold text-truncate ${idx === breadcrumb.length - 1 ? 'text-dark fs-6' : 'text-muted group-hover-text-primary'}`}
                      style={{ maxWidth: "250px", fontSize: "0.85rem" }}
                    >
                      {b.title}
                    </span>
                  </div>
                </React.Fragment>
              ))}
            </div>

            <div className="d-flex align-items-center gap-2 flex-shrink-0 ms-3">
              {hasAnyChange && (
                <button
                  type="button"
                  className="btn btn-sm btn-primary rounded-pill fw-bold px-3 py-1.5 shadow-sm d-inline-flex align-items-center justify-content-center gap-2 transition-all animate-fade"
                  disabled={isSaving}
                  onClick={(e) => { e.stopPropagation(); handleSaveAll(); }}
                  title="Salvar todas as alterações da tarefa"
                >
                  {isSaving ? (
                    <>
                      <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                      <span>Salvando...</span>
                    </>
                  ) : (
                    <>
                      <i className="bi bi-check2-circle fs-6"></i>
                      <span>Salvar Alterações</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                className="task-modal-close-btn"
                onClick={handleCloseAttempt}
                title="Fechar (Esc)"
              >
                <i className="bi bi-x-lg" style={{ fontSize: "14px" }}></i>
              </button>
            </div>
          </div>

          <div className="p-4 pt-4 pb-5">
            <div className="d-flex align-items-center mb-3">
              <span
                className="badge bg-light text-primary border border-primary border-opacity-25 px-3 py-2 rounded-pill fw-bold shadow-sm"
                style={{ fontSize: "0.75rem" }}
              >
                <i className="bi bi-layers-half me-2"></i>Tarefa Operacional
              </span>
            </div>

            {task.columnId === 'concluido' && (
              <div
                className="mb-4 p-3 rounded-4 d-flex align-items-center justify-content-between flex-wrap gap-2 animate-fade"
                style={{ backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0' }}
              >
                <div className="d-flex align-items-center gap-2.5">
                  <div
                    className="rounded-circle d-flex align-items-center justify-content-center text-white flex-shrink-0"
                    style={{ width: '32px', height: '32px', backgroundColor: '#10b981' }}
                  >
                    <i className="bi bi-check2 fs-5"></i>
                  </div>
                  <div>
                    <div className="fw-bold text-success" style={{ fontSize: '0.88rem' }}>Tarefa Concluída e Arquivada</div>
                    <div className="text-muted" style={{ fontSize: '0.75rem' }}>Esta demanda foi finalizada com sucesso e está guardada no arquivo histórico.</div>
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-success fw-bold rounded-pill px-3 py-1.5 shadow-sm d-flex align-items-center shadow-none transition-all flex-shrink-0"
                  style={{ fontSize: '0.78rem', gap: '6px' }}
                  onClick={() => handleStatusChange("execucao")}
                >
                  <i className="bi bi-arrow-counterclockwise"></i>
                  <span>Reabrir Demanda</span>
                </button>
              </div>
            )}

            <textarea
              ref={titleRef}
              className="form-control border-0 shadow-none px-0 mb-4 fw-bolder text-dark w-100 bg-transparent transition-all"
              style={{
                fontSize: "1.85rem",
                resize: "none",
                overflow: "hidden",
                lineHeight: "1.2",
                letterSpacing: "-0.5px",
                wordBreak: "break-all",
                wordWrap: "break-word",
                overflowWrap: "break-word",
                whiteSpace: "pre-wrap",
              }}
              value={task.title}
              onChange={(e) => {
                (e.target as HTMLTextAreaElement).style.height = "auto";
                (e.target as HTMLTextAreaElement).style.height = (e.target as HTMLTextAreaElement).scrollHeight + "px";
                onUpdate({ ...task, title: e.target.value });
              }}
              placeholder="Digite o título da tarefa..."
              rows={1}
            />

            <div className="bg-white border border-secondary border-opacity-10 rounded-4 p-3 shadow-sm mb-4">
              <div className="row g-3">
                <div className="col-12 col-md-6 d-flex align-items-center">
                  <div
                    className="text-muted fw-bold small text-uppercase"
                    style={{ width: "130px", fontSize: "0.75rem" }}
                  >
                    <i className="bi bi-circle-half me-2 text-secondary"></i> Status
                  </div>
                  <SmartPopover
                    isOpen={dropdownStatus}
                    onClose={() => setDropdownStatus(false)}
                    trigger={
                      <button
                        className="clickup-status-btn shadow-sm transition-all hover-row"
                        style={{
                          backgroundColor: getStatusVisuals(task.columnId).bg,
                          color: getStatusVisuals(task.columnId).color,
                        }}
                        onClick={() => setDropdownStatus(!dropdownStatus)}
                      >
                        {getStatusVisuals(task.columnId).title}{" "}
                        <i
                          className="bi bi-caret-down-fill ms-2"
                          style={{ fontSize: "0.6rem", opacity: 0.8 }}
                        ></i>
                      </button>
                    }
                  >
                    <div
                      className="bg-white border rounded-3 shadow-lg p-2 custom-scrollbar"
                      style={{ minWidth: "200px" }}
                    >
                      {columns.map((c) => (
                        <div
                          key={c.id}
                          className="dropdown-item-pill d-flex align-items-center gap-2"
                          onClick={() => handleStatusChange(c.id)}
                        >
                          <div
                            className="rounded-circle shadow-sm"
                            style={{
                              width: "10px",
                              height: "10px",
                              backgroundColor: c.color,
                            }}
                          ></div>
                          {c.title}
                        </div>
                      ))}
                    </div>
                  </SmartPopover>
                </div>

                <div className="col-12 col-md-6 d-flex align-items-center">
                  <div
                    className="text-muted fw-bold small text-uppercase"
                    style={{ width: "130px", fontSize: "0.75rem" }}
                  >
                    <i className="bi bi-people-fill me-2 text-secondary"></i> Responsáveis
                  </div>
                  <SmartPopover
                    isOpen={dropdownAssignee}
                    onClose={() => setDropdownAssignee(false)}
                    trigger={
                      <div
                        className="d-flex align-items-center cursor-pointer p-1 rounded-3 hover-bg-light transition-all border border-transparent hover-border-secondary"
                        onClick={() => setDropdownAssignee(!dropdownAssignee)}
                      >
                        {task.assignees.length === 0 ? (
                          <span className="badge bg-light text-muted border px-2 py-1">
                            <i className="bi bi-person-plus me-1"></i> Atribuir
                          </span>
                        ) : (
                          <AssigneeAvatarGroup assignees={task.assignees} size={28} maxVisible={4} />
                        )}
                      </div>
                    }
                  >
                    <div
                      className="bg-white border rounded-3 shadow-lg py-2"
                      style={{
                        minWidth: "220px",
                        maxHeight: "250px",
                        overflowY: "auto",
                      }}
                    >
                      <h6 className="px-3 text-muted small fw-bold mb-2 mt-1">
                        Atribuir a
                      </h6>
                      {allUsers.map((u) => {
                        const isAssigned = task.assignees.some(
                          (a) => a.id === u.id,
                        );
                        return (
                          <div
                            key={u.id}
                            className="dropdown-item-pill d-flex align-items-center"
                            onClick={() => toggleAssignee(u)}
                          >
                            <UserAvatar user={u} size={26} showTooltip={false} className="me-2" />
                            <span
                              className={
                                isAssigned
                                  ? "text-primary fw-bold"
                                  : "fw-medium text-dark"
                              }
                            >
                              {u.name}
                            </span>
                            {isAssigned && (
                              <i className="bi bi-check-lg ms-auto text-primary"></i>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </SmartPopover>
                </div>

                <div className="col-12 col-md-6 d-flex align-items-center">
                  <div
                    className="text-muted fw-bold small text-uppercase"
                    style={{ width: "130px", fontSize: "0.75rem" }}
                  >
                    <i className="bi bi-calendar-event me-2 text-secondary"></i> Prazos
                  </div>
                  <div className="d-flex align-items-center gap-2 bg-light rounded-pill px-3 py-1 border border-secondary border-opacity-10">
                    <SmartPopover
                      isOpen={openStartDatePicker}
                      onClose={() => setOpenStartDatePicker(false)}
                      trigger={
                        <div
                          className="text-muted cursor-pointer px-2 py-1 text-center fw-medium hover-bg-white rounded-pill transition-all"
                          style={{ fontSize: "0.85rem" }}
                          onClick={() => {
                            setOpenStartDatePicker(!openStartDatePicker);
                            setOpenDueDatePicker(false);
                            setOpenRotinaDatePicker(false);
                          }}
                        >
                          {formatarDataVisual(task.startDate)}
                        </div>
                      }
                    >
                      {renderCalendar("start")}
                    </SmartPopover>
                    <i className="bi bi-arrow-right-short text-primary fs-6"></i>
                    <SmartPopover
                      isOpen={openDueDatePicker}
                      onClose={() => setOpenDueDatePicker(false)}
                      trigger={
                        <div
                          className="text-dark cursor-pointer px-2 py-1 text-center fw-bold hover-bg-white rounded-pill transition-all"
                          style={{ fontSize: "0.85rem" }}
                          onClick={() => {
                            setOpenDueDatePicker(!openDueDatePicker);
                            setOpenStartDatePicker(false);
                            setOpenRotinaDatePicker(false);
                          }}
                        >
                          {formatarDataVisual(task.dueDate)}
                        </div>
                      }
                    >
                      {renderCalendar("due")}
                    </SmartPopover>
                  </div>
                </div>

                <div className="col-12 col-md-6 d-flex align-items-center">
                  <div
                    className="text-muted fw-bold small text-uppercase"
                    style={{ width: "130px", fontSize: "0.75rem" }}
                  >
                    <i className="bi bi-flag-fill me-2 text-secondary"></i> Prioridade
                  </div>
                  <SmartPopover
                    isOpen={dropdownPriority}
                    onClose={() => setDropdownPriority(false)}
                    trigger={
                      <div
                        className="d-flex align-items-center cursor-pointer p-1 px-2 rounded-3 hover-bg-light transition-all border border-transparent hover-border-secondary"
                        onClick={() => setDropdownPriority(!dropdownPriority)}
                      >
                        {task.priority === "Baixa" ? (
                          <span className="badge bg-light text-muted border px-2 py-1">
                            <i className="bi bi-flag me-1"></i> Nenhuma
                          </span>
                        ) : (
                          <>
                            <i
                              className="bi bi-flag-fill me-2"
                              style={{
                                color: getPriorityIconColor(task.priority),
                              }}
                            ></i>
                            <span
                              className="fw-bold text-dark"
                              style={{ fontSize: "0.85rem" }}
                            >
                              {task.priority}
                            </span>
                          </>
                        )}
                      </div>
                    }
                  >
                    <div
                      className="bg-white border rounded-3 shadow-lg p-2"
                      style={{ minWidth: "160px" }}
                    >
                      {["Baixa", "Média", "Alta", "Urgente"].map((p) => (
                        <div
                          key={p}
                          className="dropdown-item-pill d-flex align-items-center gap-2"
                          onClick={() => {
                            onUpdate({
                              ...task,
                              priority: p as any,
                              comments: [...task.comments, logActivity(`alterou a prioridade para ${p}`)]
                            });
                            setDropdownPriority(false);
                          }}
                        >
                          <i
                            className="bi bi-flag-fill"
                            style={{ color: getPriorityIconColor(p) }}
                          ></i>{" "}
                          {p === "Baixa" ? "Limpar (Baixa)" : p}
                        </div>
                      ))}
                    </div>
                  </SmartPopover>
                </div>

                <div className="col-12 d-flex align-items-center">
                  <div
                    className="text-muted fw-bold small text-uppercase"
                    style={{ width: "130px", fontSize: "0.75rem" }}
                  >
                    <i className="bi bi-tags-fill me-2 text-secondary"></i> Etiqueta
                  </div>
                  <SmartPopover
                    isOpen={dropdownTag}
                    onClose={() => setDropdownTag(false)}
                    trigger={
                      <div
                        className="d-flex align-items-center cursor-pointer p-1 px-2 rounded-3 hover-bg-light transition-all border border-transparent hover-border-secondary"
                        onClick={() => setDropdownTag(!dropdownTag)}
                      >
                        {task.tag ? (
                          <span
                            className="fw-bold small d-inline-flex align-items-center gap-1"
                            style={{
                              color: task.tag === "Layout" ? "#db2777" : "#64748b",
                            }}
                          >
                            <i className={`bi ${task.tag === "Layout" ? "bi-bounding-box" : "bi-tag-fill"} me-1`}></i>
                            {task.tag}
                          </span>
                        ) : (
                          <span className="text-muted small">Adicionar tag...</span>
                        )}
                      </div>
                    }
                  >
                    <div
                      className="bg-white border rounded-3 shadow-lg p-2"
                      style={{ minWidth: "160px" }}
                    >
                      {["Processo", "Dispositivo", "Melhoria", "Layout", "Rotina"].map(
                        (t) => (
                          <div
                            key={t}
                            className="dropdown-item-pill d-flex align-items-center gap-2"
                            onClick={() => {
                              onUpdate({
                                ...task,
                                tag: t as any,
                                comments: [...task.comments, logActivity(`alterou a etiqueta para "${t}"`)]
                              });
                              setDropdownTag(false);
                            }}
                          >
                            <i
                              className={`bi ${t === "Layout" ? "bi-bounding-box" : "bi-tag-fill"}`}
                              style={{ color: t === "Layout" ? "#db2777" : "#64748b" }}
                            ></i>{" "}
                            {t}
                          </div>
                        ),
                      )}
                    </div>
                  </SmartPopover>
                </div>

                {/* CONFIGURAÇÃO DE TAREFA DE ROTINA (RECORRENTE) */}
                <div className="col-12 pt-2 mt-2 border-top border-secondary border-opacity-10">
                  <div
                    className="p-3 rounded-3 transition-all"
                    style={{
                      backgroundColor: (task.is_rotina || task.columnId === "rotinas") ? "#eef2ff" : "#f8fafc",
                      border: `1px solid ${(task.is_rotina || task.columnId === "rotinas") ? "#c7d2fe" : "#e2e8f0"}`,
                    }}
                  >
                    <div className="d-flex align-items-center justify-content-between flex-wrap gap-2">
                      <div className="d-flex align-items-center gap-2">
                        <span
                          className="rounded-2 d-inline-flex align-items-center justify-content-center"
                          style={{
                            width: "30px",
                            height: "30px",
                            backgroundColor: (task.is_rotina || task.columnId === "rotinas") ? "#4f46e5" : "#e2e8f0",
                            color: (task.is_rotina || task.columnId === "rotinas") ? "#ffffff" : "#64748b",
                          }}
                        >
                          <i className="bi bi-arrow-repeat fs-6"></i>
                        </span>
                        <div>
                          <div className="fw-bold text-dark" style={{ fontSize: "0.85rem" }}>
                            Tarefa de Rotina (Recorrente)
                          </div>
                          <div className="text-muted" style={{ fontSize: "0.73rem" }}>
                            Direciona para a coluna ROTINAS com ciclo periódico e histórico de execução
                          </div>
                        </div>
                      </div>

                      <div className="form-check form-switch m-0">
                        <input
                          className="form-check-input cursor-pointer"
                          type="checkbox"
                          role="switch"
                          style={{ width: "42px", height: "22px" }}
                          checked={Boolean(task.is_rotina) || task.columnId === "rotinas"}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            const todayStr = new Date().toISOString().split("T")[0];
                            const proxData = task.proxima_execucao || task.dueDate || todayStr;
                            onUpdate({
                              ...task,
                              is_rotina: checked,
                              columnId: checked ? "rotinas" : (task.columnId === "rotinas" ? "backlog" : task.columnId),
                              tag: checked ? "Rotina" : task.tag,
                              frequencia: checked ? (task.frequencia || "semanal") : null,
                              proxima_execucao: checked ? proxData : null,
                              dueDate: checked ? proxData : task.dueDate,
                              comments: [
                                ...task.comments,
                                logActivity(
                                  checked
                                    ? `ativou recorrência de rotina (${formatarFrequenciaLabel(task.frequencia || "semanal")})`
                                    : "desativou recorrência de rotina"
                                ),
                              ],
                            });
                          }}
                        />
                      </div>
                    </div>

                    {(Boolean(task.is_rotina) || task.columnId === "rotinas") && (
                      <div className="row g-3 mt-1 pt-2 border-top" style={{ borderColor: "rgba(99, 102, 241, 0.2)" }}>
                        <div className="col-12 col-md-6">
                          <label className="text-uppercase fw-bold d-block mb-1" style={{ fontSize: "0.68rem", color: "#4338ca", letterSpacing: "0.04em" }}>
                            Frequência do Ciclo
                          </label>
                          <div className="d-flex flex-wrap gap-1.5">
                            {(
                              [
                                { value: "diaria", label: "Diária" },
                                { value: "semanal", label: "Semanal" },
                                { value: "quinzenal", label: "Quinzenal" },
                                { value: "mensal", label: "Mensal" },
                              ] as const
                            ).map((opt) => {
                              const active = (task.frequencia || "semanal") === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  className="btn btn-sm rounded-pill fw-bold px-2.5 py-1 transition-all"
                                  style={{
                                    fontSize: "0.74rem",
                                    backgroundColor: active ? "#4f46e5" : "#ffffff",
                                    color: active ? "#ffffff" : "#4338ca",
                                    border: `1px solid ${active ? "#4f46e5" : "#c7d2fe"}`,
                                  }}
                                  onClick={() =>
                                    onUpdate({
                                      ...task,
                                      is_rotina: true,
                                      columnId: "rotinas",
                                      frequencia: opt.value,
                                      comments: [...task.comments, logActivity(`alterou frequência da rotina para ${opt.label}`)],
                                    })
                                  }
                                >
                                  ↻ {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="col-12 col-md-6">
                          <label className="text-uppercase fw-bold d-block mb-1" style={{ fontSize: "0.68rem", color: "#4338ca", letterSpacing: "0.04em" }}>
                            Data da Próxima Execução
                          </label>
                          {(() => {
                            const rotinaDateStr = (task.proxima_execucao || task.dueDate || "").split("T")[0];
                            const rotinaDateObj = parseIsoDateLocal(rotinaDateStr);
                            return (
                              <SmartPopover
                                isOpen={openRotinaDatePicker}
                                onClose={() => setOpenRotinaDatePicker(false)}
                                placement="bottom-end"
                                zIndex={9999}
                                fullWidthTrigger={true}
                                trigger={
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenRotinaDatePicker((prev) => !prev);
                                      setOpenStartDatePicker(false);
                                      setOpenDueDatePicker(false);
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      width: "100%",
                                      height: "38px",
                                      padding: "0 12px",
                                      borderRadius: "10px",
                                      background: "#ffffff",
                                      border: openRotinaDatePicker ? "1px solid #6366f1" : "1px solid #e2e8f0",
                                      boxShadow: openRotinaDatePicker
                                        ? "0 0 0 3px rgba(99, 102, 241, 0.14)"
                                        : "0 1px 2px rgba(15, 23, 42, 0.03)",
                                      cursor: "pointer",
                                      fontSize: "13px",
                                      fontWeight: 600,
                                      color: rotinaDateStr ? "#0f172a" : "#94a3b8",
                                      transition: "border-color 0.15s ease, box-shadow 0.15s ease",
                                    }}
                                  >
                                    <span className="tabular-nums">
                                      {rotinaDateStr ? formatarDataVisual(rotinaDateStr) : "Selecionar data..."}
                                    </span>
                                    <i className="bi bi-calendar3" style={{ color: "#6366f1", fontSize: "14px", flexShrink: 0 }}></i>
                                  </button>
                                }
                              >
                                <div
                                  className="bg-white rounded-4 shadow-lg"
                                  style={{
                                    width: "296px",
                                    padding: "14px",
                                    border: "1px solid #e2e8f0",
                                    boxShadow: "0 18px 40px -12px rgba(15, 23, 42, 0.22)",
                                    animation: "slideDownControl 0.18s ease-out",
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <AirbnbCalendar
                                    mode="single"
                                    selectedDate={rotinaDateObj || null}
                                    accentColor="#4f46e5"
                                    allowClear={true}
                                    onSelectDate={(selected) => {
                                      const novaData = selected ? formatDateToIsoLocal(selected) : "";
                                      onUpdate({
                                        ...task,
                                        is_rotina: true,
                                        columnId: "rotinas",
                                        proxima_execucao: novaData || null,
                                        dueDate: novaData,
                                        comments: [
                                          ...task.comments,
                                          logActivity(
                                            novaData
                                              ? `alterou próxima execução da rotina para ${formatarDataVisual(novaData)}`
                                              : "limpou a data da próxima execução da rotina"
                                          ),
                                        ],
                                      });
                                      setOpenRotinaDatePicker(false);
                                    }}
                                  />
                                </div>
                              </SmartPopover>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            <div className="mb-5 position-relative group">
              <label
                className="text-muted fw-bold small text-uppercase mb-2 ms-1 d-block"
                style={{ fontSize: "0.75rem" }}
              >
                <i className="bi bi-justify-left me-2 text-primary"></i> Descrição detalhada
              </label>

              <textarea
                className="form-control shadow-none p-3 task-modal-thin-scroll task-desc-textarea w-100"
                style={{
                  minHeight: "90px",
                  resize: "vertical",
                  borderRadius: "10px",
                  border: "1px solid #e2e8f0",
                }}
                value={localDesc}
                onChange={(e) => setLocalDesc(e.target.value)}
                onBlur={() => {
                  if (localDesc !== task.description) {
                    onUpdate({
                      ...task,
                      description: localDesc,
                      comments: [...task.comments, logActivity(`atualizou a descrição detalhada da tarefa`)]
                    });
                  }
                }}
                placeholder="Qual o escopo desta tarefa? Descreva os detalhes..."
              />
            </div>


            {/* SUBTAREFAS (RECURSIVIDADE) */}
            <div className="mb-4 bg-white border border-secondary border-opacity-10 rounded-4 p-3 p-md-4 shadow-sm">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center">
                  <i className="bi bi-diagram-3 me-2 text-primary fs-5"></i>
                  <h6 className="fw-bold text-dark mb-0">Subtarefas</h6>
                  <span className="badge bg-light text-muted border ms-2">
                    {currentSubtasks.length} itens
                  </span>
                </div>
              </div>

              {subtasks.length > 0 && (
                <div className="d-flex align-items-center mb-4 gap-3">
                  <div
                    className="progress flex-grow-1 shadow-sm"
                    style={{ height: "8px", borderRadius: "4px" }}
                  >
                    <div
                      className="progress-bar bg-success transition-all"
                      style={{ width: `${progressPercent}%` }}
                    ></div>
                  </div>
                  <span className="text-muted fw-bold small">{progressPercent}%</span>
                </div>
              )}

              <div className="d-flex flex-column gap-2 mb-3">
                {currentSubtasks.map(subTask => (
                  <SubtaskItem
                    key={subTask.id}
                    subTask={subTask}
                    columns={columns}
                    loggedUser={loggedUser}
                    isExpanded={expandedTaskIds.includes(subTask.id)}
                    onToggleExpand={() => handleToggleExpandSubtask(subTask.id)}
                    isEditing={editingTaskId === subTask.id}
                    onStartEdit={() => setEditingTaskId(subTask.id)}
                    onCancelEdit={() => setEditingTaskId(null)}
                    onConfirmEdit={(id, updates) => handleEditSubtask(id, updates)}
                    onDelete={(id) => handleDeleteSubtask(id)}
                    onOpenDetails={(sub) => onSelectTask(sub)}
                    onContextMenu={(e, sub) => {
                      setContextMenu({ x: e.clientX, y: e.clientY, subTaskId: sub.id });
                    }}
                    getPriorityIconColor={getPriorityIconColor}
                    formatarDataVisual={formatarDataVisual}
                  />
                ))}
              </div>

              <div className="d-flex align-items-center py-2 px-2 bg-light rounded-3 border border-secondary border-opacity-10">
                <i className="bi bi-plus text-primary fs-5 ms-1 flex-shrink-0"></i>
                <textarea
                  ref={(el) => {
                    if (el) {
                      el.style.height = "auto";
                      el.style.height = el.scrollHeight + "px";
                    }
                  }}
                  className="seamless-input border-0 bg-transparent text-dark fw-medium w-100 ms-2"
                  placeholder="Adicionar nova subtarefa e pressionar Enter..."
                  rows={1}
                  style={{ resize: "none", overflow: "hidden", wordBreak: "break-all" }}
                  value={newSubtaskDraft}
                  onChange={(e) => {
                    setNewSubtaskDraft(e.target.value);
                    (e.target as HTMLTextAreaElement).style.height = "auto";
                    (e.target as HTMLTextAreaElement).style.height = (e.target as HTMLTextAreaElement).scrollHeight + "px";
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      handleConfirmAddSubtask();
                    }
                  }}
                />
                {newSubtaskDraft.trim() && (
                  <button
                    type="button"
                    className="btn btn-sm btn-primary rounded-pill px-3 py-1 flex-shrink-0 ms-2 fw-bold shadow-sm"
                    onClick={handleConfirmAddSubtask}
                    style={{ fontSize: "0.8rem" }}
                  >
                    Adicionar
                  </button>
                )}
              </div>
            </div>

            <div className="mb-4 bg-white border border-secondary border-opacity-10 rounded-4 p-3 p-md-4 shadow-sm">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center">
                  <i className="bi bi-ui-checks me-2 text-primary fs-5"></i>
                  <h6 className="fw-bold text-dark mb-0">Checklist de Execução</h6>
                  <span className="badge bg-light text-muted border ms-2">
                    {task.checklists.length} itens
                  </span>
                </div>
              </div>



              <div className="d-flex flex-column gap-1">
                <div
                  className="d-flex text-muted small border-bottom pb-2 mb-2 px-2 fw-bold text-uppercase"
                  style={{ fontSize: "0.7rem" }}
                >
                  <div style={{ flex: "1", minWidth: 0 }}>Descrição da Etapa</div>
                  <div style={{ minWidth: "130px", width: "130px", textAlign: "center" }}>Responsável</div>
                  <div style={{ minWidth: "110px", width: "110px", textAlign: "center" }}>Prioridade</div>
                  <div style={{ minWidth: "70px", width: "70px", textAlign: "center" }}>Ações</div>
                </div>

                {openChecklists.map((sub) => (
                  <div
                    key={sub.id}
                    className="d-flex align-items-center py-2 px-2 border-bottom border-light hover-bg-light rounded-3 transition-all"
                  >
                    <div
                      style={{ flex: "1", minWidth: 0 }}
                      className="d-flex align-items-center gap-3"
                    >
                      <i
                        className="bi bi-circle text-muted cursor-pointer fs-5 hover-text-success transition-all flex-shrink-0"
                        onClick={() => toggleChecklist(sub.id)}
                      ></i>
                      <textarea
                        ref={(el) => {
                          if (el) {
                            el.style.height = "auto";
                            el.style.height = el.scrollHeight + "px";
                          }
                        }}
                        className="seamless-input fw-medium text-dark py-1 w-100 custom-scroll"
                        style={{
                          resize: "none",
                          overflow: "hidden",
                          wordBreak: "break-all",
                          whiteSpace: "pre-wrap",
                          minHeight: "32px",
                        }}
                        rows={1}
                        value={sub.title}
                        onChange={(e) => {
                          (e.target as HTMLTextAreaElement).style.height = "auto";
                          (e.target as HTMLTextAreaElement).style.height = (e.target as HTMLTextAreaElement).scrollHeight + "px";
                          handleUpdateChecklist(sub.id, { title: e.target.value });
                        }}
                      />
                    </div>

                    <div
                      style={{ minWidth: "130px", width: "130px" }}
                      className="d-flex justify-content-center flex-shrink-0"
                    >
                      <SmartPopover
                        isOpen={openChecklistAssignee === sub.id}
                        onClose={() => setOpenChecklistAssignee(null)}
                        trigger={
                          <div
                            onClick={() => setOpenChecklistAssignee(sub.id)}
                            className="cursor-pointer p-1 rounded hover-bg-light transition-all"
                          >
                            {sub.assignee ? (
                              <div
                                className="avatar-overlap shadow-sm"
                                style={{ backgroundColor: "#3b82f6" }}
                                title={sub.assignee.name}
                              >
                                {sub.assignee.initials}
                              </div>
                            ) : (
                              <i className="bi bi-person-plus text-muted hover-text-primary fs-5"></i>
                            )}
                          </div>
                        }
                      >
                        <div
                          className="bg-white border rounded-3 shadow-lg py-2"
                          style={{ minWidth: "180px" }}
                        >
                          <h6 className="px-3 text-muted small fw-bold mb-2">Atribuir a</h6>
                          {allUsers.map((u) => (
                            <div
                              key={u.id}
                              className="dropdown-item-pill d-flex align-items-center"
                              onClick={() => {
                                handleUpdateChecklist(sub.id, { assignee: u }, `atribuiu o item "${sub.title}" para ${u.name}`);
                                setOpenChecklistAssignee(null);
                              }}
                            >
                              <div
                                className="avatar-overlap position-relative ms-0 me-2"
                                style={{ backgroundColor: "#1e293b", border: "none" }}
                              >
                                {u.initials}
                              </div>
                              <span
                                className={
                                  sub.assignee?.id === u.id
                                    ? "text-primary fw-bold"
                                    : ""
                                }
                              >
                                {u.name}
                              </span>
                            </div>
                          ))}
                        </div>
                      </SmartPopover>
                    </div>

                    <div
                      style={{ minWidth: "110px", width: "110px" }}
                      className="d-flex justify-content-center flex-shrink-0"
                    >
                      <SmartPopover
                        isOpen={openChecklistPriority === sub.id}
                        onClose={() => setOpenChecklistPriority(null)}
                        trigger={
                          <div
                            onClick={() => setOpenChecklistPriority(sub.id)}
                            className="cursor-pointer p-1 rounded hover-bg-light transition-all"
                          >
                            {sub.priority ? (
                              <i
                                className="bi bi-flag-fill fs-5"
                                style={{
                                  color: getPriorityIconColor(sub.priority),
                                }}
                                title={sub.priority}
                              ></i>
                            ) : (
                              <i className="bi bi-flag text-muted hover-text-warning fs-5"></i>
                            )}
                          </div>
                        }
                      >
                        <div
                          className="bg-white border rounded-3 shadow-lg p-2"
                          style={{ minWidth: "160px" }}
                        >
                          {["Baixa", "Média", "Alta", "Urgente"].map((p) => (
                            <div
                              key={p}
                              className="dropdown-item-pill d-flex align-items-center gap-2"
                              onClick={() => {
                                handleUpdateChecklist(sub.id, { priority: p }, `alterou a prioridade do item "${sub.title}" para ${p}`);
                                setOpenChecklistPriority(null);
                              }}
                            >
                              <i
                                className="bi bi-flag-fill"
                                style={{ color: getPriorityIconColor(p) }}
                              ></i>{" "}
                              {p}
                            </div>
                          ))}
                        </div>
                      </SmartPopover>
                    </div>

                    <div
                      style={{ minWidth: "70px", width: "70px" }}
                      className="d-flex justify-content-center align-items-center gap-1 flex-shrink-0"
                    >
                      <i
                        className="bi bi-files text-muted cursor-pointer hover-text-primary fs-6 p-1"
                        onClick={() => handleDuplicateChecklist(sub)}
                        title="Duplicar item"
                      ></i>
                      <i
                        className="bi bi-trash text-muted cursor-pointer hover-text-danger fs-6 p-1"
                        onClick={() =>
                          onUpdate({
                            ...task,
                            checklists: task.checklists.filter(
                              (s) => s.id !== sub.id,
                            ),
                            comments: [...task.comments, logActivity(`removeu o item "${sub.title}"`)]
                          })
                        }
                        title="Excluir item"
                      ></i>
                    </div>
                  </div>
                ))}

                <div className="d-flex align-items-center py-2 px-2 bg-light rounded-3 border border-secondary border-opacity-10 mt-2 gap-2">
                  <div style={{ flex: "1", minWidth: 0 }} className="d-flex align-items-center gap-2">
                    <i className="bi bi-plus text-primary fs-5 ms-1 flex-shrink-0"></i>
                    <textarea
                      ref={(el) => {
                        if (el) {
                          el.style.height = "auto";
                          el.style.height = el.scrollHeight + "px";
                        }
                      }}
                      className="seamless-input border-0 bg-transparent text-dark fw-medium w-100 custom-scroll"
                      style={{
                        resize: "none",
                        overflow: "hidden",
                        wordBreak: "break-all",
                        whiteSpace: "pre-wrap",
                        minHeight: "32px",
                      }}
                      rows={1}
                      placeholder="Adicionar novo item ao checklist..."
                      value={newChecklistTitle}
                      onChange={(e) => {
                        (e.target as HTMLTextAreaElement).style.height = "auto";
                        (e.target as HTMLTextAreaElement).style.height = (e.target as HTMLTextAreaElement).scrollHeight + "px";
                        setNewChecklistTitle(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleCreateChecklist();
                          (e.target as HTMLTextAreaElement).style.height = "auto";
                        }
                      }}
                    />
                  </div>

                  <div style={{ minWidth: "130px", width: "130px" }} className="d-flex justify-content-center flex-shrink-0">
                    <SmartPopover
                      isOpen={openNewSubAssigneePop}
                      onClose={() => setOpenNewSubAssigneePop(false)}
                      trigger={
                        <div
                          onClick={() => setOpenNewSubAssigneePop(!openNewSubAssigneePop)}
                          className="cursor-pointer p-1 rounded hover-bg-light transition-all d-flex align-items-center justify-content-center"
                        >
                          {newChecklistAssignee ? (
                            <div
                              className="avatar-overlap shadow-sm"
                              style={{ backgroundColor: "#3b82f6" }}
                              title={newChecklistAssignee.name}
                            >
                              {newChecklistAssignee.initials}
                            </div>
                          ) : (
                            <i className="bi bi-person-plus text-muted hover-text-primary fs-5"></i>
                          )}
                        </div>
                      }
                    >
                      <div className="bg-white border rounded-3 shadow-lg py-2" style={{ minWidth: "180px" }}>
                        <h6 className="px-3 text-muted small fw-bold mb-2">Responsável</h6>
                        <div
                          className="dropdown-item-pill d-flex align-items-center text-muted"
                          onClick={() => {
                            setNewChecklistAssignee(undefined);
                            setOpenNewSubAssigneePop(false);
                          }}
                        >
                          <i className="bi bi-dash-circle me-2"></i> Sem responsável
                        </div>
                        {allUsers.map((u) => (
                          <div
                            key={u.id}
                            className="dropdown-item-pill d-flex align-items-center"
                            onClick={() => {
                              setNewChecklistAssignee(u);
                              setOpenNewSubAssigneePop(false);
                            }}
                          >
                            <div
                              className="avatar-overlap position-relative ms-0 me-2"
                              style={{ backgroundColor: "#1e293b", border: "none" }}
                            >
                              {u.initials}
                            </div>
                            <span className={newChecklistAssignee?.id === u.id ? "text-primary fw-bold" : ""}>
                              {u.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </SmartPopover>
                  </div>

                  <div style={{ minWidth: "110px", width: "110px" }} className="d-flex justify-content-center flex-shrink-0">
                    <SmartPopover
                      isOpen={openNewSubPriorityPop}
                      onClose={() => setOpenNewSubPriorityPop(false)}
                      trigger={
                        <div
                          onClick={() => setOpenNewSubPriorityPop(!openNewSubPriorityPop)}
                          className="cursor-pointer p-1 rounded hover-bg-light transition-all d-flex align-items-center justify-content-center"
                        >
                          {newChecklistPriority && newChecklistPriority !== "Baixa" ? (
                            <i
                              className="bi bi-flag-fill fs-5"
                              style={{ color: getPriorityIconColor(newChecklistPriority) }}
                              title={newChecklistPriority}
                            ></i>
                          ) : (
                            <i className="bi bi-flag text-muted hover-text-warning fs-5"></i>
                          )}
                        </div>
                      }
                    >
                      <div className="bg-white border rounded-3 shadow-lg p-2" style={{ minWidth: "160px" }}>
                        {["Baixa", "Média", "Alta", "Urgente"].map((p) => (
                          <div
                            key={p}
                            className="dropdown-item-pill d-flex align-items-center gap-2"
                            onClick={() => {
                              setNewChecklistPriority(p);
                              setOpenNewSubPriorityPop(false);
                            }}
                          >
                            <i className="bi bi-flag-fill" style={{ color: getPriorityIconColor(p) }}></i> {p}
                          </div>
                        ))}
                      </div>
                    </SmartPopover>
                  </div>

                  <div style={{ minWidth: "40px", width: "40px" }} className="d-flex justify-content-center flex-shrink-0">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary rounded-circle d-flex align-items-center justify-content-center shadow-sm p-0"
                      style={{ width: "26px", height: "26px" }}
                      onClick={handleCreateChecklist}
                    >
                      <i className="bi bi-check-lg" style={{ fontSize: "0.85rem" }}></i>
                    </button>
                  </div>
                </div>

                {closedChecklists.length > 0 && (
                  <div className="mt-3 border-top pt-3">
                    <div
                      className="text-muted small fw-bold cursor-pointer d-inline-flex align-items-center hover-text-dark transition-all px-2"
                      onClick={() => setShowClosedChecklists(!showClosedChecklists)}
                    >
                      <i
                        className={`bi bi-chevron-${showClosedChecklists ? "down" : "right"} me-2`}
                      ></i>{" "}
                      {closedChecklists.length} itens concluídos
                    </div>
                    {showClosedChecklists && (
                      <div className="mt-2 opacity-75">
                        {closedChecklists.map((sub) => (
                          <div
                            key={sub.id}
                            className="d-flex align-items-center py-1 px-2 group"
                          >
                            <i
                              className="bi bi-check-circle-fill text-success cursor-pointer fs-5 me-3"
                              onClick={() => toggleChecklist(sub.id)}
                            ></i>
                            <span className="text-muted text-decoration-line-through fw-medium">
                              {sub.title}
                            </span>
                            <i
                              className="bi bi-trash text-muted cursor-pointer hover-text-danger ms-auto p-1"
                              onClick={() =>
                                onUpdate({
                                  ...task,
                                  checklists: task.checklists.filter(
                                    (s) => s.id !== sub.id,
                                  ),
                                })
                              }
                            ></i>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div
              className={`bg-white border rounded-4 p-3 p-md-4 shadow-sm mb-4 transition-all ${isDragOverAttachments ? "border-primary bg-primary bg-opacity-10 border-2" : "border-secondary border-opacity-10"
                }`}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragOverAttachments(true);
              }}
              onDragLeave={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setIsDragOverAttachments(false);
              }}
              onDrop={handleDropFiles}
            >
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center">
                  <i className="bi bi-paperclip me-2 text-primary fs-5"></i>
                  <h6 className="fw-bold text-dark mb-0">Arquivos Anexados</h6>
                  <span className="badge bg-secondary bg-opacity-10 text-secondary ms-2 rounded-pill fw-bold" style={{ fontSize: '0.72rem' }}>
                    {task.attachments.length}
                  </span>
                </div>

                <div className="d-flex align-items-center gap-2">
                  {isUploadingFile && (
                    <span className="text-primary small fw-semibold d-flex align-items-center gap-1.5 animate-fade">
                      <span className="spinner-border spinner-border-sm"></span> Enviando...
                    </span>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-light border fw-bold text-secondary shadow-sm transition-all hover-text-primary hover-bg-white rounded-pill px-3 py-1.5 d-inline-flex align-items-center gap-2 text-nowrap"
                    disabled={isUploadingFile}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    <i className="bi bi-cloud-arrow-up text-primary fs-6"></i>
                    <span>Novo Arquivo</span>
                  </button>
                </div>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="d-none"
                  multiple
                  onChange={handleFileUpload}
                />
              </div>

              {task.attachments.length === 0 ? (
                <div
                  className="text-center py-4 bg-light rounded-3 border border-dashed cursor-pointer transition-all hover-bg-white hover-border-primary"
                  onClick={() => fileInputRef.current?.click()}
                  title="Clique para selecionar ou arraste arquivos aqui"
                >
                  <i className="bi bi-cloud-arrow-up text-primary fs-2 mb-2 d-block opacity-75"></i>
                  <div className="text-dark small fw-bold mb-1">
                    Nenhum documento anexado a esta tarefa.
                  </div>
                  <span className="text-muted small" style={{ fontSize: '0.75rem' }}>
                    Clique aqui ou arraste arquivos (PDF, Imagens, Excel, Word) para anexar.
                  </span>
                </div>
              ) : (
                <div className="row g-3">
                  {task.attachments.map((att) => {
                    const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(att.name);
                    const isPdf = /\.(pdf)$/i.test(att.name);
                    const isExcel = /\.(xls|xlsx|csv)$/i.test(att.name);
                    const isWord = /\.(doc|docx)$/i.test(att.name);

                    let iconClass = "bi-file-earmark-fill text-secondary";
                    let bgClass = "bg-secondary";
                    if (isPdf) { iconClass = "bi-file-earmark-pdf-fill text-danger"; bgClass = "bg-danger"; }
                    else if (isExcel) { iconClass = "bi-file-earmark-excel-fill text-success"; bgClass = "bg-success"; }
                    else if (isWord) { iconClass = "bi-file-earmark-word-fill text-primary"; bgClass = "bg-primary"; }
                    else if (isImg) { iconClass = "bi-file-earmark-image-fill text-info"; bgClass = "bg-info"; }

                    return (
                      <div className="col-12 col-md-6 col-lg-4" key={att.id}>
                        <div
                          className="bg-light border rounded-3 p-3 d-flex align-items-center shadow-sm position-relative group transition-all hover-bg-white cursor-pointer hover-border-secondary"
                          onClick={() => handleViewAttachment(att)}
                        >
                          {isImg && att.url ? (
                            <div
                              className="rounded-3 border border-secondary border-opacity-25 overflow-hidden flex-shrink-0 shadow-sm me-3"
                              style={{ width: "42px", height: "42px" }}
                            >
                              <img src={att.url} alt={att.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                            </div>
                          ) : (
                            <div
                              className={`rounded-circle ${bgClass} bg-opacity-10 shadow-sm d-flex justify-content-center align-items-center me-3 flex-shrink-0`}
                              style={{ width: "42px", height: "42px" }}
                            >
                              <i className={`bi ${iconClass} fs-5`}></i>
                            </div>
                          )}

                          <div className="overflow-hidden flex-grow-1 pe-4">
                            <div
                              className="fw-bold text-dark text-truncate"
                              style={{ fontSize: "0.85rem" }}
                              title={att.name}
                            >
                              {att.name}
                            </div>
                            <div
                              className="text-muted"
                              style={{ fontSize: "0.7rem" }}
                            >
                              {att.size}
                            </div>
                          </div>

                          <button
                            type="button"
                            className="btn btn-sm btn-white text-muted border shadow-2xs rounded-circle d-flex align-items-center justify-content-center hover-text-danger hover-bg-light transition-all position-absolute"
                            style={{
                              right: "8px",
                              top: "8px",
                              width: "24px",
                              height: "24px",
                            }}
                            title="Remover anexo"
                            onClick={(e) => handleRemoveAttachment(att.id, e)}
                          >
                            <i className="bi bi-x fs-6"></i>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>

        <div
          className="bg-light d-flex flex-column"
          style={{
            flex: "30",
            minWidth: "320px",
            height: "100%",
            minHeight: 0,
            overflow: "hidden",
            transition: "all 0.3s ease",
            display: isActivityOpen ? "flex" : "none",
          }}
        >
          <div className="px-4 py-3 flex-shrink-0 border-bottom bg-white shadow-sm z-1">
            <button
              className="btn w-100 d-flex justify-content-between align-items-center shadow-sm transition-all mb-4"
              style={{
                backgroundColor: "#f8fafc",
                border: "1px solid #cbd5e1",
                borderRadius: "12px",
                padding: "12px 16px",
                cursor: "pointer"
              }}
              onClick={() => setShowHistoryModal(true)}
            >
              <div className="d-flex align-items-center gap-3 text-dark fw-bold">
                <div className="bg-primary bg-opacity-10 text-primary rounded-circle d-flex align-items-center justify-content-center shadow-sm" style={{ width: "38px", height: "38px" }}>
                  <i className="bi bi-clock-history fs-5"></i>
                </div>
                <div className="text-start">
                  <div className="text-dark fw-bold" style={{ fontSize: "0.9rem" }}>Registro de Atividades</div>
                  <div className="text-muted" style={{ fontSize: "0.65rem", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.5px" }}>
                    Ver auditoria do card
                  </div>
                </div>
              </div>
              <div className="d-flex align-items-center gap-2">
                <span className="badge bg-white text-secondary border border-secondary border-opacity-25 rounded-pill shadow-sm py-1 px-2" style={{ fontSize: "0.7rem" }}>
                  {task.comments.filter(c => c.isSystem).length} logs
                </span>
                <i className="bi bi-chevron-right text-primary small"></i>
              </div>
            </button>

            <div className="d-flex justify-content-between align-items-center px-1">
              <span className="fw-bold text-dark d-flex align-items-center gap-2" style={{ fontSize: "0.95rem" }}>
                <i className="bi bi-chat-dots-fill text-primary"></i> Comentários da Equipe
              </span>
              <span className="text-muted fw-bold" style={{ fontSize: "0.7rem" }}>
                {task.comments.filter(c => !c.isSystem).length} msgs
              </span>
            </div>
          </div>

          <div
            className="flex-grow-1 p-4 task-modal-thin-scroll position-relative"
            style={{ overflowY: "auto", minHeight: 0, backgroundColor: "#f8fafc" }}
            onScroll={() => {
              if (commentContextMenu) setCommentContextMenu(null);
            }}
          >
            <div className="activity-feed d-flex flex-column gap-3 position-relative z-1 pb-3">
              {task.comments.filter(c => !c.isSystem).length === 0 ? (
                <div className="text-center text-muted py-5 opacity-50 mt-4">
                  <i className="bi bi-chat-dots fs-1 d-block mb-2"></i>
                  <span className="small fw-bold">Nenhum comentário ainda.</span>
                </div>
              ) : (
                task.comments.filter(c => !c.isSystem).map((c) => {
                  const authorUser = resolveCommentAuthorUser(c, allUsers, loggedUser);
                  const isOwnComment = isCommentOwnedByUser(c, loggedUser);
                  const isEditingThis = editingCommentId === c.id;
                  const isDeletingThis = deletingCommentId === c.id;
                  const isContextActive = commentContextMenu?.commentId === c.id;
                  const hasReactions = Boolean(c.reactions && c.reactions.length > 0);

                  return (
                    <div
                      key={c.id}
                      onContextMenu={(e) => {
                        if (isEditingThis) return;
                        e.preventDefault();
                        e.stopPropagation();
                        setOpenCommentMenuId(null);
                        setContextMenu(null);
                        setCommentContextMenu({
                          x: e.clientX,
                          y: e.clientY,
                          commentId: c.id,
                        });
                      }}
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "10px",
                        marginTop: "6px",
                      }}
                    >
                      <div style={{ flexShrink: 0, marginTop: "2px" }}>
                        <UserAvatar
                          user={authorUser}
                          size={32}
                          showTooltip={false}
                          style={{ cursor: "default" }}
                        />
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: "8px",
                            marginBottom: "4px",
                          }}
                        >
                          <span
                            className="fw-bold text-truncate"
                            style={{ fontSize: "13px", color: "#0f172a" }}
                          >
                            {c.user}
                          </span>

                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "4px",
                              flexShrink: 0,
                            }}
                          >
                            <span
                              style={{
                                fontSize: "11px",
                                fontWeight: 500,
                                color: "#64748b",
                                whiteSpace: "nowrap",
                              }}
                            >
                              {c.time}
                            </span>

                            {c.edited && (
                              <span
                                style={{
                                  fontSize: "10.5px",
                                  color: "#94a3b8",
                                  fontStyle: "italic",
                                  whiteSpace: "nowrap",
                                }}
                              >
                                (editado)
                              </span>
                            )}

                            {isOwnComment && (
                              <SmartPopover
                                isOpen={openCommentMenuId === c.id}
                                onClose={() => {
                                  setOpenCommentMenuId(null);
                                  setHoveredCommentMenuOpt(null);
                                }}
                                placement="bottom-end"
                                zIndex={10000}
                                trigger={
                                  <button
                                    type="button"
                                    className={`comment-more-btn ${openCommentMenuId === c.id ? "active" : ""}`}
                                    title="Opções do comentário"
                                    onClick={(e) => {
                                      e.preventDefault();
                                      e.stopPropagation();
                                      setCommentContextMenu(null);
                                      setOpenCommentMenuId(openCommentMenuId === c.id ? null : c.id);
                                    }}
                                  >
                                    <i className="bi bi-three-dots-vertical" style={{ fontSize: "12px" }}></i>
                                  </button>
                                }
                              >
                                <div
                                  style={{
                                    borderRadius: "10px",
                                    backgroundColor: "#ffffff",
                                    border: "1px solid #e2e8f0",
                                    boxShadow: "0 8px 20px rgba(15, 23, 42, 0.1)",
                                    padding: "4px",
                                    minWidth: "132px",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: "2px",
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    onMouseEnter={() => setHoveredCommentMenuOpt(`edit-${c.id}`)}
                                    onMouseLeave={() => setHoveredCommentMenuOpt(null)}
                                    onClick={() => {
                                      setOpenCommentMenuId(null);
                                      setDeletingCommentId(null);
                                      setEditingCommentId(c.id);
                                      setEditingCommentText(c.text);
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "8px",
                                      width: "100%",
                                      padding: "7px 10px",
                                      borderRadius: "7px",
                                      border: "none",
                                      backgroundColor:
                                        hoveredCommentMenuOpt === `edit-${c.id}` ? "#f1f5f9" : "transparent",
                                      color: "#0f172a",
                                      fontSize: "12.5px",
                                      fontWeight: 600,
                                      cursor: "pointer",
                                      textAlign: "left",
                                    }}
                                  >
                                    <i className="bi bi-pencil" style={{ fontSize: "12px", color: "#475569" }}></i>
                                    <span>Editar</span>
                                  </button>

                                  <button
                                    type="button"
                                    onMouseEnter={() => setHoveredCommentMenuOpt(`del-${c.id}`)}
                                    onMouseLeave={() => setHoveredCommentMenuOpt(null)}
                                    onClick={() => {
                                      setOpenCommentMenuId(null);
                                      setEditingCommentId(null);
                                      setDeletingCommentId(c.id);
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: "8px",
                                      width: "100%",
                                      padding: "7px 10px",
                                      borderRadius: "7px",
                                      border: "none",
                                      backgroundColor:
                                        hoveredCommentMenuOpt === `del-${c.id}` ? "#fef2f2" : "transparent",
                                      color: "#dc2626",
                                      fontSize: "12.5px",
                                      fontWeight: 600,
                                      cursor: "pointer",
                                      textAlign: "left",
                                    }}
                                  >
                                    <i className="bi bi-trash3" style={{ fontSize: "12px", color: "#dc2626" }}></i>
                                    <span>Excluir</span>
                                  </button>
                                </div>
                              </SmartPopover>
                            )}
                          </div>
                        </div>

                        <div
                          style={{
                            backgroundColor: "#ffffff",
                            border: isEditingThis || isContextActive ? "1px solid #60a5fa" : "1px solid #dbeafe",
                            borderRadius: "14px",
                            borderTopLeftRadius: "2px",
                            padding: "10px 12px",
                            color: "#0f172a",
                            boxShadow: isContextActive
                              ? "0 0 0 3px rgba(59, 130, 246, 0.12)"
                              : "0 1px 2px rgba(15, 23, 42, 0.04)",
                            fontSize: "13.5px",
                            lineHeight: 1.45,
                            wordBreak: "break-word",
                            overflowWrap: "anywhere",
                            whiteSpace: "pre-wrap",
                            transition: "border-color 0.15s ease, box-shadow 0.15s ease",
                          }}
                        >
                          {isEditingThis ? (
                            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                              <textarea
                                autoFocus
                                rows={2}
                                className="task-modal-thin-scroll"
                                value={editingCommentText}
                                onFocus={(e) => {
                                  const len = e.currentTarget.value.length;
                                  e.currentTarget.setSelectionRange(len, len);
                                }}
                                onChange={(e) => setEditingCommentText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === "Escape") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    setEditingCommentId(null);
                                    setEditingCommentText("");
                                  } else if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    void handleSaveEditedComment(c);
                                  }
                                }}
                                style={{
                                  width: "100%",
                                  minHeight: "60px",
                                  padding: "7px 10px",
                                  borderRadius: "8px",
                                  border: "1px solid #cbd5e1",
                                  backgroundColor: "#f8fafc",
                                  color: "#0f172a",
                                  fontSize: "13px",
                                  lineHeight: 1.4,
                                  resize: "vertical",
                                  outline: "none",
                                }}
                              />
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "flex-end",
                                  alignItems: "center",
                                  gap: "6px",
                                }}
                              >
                                <button
                                  type="button"
                                  disabled={isSavingCommentAction}
                                  onClick={() => {
                                    setEditingCommentId(null);
                                    setEditingCommentText("");
                                  }}
                                  style={{
                                    padding: "4px 10px",
                                    fontSize: "11.5px",
                                    fontWeight: 600,
                                    borderRadius: "7px",
                                    border: "1px solid #cbd5e1",
                                    backgroundColor: "#ffffff",
                                    color: "#475569",
                                    cursor: "pointer",
                                  }}
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  disabled={isSavingCommentAction || !editingCommentText.trim()}
                                  onClick={() => void handleSaveEditedComment(c)}
                                  style={{
                                    padding: "4px 12px",
                                    fontSize: "11.5px",
                                    fontWeight: 600,
                                    borderRadius: "7px",
                                    border: "none",
                                    backgroundColor: "#2563eb",
                                    color: "#ffffff",
                                    cursor:
                                      isSavingCommentAction || !editingCommentText.trim()
                                        ? "not-allowed"
                                        : "pointer",
                                    opacity: !editingCommentText.trim() ? 0.6 : 1,
                                  }}
                                >
                                  Salvar
                                </button>
                              </div>
                            </div>
                          ) : (
                            c.text
                          )}
                        </div>

                        {isDeletingThis && (
                          <div
                            style={{
                              marginTop: "6px",
                              padding: "7px 10px",
                              borderRadius: "9px",
                              backgroundColor: "#fef2f2",
                              border: "1px solid #fecaca",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "8px",
                              flexWrap: "wrap",
                            }}
                          >
                            <span style={{ fontSize: "11.5px", fontWeight: 600, color: "#991b1b" }}>
                              Confirmar exclusão?
                            </span>
                            <div style={{ display: "flex", alignItems: "center", gap: "6px", marginLeft: "auto" }}>
                              <button
                                type="button"
                                disabled={isSavingCommentAction}
                                onClick={() => setDeletingCommentId(null)}
                                style={{
                                  padding: "3px 9px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  borderRadius: "6px",
                                  border: "1px solid #cbd5e1",
                                  backgroundColor: "#ffffff",
                                  color: "#475569",
                                  cursor: "pointer",
                                }}
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={isSavingCommentAction}
                                onClick={() => void handleConfirmDeleteComment(c)}
                                style={{
                                  padding: "3px 10px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  borderRadius: "6px",
                                  border: "none",
                                  backgroundColor: "#dc2626",
                                  color: "#ffffff",
                                  cursor: "pointer",
                                }}
                              >
                                Excluir
                              </button>
                            </div>
                          </div>
                        )}

                        {!isEditingThis && !isDeletingThis && (
                          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "6px" }}>
                            <div className="reaction-container">
                              <button
                                type="button"
                                onClick={() => toggleReaction(c.id)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  fontSize: "11px",
                                  fontWeight: hasReactions ? 600 : 500,
                                  padding: "3px 10px",
                                  borderRadius: "999px",
                                  border: hasReactions ? "1px solid #bfdbfe" : "1px solid #e2e8f0",
                                  backgroundColor: hasReactions ? "#eff6ff" : "#ffffff",
                                  color: hasReactions ? "#2563eb" : "#64748b",
                                  cursor: "pointer",
                                  transition: "all 0.15s ease",
                                }}
                              >
                                <i className="bi bi-eye-fill" style={{ fontSize: "11px" }}></i>
                                <span>
                                  {hasReactions ? `Visto por ${c.reactions!.length}` : "Marcar como visto"}
                                </span>
                              </button>

                              {hasReactions && (
                                <div className="reaction-tooltip text-start">
                                  <div className="fw-bold text-white mb-2" style={{ fontSize: "0.75rem", borderBottom: "1px solid rgba(255,255,255,0.1)", paddingBottom: "4px" }}>
                                    <i className="bi bi-people-fill me-1"></i> Visualizado por:
                                  </div>
                                  <div className="d-flex flex-column gap-1">
                                    {c.reactions!.map((userLog, idx) => (
                                      <div key={idx} className="d-flex align-items-center gap-2 text-light" style={{ fontSize: "0.75rem" }}>
                                        <i className="bi bi-check2-circle text-info"></i> {userLog}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={chatEndRef} />
            </div>
          </div>
          <div className="p-3 bg-white border-top flex-shrink-0 z-3">
            <div className="border border-secondary border-opacity-25 rounded-3 p-2 shadow-sm focus-within-border-primary transition-all bg-light">
              <textarea
                className="form-control border-0 shadow-none px-2 py-1 bg-transparent custom-scroll text-dark w-100"
                placeholder="Escreva um comentário ou instrução..."
                value={newComment}
                onChange={(e) => {
                  (e.target as HTMLTextAreaElement).style.height = "auto";
                  (e.target as HTMLTextAreaElement).style.height = Math.min((e.target as HTMLTextAreaElement).scrollHeight, 120) + "px";
                  setNewComment(e.target.value);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (newComment.trim()) {
                      addComment(e as any);
                      e.currentTarget.style.height = "auto";
                    }
                  }
                }}
                style={{ resize: "none", minHeight: "40px", maxHeight: "120px", fontSize: "0.9rem" }}
              />

              <div className="d-flex justify-content-between align-items-center mt-2 px-1">
                <div className="d-flex gap-2 align-items-center">
                  <button
                    type="button"
                    className="btn btn-sm btn-white border rounded-circle p-0 d-flex align-items-center justify-content-center text-secondary shadow-sm hover-text-primary hover-border-primary transition-all bg-white"
                    style={{ width: "28px", height: "28px" }}
                    onClick={(e) => {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }}
                    title="Anexar arquivo rápido"
                  >
                    <i className="bi bi-plus-lg fs-6"></i>
                  </button>
                </div>

                <div className="d-flex gap-2 align-items-center text-muted small">
                  <span style={{ fontSize: "0.65rem", opacity: 0.7 }} className="d-none d-md-inline">Enter para enviar</span>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm px-3.5 py-1.5 shadow-sm d-inline-flex align-items-center gap-2 rounded-pill fw-bold"
                    onClick={(e) => {
                      if (newComment.trim()) {
                        addComment(e as any);
                        const ta = e.currentTarget.closest('.bg-light')?.querySelector('textarea');
                        if (ta) ta.style.height = 'auto';
                      }
                    }}
                    disabled={!newComment.trim()}
                  >
                    <i className="bi bi-send-fill" style={{ fontSize: '0.8rem' }}></i>
                    <span>Enviar</span>
                  </button>
                </div>
              </div>
            </div>
          </div>




        </div>
      </div>

      {commentContextMenu && (() => {
        const targetComment = task.comments.find((item) => item.id === commentContextMenu.commentId && !item.isSystem);
        if (!targetComment) return null;
        const canModify = isCommentOwnedByUser(targetComment, loggedUser);
        const alreadySeenByMe = Boolean(targetComment.reactions?.includes(loggedUser.name));

        const handleCopyCommentText = async () => {
          try {
            if (navigator.clipboard?.writeText) {
              await navigator.clipboard.writeText(targetComment.text || "");
            } else {
              const ta = document.createElement("textarea");
              ta.value = targetComment.text || "";
              document.body.appendChild(ta);
              ta.select();
              document.execCommand("copy");
              document.body.removeChild(ta);
            }
            showToast("Copiado", "Comentário copiado para a área de transferência.", "success");
          } catch {
            showToast("Aviso", "Não foi possível copiar o texto.", "warning");
          } finally {
            setCommentContextMenu(null);
          }
        };

        return createPortal(
          <>
            <div
              style={{ position: "fixed", inset: 0, zIndex: 10019 }}
              onClick={(e) => {
                e.stopPropagation();
                setCommentContextMenu(null);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setCommentContextMenu(null);
              }}
            />
            <div
              ref={(el) => {
                if (!el) return;
                const margin = 12;
                const rect = el.getBoundingClientRect();
                let top = commentContextMenu.y;
                let left = commentContextMenu.x;

                if (left + rect.width > window.innerWidth - margin) {
                  left = window.innerWidth - rect.width - margin;
                }
                if (top + rect.height > window.innerHeight - margin) {
                  top = window.innerHeight - rect.height - margin;
                }
                if (top < margin) top = margin;
                if (left < margin) left = margin;

                el.style.top = `${top}px`;
                el.style.left = `${left}px`;
              }}
              className="comment-ctx-menu"
              style={{
                position: "fixed",
                left: commentContextMenu.x,
                top: commentContextMenu.y,
                zIndex: 10020,
              }}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
            >
              <button
                type="button"
                className="comment-ctx-item"
                onClick={() => {
                  setCommentContextMenu(null);
                  void toggleReaction(targetComment.id);
                }}
              >
                <i
                  className={`bi ${alreadySeenByMe ? "bi-eye-slash" : "bi-eye-fill"}`}
                  style={{ fontSize: "13px", color: "#2563eb", width: "15px", textAlign: "center" }}
                ></i>
                <span>{alreadySeenByMe ? "Desmarcar visto" : "Marcar como visto"}</span>
              </button>

              <button
                type="button"
                className="comment-ctx-item"
                onClick={() => void handleCopyCommentText()}
              >
                <i
                  className="bi bi-copy"
                  style={{ fontSize: "12.5px", color: "#475569", width: "15px", textAlign: "center" }}
                ></i>
                <span>Copiar texto</span>
              </button>

              {canModify && (
                <>
                  <div style={{ height: "1px", backgroundColor: "#f1f5f9", margin: "3px 4px" }} />

                  <button
                    type="button"
                    className="comment-ctx-item"
                    onClick={() => {
                      setCommentContextMenu(null);
                      setDeletingCommentId(null);
                      setEditingCommentId(targetComment.id);
                      setEditingCommentText(targetComment.text);
                    }}
                  >
                    <i
                      className="bi bi-pencil"
                      style={{ fontSize: "12.5px", color: "#475569", width: "15px", textAlign: "center" }}
                    ></i>
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    className="comment-ctx-item comment-ctx-item--danger"
                    onClick={() => {
                      setCommentContextMenu(null);
                      setEditingCommentId(null);
                      setDeletingCommentId(targetComment.id);
                    }}
                  >
                    <i
                      className="bi bi-trash3"
                      style={{ fontSize: "12.5px", color: "#dc2626", width: "15px", textAlign: "center" }}
                    ></i>
                    <span>Excluir</span>
                  </button>
                </>
              )}
            </div>
          </>,
          document.body
        );
      })()}

      {contextMenu && (() => {
        const t = currentSubtasks.find(task => task.id === contextMenu.subTaskId) || tasks.find(task => task.id === contextMenu.subTaskId);
        if (!t) return null;
        return (
          <>
            <div
              className="position-fixed top-0 start-0 w-100 h-100"
              style={{ zIndex: 99998 }}
              onClick={(e) => { e.stopPropagation(); setContextMenu(null); }}
              onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setContextMenu(null); }}
            />
            <div
              ref={(el) => {
                if (!el) return;
                const margin = 20;
                const rect = el.getBoundingClientRect();
                let newTop = contextMenu.y;
                let newLeft = contextMenu.x;

                if (newLeft + rect.width > window.innerWidth - margin) {
                  newLeft = window.innerWidth - rect.width - margin;
                }
                if (newTop + rect.height > window.innerHeight - margin) {
                  newTop = window.innerHeight - rect.height - margin;
                }
                if (newTop < margin) newTop = margin;
                if (newLeft < margin) newLeft = margin;

                el.style.top = `${newTop}px`;
                el.style.left = `${newLeft}px`;
              }}
              className="bg-white border border-secondary border-opacity-25 shadow-lg rounded-4 d-flex flex-column py-2 custom-scroll"
              style={{
                position: "fixed",
                left: contextMenu.x,
                top: contextMenu.y,
                width: "250px",
                zIndex: 99999,
                maxHeight: 'calc(100vh - 40px)',
                overflowY: 'auto',
                animation: "fadeIn 0.15s ease-out"
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3 pb-2 mb-1 border-bottom d-flex flex-column">
                <span className="fw-bold text-dark text-truncate" style={{ fontSize: '0.85rem' }}>
                  {t.title}
                </span>
                <span className="text-primary fw-bold" style={{ fontSize: '0.65rem' }}>AÇÕES RÁPIDAS</span>
              </div>

              <div className="dropdown-item-pill d-flex align-items-center gap-2 mt-1" onClick={() => { onSelectTask(t); setContextMenu(null); }}>
                <i className="bi bi-arrows-angle-expand text-muted"></i> Abrir Detalhes da Tarefa
              </div>

              <div className="dropdown-item-pill d-flex align-items-center gap-2" onClick={() => {
                setEditingTaskId(t.id);
                setContextMenu(null);
              }}>
                <i className="bi bi-pencil-square text-muted"></i> Renomear Subtarefa
              </div>

              <div className="dropdown-item-pill d-flex align-items-center gap-2" onClick={() => {
                const hasMe = t.assignees.some(a => a.id === loggedUser.id);
                const newAssignees = hasMe ? t.assignees.filter(a => a.id !== loggedUser.id) : [...t.assignees, loggedUser];
                handleEditSubtask(t.id, { assignees: newAssignees });
                setContextMenu(null);
              }}>
                <i className={`bi ${t.assignees.some(a => a.id === loggedUser.id) ? 'bi-person-dash text-warning' : 'bi-person-add text-primary'}`}></i>
                <span className={t.assignees.some(a => a.id === loggedUser.id) ? 'text-warning fw-bold' : ''}>
                  {t.assignees.some(a => a.id === loggedUser.id) ? 'Deixar Tarefa' : 'Atribuir a Mim'}
                </span>
              </div>

              <hr className="my-1 opacity-10" />
              <div className="px-3 py-1 mt-1 text-muted fw-bold" style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Mover para a etapa
              </div>
              {columns.map(col => {
                const isCurrent = col.id === t.columnId;
                return (
                  <div key={col.id} className={`dropdown-item-pill d-flex align-items-center gap-2 ${isCurrent ? 'bg-light opacity-50 pe-none' : ''}`} onClick={() => {
                    if (!isCurrent) {
                      handleEditSubtask(t.id, { columnId: col.id, comments: [...t.comments, {
                        id: String(Date.now()),
                        user: loggedUser.name,
                        avatar: loggedUser.avatarUrl,
                        text: `moveu a tarefa para a coluna "${col.title}"`,
                        time: "agora",
                        isSystem: true,
                        ...(col.id === "concluido" ? { completionDate: obterDataHoraLocalISO() } : {}),
                      }] });
                      setContextMenu(null);
                    }
                  }}>
                    <div className="rounded-circle shadow-sm" style={{ width: '8px', height: '8px', backgroundColor: col.color }}></div>
                    <span className={isCurrent ? 'text-muted' : 'text-dark'} style={{ fontSize: '0.8rem' }}>{col.title}</span>
                    {isCurrent && <i className="bi bi-check2 ms-auto text-muted"></i>}
                  </div>
                );
              })}

              <hr className="my-1 opacity-10" />
              <div className="px-3 py-1 mt-1 text-muted fw-bold" style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Ajustar Prioridade
              </div>
              <div className="px-3 py-1 d-flex gap-1 justify-content-between">
                {["Baixa", "Média", "Alta", "Urgente"].map(p => {
                  const isSelected = t.priority === p;
                  return (
                    <button key={p} className={`btn btn-sm d-flex justify-content-center align-items-center rounded ${isSelected ? 'bg-light border border-secondary border-opacity-25 shadow-sm' : 'border-0 hover-bg-light'}`}
                      style={{ width: '42px', height: '34px', backgroundColor: isSelected ? '#f8fafc' : 'transparent' }}
                      title={`Definir como ${p}`}
                      onClick={() => {
                        if (!isSelected) {
                          handleEditSubtask(t.id, { priority: p as any });
                          setContextMenu(null);
                        }
                      }}>
                      <i className={`bi ${isSelected ? 'bi-flag-fill' : 'bi-flag'}`} style={{ color: getPriorityIconColor(p), fontSize: '0.95rem' }}></i>
                    </button>
                  );
                })}
              </div>

              <hr className="my-1 opacity-10" />
              <div className="dropdown-item-pill d-flex align-items-center gap-2 mt-1 text-danger hover-text-danger transition-all mx-2" style={{ backgroundColor: 'rgba(239, 68, 68, 0.05)' }} onClick={() => {
                handleDeleteSubtask(t.id);
                setContextMenu(null);
              }}>
                <i className="bi bi-trash3-fill"></i> Excluir Subtarefa
              </div>
            </div>
          </>
        )
      })()}

      {showHistoryModal && (
        <div
          className="app-modal-backdrop"
          style={{
            zIndex: 1100,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
          }}
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            className="bg-light rounded-4 shadow-lg d-flex flex-column overflow-hidden border border-secondary border-opacity-25 app-adaptive-modal"
            style={{ width: "min(94vw, 550px)", maxWidth: "550px", height: "min(82dvh, 680px)", maxHeight: "calc(100dvh - 32px)", animation: "slideDownControl 0.2s ease-out" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="app-modal-header bg-white px-4 py-3 border-bottom d-flex justify-content-between align-items-center shadow-sm z-1 flex-shrink-0" style={{ flexShrink: 0 }}>
              <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                <i className="bi bi-clock-history text-primary fs-5"></i> Histórico de Atividades
              </h6>
              <button className="btn-close" onClick={() => setShowHistoryModal(false)}></button>
            </div>

            <div className="app-modal-body app-modal-scroll p-4 flex-grow-1 position-relative" style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto", backgroundColor: "#f8fafc" }}>
              <div className="position-absolute bg-secondary bg-opacity-25" style={{ left: '42px', top: '24px', bottom: '24px', width: '2px', zIndex: 0 }}></div>

              <div className="activity-feed d-flex flex-column gap-3 position-relative z-1 pb-3">
                <div className="d-flex align-items-start group">
                  <div className="rounded-circle bg-white border border-secondary border-opacity-25 shadow-sm d-flex justify-content-center align-items-center flex-shrink-0" style={{ width: '32px', height: '32px', margin: '0 5px' }}>
                    <i className="bi bi-rocket-takeoff text-primary fs-6"></i>
                  </div>
                  <div className="ms-3 pt-1">
                    <div className="text-secondary" style={{ fontSize: '0.85rem' }}>
                      <span className="fw-bold text-dark">Sistema</span> criou a tarefa operacional.
                    </div>
                    <div className="text-muted mt-1" style={{ fontSize: '0.65rem' }}>Registro inicial</div>
                  </div>
                </div>

                {task.comments.filter(c => c.isSystem).map(c => {
                  let sysIcon = "bi-arrow-right-short"; let sysColor = "text-secondary";
                  let contextBadge = null;

                  if (c.text.includes("subtarefa") || c.text.includes("item")) {
                    contextBadge = <span className="badge bg-light text-secondary border border-secondary border-opacity-25 rounded-pill me-2 shadow-sm" style={{ fontSize: '0.6rem' }}><i className="bi bi-ui-checks me-1"></i>Subtarefa</span>;
                  } else if (!c.text.includes("criou a tarefa operacional")) {
                    contextBadge = <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 rounded-pill me-2 shadow-sm" style={{ fontSize: '0.6rem' }}><i className="bi bi-card-heading me-1"></i>Card Principal</span>;
                  }

                  if (c.text.includes("concluíd")) { sysIcon = "bi-check2-circle"; sysColor = "text-success"; }
                  else if (c.text.includes("pendente")) { sysIcon = "bi-circle"; sysColor = "text-warning"; }
                  else if (c.text.includes("prioridade")) {
                    sysIcon = "bi-flag-fill";
                    if (c.text.includes("Urgente")) sysColor = "text-danger";
                    else if (c.text.includes("Alta")) sysColor = "text-warning";
                    else if (c.text.includes("Média")) sysColor = "text-info";
                    else sysColor = "text-secondary";
                  }
                  else if (c.text.includes("anex") || c.text.includes("documento")) { sysIcon = "bi-paperclip"; sysColor = "text-info"; }
                  else if (c.text.includes("coluna")) { sysIcon = "bi-kanban"; sysColor = "text-primary"; }
                  else if (c.text.includes("criou") || c.text.includes("duplicou") || c.text.includes("adicionou")) { sysIcon = "bi-plus-circle"; sysColor = "text-primary"; }
                  else if (c.text.includes("removeu")) {
                    if (c.text.includes("anexo") || c.text.includes("subtarefa") || c.text.includes("item")) {
                      sysIcon = "bi-trash"; sysColor = "text-danger";
                    } else {
                      sysIcon = "bi-person-dash"; sysColor = "text-warning";
                    }
                  }
                  else if (c.text.includes("atribuiu") || c.text.includes("assumiu")) { sysIcon = "bi-person-fill"; sysColor = "text-primary"; }

                  return (
                    <div key={c.id} className="d-flex align-items-start group mt-1">
                      <div className="rounded-circle bg-white border border-secondary border-opacity-25 shadow-sm d-flex justify-content-center align-items-center flex-shrink-0" style={{ width: '32px', height: '32px', margin: '0 5px' }}>
                        <i className={`bi ${sysIcon} ${sysColor} fs-6`}></i>
                      </div>
                      <div className="ms-3 pt-1 w-100" style={{ minWidth: 0 }}>
                        <div className="bg-white px-3 py-2 border border-secondary border-opacity-10 rounded-3 shadow-sm" style={{ fontSize: '0.85rem', lineHeight: '1.2', wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>
                          <span className="fw-bold text-dark me-2">{c.user}</span>
                          {contextBadge}
                          <span className="text-secondary">{c.text}</span>

                          {c.attachedFile && (
                            <div
                              className="mt-2 p-2 border border-secondary border-opacity-25 rounded-3 bg-light d-flex align-items-center gap-2 cursor-pointer hover-border-primary transition-all shadow-sm"
                              onClick={() => handleViewAttachment(c.attachedFile!)}
                            >
                              <div className="bg-white border rounded shadow-sm d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden" style={{ width: '32px', height: '32px' }}>
                                {/\.(jpg|jpeg|png|gif|webp)$/i.test(c.attachedFile.name) ? (
                                  <img src={c.attachedFile.url} alt="thumb" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                ) : (
                                  <i className="bi bi-file-earmark-text-fill text-primary fs-6"></i>
                                )}
                              </div>
                              <div className="overflow-hidden w-100">
                                <div className="fw-bold text-dark text-truncate" style={{ fontSize: '0.75rem' }} title={c.attachedFile.name}>{c.attachedFile.name}</div>
                                <div className="text-muted d-flex justify-content-between" style={{ fontSize: '0.65rem' }}>
                                  <span>{c.attachedFile.size}</span>
                                  <span className="text-primary fw-bold">Abrir</span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="text-muted mt-1 ms-1" style={{ fontSize: '0.65rem' }}>{c.time}</div>
                      </div>
                    </div>
                  );
                })}
                <div ref={historyEndRef} />
              </div>
            </div>
          </div>
        </div>
      )}
      {showConfirmClose && (
        <div
          className="position-absolute top-0 start-0 w-100 h-100 d-flex align-items-center justify-content-center z-3"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.45)', backdropFilter: 'blur(4px)', padding: '16px', boxSizing: 'border-box' }}
          onClick={(e) => { e.stopPropagation(); setShowConfirmClose(false); }}
        >
          <div
            className="bg-white p-4 rounded-4 shadow-lg border border-secondary border-opacity-25 d-flex flex-column overflow-hidden"
            style={{ width: 'min(92vw, 480px)', maxWidth: '480px', maxHeight: 'calc(100% - 16px)', animation: 'slideDownControl 0.2s ease-out' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="d-flex align-items-center justify-content-between mb-3">
              <div className="d-flex align-items-center gap-3">
                <div
                  className="rounded-circle d-flex align-items-center justify-content-center flex-shrink-0"
                  style={{ width: '42px', height: '42px', backgroundColor: '#fef3c7', border: '1px solid #fde68a' }}
                >
                  <i className="bi bi-exclamation-triangle-fill fs-5" style={{ color: '#d97706' }}></i>
                </div>
                <div className="d-flex flex-column">
                  <h5 className="fw-bold text-dark mb-0 fs-6">Alterações Não Salvas</h5>
                  <span className="text-muted" style={{ fontSize: '0.78rem' }}>Confirmação de salvamento</span>
                </div>
              </div>

              <button
                type="button"
                className="btn btn-sm btn-white border-0 text-secondary hover-text-danger hover-bg-light rounded-circle d-flex align-items-center justify-content-center"
                style={{ width: '32px', height: '32px' }}
                onClick={(e) => { e.stopPropagation(); setShowConfirmClose(false); }}
                title="Fechar / Cancelar (Esc)"
              >
                <i className="bi bi-x-lg"></i>
              </button>
            </div>

            <p className="text-secondary mb-3" style={{ fontSize: '0.86rem', lineHeight: '1.5' }}>
              Você possui modificações pendentes nesta tarefa. Deseja salvar as alterações antes de continuar?
            </p>

            <div
              className="mb-3 p-3 rounded-3 bg-light border border-secondary border-opacity-10 custom-scroll"
              style={{ maxHeight: '180px', overflowY: 'auto' }}
            >
              <div className="fw-bold text-secondary text-uppercase d-flex align-items-center gap-2 mb-2" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>
                <i className="bi bi-list-check fs-6 text-primary"></i>
                <span>Modificações identificadas:</span>
              </div>
              <div className="d-flex flex-column gap-2">
                {currentChanges.map((c, i) => (
                  <div
                    key={i}
                    className="d-flex align-items-center gap-2.5 px-2.5 py-1.5 rounded-2 bg-white border border-secondary border-opacity-10 shadow-2xs"
                  >
                    <div
                      className="rounded-circle d-flex align-items-center justify-content-center bg-danger bg-opacity-10 text-danger flex-shrink-0"
                      style={{ width: '20px', height: '20px' }}
                    >
                      <i className="bi bi-pencil-fill" style={{ fontSize: '0.62rem' }}></i>
                    </div>
                    <span className="text-dark fw-medium text-truncate" style={{ fontSize: '0.82rem' }} title={c}>
                      {c}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="d-flex justify-content-between align-items-center gap-2 pt-3 border-top mt-2">
              <button
                type="button"
                className="btn btn-sm btn-outline-danger fw-bold rounded-pill px-3.5 py-2 d-inline-flex align-items-center justify-content-center gap-2 transition-all shadow-none text-nowrap"
                style={{ fontSize: '0.84rem' }}
                disabled={isSaving}
                onClick={(e) => { e.stopPropagation(); executePendingAction(false); }}
              >
                <i className="bi bi-trash3 fs-6"></i>
                <span>Descartar</span>
              </button>

              <button
                type="button"
                className="btn btn-sm btn-primary fw-bold rounded-pill px-4 py-2 shadow-sm d-inline-flex align-items-center justify-content-center gap-2 transition-all text-nowrap"
                style={{ fontSize: '0.84rem' }}
                disabled={isSaving}
                onClick={(e) => { e.stopPropagation(); executePendingAction(true); }}
              >
                {isSaving ? (
                  <>
                    <span className="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
                    <span>Salvando...</span>
                  </>
                ) : (
                  <>
                    <i className="bi bi-check2 fs-5 lh-1"></i>
                    <span>Salvar e Fechar</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// =========================================================================
// 4. COMPONENTE PRINCIPAL KANBAN BOARD
// =========================================================================
export const Kanban = ({ loggedUser }: { loggedUser: User }) => {
  const { showContextMenu } = useContextMenu();
  const location = useLocation();
  const navigate = useNavigate();
  const navigationState = location.state as { openKanbanTaskId?: string | number } | null;
  const openKanbanTaskId = navigationState?.openKanbanTaskId;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Estados para a Lista Aprimorada
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [quickFilter, setQuickFilter] = useState<'open' | 'mine' | 'overdue' | 'urgent' | 'completed' | 'all'>('open');
  const [sortField, setSortField] = useState<'title' | 'dueDate' | 'priority' | 'status'>('dueDate');
  const [hideCompletedCardsOnBoard, setHideCompletedCardsOnBoard] = useState(false);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [inlineStatusPopId, setInlineStatusPopId] = useState<string | null>(null);
  const [inlinePrioPopId, setInlinePrioPopId] = useState<string | null>(null);
  const [bulkStatusPopOpen, setBulkStatusPopOpen] = useState(false);
  const [bulkPrioPopOpen, setBulkPrioPopOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      fetch("http://localhost:3000/api/kanban").then(res => res.json()),
      fetch("http://localhost:3000/api/users").then(res => res.json()).catch(() => [])
    ])
      .then(([tasksData, usersData]) => {
        const savedMetaRaw = localStorage.getItem("agross_user_profile_meta_active");
        const savedMeta = savedMetaRaw ? JSON.parse(savedMetaRaw) : null;
        const mergeUserMeta = (u: any) => {
          if (!u) return u;
          try {
            const perUserRaw = localStorage.getItem(`agross_user_profile_meta_${u.id}`);
            const meta = perUserRaw ? JSON.parse(perUserRaw) : (savedMeta && String(savedMeta.id) === String(u.id) ? savedMeta : null);
            return meta ? { ...u, ...meta } : u;
          } catch {
            return u;
          }
        };
        const mappedTasks = tasksData.map((t: any) => {
          const isRot = Boolean(t.is_rotina) || t.columnId === "rotinas";
          return {
            ...t,
            is_rotina: isRot,
            columnId: isRot ? "rotinas" : (t.columnId || "backlog"),
            frequencia: isRot ? (t.frequencia || "semanal") : null,
            proxima_execucao: isRot ? (t.proxima_execucao || t.dueDate || "") : null,
            checklists: t.checklists || t.subtasks || [],
            assignees: Array.isArray(t.assignees) ? t.assignees.map(mergeUserMeta) : [],
          };
        });
        setTasks(mappedTasks);
        const validUsers = (usersData.length > 0 ? usersData : [loggedUser]).map(mergeUserMeta);
        setAllUsers(validUsers);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Erro ao carregar dados do Kanban:", err);
        setAllUsers([loggedUser]);
        setIsLoading(false);
      });
  }, [loggedUser]);

  // Atualização reativa imediata quando o usuário salva o perfil na Sidebar
  useEffect(() => {
    const handleProfileUpdated = (event: Event) => {
      const updated = (event as CustomEvent<User>).detail;
      if (!updated) return;
      setAllUsers((prev) =>
        prev.map((u) => (String(u.id) === String(updated.id) ? { ...u, ...updated } : u))
      );
      setTasks((prev) =>
        prev.map((t) => {
          const hadUser = (t.assignees || []).some((u) => String(u.id) === String(updated.id));
          if (!hadUser) return t;
          const nextAssignees = (t.assignees || []).map((u) =>
            String(u.id) === String(updated.id) ? { ...u, ...updated } : u
          );
          const nextTask = { ...t, assignees: nextAssignees };
          // Persiste também via PUT /api/kanban/:id para sincronizar no banco mesmo se PUT /api/users/:id não estiver carregado
          fetch(`http://localhost:3000/api/kanban/${t.id}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(nextTask),
          }).catch(() => {});
          return nextTask;
        })
      );
    };
    window.addEventListener("agross:user-updated", handleProfileUpdated);
    return () => window.removeEventListener("agross:user-updated", handleProfileUpdated);
  }, []);

  const [taskPath, setTaskPath] = useState<Task[]>([]);
  const initialSessionSubtasksMap = useRef<Map<string, Task[]>>(new Map());

  const handleOpenTask = useCallback((t: Task) => {
    initialSessionSubtasksMap.current.clear();
    const subs = tasks.filter(child => child.parentId === t.id);
    initialSessionSubtasksMap.current.set(t.id, JSON.parse(JSON.stringify(subs)));
    setTaskPath([t]);
  }, [tasks]);

  useEffect(() => {
    if (openKanbanTaskId === undefined || isLoading) return;
    const target = tasks.find(task => String(task.id) === String(openKanbanTaskId));
    if (target) {
      handleOpenTask(target);
    } else {
      toast.error('A tarefa selecionada não foi encontrada no Kanban.');
    }
    navigate(location.pathname, { replace: true, state: null });
  }, [openKanbanTaskId, isLoading, tasks, handleOpenTask, navigate, location.pathname]);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [showModalNew, setShowModalNew] = useState(false);

  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    priority: "Média" as "Baixa" | "Média" | "Alta" | "Urgente",
    tag: "Processo" as "Processo" | "Dispositivo" | "Melhoria" | "Layout" | "Rotina",
    dueDate: "",
    assignees: [] as string[],
    is_rotina: false,
    frequencia: "semanal" as RotinaFrequencia,
    proxima_execucao: "",
  });
  const [toastMsg, setToastMsg] = useState<{
    title: string;
    msg: string;
    type: "danger" | "success";
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterTag, setFilterTag] = useState<string>("Todas");
  const [filterPriority, setFilterPriority] = useState<string>("Todas");
  const [filterAssignee, setFilterAssignee] = useState<string>("Todos");
  const [filterRotinaFreq, setFilterRotinaFreq] = useState<string>("Todas");
  const [filterRotinaCiclo, setFilterRotinaCiclo] = useState<string>("Todos");
  const [groupBy, setGroupBy] = useState<"column" | "priority" | "dueDate">("column");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");

  const activeFiltersCount = useMemo(() => {
    let count = 0;
    if (filterTag !== "Todas") count++;
    if (filterPriority !== "Todas") count++;
    if (filterAssignee !== "Todos") count++;
    if ((filterTag === "Todas" || filterTag === "Rotina") && filterRotinaFreq !== "Todas") count++;
    if ((filterTag === "Todas" || filterTag === "Rotina") && filterRotinaCiclo !== "Todos") count++;
    return count;
  }, [filterTag, filterPriority, filterAssignee, filterRotinaFreq, filterRotinaCiclo]);

  const handleClearAllFilters = () => {
    setFilterTag("Todas");
    setFilterPriority("Todas");
    setFilterAssignee("Todos");
    setFilterRotinaFreq("Todas");
    setFilterRotinaCiclo("Todos");
  };

  const [showFilterDrop, setShowFilterDrop] = useState(false);
  const [openFilterAssigneeDrop, setOpenFilterAssigneeDrop] = useState(false);
  const [showGroupDrop, setShowGroupDrop] = useState(false);

  const [openNewTaskAssignee, setOpenNewTaskAssignee] = useState(false);
  const [openNewTaskDatePicker, setOpenNewTaskDatePicker] = useState(false);
  const [openNewTaskRotinaDatePicker, setOpenNewTaskRotinaDatePicker] = useState(false);
  const [calendarViewNewTask, setCalendarViewNewTask] = useState(new Date());

  const [activePopover, setActivePopover] = useState<{ taskId: string, type: 'checklist' | 'comments' | 'attachments' } | null>(null);
  const [popoverTab, setPopoverTab] = useState<'comments' | 'history'>('comments');
  const [quickComment, setQuickComment] = useState("");
  const boardContainerRef = useRef<HTMLDivElement>(null);
  const [isDraggingBoard, setIsDraggingBoard] = useState(false);
  const [startX, setStartX] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [viewingFile, setViewingFile] = useState<Attachment | null>(null);
  const [hoveredReactionId, setHoveredReactionId] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{ mouseX: number; mouseY: number; task: Task } | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null);

  // 1. Adicione o estado para controlar o modal de exclusão em massa
  const [showBulkDeleteConfirm, setShowBulkDeleteConfirm] = useState(false);

  // 2. Função que apenas abre o modal quando clica na lixeira
  const handleBulkDeleteClick = () => {
    setShowBulkDeleteConfirm(true);
  };

  // 3. Função que realmente deleta no banco quando o usuário clica em "Excluir Tudo" no modal
  const confirmBulkDelete = async () => {
    const idsToDelete = [...selectedTaskIds];

    // Atualiza a tela primeiro (UI otimista)
    setTasks(prev => prev.filter(t => !idsToDelete.includes(t.id)));
    setSelectedTaskIds([]);
    setShowBulkDeleteConfirm(false); // Fecha o modal
    showToast("Excluído", `${idsToDelete.length} tarefas excluídas com sucesso.`, "success");

    // Deleta no banco de dados
    for (const id of idsToDelete) {
      fetch(`http://localhost:3000/api/kanban/${id}`, {
        method: "DELETE",
      }).catch(err => console.error(err));
    }
  };

  const [zoomScale, setZoomScale] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [isDraggingImage, setIsDraggingImage] = useState(false);
  const [startPan, setStartPan] = useState({ x: 0, y: 0 });

  const handleZoom = (factor: number) => {
    setZoomScale(prev => Math.min(Math.max(0.2, prev * factor), 5));
  };

  const resetZoom = () => {
    setZoomScale(1);
    setPan({ x: 0, y: 0 });
  };

  const showToast = (
    title: string,
    msg: string,
    type: "danger" | "success" = "danger",
  ) => {
    setToastMsg({ title, msg, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const moveTask = async (
    taskId: string,
    direction: "next" | "prev" | "exact",
    targetColId?: string,
  ) => {
    const columnOrder = COLUMNS.map((c) => c.id);
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    let newColumnId = task.columnId;

    if (direction === "exact" && targetColId) {
      newColumnId = targetColId;
    } else {
      const currentIndex = columnOrder.indexOf(task.columnId);
      const newIndex =
        direction === "next" ? currentIndex + 1 : currentIndex - 1;
      if (newIndex >= 0 && newIndex < columnOrder.length)
        newColumnId = columnOrder[newIndex];
    }

    if (newColumnId !== task.columnId) {
      if (newColumnId === "execucao") {
        const execTasksCount = tasks.filter(
          (t) => t.columnId === "execucao",
        ).length;
        const limit = COLUMNS.find((c) => c.id === "execucao")?.wipLimit || Infinity;
        if (execTasksCount >= limit) {
          showToast(
            "Bloqueio de WIP",
            `A coluna de Execução atingiu o limite de ${limit} tarefas.`,
            "danger",
          );
          return;
        }
      }

      const newColTitle = COLUMNS.find((c) => c.id === newColumnId)?.title || newColumnId;

      const moveLog: Comment = {
        id: String(Date.now() + Math.random()),
        user: loggedUser.name,
        avatar: loggedUser.avatarUrl,
        text: `moveu a tarefa para a coluna "${newColTitle}"`,
        time: obterHoraAtual(),
        isSystem: true,
        ...(newColumnId === "concluido" ? { completionDate: obterDataHoraLocalISO() } : {}),
      };

      const isMovingToRotina = newColumnId === "rotinas";
      const todayStr = new Date().toISOString().split("T")[0];

      const updatedTask: Task = {
        ...task,
        columnId: newColumnId,
        is_rotina: isMovingToRotina,
        tag: isMovingToRotina ? "Rotina" : task.tag,
        frequencia: isMovingToRotina ? (task.frequencia || "semanal") : null,
        proxima_execucao: isMovingToRotina ? (task.proxima_execucao || task.dueDate || todayStr) : null,
        comments: [...task.comments, moveLog]
      };

      setTasks(tasks.map((t) => (t.id === taskId ? updatedTask : t)));

      if (newColumnId === "concluido") {
        showToast("Demanda Concluída! 🎉", "A tarefa foi concluída e movida para o Arquivo de Concluídas.", "success");
      }

      try {
        await fetch(`http://localhost:3000/api/kanban/${taskId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedTask),
        });
      } catch (e) {
        console.error(e);
      }
    }
  };

  const handleDuplicateTask = async (taskToDuplicate: Task) => {
    const newTask: Task = {
      ...taskToDuplicate,
      id: String(Date.now()),
      title: `${taskToDuplicate.title} (Cópia)`,
      columnId: "backlog",
      comments: [{ id: String(Date.now() + 1), user: loggedUser.name, avatar: loggedUser.avatarUrl, text: `criou a tarefa como uma cópia de "${taskToDuplicate.title}"`, time: "agora", isSystem: true }],
      attachments: [],
      checklists: taskToDuplicate.checklists.map(c => ({ ...c, id: String(Date.now()) + Math.random().toString().slice(2, 5) })),
    };

    const subTasksToDuplicate = tasks.filter(t => t.parentId === taskToDuplicate.id);
    const newSubTasks = subTasksToDuplicate.map((sub, index) => ({
      ...sub,
      id: String(Date.now() + 10 + index),
      parentId: newTask.id,
      comments: [{ id: String(Date.now() + 20 + index), user: loggedUser.name, avatar: loggedUser.avatarUrl, text: `subtarefa copiada de "${taskToDuplicate.title}"`, time: "agora", isSystem: true }],
      attachments: []
    }));

    const allNewTasks = [newTask, ...newSubTasks];
    setTasks(prev => [...allNewTasks, ...prev]);

    try {
      for (const t of allNewTasks) {
        await fetch("http://localhost:3000/api/kanban", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(t),
        });
      }
      showToast("Sucesso", "Tarefa duplicada com sucesso para o Backlog.", "success");
    } catch (e) {
      console.error(e);
      showToast("Erro", "Falha ao duplicar tarefa.", "danger");
    }
  };

  const handleDragStart = (
    e: React.DragEvent<HTMLDivElement>,
    taskId: string,
  ) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = "move";
    setTimeout(() => {
      const el = document.getElementById(`card-${taskId}`);
      if (el) el.style.opacity = "0.4";
    }, 0);
  };
  const handleDragEnd = (
    _e: React.DragEvent<HTMLDivElement>,
    taskId: string,
  ) => {
    setDraggedTaskId(null);
    const el = document.getElementById(`card-${taskId}`);
    if (el) el.style.opacity = "1";
  };
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>, columnId: string) => {
    e.preventDefault();
    if (draggedTaskId) moveTask(draggedTaskId, "exact", columnId);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;

    const assignees = allUsers.filter((u) => newTask.assignees.includes(u.id));
    const todayStr = new Date().toISOString().split("T")[0];
    const isRotina = Boolean(newTask.is_rotina);
    const proxExec = isRotina
      ? (newTask.proxima_execucao || newTask.dueDate || todayStr)
      : null;

    const task: Task = {
      id: String(Date.now()),
      title: newTask.title,
      description: newTask.description,
      priority: newTask.priority,
      tag: isRotina ? "Rotina" : newTask.tag,
      area: "",
      columnId: isRotina ? "rotinas" : "backlog",
      assignees: assignees,
      startDate: todayStr,
      dueDate: isRotina ? (proxExec || todayStr) : (newTask.dueDate || todayStr),
      checklists: [],
      comments: [],
      attachments: [],
      approved: false,
      is_rotina: isRotina,
      frequencia: isRotina ? (newTask.frequencia || "semanal") : null,
      proxima_execucao: proxExec,
    };

    setTasks([task, ...tasks]);
    setNewTask({
      title: "",
      description: "",
      priority: "Média",
      tag: "Processo",
      dueDate: "",
      assignees: [] as string[],
      is_rotina: false,
      frequencia: "semanal",
      proxima_execucao: "",
    });
    setShowModalNew(false);

    try {
      await fetch("http://localhost:3000/api/kanban", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(task),
      });
      showToast(
        "Sucesso",
        isRotina
          ? "Nova tarefa de rotina cadastrada na coluna ROTINAS."
          : "Nova demanda inserida e salva no banco.",
        "success",
      );
    } catch (e) {
      console.error(e);
      showToast("Erro", "Falha ao gravar tarefa no banco de dados.", "danger");
    }
  };

  const handleExecutarRotina = async (task: Task, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }

    const now = new Date();
    const hojeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const dataPrevistaStr = (task.proxima_execucao || task.dueDate || hojeStr).split("T")[0];
    const noPrazo = hojeStr <= dataPrevistaStr;
    const freq = task.frequencia || "semanal";
    const novaProximaExecucao = calcularProximaDataCiclo(dataPrevistaStr, freq);

    try {
      const res = await fetch(`http://localhost:3000/api/kanban/rotinas/${task.id}/executar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          usuario_id: loggedUser.id,
          usuario_nome: loggedUser.name,
          usuario_avatar: loggedUser.avatarUrl,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        const updatedTask: Task = {
          ...task,
          ...(data.task || {}),
          is_rotina: true,
          columnId: "rotinas",
          frequencia: freq,
          proxima_execucao: data.task?.proxima_execucao || novaProximaExecucao,
          dueDate: data.task?.proxima_execucao || novaProximaExecucao,
          checklists: data.task?.checklists || data.task?.subtasks || task.checklists || [],
        };
        if (data.log) {
          salvarLogRotinaStorage(data.log);
        }
        setTasks((prev) => prev.map((t) => (t.id === task.id ? updatedTask : t)));
        setTaskPath((prev) => prev.map((p) => (p.id === task.id ? updatedTask : p)));
        toast.success(
          `Execução registrada (${noPrazo ? "No prazo" : "Com atraso"})! Próxima: ${formatarDataVisual(updatedTask.proxima_execucao || novaProximaExecucao)}`
        );
        return;
      }
    } catch {
      // Fallback para cálculo local + PUT /api/kanban/:id caso o processo backend ainda não tenha sido reiniciado
    }

    const logLocal: RotinaLogLocal = {
      id: `local-${Date.now()}`,
      tarefa_id: task.id,
      tarefa_titulo: task.title,
      frequencia: freq,
      usuario_id: loggedUser.id,
      usuario_nome: loggedUser.name,
      data_prevista: dataPrevistaStr,
      data_execucao: now.toISOString(),
      no_prazo: noPrazo,
    };
    salvarLogRotinaStorage(logLocal);

    const logComment: Comment = {
      id: String(Date.now() + Math.random()),
      user: loggedUser.name,
      avatar: loggedUser.avatarUrl,
      text: `registrou execução da rotina (${noPrazo ? "No prazo" : "Com atraso"}) · Próximo ciclo: ${formatarDataVisual(novaProximaExecucao)}`,
      time: obterHoraAtual(),
      isSystem: true,
    };

    const updatedTask: Task = {
      ...task,
      is_rotina: true,
      columnId: "rotinas",
      tag: "Rotina",
      frequencia: freq,
      proxima_execucao: novaProximaExecucao,
      dueDate: novaProximaExecucao,
      comments: [...task.comments, logComment],
    };

    await handleUpdateTask(updatedTask);
    toast.success(
      `Execução registrada (${noPrazo ? "No prazo" : "Com atraso"})! Próxima: ${formatarDataVisual(novaProximaExecucao)}`
    );
  };

  const handleCreateSubtask = async (subTask: Task) => {
    setTasks(prev => {
      if (prev.some(t => t.id === subTask.id)) {
        return prev.map(t => (t.id === subTask.id ? subTask : t));
      }
      return [subTask, ...prev];
    });

    try {
      const res = await fetch("http://localhost:3000/api/kanban", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subTask),
      });
      if (!res.ok) {
        throw new Error(`HTTP error ${res.status}`);
      }
      showToast("Sucesso", `Subtarefa "${subTask.title}" criada e salva.`, "success");
    } catch (e) {
      console.error("Erro ao gravar subtarefa no banco:", e);
      showToast("Erro", "Falha ao gravar subtarefa no banco de dados.", "danger");
    }
  };

  const handleUpdateTask = async (updatedTask: Task) => {
    setTasks(prev => prev.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
    setTaskPath(prev => prev.map(p => p.id === updatedTask.id ? updatedTask : p));

    try {
      await fetch(`http://localhost:3000/api/kanban/${updatedTask.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatedTask),
      });
    } catch (e) {
      console.error("Erro no Update DB", e);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    const taskData = tasks.find(t => t.id === taskId);
    setTasks(prev => prev.filter((t) => t.id !== taskId));
    setSelectedTaskIds(prev => prev.filter(id => id !== taskId));

    try {
      if (taskData && taskData.attachments.length > 0) {
        for (const att of taskData.attachments) {
          if (att.url) {
            const urlParts = att.url.split('/');
            const filename = decodeURIComponent(urlParts[urlParts.length - 1]);
            await fetch(`http://localhost:3000/api/upload/${filename}`, { method: 'DELETE' })
              .catch(err => console.error(`Erro ao deletar anexo ${filename}:`, err));
          }
        }
      }

      await fetch(`http://localhost:3000/api/kanban/${taskId}`, {
        method: "DELETE",
      });
    } catch (e) {
      console.error("Erro fatal no Delete DB", e);
    }
  };

  const abrirMenuTarefa = (event: React.MouseEvent<HTMLElement>, task: Task) => {
    event.stopPropagation();
    const items: ContextMenuItem[] = [
      { sectionTitle: task.title || 'Tarefa' },
      { label: 'Abrir Detalhes', icon: <i className="bi bi-arrows-angle-expand" />, onClick: () => handleOpenTask(task) },
      ...(task.is_rotina || task.columnId === 'rotinas'
        ? [{ label: 'Registrar Execução', icon: <i className="bi bi-check2-circle" />, onClick: () => void handleExecutarRotina(task) }]
        : []),
      ...(task.columnId === 'concluido'
        ? [{ label: 'Reabrir Tarefa', icon: <i className="bi bi-arrow-counterclockwise" />, onClick: () => void moveTask(task.id, 'exact', 'execucao') }]
        : []),
      { divider: true },
      { sectionTitle: 'Mover para a etapa' },
      ...COLUMNS.map(column => ({
        label: column.title,
        icon: <i className="bi bi-circle-fill" style={{ color: column.color, fontSize: 8 }} />,
        disabled: column.id === task.columnId,
        onClick: () => void moveTask(task.id, 'exact', column.id),
      })),
      { divider: true },
      { sectionTitle: 'Alterar prioridade' },
      ...(['Baixa', 'Média', 'Alta', 'Urgente'] as const).map(priority => ({
        label: priority,
        icon: <i className="bi bi-flag" style={{ color: getPriorityIconColor(priority) }} />,
        disabled: task.priority === priority,
        onClick: () => {
          const log: Comment = {
            id: String(Date.now() + Math.random()),
            user: loggedUser.name,
            avatar: loggedUser.avatarUrl,
            text: `alterou a prioridade para ${priority} (Menu de Contexto)`,
            time: obterHoraAtual(),
            isSystem: true,
          };
          void handleUpdateTask({ ...task, priority, comments: [...task.comments, log] });
          showToast('Prioridade alterada', `Prioridade definida como ${priority}.`, 'success');
        },
      })),
      { divider: true },
      { label: 'Excluir Tarefa', icon: <i className="bi bi-trash" />, variant: 'danger', onClick: () => setTaskToDelete(task) },
    ];
    showContextMenu(event, items);
  };

  const atualizarTarefas = async () => {
    try {
      const response = await fetch('http://localhost:3000/api/kanban');
      if (!response.ok) throw new Error(`Falha ao atualizar tarefas (${response.status}).`);
      const data = await response.json();
      const mergeUserMeta = (user: any) => {
        if (!user || typeof user !== 'object') return user;
        const knownUser = allUsers.find(item => String(item.id) === String(user.id));
        return knownUser ? { ...user, ...knownUser } : user;
      };
      setTasks(data.map((task: Task & { subtasks?: ChecklistItem[] }) => ({
        ...task,
        is_rotina: Boolean(task.is_rotina) || task.columnId === 'rotinas',
        checklists: task.checklists || task.subtasks || [],
        assignees: Array.isArray(task.assignees) ? task.assignees.map(mergeUserMeta) : [],
      })));
      showToast('Kanban atualizado', 'As tarefas foram atualizadas.', 'success');
    } catch (error) {
      console.error('Erro ao atualizar tarefas do Kanban:', error);
      showToast('Erro ao atualizar', error instanceof Error ? error.message : 'Não foi possível atualizar as tarefas.', 'danger');
    }
  };

  const getPriorityBadge = (priority: Task["priority"]) => {
    switch (priority) {
      case "Urgente":
        return (
          <span
            className="badge rounded-pill fw-bold d-inline-flex align-items-center"
            style={{
              backgroundColor: "rgba(239, 68, 68, 0.1)",
              color: "#dc2626",
              border: "1px solid rgba(239, 68, 68, 0.25)",
              fontSize: "11px",
              lineHeight: 1.3,
              padding: "2px 7px",
              gap: "4px",
              letterSpacing: "0.2px",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: "10px" }}></i>
            <span>URGENTE</span>
          </span>
        );
      case "Alta":
        return (
          <span
            className="badge rounded-pill fw-bold d-inline-flex align-items-center"
            style={{
              backgroundColor: "rgba(245, 158, 11, 0.12)",
              color: "#b45309",
              border: "1px solid rgba(245, 158, 11, 0.3)",
              fontSize: "11px",
              lineHeight: 1.3,
              padding: "2px 7px",
              gap: "4px",
              letterSpacing: "0.2px",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <i className="bi bi-chevron-double-up" style={{ fontSize: "10px" }}></i>
            <span>ALTA</span>
          </span>
        );
      case "Média":
        return (
          <span
            className="badge rounded-pill fw-bold d-inline-flex align-items-center"
            style={{
              backgroundColor: "rgba(59, 130, 246, 0.1)",
              color: "#1d4ed8",
              border: "1px solid rgba(59, 130, 246, 0.25)",
              fontSize: "11px",
              lineHeight: 1.3,
              padding: "2px 7px",
              gap: "4px",
              letterSpacing: "0.2px",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <i className="bi bi-dash-lg fw-bold" style={{ fontSize: "10px" }}></i>
            <span>MÉDIA</span>
          </span>
        );
      default:
        return (
          <span
            className="badge rounded-pill fw-bold d-inline-flex align-items-center"
            style={{
              backgroundColor: "rgba(100, 116, 139, 0.1)",
              color: "#475569",
              border: "1px solid rgba(100, 116, 139, 0.22)",
              fontSize: "11px",
              lineHeight: 1.3,
              padding: "2px 7px",
              gap: "4px",
              letterSpacing: "0.2px",
              whiteSpace: "nowrap",
              flexShrink: 0,
            }}
          >
            <i className="bi bi-chevron-down" style={{ fontSize: "10px" }}></i>
            <span>BAIXA</span>
          </span>
        );
    }
  };

  const getCardStyle = (task: Task, col: Column) => {
    if (Boolean(task.is_rotina) || task.columnId === "rotinas") {
      const now = new Date();
      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const proxStr = (task.proxima_execucao || task.dueDate || "").split("T")[0];
      const isEmDia = Boolean(proxStr && proxStr > todayStr);
      return {
        backgroundColor: "#ffffff",
        borderColor: "#c7d2fe",
        borderLeftColor: "#6366f1",
        opacity: isEmDia ? 0.82 : 1,
      };
    }

    if (task.columnId === "concluido") {
      return {
        backgroundColor: "#f8fafc",
        borderColor: "#cbd5e1",
        borderLeftColor: "#10b981",
        opacity: 0.95,
      };
    }

    if (task.priority === "Urgente") {
      return {
        backgroundColor: "#fee2e2",
        borderColor: "#fca5a5",
        borderLeftColor: "#ef4444",
      };
    }

    switch (col.color) {
      case "#64748b":
        return {
          backgroundColor: "#f1f5f9",
          borderColor: "#cbd5e1",
          borderLeftColor: "#64748b",
        };
      case "#3b82f6":
        return {
          backgroundColor: "#dbeafe",
          borderColor: "#93c5fd",
          borderLeftColor: "#3b82f6",
        };
      case "#8b5cf6":
        return {
          backgroundColor: "#f3e8ff",
          borderColor: "#d8b4fe",
          borderLeftColor: "#8b5cf6",
        };
      case "#10b981":
        return {
          backgroundColor: "#dcfce7",
          borderColor: "#86efac",
          borderLeftColor: "#10b981",
        };
      case "#f59e0b":
        return {
          backgroundColor: "#fef3c7",
          borderColor: "#fcd34d",
          borderLeftColor: "#f59e0b",
        };
      case "#0ea5e9":
        return {
          backgroundColor: "#e0f2fe",
          borderColor: "#7dd3fc",
          borderLeftColor: "#0ea5e9",
        };
      default:
        return {
          backgroundColor: "#ffffff",
          borderColor: "#e2e8f0",
          borderLeftColor: col.color,
        };
    }
  };

  const handleInlineStatusChange = async (taskId: string, newColId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const task = tasks.find(t => t.id === taskId);
    if (!task || task.columnId === newColId) return;

    if (newColId === "execucao") {
      const execTasksCount = tasks.filter((t) => t.columnId === "execucao").length;
      const limit = COLUMNS.find((c) => c.id === "execucao")?.wipLimit || Infinity;
      if (execTasksCount >= limit) {
        showToast("Bloqueio de WIP", `A coluna de Execução atingiu o limite de ${limit} tarefas.`, "danger");
        setInlineStatusPopId(null);
        return;
      }
    }

    const newCol = COLUMNS.find(c => c.id === newColId);
    const sysLog: Comment = {
      id: String(Date.now() + Math.random()),
      user: loggedUser.name,
      avatar: loggedUser.avatarUrl,
      text: `moveu a tarefa para a coluna "${newCol?.title}" via lista`,
      time: obterHoraAtual(),
      isSystem: true,
      ...(newColId === "concluido" ? { completionDate: obterDataHoraLocalISO() } : {}),
    };

    const updatedTask = {
      ...task,
      columnId: newColId,
      comments: [...task.comments, sysLog]
    };

    handleUpdateTask(updatedTask);
    setInlineStatusPopId(null);
    showToast("Atualizado", "Status alterado com sucesso.", "success");
  };

  const handleInlinePriorityChange = async (taskId: string, newPrio: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const task = tasks.find(t => t.id === taskId);
    if (!task || task.priority === newPrio) return;

    const sysLog: Comment = {
      id: String(Date.now() + Math.random()),
      user: loggedUser.name,
      avatar: loggedUser.avatarUrl,
      text: `alterou a prioridade para ${newPrio} via lista`,
      time: obterHoraAtual(),
      isSystem: true
    };

    const updatedTask = {
      ...task,
      priority: newPrio as any,
      comments: [...task.comments, sysLog]
    };

    handleUpdateTask(updatedTask);
    setInlinePrioPopId(null);
    showToast("Atualizado", "Prioridade alterada com sucesso.", "success");
  };

  const renderCalendarNewTask = () => {
    const year = calendarViewNewTask.getFullYear();
    const month = calendarViewNewTask.getMonth();
    const daysCount = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();

    const days = [];
    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`}></div>);
    }
    for (let d = 1; d <= daysCount; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const isSelected = newTask.dueDate === dateStr;
      days.push(
        <div
          key={`day-${d}`}
          className="d-flex justify-content-center align-items-center"
          style={{ height: "36px" }}
        >
          <button
            type="button"
            className={`btn btn-sm rounded-circle fw-bold transition-all ${isSelected ? "bg-primary text-white shadow-sm" : "bg-transparent text-secondary hover-bg-light"}`}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setNewTask({ ...newTask, dueDate: dateStr });
              setOpenNewTaskDatePicker(false);
            }}
            style={{
              width: "32px",
              height: "32px",
              padding: 0,
              border: "none",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            {d}
          </button>
        </div>,
      );
    }

    return (
      <div
        className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3"
        style={{ width: "280px", animation: "slideDownControl 0.2s ease-out" }}
      >
        <div className="d-flex justify-content-between align-items-center mb-3">
          <button
            type="button"
            className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light"
            style={{ width: "32px", height: "32px", background: "transparent" }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCalendarViewNewTask(new Date(year, month - 1, 1));
            }}
          >
            <i className="bi bi-chevron-left small"></i>
          </button>
          <span className="fw-bold fs-6 text-dark text-capitalize">
            {meses[month]} {year}
          </span>
          <button
            type="button"
            className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light"
            style={{ width: "32px", height: "32px", background: "transparent" }}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCalendarViewNewTask(new Date(year, month + 1, 1));
            }}
          >
            <i className="bi bi-chevron-right small"></i>
          </button>
        </div>
        <div
          className="d-grid"
          style={{
            gridTemplateColumns: "repeat(7, 1fr)",
            gap: "4px",
            marginBottom: "8px",
          }}
        >
          {diasSemana.map((d, i) => (
            <div
              key={`dw-${i}`}
              className="text-center text-dark fw-bold"
              style={{ fontSize: "0.8rem" }}
            >
              {d}
            </div>
          ))}
        </div>
        <div
          className="d-grid"
          style={{ gridTemplateColumns: "repeat(7, 1fr)", gap: "4px" }}
        >
          {days}
        </div>
      </div>
    );
  };

  const priorityWeight = (p: string) => {
    switch (p) {
      case "Urgente": return 4;
      case "Alta": return 3;
      case "Média": return 2;
      default: return 1;
    }
  };

  const openTasksCount = useMemo(() => {
    return tasks.filter(t => !t.parentId && t.columnId !== 'concluido').length;
  }, [tasks]);

  const completedTasksCount = useMemo(() => {
    return tasks.filter(t => !t.parentId && t.columnId === 'concluido').length;
  }, [tasks]);

  const myActiveTasksCount = useMemo(() => {
    return tasks.filter(t => !t.parentId && t.columnId !== 'concluido' && t.assignees.some(a => a.id === loggedUser.id)).length;
  }, [tasks, loggedUser.id]);

  const urgentActiveCount = useMemo(() => {
    return tasks.filter(t => !t.parentId && t.columnId !== 'concluido' && t.priority === 'Urgente').length;
  }, [tasks]);

  const overdueOrTodayCount = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    return tasks.filter(t => !t.parentId && t.dueDate && t.dueDate.split('T')[0] <= todayStr && t.columnId !== 'concluido').length;
  }, [tasks]);

  const filteredTasks = useMemo(() => {
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    let list = tasks.filter((t) => {
      const matchesSearch = !searchQuery || t.title.toLowerCase().includes(searchQuery.toLowerCase()) || t.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = filterTag === "Todas" || t.tag === filterTag;
      const matchesPriority = filterPriority === "Todas" || t.priority === filterPriority;
      const matchesAssignee = filterAssignee === "Todos"
        ? true
        : filterAssignee === "Unassigned"
          ? t.assignees.length === 0
          : t.assignees.some(a => a.id === filterAssignee);

      const isTaskRotina = Boolean(t.is_rotina) || t.columnId === "rotinas" || t.tag === "Rotina";
      const rotinaFilterEnabled = filterTag === "Todas" || filterTag === "Rotina";
      const matchesRotinaFreq =
        !rotinaFilterEnabled || filterRotinaFreq === "Todas"
          ? true
          : isTaskRotina && String(t.frequencia || "semanal").toLowerCase() === filterRotinaFreq.toLowerCase();

      const proxExecStr = (t.proxima_execucao || t.dueDate || "").split("T")[0];
      const matchesRotinaCiclo =
        !rotinaFilterEnabled || filterRotinaCiclo === "Todos"
          ? true
          : isTaskRotina && (
              filterRotinaCiclo === "atrasadas"
                ? Boolean(proxExecStr && proxExecStr < todayStr)
                : filterRotinaCiclo === "em_dia"
                  ? Boolean(!proxExecStr || proxExecStr >= todayStr)
                  : true
            );

      let matchesQuick = true;
      if (quickFilter === 'open') {
        matchesQuick = (viewMode === 'board' && groupBy === 'column') ? true : t.columnId !== 'concluido';
      } else if (quickFilter === 'mine') {
        matchesQuick = t.assignees.some(a => a.id === loggedUser.id) && ((viewMode === 'board' && groupBy === 'column') ? true : t.columnId !== 'concluido');
      } else if (quickFilter === 'overdue') {
        const d = t.dueDate ? t.dueDate.split('T')[0] : '';
        matchesQuick = Boolean(d && d <= todayStr && t.columnId !== "concluido");
      } else if (quickFilter === 'urgent') {
        matchesQuick = t.priority === "Urgente" && t.columnId !== "concluido";
      } else if (quickFilter === 'completed') {
        matchesQuick = t.columnId === "concluido";
      } else if (quickFilter === 'all') {
        matchesQuick = true;
      }

      const isParent = !t.parentId;
      return matchesSearch && matchesTag && matchesPriority && matchesAssignee && matchesRotinaFreq && matchesRotinaCiclo && matchesQuick && isParent;
    });

    if (viewMode === 'list') {
      list.sort((a, b) => {
        if (quickFilter === 'all') {
          if (a.columnId === 'concluido' && b.columnId !== 'concluido') return 1;
          if (a.columnId !== 'concluido' && b.columnId === 'concluido') return -1;
        }

        let valA: any = "";
        let valB: any = "";

        if (sortField === 'title') {
          valA = a.title.toLowerCase();
          valB = b.title.toLowerCase();
        } else if (sortField === 'dueDate') {
          valA = a.dueDate || "9999-12-31";
          valB = b.dueDate || "9999-12-31";
        } else if (sortField === 'priority') {
          valA = priorityWeight(a.priority);
          valB = priorityWeight(b.priority);
        } else if (sortField === 'status') {
          valA = a.columnId;
          valB = b.columnId;
        }

        if (valA < valB) return sortDirection === 'asc' ? -1 : 1;
        if (valA > valB) return sortDirection === 'asc' ? 1 : -1;
        return 0;
      });
    }

    return list;
  }, [tasks, searchQuery, filterTag, filterPriority, filterAssignee, filterRotinaFreq, filterRotinaCiclo, quickFilter, viewMode, groupBy, sortField, sortDirection, loggedUser.id]);

  // Funções de Bulk Actions (Ações em Massa)
  const handleSelectAllList = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.checked) {
      setSelectedTaskIds(filteredTasks.map(t => t.id));
    } else {
      setSelectedTaskIds([]);
    }
  };

  const handleToggleSelectTask = (taskId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setSelectedTaskIds(prev =>
      prev.includes(taskId) ? prev.filter(id => id !== taskId) : [...prev, taskId]
    );
  };

  const handleBulkUpdateColumn = async (newColId: string) => {
    const newCol = COLUMNS.find(c => c.id === newColId);
    const updatedTasks = tasks.map(t => {
      if (selectedTaskIds.includes(t.id)) {
        const sysLog: Comment = {
          id: String(Date.now() + Math.random()),
          user: loggedUser.name,
          avatar: loggedUser.avatarUrl,
          text: `moveu a tarefa em lote para a coluna "${newCol?.title}"`,
          time: obterHoraAtual(),
          isSystem: true,
          ...(newColId === "concluido" ? { completionDate: obterDataHoraLocalISO() } : {}),
        };
        return { ...t, columnId: newColId, comments: [...t.comments, sysLog] };
      }
      return t;
    });
    setTasks(updatedTasks);
    setSelectedTaskIds([]);
    setBulkStatusPopOpen(false);
    showToast("Atualizado", `${selectedTaskIds.length} tarefas movidas com sucesso.`, "success");

    for (const id of selectedTaskIds) {
      const taskObj = updatedTasks.find(t => t.id === id);
      if (taskObj) {
        fetch(`http://localhost:3000/api/kanban/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskObj),
        }).catch(err => console.error(err));
      }
    }
  };

  const handleBulkUpdatePriority = async (newPrio: string) => {
    const updatedTasks = tasks.map(t => {
      if (selectedTaskIds.includes(t.id)) {
        const sysLog: Comment = {
          id: String(Date.now() + Math.random()),
          user: loggedUser.name,
          avatar: loggedUser.avatarUrl,
          text: `alterou a prioridade em lote para ${newPrio}`,
          time: obterHoraAtual(),
          isSystem: true
        };
        return { ...t, priority: newPrio as any, comments: [...t.comments, sysLog] };
      }
      return t;
    });
    setTasks(updatedTasks);
    setSelectedTaskIds([]);
    setBulkPrioPopOpen(false);
    showToast("Atualizado", `${selectedTaskIds.length} tarefas atualizadas com sucesso.`, "success");

    for (const id of selectedTaskIds) {
      const taskObj = updatedTasks.find(t => t.id === id);
      if (taskObj) {
        fetch(`http://localhost:3000/api/kanban/${id}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(taskObj),
        }).catch(err => console.error(err));
      }
    }
  };


  const handleSortClick = (field: 'title' | 'dueDate' | 'priority' | 'status') => {
    if (sortField === field) {
      setSortDirection(prev => prev === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  if (isLoading) {
    return (
      <div
        className="d-flex align-items-center justify-content-center h-100 w-100 text-muted fw-bold"
        style={{ minHeight: "100vh", backgroundColor: "#F7F8F9" }}
      >
        Conectando ao Banco de Dados...
      </div>
    );
  }

  return (
    <>
      <style>{`
        .workspace-bg { background-color: #F7F8F9; height: 100vh; width: 100%; max-width: 100%; min-width: 0; overflow: hidden; display: flex; flex-direction: column; flex: 1 1 0%; }
        .board-container { display: flex; align-items: stretch; gap: 12px; width: 100%; min-width: 0; overflow-x: auto; overflow-y: hidden; flex: 1 1 0%; min-height: calc(100vh - 210px); padding: 16px 20px 12px 30px; box-sizing: border-box; scrollbar-width: thin; scrollbar-color: #cbd5e1 #f1f5f9; }
        .board-column { flex: 1 1 0%; min-width: 235px; background: #f8fafc; border-radius: 12px; display: flex; flex-direction: column; min-height: 100%; max-height: 100%; border: 1px solid #e2e8f0; overflow: hidden; box-sizing: border-box; transition: width 0.3s ease-in-out, flex 0.3s ease-in-out; }
        .kanban-cards { overflow-y: auto; overflow-x: hidden; padding: 10px; flex: 1 1 0%; min-height: 0; min-width: 0; display: flex; flex-direction: column; gap: 10px; box-sizing: border-box; }
        .task-card { border-radius: 12px; padding: 12px; margin-bottom: 0; box-shadow: 0 1px 3px rgba(15, 23, 42, 0.05); transition: all 0.2s ease; border: 1px solid #e2e8f0; border-left-width: 4px !important; cursor: pointer; display: flex; flex-direction: column; gap: 10px; overflow: hidden; flex-shrink: 0; min-width: 0; max-width: 100%; box-sizing: border-box; }
        .task-card:hover { transform: translateY(-2px); box-shadow: 0 6px 12px -2px rgba(0,0,0,0.1); filter: brightness(0.98); }
        
        .custom-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
        .custom-scroll::-webkit-scrollbar-track { background: transparent; }
        .custom-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        
        .board-container::-webkit-scrollbar { height: 8px; }
        .board-container::-webkit-scrollbar-track { background: #e2e8f0; border-radius: 4px; }
        .board-container::-webkit-scrollbar-thumb { background: #94a3b8; border-radius: 4px; }
        .board-container::-webkit-scrollbar-thumb:hover { background: #64748b; }
        
        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes slideDownControl { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } }
        .kanban-toast-popup { position: fixed !important; bottom: 24px !important; right: 24px !important; top: auto !important; left: auto !important; z-index: 99999 !important; pointer-events: auto !important; animation: slideInRight 0.3s cubic-bezier(0.25, 0.8, 0.25, 1); }
        
        .dropdown-item-pill { margin: 2px 6px; padding: 8px 12px; border-radius: 6px; cursor: pointer; transition: all 0.2s ease; font-size: 0.9rem; font-weight: 500; color: #334155; }
        .dropdown-item-pill:hover { background-color: #f1f5f9; color: #0f172a; }
        .hover-border-secondary:hover { border-color: rgba(100, 116, 139, 0.2) !important; }
        .hover-bg-light:hover { background-color: #f1f5f9 !important; }
        .hover-bg-secondary:hover { background-color: #6c757d !important; }
        .hover-text-primary:hover { color: #3b82f6 !important; }
        .hover-text-danger:hover { color: #ef4444 !important; }
        .hover-text-warning:hover { color: #f59e0b !important; }
        .hover-text-dark:hover { color: #1e293b !important; }
        .cursor-pointer { cursor: pointer; }
        
        .focus-within-border-primary:focus-within { border-color: #3b82f6 !important; box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1); }
        .board-avatar {
          border-radius: 50%;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 700;
          border: 2px solid #ffffff;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.12), 0 1px 2px rgba(0, 0, 0, 0.08);
          transition: transform 0.18s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.18s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .board-avatar:hover {
          transform: translateY(-2px) scale(1.12);
          z-index: 20 !important;
          box-shadow: 0 4px 10px rgba(0, 0, 0, 0.22) !important;
        }
        .avatar-stack-item {
          position: relative;
          transition: transform 0.18s ease, z-index 0.18s ease;
        }
        .avatar-stack-item:hover {
          z-index: 30 !important;
        }
        .board-avatar-unassigned {
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
        }
        .board-avatar-unassigned:hover {
          border-color: #3b82f6 !important;
          background-color: rgba(59, 130, 246, 0.1) !important;
          color: #3b82f6 !important;
          transform: scale(1.08);
          box-shadow: 0 2px 6px rgba(59, 130, 246, 0.2);
        }
        .board-avatar-unassigned:hover i {
          color: #3b82f6 !important;
          opacity: 1 !important;
        }
        @keyframes avatarTooltipFadeIn {
          from { opacity: 0; transform: translateY(4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .avatar-tooltip-animate {
          animation: avatarTooltipFadeIn 0.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes kbPopoverZoomIn {
          from { opacity: 0; transform: translateY(-4px) scale(0.95); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .kb-popover-surface {
          background-color: #ffffff;
          border-radius: 14px;
          border: 1px solid #e2e8f0;
          box-shadow: 0 20px 25px -5px rgba(15, 23, 42, 0.12), 0 8px 10px -6px rgba(15, 23, 42, 0.08);
          animation: kbPopoverZoomIn 0.15s cubic-bezier(0.16, 1, 0.3, 1) forwards;
          transform-origin: top right;
        }
        .kb-clear-btn {
          font-size: 12px;
          font-weight: 600;
          color: #94a3b8;
          background: transparent;
          border: none;
          padding: 4px 8px;
          border-radius: 6px;
          cursor: pointer;
          transition: color 0.15s ease, background-color 0.15s ease;
        }
        .kb-clear-btn:hover {
          color: #dc2626;
          background-color: #fef2f2;
        }
        .kb-filter-chip {
          padding: 5px 10px;
          border-radius: 8px;
          font-size: 12px;
          font-weight: 600;
          line-height: 1.25;
          white-space: nowrap;
          transition: all 0.15s ease;
          border: 1px solid #e2e8f0;
          background-color: #f8fafc;
          color: #475569;
          cursor: pointer;
          user-select: none;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
        }
        .kb-filter-chip:hover {
          background-color: #f1f5f9;
          color: #1e293b;
          border-color: #cbd5e1;
        }
        .kb-clean-select {
          height: 36px;
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid #e2e8f0;
          background-color: rgba(248, 250, 252, 0.65);
          padding: 0 2rem 0 0.75rem;
          font-size: 0.78rem;
          font-weight: 600;
          color: #334155;
          transition: all 0.15s ease;
          outline: none;
        }
        .kb-clean-select:hover {
          border-color: #cbd5e1;
          background-color: #f8fafc;
        }
        .kb-clean-select:focus {
          background-color: #ffffff;
          border-color: #3b82f6;
          box-shadow: 0 0 0 3px rgba(59, 130, 246, 0.15);
        }
        .kb-assignee-trigger:hover {
          border-color: #cbd5e1 !important;
          background-color: #ffffff !important;
        }
        .kb-assignee-option {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          padding: 7px 10px;
          border-radius: 9px;
          border: none;
          background: transparent;
          text-align: left;
          font-size: 12.5px;
          font-weight: 500;
          color: #334155;
          cursor: pointer;
          transition: background-color 0.14s ease, color 0.14s ease;
        }
        .kb-assignee-option:hover:not(.kb-assignee-option--active) {
          background-color: #f1f5f9;
          color: #0f172a;
        }
        .kb-assignee-option--active {
          background-color: #eff6ff;
          color: #1d4ed8;
          font-weight: 600;
        }
        .kb-list-grid {
          display: grid;
          grid-template-columns: 32px minmax(180px, 1.8fr) 155px 100px 105px 75px 115px 64px 115px;
          gap: 12px;
          align-items: center;
          width: 100%;
          min-width: 920px;
          box-sizing: border-box;
        }
        .kb-quick-tab-btn {
          padding: 4px 10px !important;
          font-size: 12px !important;
          gap: 4px !important;
        }
        .kb-status-trigger-wrap > div {
          width: 100%;
        }
        .kb-list-row-card {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          margin-bottom: 10px;
          padding: 14px 16px;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
          transition: all 0.15s ease;
          cursor: pointer;
        }
        .kb-list-row-card:hover {
          border-color: #cbd5e1;
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.06);
          transform: translateY(-1px);
        }
        .kb-list-row-card--selected {
          background: #f8faff;
          border-color: #93c5fd;
        }
        .kb-list-action-dots {
          width: 28px;
          height: 28px;
          border-radius: 8px;
          border: none;
          background: transparent;
          color: #94a3b8;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background-color 0.15s ease, color 0.15s ease;
          flex-shrink: 0;
        }
        .kb-list-action-dots:hover {
          background-color: #f1f5f9;
          color: #0f172a;
        }
        .kb-list-exec-btn {
          background-color: #eef2ff;
          color: #4f46e5;
          border: 1px solid #c7d2fe;
          border-radius: 7px;
          padding: 4px 8px;
          font-size: 11px;
          font-weight: 600;
          line-height: 1.2;
          display: inline-flex;
          align-items: center;
          gap: 4px;
          cursor: pointer;
          white-space: nowrap;
          transition: all 0.15s ease;
          flex-shrink: 0;
        }
        .kb-list-exec-btn:hover {
          background-color: #4f46e5;
          color: #ffffff;
          border-color: #4f46e5;
          box-shadow: 0 2px 6px rgba(79, 70, 229, 0.25);
        }
        .kb-group-option {
          display: flex;
          align-items: center;
          gap: 0.75rem;
          width: 100%;
          padding: 0.625rem;
          border-radius: 0.75rem;
          text-align: left;
          transition: all 0.15s ease;
          border: none;
          background: transparent;
          cursor: pointer;
        }
        .kb-group-option:hover:not(.kb-group-option--active) {
          background-color: #f8fafc;
        }
        .kb-group-option:hover:not(.kb-group-option--active) .kb-group-icon {
          background-color: #ffffff !important;
          color: #334155 !important;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.06);
        }
        .kb-group-option--active {
          background-color: rgba(239, 246, 255, 0.75);
          box-shadow: inset 0 0 0 1px rgba(59, 130, 246, 0.22);
        }
      `}</style>

      {toastMsg && createPortal(
        <div
          className="kanban-toast-popup"
          style={{ position: "fixed", bottom: "24px", right: "24px", zIndex: 99999, pointerEvents: "auto" }}
        >
          <div
            className={`bg-white border-start border-4 border-${toastMsg.type} shadow-lg rounded-3 p-3`}
            style={{ minWidth: "300px", maxWidth: "400px" }}
          >
            <div className="d-flex align-items-center mb-1">
              <i
                className={`bi bi-${toastMsg.type === "danger" ? "x-octagon-fill text-danger" : "check-circle-fill text-success"} fs-5 me-2`}
              ></i>
              <strong className="text-dark fs-6">{toastMsg.title}</strong>
              <button
                type="button"
                className="btn-close ms-auto small"
                onClick={() => setToastMsg(null)}
              ></button>
            </div>
            <div className="text-muted small ms-4 lh-sm">{toastMsg.msg}</div>
          </div>
        </div>,
        document.body
      )}

      <div
        className="workspace-bg custom-scroll w-100"
        onContextMenu={(event) => showContextMenu(event, [
          { sectionTitle: 'Kanban' },
          { label: '+ Nova Demanda', icon: <i className="bi bi-plus-lg" />, onClick: () => setShowModalNew(true) },
          { label: viewMode === 'board' ? 'Alternar para Lista' : 'Alternar para Quadro', icon: <i className="bi bi-view-list" />, onClick: () => setViewMode(viewMode === 'board' ? 'list' : 'board') },
          { label: 'Limpar Filtros', icon: <i className="bi bi-funnel" />, onClick: () => { handleClearAllFilters(); setSearchQuery(''); } },
          { label: 'Atualizar Dados', icon: <i className="bi bi-arrow-clockwise" />, onClick: () => void atualizarTarefas() },
        ])}
      >
        <div
          className="bg-white border-bottom flex-shrink-0 z-2 shadow-sm d-flex flex-wrap gap-3 justify-content-between align-items-center w-100"
          style={{ padding: "14px 24px 14px 30px" }}
        >
          <div>
            <h4 className="fw-bold text-dark mb-1">
              <i className="bi bi-kanban me-2 text-primary"></i>Kanban Operacional
            </h4>
            <p className="text-muted mb-0 small">Gestão operacional de fluxo, demandas e atividades.</p>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2 gap-md-3">
            <div className="position-relative" style={{ flex: "1 1 200px", maxWidth: "260px" }}>
              <i
                className="bi bi-search position-absolute text-muted"
                style={{
                  top: "50%",
                  left: "12px",
                  transform: "translateY(-50%)",
                }}
              ></i>
              <input
                type="text"
                className="form-control shadow-sm ps-5 bg-light rounded-pill border-secondary border-opacity-25 w-100"
                placeholder="Buscar tarefas..."
                style={{ minWidth: "180px" }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <SmartPopover
              isOpen={showFilterDrop}
              onClose={() => {
                setShowFilterDrop(false);
                setOpenFilterAssigneeDrop(false);
              }}
              matchWidth={false}
              placement="bottom-end"
              trigger={
                <button
                  type="button"
                  className={`btn rounded-pill px-3 transition-all d-flex align-items-center gap-2 ${
                    activeFiltersCount > 0
                      ? "border-blue-500/40 bg-blue-50/60 text-blue-700"
                      : "bg-white text-secondary hover-bg-light border border-secondary border-opacity-25"
                  }`}
                  style={
                    activeFiltersCount > 0
                      ? {
                          backgroundColor: "rgba(239, 246, 255, 0.75)",
                          borderColor: "rgba(59, 130, 246, 0.4)",
                          color: "#1d4ed8",
                          fontWeight: 600,
                          fontSize: "0.85rem",
                          height: "38px",
                        }
                      : {
                          fontWeight: 600,
                          fontSize: "0.85rem",
                          height: "38px",
                        }
                  }
                  onClick={() => {
                    setShowFilterDrop(!showFilterDrop);
                    setOpenFilterAssigneeDrop(false);
                  }}
                >
                  <i className={`bi ${activeFiltersCount > 0 ? "bi-funnel-fill" : "bi-funnel"}`} style={{ fontSize: "0.82rem" }}></i>
                  <span>Filtros</span>
                  {activeFiltersCount > 0 && (
                    <span
                      className="d-inline-flex align-items-center justify-content-center rounded-circle fw-bold"
                      style={{
                        width: "19px",
                        height: "19px",
                        fontSize: "0.68rem",
                        backgroundColor: "#2563eb",
                        color: "#ffffff",
                        lineHeight: 1,
                      }}
                    >
                      {activeFiltersCount}
                    </span>
                  )}
                </button>
              }
            >
              <div
                className="kb-popover-surface"
                style={{
                  width: "390px",
                  borderRadius: "14px",
                  overflow: "visible",
                  backgroundColor: "#ffffff",
                  border: "1px solid #e2e8f0",
                  position: "relative",
                }}
                onClick={() => {
                  if (openFilterAssigneeDrop) setOpenFilterAssigneeDrop(false);
                }}
              >
                {/* 2. CABEÇALHO ("Filtros") */}
                <div
                  style={{
                    padding: "14px 18px",
                    borderBottom: "1px solid #f1f5f9",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    backgroundColor: "#ffffff",
                    borderTopLeftRadius: "14px",
                    borderTopRightRadius: "14px",
                  }}
                >
                  <span
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      fontSize: "14px",
                      fontWeight: 700,
                      color: "#0f172a",
                      lineHeight: 1.2,
                    }}
                  >
                    <i className="bi bi-sliders" style={{ fontSize: "13px", color: "#64748b" }}></i>
                    <span>Filtros</span>
                  </span>
                  {activeFiltersCount > 0 && (
                    <button
                      type="button"
                      className="kb-clear-btn"
                      onClick={handleClearAllFilters}
                    >
                      Limpar tudo
                    </button>
                  )}
                </div>

                {/* 3. CORPO DO POPOVER */}
                <div
                  style={{
                    padding: "16px 18px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "16px",
                    backgroundColor: "#ffffff",
                  }}
                >
                  {/* SEÇÃO 1: CATEGORIA */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        textTransform: "uppercase",
                        fontWeight: 700,
                        letterSpacing: "0.05em",
                        fontSize: "11px",
                        color: "#64748b",
                        lineHeight: 1.2,
                      }}
                    >
                      Categoria
                    </div>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "6px",
                      }}
                    >
                      {["Todas", "Processo", "Dispositivo", "Melhoria", "Layout", "Rotina"].map((tag) => {
                        const isActive = filterTag === tag;
                        let activeStyle: React.CSSProperties = {};
                        if (isActive) {
                          if (tag === "Todas") {
                            activeStyle = { backgroundColor: "#0f172a", color: "#ffffff", borderColor: "#0f172a" };
                          } else if (tag === "Rotina") {
                            activeStyle = { backgroundColor: "#eef2ff", color: "#4338ca", borderColor: "#c7d2fe" };
                          } else if (tag === "Processo") {
                            activeStyle = { backgroundColor: "#eff6ff", color: "#1d4ed8", borderColor: "#bfdbfe" };
                          } else if (tag === "Dispositivo") {
                            activeStyle = { backgroundColor: "#f0fdfa", color: "#0f766e", borderColor: "#99f6e4" };
                          } else if (tag === "Melhoria") {
                            activeStyle = { backgroundColor: "#fff7ed", color: "#c2410c", borderColor: "#fed7aa" };
                          } else if (tag === "Layout") {
                            activeStyle = { backgroundColor: "#fdf2f8", color: "#be185d", borderColor: "#fbcfe8" };
                          }
                        }
                        return (
                          <button
                            type="button"
                            key={tag}
                            className="kb-filter-chip"
                            style={activeStyle}
                            onClick={() => {
                              setFilterTag(tag);
                              if (tag !== "Todas" && tag !== "Rotina") {
                                setFilterRotinaFreq("Todas");
                                setFilterRotinaCiclo("Todos");
                              }
                            }}
                          >
                            {tag === "Rotina" && <i className="bi bi-arrow-repeat" style={{ fontSize: "11px" }}></i>}
                            {tag === "Layout" && <i className="bi bi-bounding-box" style={{ fontSize: "10px" }}></i>}
                            <span>{tag}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* SEÇÃO 2: PRIORIDADE / RISCO */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        textTransform: "uppercase",
                        fontWeight: 700,
                        letterSpacing: "0.05em",
                        fontSize: "11px",
                        color: "#64748b",
                        lineHeight: 1.2,
                      }}
                    >
                      Prioridade / Risco
                    </div>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        gap: "6px",
                      }}
                    >
                      {["Todas", "Baixa", "Média", "Alta", "Urgente"].map((prio) => {
                        const isActive = filterPriority === prio;
                        let activeStyle: React.CSSProperties = {};
                        if (isActive) {
                          if (prio === "Todas") {
                            activeStyle = { backgroundColor: "#0f172a", color: "#ffffff", borderColor: "#0f172a" };
                          } else if (prio === "Urgente") {
                            activeStyle = { backgroundColor: "#fef2f2", color: "#b91c1c", borderColor: "#fecaca" };
                          } else if (prio === "Alta") {
                            activeStyle = { backgroundColor: "#fffbeb", color: "#b45309", borderColor: "#fde68a" };
                          } else if (prio === "Média") {
                            activeStyle = { backgroundColor: "#f0f9ff", color: "#0369a1", borderColor: "#bae6fd" };
                          } else if (prio === "Baixa") {
                            activeStyle = { backgroundColor: "#e2e8f0", color: "#1e293b", borderColor: "#cbd5e1" };
                          }
                        }
                        return (
                          <button
                            type="button"
                            key={prio}
                            className="kb-filter-chip"
                            style={activeStyle}
                            onClick={() => setFilterPriority(prio)}
                          >
                            <span>{prio}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 5. BLOCO "FILTRO DE ROTINAS" (CORREÇÃO CRÍTICA COM PADDING INLINE) */}
                  {(filterTag === "Todas" || filterTag === "Rotina") && (
                    <div
                      style={{
                        padding: "14px",
                        borderRadius: "10px",
                        backgroundColor: "#f5f3ff",
                        border: "1px solid #ddd6fe",
                        display: "flex",
                        flexDirection: "column",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <span
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                            fontSize: "11px",
                            fontWeight: 700,
                            textTransform: "uppercase",
                            letterSpacing: "0.05em",
                            color: "#4f46e5",
                            lineHeight: 1.2,
                          }}
                        >
                          <i className="bi bi-arrow-repeat" style={{ fontSize: "12px" }}></i>
                          <span>Filtro de Rotinas</span>
                        </span>
                        {(filterRotinaFreq !== "Todas" || filterRotinaCiclo !== "Todos") && (
                          <button
                            type="button"
                            style={{
                              fontSize: "11px",
                              fontWeight: 600,
                              color: "#4f46e5",
                              background: "transparent",
                              border: "none",
                              padding: 0,
                              cursor: "pointer",
                              lineHeight: 1,
                            }}
                            onClick={() => {
                              setFilterRotinaFreq("Todas");
                              setFilterRotinaCiclo("Todos");
                            }}
                          >
                            Resetar
                          </button>
                        )}
                      </div>

                      <div>
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 600,
                            color: "#64748b",
                            marginBottom: "6px",
                            display: "block",
                            lineHeight: 1.2,
                          }}
                        >
                          Frequência
                        </span>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "6px",
                          }}
                        >
                          {[
                            { value: "Todas", label: "Todas" },
                            { value: "diaria", label: "Diária" },
                            { value: "semanal", label: "Semanal" },
                            { value: "quinzenal", label: "Quinzenal" },
                            { value: "mensal", label: "Mensal" },
                          ].map((f) => {
                            const isActive = filterRotinaFreq === f.value;
                            return (
                              <button
                                type="button"
                                key={f.value}
                                className="kb-filter-chip"
                                style={
                                  isActive
                                    ? {
                                        backgroundColor: "#4f46e5",
                                        color: "#ffffff",
                                        borderColor: "#4f46e5",
                                      }
                                    : {
                                        backgroundColor: "#ffffff",
                                        color: "#475569",
                                        borderColor: "#c7d2fe",
                                      }
                                }
                                onClick={() => setFilterRotinaFreq(f.value)}
                              >
                                <span>{f.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <span
                          style={{
                            fontSize: "11px",
                            fontWeight: 600,
                            color: "#64748b",
                            marginBottom: "6px",
                            display: "block",
                            lineHeight: 1.2,
                          }}
                        >
                          Status do Ciclo
                        </span>
                        <div
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "6px",
                          }}
                        >
                          {[
                            { value: "Todos", label: "Todos" },
                            { value: "atrasadas", label: "Atrasadas" },
                            { value: "em_dia", label: "Em dia" },
                          ].map((c) => {
                            const isActive = filterRotinaCiclo === c.value;
                            let activeStyle: React.CSSProperties = {
                              backgroundColor: "#ffffff",
                              color: "#475569",
                              borderColor: "#c7d2fe",
                            };
                            if (isActive) {
                              if (c.value === "atrasadas") {
                                activeStyle = {
                                  backgroundColor: "#fef2f2",
                                  color: "#b91c1c",
                                  borderColor: "#fca5a5",
                                };
                              } else if (c.value === "em_dia") {
                                activeStyle = {
                                  backgroundColor: "#ecfdf5",
                                  color: "#047857",
                                  borderColor: "#6ee7b7",
                                };
                              } else {
                                activeStyle = {
                                  backgroundColor: "#4f46e5",
                                  color: "#ffffff",
                                  borderColor: "#4f46e5",
                                };
                              }
                            }
                            return (
                              <button
                                type="button"
                                key={c.value}
                                className="kb-filter-chip"
                                style={activeStyle}
                                onClick={() => setFilterRotinaCiclo(c.value)}
                              >
                                {c.value === "atrasadas" && <i className="bi bi-exclamation-circle-fill" style={{ fontSize: "11px" }}></i>}
                                {c.value === "em_dia" && <i className="bi bi-check-circle-fill" style={{ fontSize: "11px" }}></i>}
                                <span>{c.label}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SEÇÃO 4: RESPONSÁVEL (GAVETA CUSTOMIZADA ARREDONDADA COM AVATARES) */}
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "8px",
                      position: "relative",
                    }}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div
                      style={{
                        textTransform: "uppercase",
                        fontWeight: 700,
                        letterSpacing: "0.05em",
                        fontSize: "11px",
                        color: "#64748b",
                        lineHeight: 1.2,
                      }}
                    >
                      Responsável
                    </div>

                    {(() => {
                      const selectedUser = allUsers.find((u) => u.id === filterAssignee);
                      return (
                        <>
                          <button
                            type="button"
                            className="kb-assignee-trigger"
                            onClick={() => setOpenFilterAssigneeDrop((prev) => !prev)}
                            style={{
                              height: "38px",
                              width: "100%",
                              borderRadius: "10px",
                              border: openFilterAssigneeDrop ? "1.5px solid #3b82f6" : "1px solid #e2e8f0",
                              backgroundColor: openFilterAssigneeDrop ? "#ffffff" : "#f8fafc",
                              boxShadow: openFilterAssigneeDrop ? "0 0 0 3px rgba(59, 130, 246, 0.14)" : "none",
                              padding: "0 12px",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              cursor: "pointer",
                              transition: "all 0.15s ease",
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                              {filterAssignee === "Todos" ? (
                                <>
                                  <span
                                    style={{
                                      width: "22px",
                                      height: "22px",
                                      borderRadius: "50%",
                                      backgroundColor: "#e2e8f0",
                                      color: "#475569",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      flexShrink: 0,
                                    }}
                                  >
                                    <i className="bi bi-people-fill" style={{ fontSize: "11px" }}></i>
                                  </span>
                                  <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#334155" }}>
                                    Qualquer responsável
                                  </span>
                                </>
                              ) : filterAssignee === "Unassigned" ? (
                                <>
                                  <span
                                    style={{
                                      width: "22px",
                                      height: "22px",
                                      borderRadius: "50%",
                                      backgroundColor: "#fff7ed",
                                      border: "1px dashed #fdba74",
                                      color: "#ea580c",
                                      display: "inline-flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      flexShrink: 0,
                                    }}
                                  >
                                    <i className="bi bi-person-dash" style={{ fontSize: "11px" }}></i>
                                  </span>
                                  <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#c2410c" }}>
                                    Sem atribuição (Órfãs)
                                  </span>
                                </>
                              ) : selectedUser ? (
                                <>
                                  <UserAvatar user={selectedUser} size={22} showTooltip={false} />
                                  <span
                                    style={{
                                      fontSize: "12.5px",
                                      fontWeight: 600,
                                      color: "#0f172a",
                                      whiteSpace: "nowrap",
                                      overflow: "hidden",
                                      textOverflow: "ellipsis",
                                    }}
                                  >
                                    {selectedUser.name}
                                  </span>
                                </>
                              ) : (
                                <span style={{ fontSize: "12.5px", fontWeight: 600, color: "#334155" }}>
                                  Qualquer responsável
                                </span>
                              )}
                            </div>

                            <i
                              className="bi bi-chevron-down"
                              style={{
                                fontSize: "11px",
                                color: openFilterAssigneeDrop ? "#2563eb" : "#64748b",
                                transform: openFilterAssigneeDrop ? "rotate(180deg)" : "rotate(0deg)",
                                transition: "transform 0.18s ease, color 0.15s ease",
                                flexShrink: 0,
                              }}
                            ></i>
                          </button>

                          {openFilterAssigneeDrop && (
                            <div
                              className="custom-scroll"
                              style={{
                                position: "absolute",
                                top: "calc(100% + 6px)",
                                left: 0,
                                right: 0,
                                zIndex: 100,
                                backgroundColor: "#ffffff",
                                borderRadius: "12px",
                                border: "1px solid #e2e8f0",
                                boxShadow: "0 14px 28px -6px rgba(15, 23, 42, 0.18), 0 4px 10px -3px rgba(15, 23, 42, 0.08)",
                                padding: "6px",
                                maxHeight: "230px",
                                overflowY: "auto",
                                display: "flex",
                                flexDirection: "column",
                                gap: "2px",
                                animation: "kbPopoverZoomIn 0.14s cubic-bezier(0.16, 1, 0.3, 1) forwards",
                              }}
                            >
                              <button
                                type="button"
                                className={`kb-assignee-option ${filterAssignee === "Todos" ? "kb-assignee-option--active" : ""}`}
                                onClick={() => {
                                  setFilterAssignee("Todos");
                                  setOpenFilterAssigneeDrop(false);
                                }}
                              >
                                <span
                                  style={{
                                    width: "24px",
                                    height: "24px",
                                    borderRadius: "50%",
                                    backgroundColor: filterAssignee === "Todos" ? "#dbeafe" : "#f1f5f9",
                                    color: filterAssignee === "Todos" ? "#1d4ed8" : "#64748b",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexShrink: 0,
                                  }}
                                >
                                  <i className="bi bi-people-fill" style={{ fontSize: "11px" }}></i>
                                </span>
                                <span style={{ flex: 1 }}>Qualquer responsável</span>
                                {filterAssignee === "Todos" && (
                                  <i className="bi bi-check2" style={{ color: "#2563eb", fontSize: "15px" }}></i>
                                )}
                              </button>

                              <button
                                type="button"
                                className={`kb-assignee-option ${filterAssignee === "Unassigned" ? "kb-assignee-option--active" : ""}`}
                                onClick={() => {
                                  setFilterAssignee("Unassigned");
                                  setOpenFilterAssigneeDrop(false);
                                }}
                              >
                                <span
                                  style={{
                                    width: "24px",
                                    height: "24px",
                                    borderRadius: "50%",
                                    backgroundColor: "#fff7ed",
                                    border: "1px dashed #fdba74",
                                    color: "#ea580c",
                                    display: "inline-flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    flexShrink: 0,
                                  }}
                                >
                                  <i className="bi bi-person-dash" style={{ fontSize: "11px" }}></i>
                                </span>
                                <span style={{ flex: 1 }}>Sem atribuição (Órfãs)</span>
                                {filterAssignee === "Unassigned" && (
                                  <i className="bi bi-check2" style={{ color: "#2563eb", fontSize: "15px" }}></i>
                                )}
                              </button>

                              {allUsers.length > 0 && (
                                <div
                                  style={{
                                    height: "1px",
                                    backgroundColor: "#f1f5f9",
                                    margin: "4px 6px",
                                  }}
                                />
                              )}

                              {allUsers.map((u) => {
                                const isSelected = filterAssignee === u.id;
                                return (
                                  <button
                                    type="button"
                                    key={u.id}
                                    className={`kb-assignee-option ${isSelected ? "kb-assignee-option--active" : ""}`}
                                    onClick={() => {
                                      setFilterAssignee(u.id);
                                      setOpenFilterAssigneeDrop(false);
                                    }}
                                  >
                                    <UserAvatar user={u} size={24} showTooltip={false} />
                                    <span
                                      style={{
                                        flex: 1,
                                        whiteSpace: "nowrap",
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                      }}
                                    >
                                      {u.name}
                                    </span>
                                    {isSelected && (
                                      <i className="bi bi-check2" style={{ color: "#2563eb", fontSize: "15px" }}></i>
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* 6. RODAPÉ ("Mostrando X tarefas" + "Aplicar / Fechar") */}
                <div
                  style={{
                    padding: "12px 18px",
                    borderTop: "1px solid #f1f5f9",
                    backgroundColor: "#f8fafc",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    borderBottomLeftRadius: "14px",
                    borderBottomRightRadius: "14px",
                  }}
                >
                  <span style={{ fontSize: "12px", fontWeight: 500, color: "#64748b", lineHeight: 1 }}>
                    Mostrando <strong style={{ color: "#0f172a", fontWeight: 700 }}>{filteredTasks.length}</strong>{" "}
                    {filteredTasks.length === 1 ? "tarefa" : "tarefas"}
                  </span>
                  <button
                    type="button"
                    style={{
                      backgroundColor: "#0f172a",
                      color: "#ffffff",
                      fontSize: "12px",
                      fontWeight: 600,
                      padding: "6px 12px",
                      borderRadius: "8px",
                      border: "none",
                      cursor: "pointer",
                      lineHeight: 1.2,
                    }}
                    onClick={() => setShowFilterDrop(false)}
                  >
                    Aplicar / Fechar
                  </button>
                </div>
              </div>
            </SmartPopover>

            <SmartPopover
              isOpen={showGroupDrop}
              onClose={() => setShowGroupDrop(false)}
              placement="bottom-end"
              trigger={
                <button
                  type="button"
                  className={`btn rounded-pill px-3 transition-all d-flex align-items-center gap-2 ${
                    groupBy !== "column"
                      ? "border-blue-500/40 bg-blue-50/60 text-blue-700"
                      : "bg-white text-secondary hover-bg-light border border-secondary border-opacity-25"
                  }`}
                  style={
                    groupBy !== "column"
                      ? {
                          backgroundColor: "rgba(239, 246, 255, 0.75)",
                          borderColor: "rgba(59, 130, 246, 0.4)",
                          color: "#1d4ed8",
                          fontWeight: 600,
                          fontSize: "0.85rem",
                          height: "38px",
                        }
                      : {
                          fontWeight: 600,
                          fontSize: "0.85rem",
                          height: "38px",
                        }
                  }
                  onClick={() => setShowGroupDrop(!showGroupDrop)}
                >
                  <i className="bi bi-collection" style={{ fontSize: "0.82rem" }}></i>
                  <span>
                    {groupBy === "column"
                      ? "Agrupar"
                      : groupBy === "priority"
                        ? "Agrupar: Risco"
                        : "Agrupar: Prazo"}
                  </span>
                </button>
              }
            >
              <div
                className="kb-popover-surface bg-white/95 backdrop-blur-md rounded-2xl border border-slate-200/80 shadow-xl shadow-slate-900/10 z-50 w-[280px] p-2"
                style={{
                  width: "280px",
                  padding: "0.5rem",
                }}
              >
                <div
                  className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400"
                  style={{
                    padding: "0.375rem 0.625rem",
                    fontSize: "10px",
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: "#94a3b8",
                  }}
                >
                  Visualização do Quadro
                </div>

                <div className="d-flex flex-column" style={{ gap: "2px" }}>
                  {(
                    [
                      {
                        id: "column",
                        title: "Fluxo Padrão",
                        subtitle: "Agrupar por etapa (WIP)",
                        icon: "bi-kanban",
                      },
                      {
                        id: "priority",
                        title: "Matriz de Risco",
                        subtitle: "Agrupar por gravidade",
                        icon: "bi-flag-fill",
                      },
                      {
                        id: "dueDate",
                        title: "Linha do Tempo",
                        subtitle: "Agrupar por prazos",
                        icon: "bi-calendar-range",
                      },
                    ] as const
                  ).map((opt) => {
                    const isActive = groupBy === opt.id;
                    return (
                      <button
                        type="button"
                        key={opt.id}
                        className={`kb-group-option group flex items-center gap-3 w-full p-2.5 rounded-xl text-left transition-all ${
                          isActive ? "kb-group-option--active bg-blue-50/70 ring-1 ring-blue-500/20" : "hover:bg-slate-50"
                        }`}
                        onClick={() => {
                          setGroupBy(opt.id);
                          setShowGroupDrop(false);
                        }}
                      >
                        <div
                          className={`kb-group-icon w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            isActive
                              ? "bg-blue-600 text-white shadow-sm"
                              : "bg-slate-100 text-slate-500 group-hover:bg-white group-hover:text-slate-700"
                          }`}
                          style={{
                            width: "32px",
                            height: "32px",
                            borderRadius: "0.5rem",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                            flexShrink: 0,
                            backgroundColor: isActive ? "#2563eb" : "#f1f5f9",
                            color: isActive ? "#ffffff" : "#64748b",
                            transition: "all 0.15s ease",
                          }}
                        >
                          <i className={`bi ${opt.icon}`} style={{ fontSize: "0.9rem" }}></i>
                        </div>
                        <div className="min-w-0 flex-grow-1">
                          <div
                            className={isActive ? "text-xs font-semibold text-blue-900" : "text-xs font-semibold text-slate-700"}
                            style={{
                              fontSize: "0.8rem",
                              fontWeight: 600,
                              color: isActive ? "#1e3a8a" : "#334155",
                              lineHeight: 1.25,
                            }}
                          >
                            {opt.title}
                          </div>
                          <div
                            className={isActive ? "text-[11px] text-blue-600/80" : "text-[11px] text-slate-400"}
                            style={{
                              fontSize: "11px",
                              color: isActive ? "rgba(37, 99, 235, 0.82)" : "#94a3b8",
                              lineHeight: 1.2,
                              marginTop: "1px",
                            }}
                          >
                            {opt.subtitle}
                          </div>
                        </div>
                        {isActive && (
                          <i
                            className="bi bi-check2 text-blue-600 ms-auto flex-shrink-0"
                            style={{ color: "#2563eb", fontSize: "1.05rem", fontWeight: 700 }}
                          ></i>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            </SmartPopover>

            <button
              className="btn btn-primary fw-bold shadow-sm rounded-3 px-3 py-2 transition-all d-flex align-items-center gap-2"
              onClick={() => setShowModalNew(true)}
            >
              <i className="bi bi-plus-lg"></i> Nova Demanda
            </button>
          </div>
        </div>

        {/* =======================================================
            5. BARRA UNIFICADA DE NAVEGAÇÃO (LISTA | QUADRO + FILTROS RÁPIDOS)
        ======================================================= */}
        <div
          className="bg-white flex-shrink-0 border-bottom"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            flexWrap: "wrap",
            gap: "10px",
            padding: "8px 24px 8px 30px",
            width: "100%",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "wrap",
              gap: "10px",
              maxWidth: "100%",
            }}
          >
            {/* Seletor Lista | Quadro Kanban */}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                backgroundColor: "#f1f5f9",
                padding: "3px",
                borderRadius: "10px",
                border: "1px solid #e2e8f0",
                gap: "2px",
              }}
            >
              <button
                type="button"
                onClick={() => setViewMode("list")}
                style={{
                  border: "none",
                  borderRadius: "7px",
                  padding: "4px 10px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  transition: "all 0.15s ease",
                  backgroundColor: viewMode === "list" ? "#ffffff" : "transparent",
                  color: viewMode === "list" ? "#2563eb" : "#64748b",
                  boxShadow: viewMode === "list" ? "0 1px 2px rgba(15, 23, 42, 0.08)" : "none",
                }}
              >
                <i className="bi bi-list-ul"></i>
                <span>Lista</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("board")}
                style={{
                  border: "none",
                  borderRadius: "7px",
                  padding: "4px 10px",
                  fontSize: "12px",
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  transition: "all 0.15s ease",
                  backgroundColor: viewMode === "board" ? "#ffffff" : "transparent",
                  color: viewMode === "board" ? "#2563eb" : "#64748b",
                  boxShadow: viewMode === "board" ? "0 1px 2px rgba(15, 23, 42, 0.08)" : "none",
                }}
              >
                <i className="bi bi-kanban"></i>
                <span>Quadro Kanban</span>
              </button>
            </div>

            {/* Filtros Rápidos Compactos (sem divisor órfão e sem rótulo redundante VISUALIZAR) */}
            <div className="d-inline-flex align-items-center flex-wrap mw-100">
              <SlidingTabs
                value={quickFilter}
                onChange={(val) => setQuickFilter(val as any)}
                itemPadding="kb-quick-tab-btn"
                gap="4px"
                options={[
                  {
                    value: 'open',
                    label: 'Em Aberto',
                    icon: 'bi-lightning-charge-fill',
                    badge: openTasksCount > 0 ? (
                      <span
                        className="badge rounded-pill bg-primary text-white shadow-sm d-inline-flex align-items-center justify-content-center"
                        style={{ fontSize: '0.65rem', minWidth: '18px', height: '18px', padding: '0 5px', lineHeight: 1 }}
                      >
                        {openTasksCount}
                      </span>
                    ) : undefined
                  },
                  {
                    value: 'mine',
                    label: 'Minhas Tarefas',
                    icon: 'bi-person-fill',
                    badge: myActiveTasksCount > 0 ? (
                      <span
                        className="badge rounded-pill bg-secondary text-white shadow-sm d-inline-flex align-items-center justify-content-center"
                        style={{ fontSize: '0.65rem', minWidth: '18px', height: '18px', padding: '0 5px', lineHeight: 1 }}
                      >
                        {myActiveTasksCount}
                      </span>
                    ) : undefined
                  },
                  {
                    value: 'overdue',
                    label: 'Atrasadas / Hoje',
                    icon: 'bi-clock-fill',
                    badge: overdueOrTodayCount > 0 ? (
                      <span
                        className="badge rounded-pill bg-danger text-white shadow-sm d-inline-flex align-items-center justify-content-center"
                        style={{ fontSize: '0.65rem', minWidth: '18px', height: '18px', padding: '0 5px', lineHeight: 1 }}
                      >
                        {overdueOrTodayCount}
                      </span>
                    ) : undefined
                  },
                  {
                    value: 'urgent',
                    label: 'Urgentes',
                    icon: 'bi-flag-fill',
                    badge: urgentActiveCount > 0 ? (
                      <span
                        className="badge rounded-pill bg-danger bg-opacity-75 text-white shadow-sm d-inline-flex align-items-center justify-content-center"
                        style={{ fontSize: '0.65rem', minWidth: '18px', height: '18px', padding: '0 5px', lineHeight: 1 }}
                      >
                        {urgentActiveCount}
                      </span>
                    ) : undefined
                  },
                  {
                    value: 'completed',
                    label: 'Concluídas',
                    icon: 'bi-check2-all',
                    badge: completedTasksCount > 0 ? (
                      <span
                        className="badge rounded-pill bg-success text-white shadow-sm d-inline-flex align-items-center justify-content-center"
                        style={{ fontSize: '0.65rem', minWidth: '18px', height: '18px', padding: '0 5px', lineHeight: 1 }}
                      >
                        {completedTasksCount}
                      </span>
                    ) : undefined
                  },
                  { value: 'all', label: 'Todas', icon: 'bi-collection' },
                ]}
              />
            </div>
          </div>

          {/* Ações em Massa (visíveis quando itens selecionados) */}
          {selectedTaskIds.length > 0 && (
            <div className="d-inline-flex align-items-center p-1 bg-light rounded-pill border border-secondary border-opacity-10 shadow-none animate-fade ms-auto">
              <div
                className="btn btn-sm rounded-pill fw-bold d-flex align-items-center gap-2 px-3 py-1.5 border-0 bg-white text-dark shadow-sm"
                style={{ fontSize: '0.75rem', cursor: 'default', pointerEvents: 'none' }}
              >
                <i className="bi bi-check-circle-fill text-primary"></i>
                {selectedTaskIds.length} selecionadas
              </div>

              {selectedTaskIds.some(id => tasks.find(t => t.id === id)?.columnId === 'concluido') && (
                <button
                  type="button"
                  className="btn btn-sm rounded-pill fw-bold transition-all d-flex align-items-center px-3 py-1.5 border-0 bg-success bg-opacity-10 text-success shadow-none"
                  style={{ fontSize: '0.75rem', gap: '5px' }}
                  onClick={() => {
                    const completedSelected = selectedTaskIds.filter(id => tasks.find(t => t.id === id)?.columnId === 'concluido');
                    completedSelected.forEach(id => moveTask(id, "exact", "execucao"));
                    showToast("Tarefas Reabertas", `${completedSelected.length} demanda(s) reaberta(s) para Execução.`, "success");
                  }}
                  title="Reabrir demandas concluídas selecionadas e mover para Execução"
                >
                  <i className="bi bi-arrow-counterclockwise"></i>
                  <span>Reabrir ({selectedTaskIds.filter(id => tasks.find(t => t.id === id)?.columnId === 'concluido').length})</span>
                </button>
              )}

              <SmartPopover
                isOpen={bulkStatusPopOpen}
                onClose={() => setBulkStatusPopOpen(false)}
                trigger={
                  <button
                    className="btn btn-sm rounded-pill fw-bold transition-all d-flex align-items-center gap-2 px-3 py-1.5 border-0 bg-transparent text-muted hover-bg-white hover-text-dark shadow-none"
                    style={{ fontSize: '0.75rem' }}
                    onClick={() => setBulkStatusPopOpen(!bulkStatusPopOpen)}
                  >
                    Mover Etapa <i className="bi bi-chevron-down opacity-50" style={{ fontSize: '0.6rem' }}></i>
                  </button>
                }
              >
                <div className="bg-white border rounded-3 shadow-lg p-2" style={{ minWidth: '180px' }}>
                  <div className="text-muted fw-bold px-2 py-1 small text-uppercase" style={{ fontSize: '0.65rem' }}>Mover para:</div>
                  {COLUMNS.map(col => (
                    <div
                      key={col.id}
                      className="dropdown-item-pill d-flex align-items-center gap-2"
                      onClick={() => handleBulkUpdateColumn(col.id)}
                    >
                      <div className="rounded-circle" style={{ width: '8px', height: '8px', backgroundColor: col.color }}></div>
                      {col.title}
                    </div>
                  ))}
                </div>
              </SmartPopover>

              <SmartPopover
                isOpen={bulkPrioPopOpen}
                onClose={() => setBulkPrioPopOpen(false)}
                trigger={
                  <button
                    className="btn btn-sm rounded-pill fw-bold transition-all d-flex align-items-center gap-2 px-3 py-1.5 border-0 bg-transparent text-muted hover-bg-white hover-text-dark shadow-none"
                    style={{ fontSize: '0.75rem' }}
                    onClick={() => setBulkPrioPopOpen(!bulkPrioPopOpen)}
                  >
                    Prioridade <i className="bi bi-chevron-down opacity-50" style={{ fontSize: '0.6rem' }}></i>
                  </button>
                }
              >
                <div className="bg-white border rounded-3 shadow-lg p-2" style={{ minWidth: '160px' }}>
                  <div className="text-muted fw-bold px-2 py-1 small text-uppercase" style={{ fontSize: '0.65rem' }}>Definir Prioridade:</div>
                  {["Baixa", "Média", "Alta", "Urgente"].map(p => (
                    <div
                      key={p}
                      className="dropdown-item-pill d-flex align-items-center gap-2"
                      onClick={() => handleBulkUpdatePriority(p)}
                    >
                      <i className="bi bi-flag-fill" style={{ color: getPriorityIconColor(p) }}></i> {p}
                    </div>
                  ))}
                </div>
              </SmartPopover>

              <div className="d-flex align-items-center px-1">
                <div className="vr bg-secondary opacity-25" style={{ height: '16px', width: '1.5px' }}></div>
              </div>

              <button
                className="btn btn-sm rounded-pill fw-bold transition-all d-flex align-items-center justify-content-center px-3 py-1.5 border-0 bg-transparent text-danger hover-bg-white shadow-none"
                style={{ fontSize: '0.75rem' }}
                onClick={handleBulkDeleteClick}
                title="Excluir selecionadas"
              >
                <i className="bi bi-trash3-fill"></i>
              </button>
            </div>
          )}
        </div>

        {/* =======================================================
            VIEW: LISTA APRIMORADA (CARDS DE LINHA + ALTURA DINÂMICA)
        ======================================================= */}
        {viewMode === "list" && (
          <div
            className="flex-grow-1 p-4 custom-scroll"
            style={{ overflowY: "auto", backgroundColor: "#f8fafc" }}
          >
            {showBulkDeleteConfirm && (
              <div
                className="app-modal-backdrop"
                style={{
                  zIndex: 99999,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                onClick={() => setShowBulkDeleteConfirm(false)}
              >
                <div
                  className="bg-white rounded-4 shadow-lg d-flex flex-column overflow-hidden app-adaptive-modal"
                  style={{ width: "min(94vw, 420px)", maxWidth: "420px", maxHeight: "calc(100dvh - 32px)", animation: "slideDownControl 0.2s ease-out" }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="app-modal-header bg-danger bg-opacity-10 px-4 py-3 border-bottom border-danger border-opacity-25 d-flex align-items-center gap-3 flex-shrink-0">
                    <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '40px', height: '40px' }}>
                      <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                    </div>
                    <div>
                      <h5 className="fw-bold text-danger mb-0 fs-5">Exclusão em Massa</h5>
                      <span className="text-danger opacity-75 small fw-bold">Ação irreversível</span>
                    </div>
                  </div>

                  <div className="app-modal-body app-modal-scroll p-4" style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto" }}>
                    <p className="text-dark mb-1" style={{ fontSize: '0.95rem' }}>
                      Tem certeza que deseja excluir as tarefas selecionadas?
                    </p>
                    <p className="fw-bold text-dark border-start border-3 border-danger ps-2 bg-light py-2 px-3 rounded-end mb-3" style={{ fontSize: '0.9rem' }}>
                      {selectedTaskIds.length} tarefas selecionadas
                    </p>
                    <p className="text-muted small mb-0">
                      <i className="bi bi-info-circle me-1"></i>
                      Todos os arquivos anexados, histórico de atividades e checklists vinculados serão apagados permanentemente.
                    </p>
                  </div>

                  <div className="app-modal-footer bg-light px-4 py-3 border-top d-flex justify-content-end gap-2 flex-shrink-0">
                    <button
                      className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light"
                      onClick={() => setShowBulkDeleteConfirm(false)}
                    >
                      Cancelar
                    </button>
                    <button
                      className="btn btn-danger px-4 fw-bold shadow-sm transition-all d-flex align-items-center gap-2"
                      onClick={confirmBulkDelete}
                    >
                      <i className="bi bi-trash3-fill"></i> Excluir Tudo
                    </button>
                  </div>
                </div>
              </div>
            )}

            {quickFilter === 'completed' && (
              <div
                className="rounded-3 mb-3 px-4 py-2.5 d-flex align-items-center justify-content-between flex-wrap gap-2"
                style={{
                  backgroundColor: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                }}
              >
                <div className="d-flex align-items-center gap-2">
                  <div className="rounded-circle bg-success text-white d-flex align-items-center justify-content-center shadow-sm" style={{ width: '22px', height: '22px', fontSize: '0.75rem' }}>
                    <i className="bi bi-check2"></i>
                  </div>
                  <span className="fw-bold text-success small">Arquivo de Demandas Concluídas</span>
                  <span className="text-secondary small">({completedTasksCount} arquivada(s))</span>
                </div>
                <span className="text-muted" style={{ fontSize: '0.72rem' }}>
                  Demandas finalizadas guardadas no arquivo limpo. Use o botão <strong>Reabrir</strong> para devolvê-las ao Gemba a qualquer momento.
                </span>
              </div>
            )}

            <div style={{ width: "100%", overflowX: "auto" }}>
              {/* CABEÇALHO DAS COLUNAS (ALINHAMENTO PIXEL-PERFEITO COM OS CARDS) */}
              <div
                className="kb-list-grid"
                style={{
                  display: "grid",
                  gridTemplateColumns: "32px minmax(180px, 1.8fr) 155px 100px 105px 75px 115px 64px 115px",
                  gap: "12px",
                  alignItems: "center",
                  padding: "0 16px 8px 16px",
                  borderLeft: "4px solid transparent",
                  borderRight: "1px solid transparent",
                  fontSize: "11px",
                  fontWeight: 700,
                  textTransform: "uppercase",
                  letterSpacing: "0.05em",
                  color: "#64748b",
                  userSelect: "none",
                }}
              >
                <div style={{ display: "flex", alignItems: "center" }}>
                  <input
                    type="checkbox"
                    className="form-check-input cursor-pointer shadow-none border-secondary border-opacity-50 m-0"
                    style={{ width: "16px", height: "16px" }}
                    onChange={handleSelectAllList}
                    checked={filteredTasks.length > 0 && selectedTaskIds.length === filteredTasks.length}
                  />
                </div>
                <div
                  className="cursor-pointer hover-text-primary transition-all d-inline-flex align-items-center gap-1"
                  style={{ minWidth: 0 }}
                  onClick={() => handleSortClick('title')}
                >
                  <span>Tarefa / Escopo</span>
                  {sortField === 'title' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                </div>
                <div
                  className="cursor-pointer hover-text-primary transition-all d-inline-flex align-items-center gap-1"
                  onClick={() => handleSortClick('status')}
                >
                  <span>Status</span>
                  {sortField === 'status' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                </div>
                <div
                  className="cursor-pointer hover-text-primary transition-all d-inline-flex align-items-center gap-1"
                  onClick={() => handleSortClick('priority')}
                >
                  <span>Prioridade</span>
                  {sortField === 'priority' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                </div>
                <div>Categoria</div>
                <div>Checklist</div>
                <div
                  className="cursor-pointer hover-text-primary transition-all d-inline-flex align-items-center gap-1"
                  onClick={() => handleSortClick('dueDate')}
                >
                  <span>Vencimento</span>
                  {sortField === 'dueDate' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                </div>
                <div style={{ display: "flex", justifyContent: "center" }}>Equipe</div>
                <div style={{ display: "flex", justifyContent: "flex-end" }}>Ações</div>
              </div>

              {/* LISTA DE CARDS DE LINHA (ALTURA DINÂMICA) */}
              {filteredTasks.length === 0 ? (
                <div
                  style={{
                    backgroundColor: "#ffffff",
                    border: "1px solid #e2e8f0",
                    borderRadius: "12px",
                    padding: "40px 20px",
                    textAlign: "center",
                    boxShadow: "0 1px 2px rgba(15, 23, 42, 0.04)",
                  }}
                >
                  <div className="d-flex flex-column align-items-center justify-content-center">
                    <div
                      className="bg-light rounded-circle d-flex justify-content-center align-items-center mb-2.5"
                      style={{ width: "54px", height: "54px" }}
                    >
                      <i className={`bi ${quickFilter === 'completed' ? 'bi-archive-fill text-success' : 'bi-inbox text-secondary'} fs-3`}></i>
                    </div>
                    <h6 className="fw-bold text-dark mb-1" style={{ fontSize: "0.95rem" }}>
                      {quickFilter === 'completed' ? 'Nenhuma tarefa concluída no momento' : 'Nenhuma tarefa encontrada'}
                    </h6>
                    <span className="text-muted" style={{ fontSize: "0.8rem" }}>
                      {quickFilter === 'completed'
                        ? 'Tarefas concluídas são arquivadas aqui de forma organizada para manter o fluxo ativo limpo.'
                        : 'Tente ajustar os filtros ou busque por outro termo.'}
                    </span>
                  </div>
                </div>
              ) : (
                <>
                  {filteredTasks.map((t) => {
                    const isRotinaTask = Boolean(t.is_rotina) || t.columnId === "rotinas";
                    const currentColumn =
                      COLUMNS.find((c) => c.id === (isRotinaTask && t.columnId !== "concluido" ? "rotinas" : t.columnId)) ||
                      COLUMNS[0];
                    const isSelected = selectedTaskIds.includes(t.id);

                    const totalChecklists = t.checklists.length;
                    const completedChecklists = t.checklists.filter((s) => s.completed).length;

                    // Lógica de Vencimento / Próxima Execução
                    const today = new Date();
                    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    const rawDate = isRotinaTask ? (t.proxima_execucao || t.dueDate || '') : (t.dueDate || '');
                    const taskDueDate = rawDate ? rawDate.split('T')[0] : '';
                    const isOverdue = Boolean(taskDueDate && taskDueDate < todayStr && t.columnId !== "concluido");
                    const isDueToday = Boolean(taskDueDate && taskDueDate === todayStr && t.columnId !== "concluido");

                    // Borda Lateral Esquerda Semântica (4px solid)
                    let leftBorderColor = "#94a3b8"; // Backlog / Padrão (cinza)
                    if (t.columnId === "concluido") {
                      leftBorderColor = "#10b981"; // Concluída (verde)
                    } else if (isOverdue || t.priority === "Urgente") {
                      leftBorderColor = "#ef4444"; // Atrasada ou Urgente (vermelho)
                    } else if (isRotinaTask) {
                      leftBorderColor = "#6366f1"; // Tarefa de Rotina (índigo)
                    } else if (t.columnId === "execucao") {
                      leftBorderColor = "#3b82f6"; // Em Execução / Gemba (azul)
                    } else if (t.columnId === "validacao") {
                      leftBorderColor = "#8b5cf6"; // Validação
                    }

                    // Estilo Soft Badge de Prioridade Compacta
                    const prioStyles: Record<string, { bg: string; color: string; border: string; icon: string }> = {
                      Urgente: { bg: "#fef2f2", color: "#dc2626", border: "#fecaca", icon: "bi-exclamation-triangle-fill" },
                      Alta: { bg: "#fffbeb", color: "#b45309", border: "#fde68a", icon: "bi-chevron-double-up" },
                      Média: { bg: "#eff6ff", color: "#1d4ed8", border: "#bfdbfe", icon: "bi-dash-lg" },
                      Baixa: { bg: "#f1f5f9", color: "#475569", border: "#e2e8f0", icon: "bi-chevron-down" },
                    };
                    const pStyle = prioStyles[t.priority] || prioStyles["Baixa"];

                    // Ícone discreto da Categoria (sem pílula)
                    const tagIconMap: Record<string, { icon: string; color: string }> = {
                      Processo: { icon: "bi-gear", color: "#3b82f6" },
                      Dispositivo: { icon: "bi-tools", color: "#0d9488" },
                      Melhoria: { icon: "bi-lightbulb", color: "#ea580c" },
                      Layout: { icon: "bi-bounding-box", color: "#db2777" },
                      Rotina: { icon: "bi-arrow-repeat", color: "#6366f1" },
                    };
                    const tagInfo = tagIconMap[t.tag] || { icon: "bi-tag", color: "#64748b" };

                    return (
                      <div
                        key={t.id}
                        className={`kb-list-grid kb-list-row-card ${isSelected ? "kb-list-row-card--selected" : ""}`}
                        style={{
                          display: "grid",
                          gridTemplateColumns: "32px minmax(180px, 1.8fr) 155px 100px 105px 75px 115px 64px 115px",
                          gap: "12px",
                          alignItems: "center",
                          borderLeft: `4px solid ${leftBorderColor}`,
                        }}
                        onClick={() => handleOpenTask(t)}
                        onContextMenu={(e) => abrirMenuTarefa(e, t)}
                      >
                        {/* 1. CHECKBOX */}
                        <div style={{ display: "flex", alignItems: "center" }} onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="form-check-input cursor-pointer shadow-none border-secondary border-opacity-50 m-0"
                            style={{ width: "16px", height: "16px" }}
                            checked={isSelected}
                            onClick={(e) => handleToggleSelectTask(t.id, e)}
                            onChange={() => {}}
                          />
                        </div>

                        {/* 2. TAREFA / ESCOPO (+ MICRO-TAG DE ROTINA) */}
                        <div style={{ minWidth: 0, maxWidth: "100%", overflow: "hidden" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                            <span
                              style={{
                                fontWeight: 600,
                                color: "#0f172a",
                                fontSize: "13.5px",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                minWidth: 0,
                              }}
                              title={t.title}
                            >
                              {t.title}
                            </span>
                            {isRotinaTask && (
                              <span
                                style={{
                                  backgroundColor: "#eef2ff",
                                  color: "#4f46e5",
                                  border: "1px solid #c7d2fe",
                                  borderRadius: "6px",
                                  padding: "1px 7px",
                                  fontSize: "11px",
                                  fontWeight: 600,
                                  whiteSpace: "nowrap",
                                  flexShrink: 0,
                                  lineHeight: 1.35,
                                }}
                              >
                                ↻ {formatarFrequenciaLabel(t.frequencia)}
                              </span>
                            )}
                          </div>
                          {t.description && (
                            <div
                              style={{
                                fontSize: "12px",
                                color: "#64748b",
                                overflow: "hidden",
                                textOverflow: "ellipsis",
                                whiteSpace: "nowrap",
                                maxWidth: "100%",
                                marginTop: "2px",
                              }}
                              title={t.description}
                            >
                              {t.description}
                            </div>
                          )}
                        </div>

                        {/* 3. STATUS (LARGURA 100% PADRONIZADA) */}
                        <div className="kb-status-trigger-wrap" style={{ width: "100%" }} onClick={(e) => e.stopPropagation()}>
                          <SmartPopover
                            isOpen={inlineStatusPopId === t.id}
                            onClose={() => setInlineStatusPopId(null)}
                            trigger={
                              <button
                                type="button"
                                onClick={() => setInlineStatusPopId(inlineStatusPopId === t.id ? null : t.id)}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  width: "100%",
                                  backgroundColor: `${currentColumn.color}14`,
                                  color: currentColumn.color === "#64748b" ? "#334155" : currentColumn.color,
                                  border: `1px solid ${currentColumn.color}30`,
                                  borderRadius: "999px",
                                  fontSize: "11.5px",
                                  fontWeight: 700,
                                  padding: "4px 11px",
                                  gap: "6px",
                                  cursor: "pointer",
                                  transition: "all 0.15s ease",
                                }}
                              >
                                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
                                  <span
                                    style={{
                                      width: "7px",
                                      height: "7px",
                                      borderRadius: "50%",
                                      backgroundColor: currentColumn.color,
                                      flexShrink: 0,
                                    }}
                                  />
                                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                                    {currentColumn.title}
                                  </span>
                                </span>
                                <i className="bi bi-chevron-down" style={{ fontSize: "10px", opacity: 0.65, flexShrink: 0 }}></i>
                              </button>
                            }
                          >
                            <div className="bg-white border rounded-3 shadow-lg p-2" style={{ minWidth: '180px' }}>
                              <div className="text-muted fw-bold px-2 py-1 small text-uppercase" style={{ fontSize: '0.65rem' }}>Mudar para:</div>
                              {COLUMNS.map(col => (
                                <div
                                  key={col.id}
                                  className="dropdown-item-pill d-flex align-items-center gap-2"
                                  onClick={(e) => handleInlineStatusChange(t.id, col.id, e)}
                                >
                                  <div className="rounded-circle" style={{ width: '8px', height: '8px', backgroundColor: col.color }}></div>
                                  <span className={t.columnId === col.id ? 'fw-bold text-primary' : ''}>{col.title}</span>
                                  {t.columnId === col.id && <i className="bi bi-check2 ms-auto text-primary"></i>}
                                </div>
                              ))}
                            </div>
                          </SmartPopover>
                        </div>

                        {/* 4. PRIORIDADE (SOFT BADGE COMPACTA 6px) */}
                        <div onClick={(e) => e.stopPropagation()}>
                          <SmartPopover
                            isOpen={inlinePrioPopId === t.id}
                            onClose={() => setInlinePrioPopId(null)}
                            trigger={
                              <button
                                type="button"
                                onClick={() => setInlinePrioPopId(inlinePrioPopId === t.id ? null : t.id)}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: "5px",
                                  backgroundColor: pStyle.bg,
                                  color: pStyle.color,
                                  border: `1px solid ${pStyle.border}`,
                                  borderRadius: "6px",
                                  fontSize: "11px",
                                  fontWeight: 700,
                                  padding: "3px 8px",
                                  letterSpacing: "0.02em",
                                  textTransform: "uppercase",
                                  cursor: "pointer",
                                  transition: "all 0.15s ease",
                                }}
                              >
                                <i className={`bi ${pStyle.icon}`} style={{ fontSize: "10.5px" }}></i>
                                <span>{t.priority}</span>
                              </button>
                            }
                          >
                            <div className="bg-white border rounded-3 shadow-lg p-2" style={{ minWidth: '160px' }}>
                              <div className="text-muted fw-bold px-2 py-1 small text-uppercase" style={{ fontSize: '0.65rem' }}>Alterar Prioridade:</div>
                              {["Baixa", "Média", "Alta", "Urgente"].map(p => (
                                <div
                                  key={p}
                                  className="dropdown-item-pill d-flex align-items-center gap-2"
                                  onClick={(e) => handleInlinePriorityChange(t.id, p, e)}
                                >
                                  <i className="bi bi-flag-fill" style={{ color: getPriorityIconColor(p) }}></i>
                                  <span className={t.priority === p ? 'fw-bold text-primary' : ''}>{p}</span>
                                  {t.priority === p && <i className="bi bi-check2 ms-auto text-primary"></i>}
                                </div>
                              ))}
                            </div>
                          </SmartPopover>
                        </div>

                        {/* 5. CATEGORIA (TEXTO LIMPO COM ÍCONE, SEM PÍLULA) */}
                        <div
                          style={{
                            fontSize: "12px",
                            color: "#475569",
                            fontWeight: 500,
                            display: "flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <i className={`bi ${tagInfo.icon}`} style={{ color: tagInfo.color, fontSize: "12px" }}></i>
                          <span>{t.tag}</span>
                        </div>

                        {/* 6. CHECKLIST (TRAÇO DISCRETO OU MINI INDICADOR) */}
                        <div>
                          {totalChecklists === 0 ? (
                            <span style={{ color: "#cbd5e1", fontSize: "14px", fontWeight: 500 }}>—</span>
                          ) : (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                fontSize: "12px",
                                fontWeight: 600,
                                color: completedChecklists === totalChecklists ? "#16a34a" : "#475569",
                              }}
                            >
                              <i className={`bi ${completedChecklists === totalChecklists ? "bi-check-square-fill" : "bi-check2-square"}`}></i>
                              <span>{completedChecklists}/{totalChecklists}</span>
                            </span>
                          )}
                        </div>

                        {/* 7. VENCIMENTO (TEXTO LIMPO PARA FUTURO, PÍLULA APENAS PARA ATRASADA/HOJE) */}
                        <div>
                          {isOverdue ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                backgroundColor: "#fef2f2",
                                color: "#dc2626",
                                border: "1px solid #fecaca",
                                borderRadius: "6px",
                                padding: "3px 8px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                              }}
                            >
                              <i className="bi bi-exclamation-triangle-fill" style={{ fontSize: "11px" }}></i>
                              <span>{formatarDataVisual(rawDate)}</span>
                            </span>
                          ) : isDueToday ? (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "5px",
                                backgroundColor: "#fffbeb",
                                color: "#b45309",
                                border: "1px solid #fde68a",
                                borderRadius: "6px",
                                padding: "3px 8px",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                whiteSpace: "nowrap",
                              }}
                            >
                              <i className="bi bi-clock-fill" style={{ fontSize: "11px" }}></i>
                              <span>Hoje</span>
                            </span>
                          ) : (
                            <span
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: "6px",
                                color: "#475569",
                                fontSize: "12px",
                                fontWeight: 500,
                                whiteSpace: "nowrap",
                              }}
                            >
                              <i className="bi bi-calendar2-event" style={{ color: "#94a3b8", fontSize: "12px" }}></i>
                              <span>{rawDate ? formatarDataVisual(rawDate) : "Sem prazo"}</span>
                            </span>
                          )}
                        </div>

                        {/* 8. EQUIPE (AVATARS CENTRALIZADOS) */}
                        <div style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>
                          <AssigneeAvatarGroup assignees={t.assignees} size={28} />
                        </div>

                        {/* 9. AÇÕES (ALINHADAS À DIREITA DENTRO DE 115px) */}
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "flex-end",
                            gap: "6px",
                            width: "100%",
                          }}
                        >
                          {isRotinaTask && t.columnId !== "concluido" && (
                            <button
                              type="button"
                              className="kb-list-exec-btn"
                              onClick={(e) => handleExecutarRotina(t, e)}
                              title="Registrar execução deste ciclo de rotina"
                            >
                              <i className="bi bi-check2-circle"></i>
                              <span>Executar</span>
                            </button>
                          )}

                          {t.columnId === "concluido" && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-success rounded-pill px-2.5 py-1 d-inline-flex align-items-center shadow-none flex-shrink-0"
                              style={{ fontSize: "11.5px", fontWeight: 600, gap: "4px", whiteSpace: "nowrap" }}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveTask(t.id, "exact", "execucao");
                                showToast("Tarefa Reaberta", `Tarefa "${t.title}" reaberta e movida para Execução.`, "success");
                              }}
                              title="Reabrir demanda e mover para Execução"
                            >
                              <i className="bi bi-arrow-counterclockwise"></i>
                              <span>Reabrir</span>
                            </button>
                          )}

                          <button
                            type="button"
                            className="kb-list-action-dots"
                            title="Ações Rápidas"
                            onClick={(e) => {
                              e.stopPropagation();
                              const rect = e.currentTarget.getBoundingClientRect();
                              setContextMenu({
                                mouseX: Math.max(10, rect.right - 250),
                                mouseY: rect.bottom + 6,
                                task: t,
                              });
                            }}
                          >
                            <i className="bi bi-three-dots-vertical" style={{ fontSize: "14px" }}></i>
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {/* RODAPÉ DISCRETO LOGO ABAIXO DO ÚLTIMO ITEM (ALTURA DINÂMICA) */}
                  {(() => {
                    const today = new Date();
                    const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                    const atrasadasNaLista = filteredTasks.filter((t) => {
                      const isRot = Boolean(t.is_rotina) || t.columnId === "rotinas";
                      const raw = isRot ? (t.proxima_execucao || t.dueDate || '') : (t.dueDate || '');
                      const d = raw ? raw.split('T')[0] : '';
                      return Boolean(d && d < todayStr && t.columnId !== "concluido");
                    }).length;
                    const rotinasNaLista = filteredTasks.filter((t) => Boolean(t.is_rotina) || t.columnId === "rotinas").length;

                    return (
                      <div
                        style={{
                          padding: "12px 16px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: "8px",
                          fontSize: "12px",
                          color: "#64748b",
                        }}
                      >
                        <span>
                          Mostrando <strong style={{ color: "#0f172a" }}>{filteredTasks.length}</strong>{" "}
                          {filteredTasks.length === 1 ? "tarefa" : "tarefas"}
                        </span>
                        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                          {atrasadasNaLista > 0 && (
                            <span style={{ color: "#dc2626", fontWeight: 600 }}>
                              <i className="bi bi-exclamation-circle-fill me-1"></i>
                              {atrasadasNaLista} atrasada(s)
                            </span>
                          )}
                          {rotinasNaLista > 0 && (
                            <span style={{ color: "#4f46e5", fontWeight: 600 }}>
                              <i className="bi bi-arrow-repeat me-1"></i>
                              {rotinasNaLista} rotina(s)
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </>
              )}
            </div>
          </div>
        )}

        {/* =======================================================
            VIEW: QUADRO KANBAN (BOARD)
        ======================================================= */}
        {viewMode === "board" && (
          <div
            className="board-container custom-scroll"
            ref={boardContainerRef}
            onWheel={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('.kanban-cards')) {
                return;
              }
              if (boardContainerRef.current && !e.shiftKey && e.deltaY !== 0) {
                boardContainerRef.current.scrollLeft += e.deltaY;
              }
            }}
            onMouseDown={(e) => {
              if (!boardContainerRef.current) return;
              if ((e.target as HTMLElement).closest('.task-card')) return;

              setIsDraggingBoard(true);
              setStartX(e.pageX - boardContainerRef.current.offsetLeft);
              setScrollLeft(boardContainerRef.current.scrollLeft);
            }}
            onMouseLeave={() => setIsDraggingBoard(false)}
            onMouseUp={() => setIsDraggingBoard(false)}
            onMouseMove={(e) => {
              if (!isDraggingBoard || !boardContainerRef.current) return;
              e.preventDefault();
              const x = e.pageX - boardContainerRef.current.offsetLeft;
              const walk = (x - startX) * 1.5;
              boardContainerRef.current.scrollLeft = scrollLeft - walk;
            }}
            style={{
              display: "flex",
              alignItems: "stretch",
              gap: "12px",
              width: "100%",
              minWidth: 0,
              overflowX: "auto",
              overflowY: "hidden",
              paddingBottom: "12px",
              minHeight: "calc(100vh - 210px)",
              cursor: isDraggingBoard ? "grabbing" : "default",
              userSelect: isDraggingBoard ? "none" : "auto",
            }}
          >
            {(() => {
              let columnsToRender: any[] = [];

              if (groupBy === "column") {
                columnsToRender = COLUMNS;
              } else if (groupBy === "priority") {
                columnsToRender = [
                  { id: "Urgente", title: "Urgente", color: "#ef4444" },
                  { id: "Alta", title: "Alta Prioridade", color: "#f59e0b" },
                  { id: "Média", title: "Média Prioridade", color: "#0ea5e9" },
                  { id: "Baixa", title: "Baixa Prioridade", color: "#64748b" },
                ];
              } else if (groupBy === "dueDate") {
                columnsToRender = [
                  { id: "Atrasadas", title: "Atrasadas", color: "#ef4444" },
                  { id: "Hoje", title: "Hoje", color: "#f59e0b" },
                  { id: "Amanhã", title: "Amanhã", color: "#3b82f6" },
                  { id: "Próximos 7 dias", title: "Próximos 7 dias", color: "#8b5cf6" },
                  { id: "Futuro", title: "Futuro", color: "#10b981" },
                  { id: "Sem Prazo", title: "Sem Prazo", color: "#64748b" },
                ];
              }

              return columnsToRender.map((col) => {
                const isRotinasCol = groupBy === "column" && col.id === "rotinas";
                const colTasks = filteredTasks
                  .filter((t) => {
                    const isTaskRotina = Boolean(t.is_rotina) || t.columnId === "rotinas";
                    if (groupBy === "column") {
                      if (col.id === "rotinas") return isTaskRotina;
                      if (isTaskRotina) return false;
                      return t.columnId === col.id;
                    }
                    if (groupBy === "priority") {
                      if (quickFilter !== "completed" && quickFilter !== "all" && t.columnId === "concluido") return false;
                      return t.priority === col.id;
                    }

                    if (groupBy === "dueDate") {
                      if (quickFilter !== "completed" && quickFilter !== "all" && t.columnId === "concluido") return false;
                      const refDate = isTaskRotina ? (t.proxima_execucao || t.dueDate) : t.dueDate;
                      if (!refDate) return col.id === "Sem Prazo";

                      const today = new Date();
                      today.setHours(0, 0, 0, 0);

                      const [year, month, day] = refDate.split("T")[0].split("-").map(Number);
                      const taskDate = new Date(year, month - 1, day);
                      taskDate.setHours(0, 0, 0, 0);

                      const diffTime = taskDate.getTime() - today.getTime();
                      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

                      if (diffDays < 0) return col.id === "Atrasadas";
                      if (diffDays === 0) return col.id === "Hoje";
                      if (diffDays === 1) return col.id === "Amanhã";
                      if (diffDays >= 2 && diffDays <= 7) return col.id === "Próximos 7 dias";
                      return col.id === "Futuro";
                    }
                    return false;
                  })
                  .sort((a, b) => {
                    if (isRotinasCol) {
                      const dA = (a.proxima_execucao || a.dueDate || "9999-12-31").split("T")[0];
                      const dB = (b.proxima_execucao || b.dueDate || "9999-12-31").split("T")[0];
                      return dA.localeCompare(dB);
                    }
                    return 0;
                  });

                const isConcluidoCol = groupBy === "column" && col.id === "concluido";
                const currentWIP = colTasks.length;
                const wipLimit = groupBy === "column" ? col.wipLimit : undefined;
                const hasFiniteWipLimit = typeof wipLimit === "number" && Number.isFinite(wipLimit);
                const isOverloaded = hasFiniteWipLimit && currentWIP >= wipLimit;

                return (
                  <div
                    key={col.id}
                    className="board-column shadow-sm"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      flex: "1 1 0%",
                      minWidth: "235px",
                    }}
                  >
                    <div
                      className={`${
                        isOverloaded
                          ? "bg-danger bg-opacity-10"
                          : isConcluidoCol
                            ? "bg-success bg-opacity-10"
                            : "bg-transparent"
                      }`}
                      style={{
                        padding: "12px 14px",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "8px",
                        borderTopLeftRadius: "12px",
                        borderTopRightRadius: "12px",
                        borderBottom: "1px solid #e2e8f0",
                        backgroundColor: isRotinasCol ? "#eef2ff" : undefined,
                        flexShrink: 0,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
                        <div
                          className="rounded-circle shadow-sm"
                          style={{
                            width: "9px",
                            height: "9px",
                            backgroundColor: col.color,
                            flexShrink: 0,
                          }}
                        ></div>
                        <h6
                          className="fw-bold text-dark mb-0 text-uppercase text-truncate"
                          style={{ letterSpacing: "0.04em", fontSize: "0.78rem" }}
                        >
                          {col.title}
                        </h6>
                      </div>

                      <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
                        {isConcluidoCol && colTasks.length > 0 && (
                          <button
                            type="button"
                            className="btn btn-sm p-0 border-0 text-secondary hover-text-dark"
                            title={hideCompletedCardsOnBoard ? "Exibir cards concluídos no quadro" : "Recolher cards concluídos para despoluir o quadro"}
                            onClick={(e) => {
                              e.stopPropagation();
                              setHideCompletedCardsOnBoard(!hideCompletedCardsOnBoard);
                            }}
                            style={{ width: "22px", height: "22px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}
                          >
                            <i className={`bi ${hideCompletedCardsOnBoard ? "bi-eye" : "bi-eye-slash"}`} style={{ fontSize: "0.85rem" }}></i>
                          </button>
                        )}
                        <span
                          className={`badge ${isOverloaded ? "bg-danger text-white" : isConcluidoCol ? "bg-success text-white shadow-sm" : "bg-white text-secondary border"} rounded-pill shadow-sm`}
                          title={hasFiniteWipLimit ? `Limite WIP: ${wipLimit}` : ""}
                          style={{ fontSize: "0.7rem", padding: "4px 8px", lineHeight: 1 }}
                        >
                          {hasFiniteWipLimit ? `${currentWIP} / ${wipLimit}` : currentWIP}
                        </span>
                      </div>
                    </div>

                    <div
                      className="kanban-cards custom-scroll"
                      onDragOver={
                        groupBy === "column" ? handleDragOver : undefined
                      }
                      onDrop={(e) =>
                        groupBy === "column" ? handleDrop(e, col.id) : undefined
                      }
                    >
                      {isConcluidoCol && hideCompletedCardsOnBoard && colTasks.length > 0 && (
                        <div className="p-3 my-2 mx-1 text-center bg-white border border-secondary border-opacity-25 rounded-3 shadow-sm d-flex flex-column align-items-center justify-content-center">
                          <div className="rounded-circle bg-success bg-opacity-10 text-success d-flex align-items-center justify-content-center mb-2" style={{ width: '40px', height: '40px' }}>
                            <i className="bi bi-check2-all fs-4"></i>
                          </div>
                          <div className="fw-bold text-dark small mb-1">{colTasks.length} tarefa(s) concluída(s)</div>
                          <small className="text-muted mb-3" style={{ fontSize: '0.72rem' }}>Recolhidas para manter o quadro limpo.</small>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-success rounded-pill fw-semibold px-3 py-1"
                            style={{ fontSize: '0.75rem' }}
                            onClick={() => setHideCompletedCardsOnBoard(false)}
                          >
                            <i className="bi bi-eye me-1"></i> Exibir no Quadro
                          </button>
                        </div>
                      )}

                      {colTasks.length === 0 && (
                        <div className="d-flex flex-column align-items-center justify-content-center p-4 text-center text-muted" style={{ minHeight: "180px" }}>
                          <i className={`bi ${isConcluidoCol ? 'bi-check-circle text-success' : 'bi-inbox text-secondary'} fs-3 mb-2 opacity-40`}></i>
                          <span style={{ fontSize: "0.8rem", fontWeight: 500 }}>
                            {isConcluidoCol ? 'Nenhuma tarefa concluída' : 'Nenhuma tarefa nesta coluna'}
                          </span>
                        </div>
                      )}

                      {(!isConcluidoCol || !hideCompletedCardsOnBoard) && colTasks.map((task) => {
                        const isCritical = task.priority === "Urgente";
                        const completedChecklists = task.checklists.filter(
                          (s) => s.completed,
                        ).length;

                        return (
                          <div
                            key={task.id}
                            id={`card-${task.id}`}
                            className={`task-card ${isCritical ? "critical" : ""}`}
                            style={getCardStyle(task, col)}
                            draggable={groupBy === "column"}
                            onDragStart={(e) =>
                              groupBy === "column"
                                ? handleDragStart(e, task.id)
                                : undefined
                            }
                            onDragEnd={(e) =>
                              groupBy === "column"
                                ? handleDragEnd(e, task.id)
                                : undefined
                            }
                            onClick={() => handleOpenTask(task)}
                            onContextMenu={(e) => abrirMenuTarefa(e, task)}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: "6px",
                                flexWrap: "nowrap",
                                minWidth: 0,
                              }}
                            >
                              {Boolean(task.is_rotina) || task.columnId === "rotinas" ? (
                                <span
                                  className="badge fw-bold shadow-xs"
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    padding: "2px 7px",
                                    fontSize: "11px",
                                    lineHeight: 1.3,
                                    whiteSpace: "nowrap",
                                    minWidth: 0,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    backgroundColor: "#eef2ff",
                                    color: "#4338ca",
                                    border: "1px solid rgba(199, 210, 254, 0.85)",
                                  }}
                                >
                                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>↻ {formatarFrequenciaLabel(task.frequencia)}</span>
                                </span>
                              ) : task.tag === "Layout" ? (
                                <span
                                  className="badge fw-bold shadow-sm"
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    gap: "4px",
                                    padding: "2px 7px",
                                    fontSize: "11px",
                                    lineHeight: 1.3,
                                    letterSpacing: "0.2px",
                                    whiteSpace: "nowrap",
                                    minWidth: 0,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    backgroundColor: "#fdf2f8",
                                    color: "#be185d",
                                    border: "1px solid #fbcfe8",
                                  }}
                                >
                                  <i className="bi bi-bounding-box" style={{ fontSize: "10px", flexShrink: 0 }}></i>
                                  <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>{task.tag}</span>
                                </span>
                              ) : (
                                <span
                                  className="badge bg-white text-secondary border border-secondary border-opacity-25 fw-bold shadow-sm"
                                  style={{
                                    display: "inline-flex",
                                    alignItems: "center",
                                    padding: "2px 7px",
                                    fontSize: "11px",
                                    lineHeight: 1.3,
                                    letterSpacing: "0.2px",
                                    whiteSpace: "nowrap",
                                    minWidth: 0,
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                  }}
                                >
                                  {task.tag}
                                </span>
                              )}
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  flexShrink: 0,
                                }}
                              >
                                {Boolean(task.is_rotina) || task.columnId === "rotinas" ? (
                                  (() => {
                                    const now = new Date();
                                    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                                    const proxStr = (task.proxima_execucao || task.dueDate || todayStr).split("T")[0];
                                    const isAtrasada = proxStr < todayStr;
                                    const isHoje = proxStr === todayStr;

                                    if (isAtrasada) {
                                      return (
                                        <span
                                          className="badge rounded-pill fw-bold"
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px",
                                            padding: "2px 7px",
                                            fontSize: "11px",
                                            lineHeight: 1.3,
                                            whiteSpace: "nowrap",
                                            flexShrink: 0,
                                            backgroundColor: "#fef2f2",
                                            color: "#dc2626",
                                            border: "1px solid #fecaca",
                                          }}
                                        >
                                          <i className="bi bi-exclamation-circle-fill" style={{ fontSize: "10px" }}></i>
                                          <span>Atrasada</span>
                                        </span>
                                      );
                                    }
                                    if (isHoje) {
                                      return (
                                        <span
                                          className="badge rounded-pill fw-bold"
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px",
                                            padding: "2px 7px",
                                            fontSize: "11px",
                                            lineHeight: 1.3,
                                            whiteSpace: "nowrap",
                                            flexShrink: 0,
                                            backgroundColor: "#fffbeb",
                                            color: "#b45309",
                                            border: "1px solid #fde68a",
                                          }}
                                        >
                                          <i className="bi bi-clock-fill" style={{ fontSize: "10px" }}></i>
                                          <span>Pendente / Hoje</span>
                                        </span>
                                      );
                                    }
                                    return (
                                      <span
                                        className="badge rounded-pill fw-bold"
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: "4px",
                                          padding: "2px 7px",
                                          fontSize: "11px",
                                          lineHeight: 1.3,
                                          whiteSpace: "nowrap",
                                          flexShrink: 0,
                                          backgroundColor: "#f0fdf4",
                                          color: "#15803d",
                                          border: "1px solid #bbf7d0",
                                        }}
                                      >
                                        <i className="bi bi-check2-circle" style={{ fontSize: "10px" }}></i>
                                        <span>Em dia</span>
                                      </span>
                                    );
                                  })()
                                ) : task.columnId === "concluido" ? (
                                  <span
                                    className="badge bg-success bg-opacity-10 text-success border border-success border-opacity-25 fw-bold shadow-sm"
                                    style={{
                                      display: "inline-flex",
                                      alignItems: "center",
                                      gap: "3px",
                                      padding: "2px 7px",
                                      fontSize: "11px",
                                      lineHeight: 1.3,
                                      whiteSpace: "nowrap",
                                      flexShrink: 0,
                                    }}
                                  >
                                    <i className="bi bi-check2"></i>
                                    <span>Concluído</span>
                                  </span>
                                ) : (
                                  groupBy === "column" && getPriorityBadge(task.priority)
                                )}
                                <button
                                  type="button"
                                  className="btn btn-sm p-0 border-0 text-muted hover-text-dark rounded-circle d-flex align-items-center justify-content-center opacity-75 hover-opacity-100"
                                  style={{ width: "20px", height: "20px", flexShrink: 0 }}
                                  title="Ações Rápidas"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    const rect = e.currentTarget.getBoundingClientRect();
                                    setContextMenu({
                                      mouseX: Math.max(10, rect.right - 250),
                                      mouseY: rect.bottom + 4,
                                      task: task
                                    });
                                  }}
                                >
                                  <i className="bi bi-three-dots-vertical" style={{ fontSize: "0.82rem" }}></i>
                                </button>
                              </div>
                            </div>

                            <h6
                              className="card-title fw-bold text-dark"
                              style={{
                                fontSize: "0.88rem",
                                lineHeight: 1.35,
                                margin: 0,
                                minWidth: 0,
                                maxWidth: "100%",
                                display: "-webkit-box",
                                WebkitLineClamp: 3,
                                WebkitBoxOrient: "vertical",
                                overflow: "hidden",
                                overflowWrap: "anywhere",
                                wordBreak: "break-word",
                              }}
                            >
                              {task.title}
                            </h6>

                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: "8px",
                                margin: "2px 0 0 0",
                                paddingTop: "8px",
                                borderTop: "1px solid #f1f5f9",
                              }}
                            >
                              <div className="d-flex align-items-center gap-2">
                                {task.checklists.length > 0 && (
                                  <SmartPopover
                                    isOpen={activePopover?.taskId === task.id && activePopover?.type === 'checklist'}
                                    onClose={() => setActivePopover(null)}
                                    placement="bottom-start"
                                    trigger={
                                      <div
                                        className={`cursor-pointer fw-bold d-flex align-items-center gap-1 p-1 px-2 rounded-pill shadow-sm transition-all border ${(activePopover?.taskId === task.id && activePopover?.type === 'checklist') ? 'bg-primary text-white border-primary' : (completedChecklists === task.checklists.length ? 'bg-success bg-opacity-10 text-success border-success border-opacity-50' : 'bg-white text-muted hover-bg-light border-secondary border-opacity-25')}`}
                                        style={{ fontSize: "0.7rem" }}
                                        onClick={(e) => {
                                          e.stopPropagation(); e.preventDefault();
                                          setActivePopover(activePopover?.taskId === task.id && activePopover?.type === 'checklist' ? null : { taskId: task.id, type: 'checklist' });
                                        }}
                                      >
                                        <i className={`bi ${completedChecklists === task.checklists.length ? 'bi-check-all' : 'bi-ui-checks'}`}></i>
                                        {completedChecklists}/{task.checklists.length}
                                      </div>
                                    }
                                  >
                                    <div
                                      className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3 d-flex flex-column"
                                      style={{ width: '340px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default', maxHeight: 'inherit' }}
                                      onClick={e => e.stopPropagation()}
                                      onMouseDown={e => e.stopPropagation()}
                                      onMouseUp={e => e.stopPropagation()}
                                    >
                                      {/* Cabeçalho do Popover */}
                                      <div className="d-flex align-items-center justify-content-between mb-2 pb-2 border-bottom">
                                        <div className="d-flex align-items-center gap-2">
                                          <div className="rounded-2 bg-primary bg-opacity-10 text-primary d-flex align-items-center justify-content-center" style={{ width: '24px', height: '24px' }}>
                                            <i className="bi bi-ui-checks"></i>
                                          </div>
                                          <h6 className="fw-bold text-dark mb-0 small">Pendências da Tarefa</h6>
                                        </div>
                                        <div className="d-flex align-items-center gap-2">
                                          <span className="badge rounded-pill bg-light text-secondary border fw-bold" style={{ fontSize: '0.68rem' }}>
                                            {completedChecklists}/{task.checklists.length}
                                          </span>
                                          <button
                                            type="button"
                                            className="btn btn-sm btn-light border-0 p-0 rounded-circle text-muted hover-text-dark d-flex align-items-center justify-content-center"
                                            style={{ width: '22px', height: '22px' }}
                                            onClick={(e) => { e.stopPropagation(); setActivePopover(null); }}
                                            title="Fechar"
                                          >
                                            <i className="bi bi-x-lg" style={{ fontSize: '0.75rem' }}></i>
                                          </button>
                                        </div>
                                      </div>

                                      {/* Barra de Progresso */}
                                      <div className="progress mb-2.5" style={{ height: '5px', backgroundColor: '#e2e8f0', borderRadius: '3px' }}>
                                        <div
                                          className={`progress-bar ${completedChecklists === task.checklists.length && task.checklists.length > 0 ? 'bg-success' : 'bg-primary'}`}
                                          role="progressbar"
                                          style={{ width: `${task.checklists.length > 0 ? (completedChecklists / task.checklists.length) * 100 : 0}%`, transition: 'width 0.3s ease' }}
                                        ></div>
                                      </div>

                                      {/* Lista de Pendências Interativa (Permite Marcar e Desmarcar) */}
                                      <div className="d-flex flex-column gap-1.5 custom-scroll" style={{ flex: 1, minHeight: 0, maxHeight: '280px', overflowY: 'auto', paddingRight: '4px' }}>
                                        {task.checklists.length === 0 ? (
                                          <div className="text-center py-4 text-muted small">
                                            <i className="bi bi-card-checklist fs-3 d-block mb-1 opacity-50"></i>
                                            Nenhuma pendência cadastrada.
                                          </div>
                                        ) : (
                                          task.checklists.map((sub) => (
                                            <div
                                              key={sub.id}
                                              className={`d-flex align-items-start gap-2.5 p-2 rounded-3 transition-all border ${sub.completed ? 'bg-light bg-opacity-50 border-secondary border-opacity-10 opacity-75' : 'bg-white hover-bg-light border-secondary border-opacity-15 shadow-2xs'} cursor-pointer`}
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                const updatedTask = {
                                                  ...task,
                                                  checklists: task.checklists.map(s => s.id === sub.id ? { ...s, completed: !s.completed } : s)
                                                };
                                                handleUpdateTask(updatedTask);
                                              }}
                                              title={sub.completed ? "Clique para reabrir este item" : "Clique para marcar como concluído"}
                                            >
                                              <div className="mt-0.5 flex-shrink-0">
                                                {sub.completed ? (
                                                  <i className="bi bi-check-square-fill text-success fs-5 transition-all"></i>
                                                ) : (
                                                  <i className="bi bi-square text-secondary opacity-60 fs-5 transition-all hover-text-primary"></i>
                                                )}
                                              </div>

                                              <div className="d-flex flex-column flex-grow-1 min-w-0">
                                                <span
                                                  className={`fw-semibold ${sub.completed ? 'text-decoration-line-through text-muted' : 'text-dark'}`}
                                                  style={{ fontSize: '0.80rem', lineHeight: '1.25', wordBreak: 'break-word' }}
                                                >
                                                  {sub.title}
                                                </span>

                                                <div className="d-flex align-items-center gap-2 mt-1">
                                                  {sub.assignee ? (
                                                    <div className="d-flex align-items-center gap-1 text-secondary fw-medium" style={{ fontSize: '0.65rem' }}>
                                                      <div className="rounded-circle d-flex align-items-center justify-content-center text-white" style={{ background: getUserGradient(sub.assignee.id), width: '16px', height: '16px', fontSize: '0.5rem' }}>
                                                        {sub.assignee.initials || formatInitials(undefined, sub.assignee.name)}
                                                      </div>
                                                      <span className="text-truncate" style={{ maxWidth: '120px' }}>{sub.assignee.name.split(' ')[0]}</span>
                                                    </div>
                                                  ) : (
                                                    <span className="text-muted opacity-60 fw-normal" style={{ fontSize: '0.65rem' }}>
                                                      <i className="bi bi-person me-0.5"></i>Sem dono
                                                    </span>
                                                  )}

                                                  {sub.priority && sub.priority !== 'Baixa' && (
                                                    <span className="badge rounded-pill px-1.5 py-0.5 fw-bold ms-auto" style={{ fontSize: '0.6rem', color: getPriorityIconColor(sub.priority), backgroundColor: 'rgba(0,0,0,0.04)' }}>
                                                      {sub.priority}
                                                    </span>
                                                  )}
                                                </div>
                                              </div>
                                            </div>
                                          ))
                                        )}
                                      </div>

                                      {/* Formulário Rápido para Adicionar Nova Pendência */}
                                      <form
                                        className="pt-2 mt-2 border-top d-flex gap-1.5"
                                        onSubmit={(e) => {
                                          e.preventDefault();
                                          const form = e.currentTarget;
                                          const input = form.elements.namedItem('novoItem') as HTMLInputElement;
                                          if (!input || !input.value.trim()) return;
                                          const newItem: ChecklistItem = {
                                            id: String(Date.now()),
                                            title: input.value.trim(),
                                            completed: false,
                                          };
                                          const updatedTask = {
                                            ...task,
                                            checklists: [...task.checklists, newItem]
                                          };
                                          handleUpdateTask(updatedTask);
                                          input.value = "";
                                        }}
                                        onClick={e => e.stopPropagation()}
                                      >
                                        <input
                                          name="novoItem"
                                          type="text"
                                          className="form-control form-control-sm border-secondary border-opacity-25"
                                          placeholder="+ Nova pendência..."
                                          style={{ fontSize: '0.75rem' }}
                                          onClick={e => e.stopPropagation()}
                                        />
                                        <button
                                          type="submit"
                                          className="btn btn-sm btn-primary px-2.5 fw-bold text-nowrap"
                                          style={{ fontSize: '0.72rem' }}
                                        >
                                          Adicionar
                                        </button>
                                      </form>
                                    </div>
                                  </SmartPopover>
                                )}

                                <SmartPopover
                                  isOpen={activePopover?.taskId === task.id && activePopover?.type === 'comments'}
                                  onClose={() => { setActivePopover(null); setQuickComment(""); }}
                                  placement="bottom-start"
                                  trigger={
                                    <div
                                      className={`cursor-pointer fw-bold d-flex align-items-center gap-1 p-1 px-2 rounded-pill shadow-sm transition-all border ${(activePopover?.taskId === task.id && activePopover?.type === 'comments') ? 'bg-primary text-white border-primary' : (task.comments.filter(c => !c.isSystem).length > 0 ? 'bg-white text-primary border-primary border-opacity-25' : 'bg-white text-muted hover-bg-light border-secondary border-opacity-25')}`}
                                      style={{ fontSize: "0.7rem" }}
                                      onClick={(e) => {
                                        e.stopPropagation(); e.preventDefault();
                                        if (activePopover?.taskId === task.id && activePopover?.type === 'comments') {
                                          setActivePopover(null);
                                        } else {
                                          setActivePopover({ taskId: task.id, type: 'comments' });
                                          setQuickComment("");
                                          setPopoverTab('comments');
                                        }
                                      }}
                                    >
                                      <i className={`bi ${task.comments.filter(c => !c.isSystem).length > 0 ? 'bi-chat-fill' : 'bi-chat-text'}`}></i>
                                      {task.comments.filter(c => !c.isSystem).length}
                                    </div>
                                  }
                                >
                                  <div
                                    className="bg-light border border-secondary border-opacity-25 rounded-4 shadow-lg d-flex flex-column overflow-hidden"
                                    style={{ width: '360px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default' }}
                                    onClick={e => e.stopPropagation()}
                                    onMouseDown={e => e.stopPropagation()}
                                    onMouseUp={e => e.stopPropagation()}
                                  >
                                    <div className="bg-white px-2 py-2 border-bottom d-flex align-items-center justify-content-center shadow-sm z-1 gap-1">
                                      <button
                                        className={`btn btn-sm rounded-pill fw-bold transition-all flex-grow-1 ${popoverTab === 'comments' ? 'bg-primary text-white shadow-sm' : 'bg-transparent text-muted hover-bg-light'}`}
                                        style={{ fontSize: '0.7rem', padding: '6px 0' }}
                                        onClick={(e) => { e.stopPropagation(); setPopoverTab('comments'); }}
                                      >
                                        <i className="bi bi-chat-text me-1"></i> Comentários
                                      </button>
                                      <button
                                        className={`btn btn-sm rounded-pill fw-bold transition-all flex-grow-1 ${popoverTab === 'history' ? 'bg-secondary text-white shadow-sm' : 'bg-transparent text-muted hover-bg-light'}`}
                                        style={{ fontSize: '0.7rem', padding: '6px 0' }}
                                        onClick={(e) => { e.stopPropagation(); setPopoverTab('history'); }}
                                      >
                                        <i className="bi bi-clock-history me-1"></i> Histórico
                                      </button>
                                    </div>

                                    <div
                                      className="d-flex flex-column-reverse gap-2 p-3 custom-scroll"
                                      style={{ flex: 1, minHeight: 0, overflowY: 'auto' }}
                                    >
                                      {task.comments.filter(c => popoverTab === 'comments' ? !c.isSystem : c.isSystem).length === 0 ? (
                                        <div className="text-center text-muted small py-4 opacity-75">
                                          <i className={`bi ${popoverTab === 'comments' ? 'bi-chat-dots' : 'bi-clock-history'} fs-3 d-block mb-1`}></i>
                                          {popoverTab === 'comments' ? 'Nenhuma mensagem.' : 'Nenhum registro no histórico.'}
                                        </div>
                                      ) : (
                                        task.comments
                                          .filter(c => popoverTab === 'comments' ? !c.isSystem : c.isSystem)
                                          .slice().reverse().map(c => {
                                            if (c.isSystem) {
                                              let sysIcon = "bi-arrow-right-short"; let sysColor = "text-secondary";
                                              let contextBadge = null;

                                              if (c.text.includes("subtarefa") || c.text.includes("item")) {
                                                contextBadge = <span className="badge bg-light text-secondary border border-secondary border-opacity-25 rounded-pill me-1 shadow-sm" style={{ fontSize: '0.55rem' }}><i className="bi bi-ui-checks"></i> Sub</span>;
                                              } else if (!c.text.includes("criou a tarefa operacional")) {
                                                contextBadge = <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25 rounded-pill me-1 shadow-sm" style={{ fontSize: '0.55rem' }}><i className="bi bi-card-heading"></i> Card</span>;
                                              }

                                              if (c.text.includes("concluíd")) { sysIcon = "bi-check2-circle"; sysColor = "text-success"; }
                                              else if (c.text.includes("pendente")) { sysIcon = "bi-circle"; sysColor = "text-warning"; }
                                              else if (c.text.includes("prioridade")) {
                                                sysIcon = "bi-flag-fill";
                                                if (c.text.includes("Urgente")) sysColor = "text-danger";
                                                else if (c.text.includes("Alta")) sysColor = "text-warning";
                                                else if (c.text.includes("Média")) sysColor = "text-info";
                                                else sysColor = "text-secondary";
                                              }
                                              else if (c.text.includes("anex") || c.text.includes("documento")) { sysIcon = "bi-paperclip"; sysColor = "text-info"; }
                                              else if (c.text.includes("coluna")) { sysIcon = "bi-kanban"; sysColor = "text-primary"; }
                                              else if (c.text.includes("criou") || c.text.includes("duplicou") || c.text.includes("adicionou")) { sysIcon = "bi-plus-circle"; sysColor = "text-primary"; }
                                              else if (c.text.includes("removeu")) {
                                                if (c.text.includes("anexo") || c.text.includes("subtarefa") || c.text.includes("item")) {
                                                  sysIcon = "bi-trash"; sysColor = "text-danger";
                                                } else {
                                                  sysIcon = "bi-person-dash"; sysColor = "text-warning";
                                                }
                                              }
                                              else if (c.text.includes("atribuiu") || c.text.includes("assumiu")) { sysIcon = "bi-person-fill"; sysColor = "text-primary"; }

                                              return (
                                                <div key={c.id} className="d-flex align-items-start gap-2 mt-1 px-1">
                                                  <i className={`bi ${sysIcon} ${sysColor} mt-1`} style={{ fontSize: '0.85rem' }}></i>
                                                  <div className="text-secondary" style={{ fontSize: '0.75rem', lineHeight: '1.2', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>
                                                    <span className="fw-bold text-dark me-1">{c.user.split(' ')[0]}</span>
                                                    {contextBadge}
                                                    {c.text}
                                                  </div>
                                                </div>
                                              );
                                            } else {
                                              return (
                                                <div key={c.id} className="d-flex flex-column mt-2 bg-white p-2 rounded-3 border border-secondary border-opacity-10 shadow-sm">
                                                  <div className="d-flex justify-content-between align-items-center mb-1">
                                                    <div className="d-flex align-items-center gap-2">
                                                      <UserAvatar
                                                        user={resolveCommentAuthorUser(c, allUsers, loggedUser)}
                                                        size={20}
                                                        showTooltip={false}
                                                        style={{ cursor: "default" }}
                                                      />
                                                      <span className="fw-bold text-dark" style={{ fontSize: "0.75rem" }}>{c.user.split(' ')[0]}</span>
                                                    </div>
                                                    <span className="text-muted" style={{ fontSize: "0.65rem" }}>
                                                      {c.time}{c.edited ? " (editado)" : ""}
                                                    </span>
                                                  </div>
                                                  <div className="text-dark px-1 pb-1" style={{ fontSize: '0.85rem', lineHeight: '1.3', wordBreak: 'break-word', whiteSpace: 'pre-wrap' }}>{c.text}</div>

                                                  <div className="d-flex justify-content-end border-top pt-1 mt-1">
                                                    <div
                                                      className="position-relative d-inline-block"
                                                      onMouseEnter={() => setHoveredReactionId(c.id)}
                                                      onMouseLeave={() => setHoveredReactionId(null)}
                                                    >
                                                      <button
                                                        className={`btn btn-sm rounded-pill d-flex align-items-center gap-1 transition-all ${c.reactions && c.reactions.includes(loggedUser.name) ? 'bg-primary bg-opacity-10 border-primary text-primary fw-bold' : 'bg-transparent border-0 text-muted hover-bg-light'}`}
                                                        style={{ fontSize: '0.65rem', padding: '2px 8px' }}
                                                        onClick={(e) => {
                                                          e.preventDefault(); e.stopPropagation();
                                                          const currentUser = loggedUser.name;
                                                          const updatedComments = task.comments.map(xc => {
                                                            if (xc.id === c.id) {
                                                              const hasReacted = xc.reactions?.includes(currentUser);
                                                              const newReactions = hasReacted ? xc.reactions?.filter(r => r !== currentUser) : [...(xc.reactions || []), currentUser];
                                                              return { ...xc, reactions: newReactions };
                                                            }
                                                            return xc;
                                                          });
                                                          handleUpdateTask({ ...task, comments: updatedComments });
                                                        }}
                                                      >
                                                        <i className="bi bi-eye-fill"></i>
                                                        {c.reactions && c.reactions.includes(loggedUser.name) ? 'Desmarcar visto' : 'Marcar visto'}
                                                      </button>

                                                      {hoveredReactionId === c.id && c.reactions && c.reactions.length > 0 && (
                                                        <div
                                                          className="position-absolute shadow-lg"
                                                          style={{
                                                            bottom: '130%', right: '0', backgroundColor: '#0f172a',
                                                            color: '#f8fafc', padding: '8px 12px', borderRadius: '8px',
                                                            whiteSpace: 'nowrap', zIndex: 99999, pointerEvents: 'none'
                                                          }}
                                                        >
                                                          <div className="fw-bold mb-2" style={{ fontSize: '0.7rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '4px' }}>
                                                            <i className="bi bi-people-fill me-1"></i> Visualizado por:
                                                          </div>
                                                          <div className="d-flex flex-column gap-1">
                                                            {c.reactions.map((userLog, idx) => (
                                                              <div key={idx} className="d-flex align-items-center gap-2" style={{ fontSize: '0.7rem', color: '#e2e8f0' }}>
                                                                <i className="bi bi-check2-circle text-info"></i> {userLog}
                                                              </div>
                                                            ))}
                                                          </div>
                                                          <div style={{ position: 'absolute', top: '100%', right: '15px', borderWidth: '5px', borderStyle: 'solid', borderColor: '#0f172a transparent transparent transparent' }}></div>
                                                        </div>
                                                      )}
                                                    </div>
                                                  </div>
                                                </div>
                                              );
                                            }
                                          })
                                      )}
                                    </div>

                                    {popoverTab === 'comments' && (
                                      <div className="p-2 border-top bg-white z-1 shadow-sm">
                                        <div className="d-flex gap-2">
                                          <input
                                            type="text"
                                            className="form-control form-control-sm border-secondary border-opacity-25 shadow-none focus-within-border-primary"
                                            placeholder="Responder rápido..."
                                            value={quickComment}
                                            onChange={(e) => setQuickComment(e.target.value)}
                                            onKeyDown={(e) => {
                                              e.stopPropagation();
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                if (!quickComment.trim()) return;
                                                const newCommentObj: Comment = {
                                                  id: String(Date.now()),
                                                  userId: String(loggedUser.id),
                                                  user: loggedUser.name,
                                                  initials: loggedUser.initials,
                                                  avatarColor: loggedUser.avatarColor || null,
                                                  avatar: loggedUser.avatarUrl || "",
                                                  text: quickComment,
                                                  time: obterHoraAtual(),
                                                  isSystem: false
                                                };
                                                handleUpdateTask({ ...task, comments: [...task.comments, newCommentObj] });
                                                setQuickComment("");
                                              }
                                            }}
                                            style={{ fontSize: '0.85rem', borderRadius: '8px' }}
                                          />
                                          <button
                                            type="button"
                                            className="btn btn-primary btn-sm rounded shadow-sm flex-shrink-0 d-flex justify-content-center align-items-center"
                                            disabled={!quickComment.trim()}
                                            onClick={(e) => {
                                              e.preventDefault(); e.stopPropagation();
                                              if (!quickComment.trim()) return;
                                              const newCommentObj: Comment = {
                                                id: String(Date.now()),
                                                userId: String(loggedUser.id),
                                                user: loggedUser.name,
                                                initials: loggedUser.initials,
                                                avatarColor: loggedUser.avatarColor || null,
                                                avatar: loggedUser.avatarUrl || "",
                                                text: quickComment,
                                                time: obterHoraAtual(),
                                                isSystem: false
                                              };
                                              handleUpdateTask({ ...task, comments: [...task.comments, newCommentObj] });
                                              setQuickComment("");
                                            }}
                                            style={{ width: '38px' }}
                                          >
                                            <i className="bi bi-send-fill" style={{ fontSize: '0.9rem', marginLeft: '-2px' }}></i>
                                          </button>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </SmartPopover>

                                {task.attachments.length > 0 && (
                                  <SmartPopover
                                    isOpen={activePopover?.taskId === task.id && activePopover?.type === 'attachments'}
                                    onClose={() => setActivePopover(null)}
                                    placement="bottom-end"
                                    trigger={
                                      <div
                                        className={`cursor-pointer fw-bold d-flex align-items-center gap-1 p-1 px-2 rounded-pill shadow-sm transition-all border ${(activePopover?.taskId === task.id && activePopover?.type === 'attachments') ? 'bg-primary text-white border-primary' : 'bg-white text-muted hover-bg-light border-secondary border-opacity-25'}`}
                                        style={{ fontSize: "0.7rem" }}
                                        onClick={(e) => {
                                          e.stopPropagation(); e.preventDefault();
                                          setActivePopover(activePopover?.taskId === task.id && activePopover?.type === 'attachments' ? null : { taskId: task.id, type: 'attachments' });
                                        }}
                                      >
                                        <i className="bi bi-paperclip"></i> {task.attachments.length}
                                      </div>
                                    }
                                  >
                                    <div
                                      className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3 d-flex flex-column"
                                      style={{ width: '320px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default', maxHeight: 'inherit' }}
                                      onClick={e => e.stopPropagation()}
                                      onMouseDown={e => e.stopPropagation()}
                                      onMouseUp={e => e.stopPropagation()}
                                    >
                                      <h6 className="fw-bold text-dark small mb-3 border-bottom pb-2 d-flex align-items-center"><div className="bg-primary bg-opacity-10 text-primary rounded d-flex align-items-center justify-content-center me-2" style={{ width: '24px', height: '24px' }}><i className="bi bi-paperclip"></i></div> Arquivos Anexados</h6>
                                      <div className="d-flex flex-column gap-2 custom-scroll" style={{ flex: 1, minHeight: 0, overflowY: 'auto', paddingRight: '4px' }}>
                                        {task.attachments.map(att => {
                                          const isImg = /\.(jpg|jpeg|png|gif|webp)$/i.test(att.name);
                                          const isPdf = /\.(pdf)$/i.test(att.name);
                                          const isExcel = /\.(xls|xlsx|csv)$/i.test(att.name);
                                          const isWord = /\.(doc|docx)$/i.test(att.name);

                                          let iconClass = "bi-file-earmark-fill text-secondary";
                                          let bgClass = "bg-secondary";
                                          if (isPdf) { iconClass = "bi-file-earmark-pdf-fill text-danger"; bgClass = "bg-danger"; }
                                          else if (isExcel) { iconClass = "bi-file-earmark-excel-fill text-success"; bgClass = "bg-success"; }
                                          else if (isWord) { iconClass = "bi-file-earmark-word-fill text-primary"; bgClass = "bg-primary"; }
                                          else if (isImg) { iconClass = "bi-file-earmark-image-fill text-info"; bgClass = "bg-info"; }

                                          return (
                                            <div
                                              key={att.id}
                                              className="d-flex align-items-center gap-3 p-2 rounded-3 hover-bg-light transition-all border border-secondary border-opacity-10 cursor-pointer group position-relative"
                                              onClick={(e) => {
                                                e.stopPropagation(); e.preventDefault();
                                                if (att.url) {
                                                  setViewingFile(att);
                                                  setActivePopover(null);
                                                } else {
                                                  toast.error("Arquivo antigo sem dados. Reanexe para visualizar.");
                                                }
                                              }}
                                            >
                                              {isImg && att.url ? (
                                                <div className="rounded border border-secondary border-opacity-25 overflow-hidden flex-shrink-0 shadow-sm" style={{ width: '42px', height: '42px' }}>
                                                  <img src={att.url} alt={att.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                                </div>
                                              ) : (
                                                <div className={`${bgClass} bg-opacity-10 rounded d-flex align-items-center justify-content-center flex-shrink-0`} style={{ width: '42px', height: '42px' }}>
                                                  <i className={`bi ${iconClass} fs-5`}></i>
                                                </div>
                                              )}

                                              <div className="overflow-hidden w-100">
                                                <div className="text-dark fw-bold text-truncate" style={{ fontSize: '0.8rem' }} title={att.name}>{att.name}</div>
                                                <div className="d-flex justify-content-between align-items-center mt-1">
                                                  <div className="text-muted" style={{ fontSize: '0.65rem' }}>{att.size}</div>
                                                  <div className="text-primary fw-bold" style={{ fontSize: '0.65rem' }}><i className="bi bi-box-arrow-up-right"></i> Abrir</div>
                                                </div>
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  </SmartPopover>
                                )}
                              </div>

                              <div style={{ display: "flex", flexDirection: "column", gap: "8px", minWidth: 0 }}>
                                <div
                                  style={{
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "space-between",
                                    gap: "6px",
                                    flexWrap: "nowrap",
                                    width: "100%",
                                    minWidth: 0,
                                  }}
                                >
                                  <div style={{ display: "flex", alignItems: "center", minWidth: 0, flexShrink: 1 }}>
                                    {(() => {
                                      const isTaskRotina = Boolean(task.is_rotina) || task.columnId === "rotinas";
                                      const rawDate = isTaskRotina ? (task.proxima_execucao || task.dueDate) : task.dueDate;
                                      if (!rawDate) return null;

                                      const taskDueDate = rawDate.split("T")[0];
                                      const now = new Date();
                                      const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
                                      const isOverdue = taskDueDate < todayStr && task.columnId !== "concluido";
                                      const isDueToday = taskDueDate === todayStr && task.columnId !== "concluido";

                                      if (task.columnId === "concluido" && !isTaskRotina) {
                                        return (
                                          <span
                                            className="tabular-nums"
                                            style={{
                                              display: "inline-flex",
                                              alignItems: "center",
                                              gap: "4px",
                                              fontSize: "11px",
                                              fontWeight: 500,
                                              color: "#64748b",
                                              whiteSpace: "nowrap",
                                              flexShrink: 0,
                                            }}
                                          >
                                            <i className="bi bi-calendar-event"></i>
                                            <span>{formatarDataVisual(task.dueDate)}</span>
                                          </span>
                                        );
                                      }

                                      if (isTaskRotina) {
                                        return (
                                          <span
                                            className="tabular-nums"
                                            style={{
                                              display: "inline-flex",
                                              alignItems: "center",
                                              gap: "4px",
                                              padding: "2px 6px",
                                              borderRadius: "6px",
                                              fontSize: "11px",
                                              fontWeight: 600,
                                              whiteSpace: "nowrap",
                                              flexShrink: 0,
                                              backgroundColor: isOverdue ? "#fef2f2" : isDueToday ? "#fffbeb" : "#f8fafc",
                                              color: isOverdue ? "#dc2626" : isDueToday ? "#b45309" : "#475569",
                                              border: `1px solid ${isOverdue ? "#fecaca" : isDueToday ? "#fde68a" : "#e2e8f0"}`,
                                            }}
                                          >
                                            <i
                                              className={`bi ${
                                                isOverdue
                                                  ? "bi-exclamation-triangle-fill"
                                                  : isDueToday
                                                    ? "bi-clock-fill"
                                                    : "bi-calendar-check"
                                              }`}
                                            ></i>
                                            <span>
                                              {isOverdue
                                                ? `Prevista: ${formatarDataVisual(taskDueDate)}`
                                                : isDueToday
                                                  ? `Hoje (${formatarDataVisual(taskDueDate)})`
                                                  : `Próxima: ${formatarDataVisual(taskDueDate)}`}
                                            </span>
                                          </span>
                                        );
                                      }

                                      return (
                                        <span
                                          className={`tabular-nums ${
                                            isOverdue
                                              ? "bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25"
                                              : isDueToday
                                                ? "bg-warning bg-opacity-15 text-dark border border-warning border-opacity-50"
                                                : "text-muted bg-white border border-secondary border-opacity-25"
                                          }`}
                                          style={{
                                            display: "inline-flex",
                                            alignItems: "center",
                                            gap: "4px",
                                            padding: "2px 6px",
                                            borderRadius: "6px",
                                            fontSize: "11px",
                                            fontWeight: 600,
                                            whiteSpace: "nowrap",
                                            flexShrink: 0,
                                          }}
                                        >
                                          <i
                                            className={`bi ${
                                              isOverdue
                                                ? "bi-exclamation-triangle-fill"
                                                : isDueToday
                                                  ? "bi-clock-fill text-warning"
                                                  : "bi-calendar-event"
                                            }`}
                                          ></i>
                                          <span>{isDueToday ? "Hoje" : formatarDataVisual(task.dueDate)}</span>
                                        </span>
                                      );
                                    })()}
                                  </div>

                                  <div style={{ display: "flex", alignItems: "center", gap: "6px", marginLeft: "auto", flexShrink: 0 }}>
                                    {task.columnId === "concluido" && (
                                      <button
                                        type="button"
                                        className="btn btn-sm btn-outline-success rounded-pill fw-semibold border-opacity-50"
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          justifyContent: "center",
                                          padding: "3px 8px",
                                          fontSize: "11px",
                                          gap: "4px",
                                          lineHeight: 1.2,
                                          whiteSpace: "nowrap",
                                          flexShrink: 0,
                                        }}
                                        title="Reabrir Demanda (Mover de volta para Execução)"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          moveTask(task.id, "exact", "execucao");
                                          showToast("Demanda Reaberta", "Tarefa devolvida para a coluna Execução.", "success");
                                        }}
                                      >
                                        <i className="bi bi-arrow-counterclockwise"></i>
                                        <span>Reabrir</span>
                                      </button>
                                    )}
                                    <div style={{ display: "inline-flex", alignItems: "center", flexShrink: 0 }}>
                                      <AssigneeAvatarGroup assignees={task.assignees} size={24} />
                                    </div>
                                  </div>
                                </div>

                                {/* Botão de Check-in Rápido exclusivo para Tarefas de Rotina */}
                                {(Boolean(task.is_rotina) || task.columnId === "rotinas") && (
                                  <button
                                    type="button"
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "center",
                                      gap: "6px",
                                      width: "100%",
                                      padding: "8px 12px",
                                      borderRadius: "8px",
                                      fontSize: "12px",
                                      fontWeight: 600,
                                      border: "none",
                                      backgroundColor: "#4f46e5",
                                      color: "#ffffff",
                                      boxShadow: "0 1px 2px rgba(79, 70, 229, 0.22)",
                                      cursor: "pointer",
                                      transition: "background-color 0.15s ease",
                                    }}
                                    onMouseEnter={(e) => {
                                      e.currentTarget.style.backgroundColor = "#4338ca";
                                    }}
                                    onMouseLeave={(e) => {
                                      e.currentTarget.style.backgroundColor = "#4f46e5";
                                    }}
                                    onClick={(e) => handleExecutarRotina(task, e)}
                                    title="Registrar execução deste ciclo e avançar data da próxima rotina"
                                  >
                                    <i className="bi bi-check2-circle" style={{ fontSize: "13px", lineHeight: 1 }}></i>
                                    <span>Registrar Execução</span>
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              });
            })()}
          </div>
        )}

        {showModalNew && (
          <div
            className="app-modal-backdrop"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            onClick={() => setShowModalNew(false)}
          >
            <div
              className="card border-0 shadow-lg d-flex flex-column overflow-hidden app-adaptive-modal max-w-3xl w-full"
              style={{
                width: "min(94vw, 780px)",
                maxWidth: "780px",
                maxHeight: "calc(100dvh - 32px)",
                borderRadius: "16px",
                overflow: "hidden",
                animation: "slideDownControl 0.2s ease-out",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* 1. HEADER COMPACTO (px-6 py-3.5) */}
              <div
                className="app-modal-header card-header bg-white border-bottom d-flex justify-content-between align-items-center px-6 py-3.5 flex-shrink-0"
                style={{
                  padding: "0.875rem 1.5rem",
                  borderTopLeftRadius: "16px",
                  borderTopRightRadius: "16px",
                  flexShrink: 0,
                }}
              >
                <div>
                  <h5
                    className="fw-bold text-dark mb-0 d-flex align-items-center"
                    style={{ fontSize: "1.1rem", lineHeight: 1.25 }}
                  >
                    <i className="bi bi-plus-circle-fill me-2 text-primary"></i>
                    Nova Demanda Operacional
                  </h5>
                  <div
                    className="text-muted mt-0.5"
                    style={{ fontSize: "0.78rem", marginTop: "2px", lineHeight: 1.2 }}
                  >
                    Configure os dados iniciais para a fila do Backlog.
                  </div>
                </div>
                <button
                  className="btn-close"
                  onClick={() => setShowModalNew(false)}
                ></button>
              </div>

              {/* 2. CORPO DO FORMULÁRIO ADAPTATIVO */}
              <div
                className="app-modal-body app-modal-scroll card-body bg-light px-6 py-4"
                style={{
                  padding: "1rem 1.5rem",
                  flex: "1 1 auto",
                  minHeight: 0,
                  overflowY: "auto",
                }}
              >
                <form
                  id="taskForm"
                  onSubmit={handleCreateTask}
                  className="d-flex flex-column space-y-3.5"
                  style={{ gap: "0.875rem" }}
                >
                  {/* TÍTULO DA TAREFA */}
                  <div>
                    <label
                      className="text-muted fw-bold mb-1 text-uppercase d-block"
                      style={{ fontSize: "0.72rem", letterSpacing: "0.5px" }}
                    >
                      Título da Tarefa
                    </label>
                    <input
                      type="text"
                      className="form-control shadow-sm border border-secondary border-opacity-25 focus-within-border-primary text-dark fw-bold rounded-3 h-9 text-sm"
                      required
                      value={newTask.title}
                      onChange={(e) =>
                        setNewTask({ ...newTask, title: e.target.value })
                      }
                      placeholder="Ex: Adequação de segurança estrutural..."
                      style={{
                        height: "36px",
                        minHeight: "36px",
                        fontSize: "0.875rem",
                        backgroundColor: "#fff",
                        padding: "0.375rem 0.75rem",
                      }}
                    />
                  </div>

                  {/* 3. BLOCO OTIMIZADO: TAREFA DE ROTINA (RECORRENTE) */}
                  <div
                    className="p-3 rounded-xl transition-all"
                    style={{
                      padding: "0.75rem",
                      borderRadius: "0.75rem",
                      backgroundColor: newTask.is_rotina ? "#eef2ff" : "#ffffff",
                      border: `1.5px solid ${newTask.is_rotina ? "#a5b4fc" : "#e2e8f0"}`,
                    }}
                  >
                    <div className="d-flex align-items-center justify-content-between gap-2">
                      <div className="d-flex align-items-center gap-2.5 min-w-0" style={{ gap: "0.65rem" }}>
                        <div
                          className="rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
                          style={{
                            width: "32px",
                            height: "32px",
                            backgroundColor: newTask.is_rotina ? "#4f46e5" : "#f1f5f9",
                            color: newTask.is_rotina ? "#ffffff" : "#64748b",
                          }}
                        >
                          <i className="bi bi-arrow-repeat" style={{ fontSize: "1rem" }}></i>
                        </div>
                        <div className="min-w-0">
                          <div
                            className="fw-bold text-dark"
                            style={{ fontSize: "0.85rem", lineHeight: 1.2 }}
                          >
                            Tarefa de Rotina (Recorrente)
                          </div>
                          <div
                            className="text-muted text-xs leading-tight text-truncate"
                            style={{ fontSize: "0.75rem", lineHeight: 1.25 }}
                          >
                            {newTask.is_rotina
                              ? "Será direcionada automaticamente para a coluna ROTINAS com check-in de ciclo"
                              : "Ative para criar uma atividade recorrente com controle de frequência e pontualidade"}
                          </div>
                        </div>
                      </div>
                      <div className="form-check form-switch m-0 flex-shrink-0">
                        <input
                          className="form-check-input cursor-pointer m-0"
                          type="checkbox"
                          role="switch"
                          style={{ width: "42px", height: "22px" }}
                          checked={newTask.is_rotina}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            const todayStr = new Date().toISOString().split("T")[0];
                            setNewTask({
                              ...newTask,
                              is_rotina: checked,
                              tag: checked ? "Rotina" : "Processo",
                              frequencia: newTask.frequencia || "semanal",
                              proxima_execucao: checked ? (newTask.proxima_execucao || newTask.dueDate || todayStr) : "",
                            });
                          }}
                        />
                      </div>
                    </div>

                    {newTask.is_rotina && (
                      <div
                        className="grid grid-cols-12 gap-3 mt-2.5 pt-2.5 border-t border-indigo-200/60 items-end"
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(12, minmax(0, 1fr))",
                          gap: "0.75rem",
                          marginTop: "0.625rem",
                          paddingTop: "0.625rem",
                          borderTop: "1px solid rgba(165, 180, 252, 0.55)",
                          alignItems: "end",
                        }}
                      >
                        <div className="col-span-8" style={{ gridColumn: "span 8 / span 8" }}>
                          <label
                            className="fw-bold mb-1 text-uppercase d-block"
                            style={{ fontSize: "0.68rem", letterSpacing: "0.5px", color: "#4338ca" }}
                          >
                            <i className="bi bi-arrow-repeat me-1"></i> Frequência da Rotina
                          </label>
                          <div className="d-flex flex-nowrap gap-1.5" style={{ gap: "0.4rem" }}>
                            {(
                              [
                                { value: "diaria", label: "Diária" },
                                { value: "semanal", label: "Semanal" },
                                { value: "quinzenal", label: "Quinzenal" },
                                { value: "mensal", label: "Mensal" },
                              ] as const
                            ).map((f) => {
                              const active = newTask.frequencia === f.value;
                              return (
                                <button
                                  type="button"
                                  key={f.value}
                                  className="btn btn-sm rounded-pill fw-bold transition-all px-2.5 py-1 text-xs flex-fill"
                                  style={{
                                    padding: "0.25rem 0.6rem",
                                    fontSize: "0.75rem",
                                    lineHeight: 1.2,
                                    whiteSpace: "nowrap",
                                    height: "36px",
                                    backgroundColor: active ? "#4f46e5" : "#ffffff",
                                    color: active ? "#ffffff" : "#4338ca",
                                    border: `1px solid ${active ? "#4f46e5" : "#c7d2fe"}`,
                                  }}
                                  onClick={() => setNewTask({ ...newTask, frequencia: f.value })}
                                >
                                  ↻ {f.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="col-span-4" style={{ gridColumn: "span 4 / span 4" }}>
                          <label
                            className="fw-bold mb-1 text-uppercase d-block"
                            style={{ fontSize: "0.68rem", letterSpacing: "0.5px", color: "#4338ca" }}
                          >
                            <i className="bi bi-calendar-check me-1"></i> Data da Próxima Execução
                          </label>
                          {(() => {
                            const newRotinaDateStr = (newTask.proxima_execucao || newTask.dueDate || "").split("T")[0];
                            const newRotinaDateObj = parseIsoDateLocal(newRotinaDateStr);
                            return (
                              <SmartPopover
                                isOpen={openNewTaskRotinaDatePicker}
                                onClose={() => setOpenNewTaskRotinaDatePicker(false)}
                                placement="bottom-end"
                                zIndex={9999}
                                fullWidthTrigger={true}
                                trigger={
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setOpenNewTaskRotinaDatePicker((prev) => !prev);
                                      setOpenNewTaskDatePicker(false);
                                    }}
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      justifyContent: "space-between",
                                      width: "100%",
                                      height: "38px",
                                      padding: "0 12px",
                                      borderRadius: "10px",
                                      background: "#ffffff",
                                      border: openNewTaskRotinaDatePicker ? "1px solid #6366f1" : "1px solid #e2e8f0",
                                      boxShadow: openNewTaskRotinaDatePicker
                                        ? "0 0 0 3px rgba(99, 102, 241, 0.14)"
                                        : "0 1px 2px rgba(15, 23, 42, 0.03)",
                                      cursor: "pointer",
                                      fontSize: "13px",
                                      fontWeight: 600,
                                      color: newRotinaDateStr ? "#0f172a" : "#94a3b8",
                                      transition: "border-color 0.15s ease, box-shadow 0.15s ease",
                                    }}
                                  >
                                    <span className="tabular-nums">
                                      {newRotinaDateStr ? formatarDataVisual(newRotinaDateStr) : "Selecionar data..."}
                                    </span>
                                    <i className="bi bi-calendar3" style={{ color: "#6366f1", fontSize: "14px", flexShrink: 0 }}></i>
                                  </button>
                                }
                              >
                                <div
                                  className="bg-white rounded-4 shadow-lg"
                                  style={{
                                    width: "296px",
                                    padding: "14px",
                                    border: "1px solid #e2e8f0",
                                    boxShadow: "0 18px 40px -12px rgba(15, 23, 42, 0.22)",
                                    animation: "slideDownControl 0.18s ease-out",
                                  }}
                                  onClick={(e) => e.stopPropagation()}
                                  onMouseDown={(e) => e.stopPropagation()}
                                >
                                  <AirbnbCalendar
                                    mode="single"
                                    selectedDate={newRotinaDateObj || null}
                                    accentColor="#4f46e5"
                                    allowClear={true}
                                    onSelectDate={(selected) => {
                                      const novaData = selected ? formatDateToIsoLocal(selected) : "";
                                      setNewTask({
                                        ...newTask,
                                        proxima_execucao: novaData,
                                        dueDate: novaData,
                                      });
                                      setOpenNewTaskRotinaDatePicker(false);
                                    }}
                                  />
                                </div>
                              </SmartPopover>
                            );
                          })()}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* LINHA 1 DO GRID: CATEGORIA & PRIORIDADE (EM UMA ÚNICA LINHA CADA) */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.3fr 1fr",
                      gap: "24px",
                      alignItems: "start",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <label
                        className="text-muted fw-bold mb-1 text-uppercase d-block"
                        style={{ fontSize: "0.72rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-tags-fill me-1 text-secondary"></i> Categoria
                      </label>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "nowrap",
                          gap: "6px",
                        }}
                      >
                        {["Processo", "Dispositivo", "Melhoria", "Layout", "Rotina"].map(
                          (t) => {
                            const isSelected = newTask.tag === t;
                            const isLayout = t === "Layout";
                            return (
                              <button
                                type="button"
                                key={t}
                                className={`btn btn-sm rounded-pill fw-bold transition-all flex-fill ${
                                  isSelected
                                    ? isLayout
                                      ? "shadow-sm"
                                      : "btn-primary shadow-sm"
                                    : "btn-outline-secondary border-opacity-50 bg-white text-muted hover-bg-light"
                                }`}
                                style={{
                                  padding: "5px 11px",
                                  fontSize: "12px",
                                  lineHeight: 1.2,
                                  height: "31px",
                                  whiteSpace: "nowrap",
                                  ...(isSelected && isLayout
                                    ? {
                                        backgroundColor: "#db2777",
                                        borderColor: "#db2777",
                                        color: "#ffffff",
                                      }
                                    : {}),
                                }}
                                onClick={() =>
                                  setNewTask({ ...newTask, tag: t as any })
                                }
                              >
                                {t}
                              </button>
                            );
                          },
                        )}
                      </div>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <label
                        className="text-muted fw-bold mb-1 text-uppercase d-block"
                        style={{ fontSize: "0.72rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-flag-fill me-1 text-secondary"></i> Prioridade
                      </label>
                      <div
                        style={{
                          display: "flex",
                          flexWrap: "nowrap",
                          gap: "6px",
                        }}
                      >
                        {["Baixa", "Média", "Alta", "Urgente"].map((p) => {
                          const isSelected = newTask.priority === p;
                          const isUrgente = p === "Urgente";
                          return (
                            <button
                              type="button"
                              key={p}
                              className={`btn btn-sm rounded-pill fw-bold transition-all flex-fill ${isSelected ? (isUrgente ? "btn-danger shadow-sm" : "btn-dark shadow-sm") : "btn-outline-secondary border-opacity-50 bg-white text-muted hover-bg-light"}`}
                              style={{
                                padding: "5px 11px",
                                fontSize: "12px",
                                lineHeight: 1.2,
                                height: "31px",
                                whiteSpace: "nowrap",
                              }}
                              onClick={() =>
                                setNewTask({ ...newTask, priority: p as any })
                              }
                            >
                              {p}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* LINHA 2 DO GRID: RESPONSÁVEL & PRAZO DE CONCLUSÃO (ALINHADO 100% COM A LINHA 1) */}
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1.3fr 1fr",
                      gap: "24px",
                      alignItems: "start",
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <label
                        className="text-muted fw-bold mb-1 text-uppercase d-block"
                        style={{ fontSize: "0.72rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-person-fill me-1 text-secondary"></i> Responsável
                      </label>
                      <SmartPopover
                        isOpen={openNewTaskAssignee}
                        onClose={() => setOpenNewTaskAssignee(false)}
                        trigger={
                          <div
                            className="d-flex align-items-center cursor-pointer px-2.5 rounded-3 hover-bg-light transition-all border border-secondary border-opacity-25 bg-white shadow-sm h-9 text-sm"
                            onClick={() =>
                              setOpenNewTaskAssignee(!openNewTaskAssignee)
                            }
                            style={{
                              height: "36px",
                              minHeight: "36px",
                              padding: "0 0.75rem",
                              fontSize: "0.875rem",
                            }}
                          >
                            {newTask.assignees.length === 0 ? (
                              <span className="text-muted fw-bold" style={{ fontSize: "0.82rem" }}>
                                <i className="bi bi-person-plus me-2 text-primary"></i> Atribuir membro...
                              </span>
                            ) : (
                              <div className="d-flex flex-wrap gap-1 align-items-center">
                                {allUsers
                                  .filter((u) => newTask.assignees.includes(u.id))
                                  .map((u) => (
                                    <div
                                      key={u.id}
                                      className="d-flex align-items-center gap-1 bg-light rounded-pill px-2 py-0.5 border"
                                    >
                                      <UserAvatar user={u} size={20} showTooltip={false} />
                                      <span className="text-dark fw-bold" style={{ fontSize: "0.73rem" }}>
                                        {u.name.split(' ')[0]}
                                      </span>
                                    </div>
                                  ))}
                              </div>
                            )}
                          </div>
                        }
                      >
                        <div
                          className="bg-white border rounded-3 shadow-lg py-2"
                          style={{
                            minWidth: "220px",
                            maxHeight: "250px",
                            overflowY: "auto",
                          }}
                        >
                          <h6 className="px-3 text-muted small fw-bold mb-2 mt-1">
                            Atribuir a
                          </h6>
                          <div
                            className="dropdown-item-pill d-flex align-items-center text-muted"
                            onClick={() => {
                              setNewTask({ ...newTask, assignees: [] });
                            }}
                          >
                            <i className="bi bi-dash-circle me-2"></i> Limpar atribuições
                          </div>
                          {allUsers.map((u) => {
                            const isSelected = newTask.assignees.includes(u.id);
                            return (
                              <div
                                key={u.id}
                                className="dropdown-item-pill d-flex align-items-center"
                                onClick={(e) => {
                                  e.preventDefault();
                                  e.stopPropagation();
                                  const newAssignees = isSelected
                                    ? newTask.assignees.filter(id => id !== u.id)
                                    : [...newTask.assignees, u.id];
                                  setNewTask({ ...newTask, assignees: newAssignees });
                                }}
                              >
                                <UserAvatar user={u} size={24} showTooltip={false} className="me-2" />
                                <span
                                  className={
                                    isSelected
                                      ? "text-primary fw-bold"
                                      : "fw-medium text-dark"
                                  }
                                >
                                  {u.name}
                                </span>
                                {isSelected && (
                                  <i className="bi bi-check-lg ms-auto text-primary"></i>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </SmartPopover>
                    </div>

                    <div style={{ minWidth: 0 }}>
                      <label
                        className="text-muted fw-bold mb-1 text-uppercase d-block"
                        style={{ fontSize: "0.72rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-calendar-event-fill me-1 text-secondary"></i> Prazo de Conclusão
                      </label>
                      <SmartPopover
                        isOpen={openNewTaskDatePicker}
                        onClose={() => setOpenNewTaskDatePicker(false)}
                        trigger={
                          <div
                            className="d-flex align-items-center cursor-pointer px-2.5 rounded-3 hover-bg-light transition-all border border-secondary border-opacity-25 bg-white shadow-sm h-9 text-sm"
                            onClick={() => {
                              setOpenNewTaskDatePicker(!openNewTaskDatePicker);
                              setOpenNewTaskRotinaDatePicker(false);
                            }}
                            style={{
                              height: "36px",
                              minHeight: "36px",
                              padding: "0 0.75rem",
                              fontSize: "0.875rem",
                            }}
                          >
                            <i className="bi bi-calendar3 text-primary me-2"></i>
                            <span
                              className={
                                newTask.dueDate
                                  ? "text-dark fw-bold"
                                  : "text-muted fw-bold"
                              }
                              style={{ fontSize: "0.82rem" }}
                            >
                              {newTask.dueDate
                                ? formatarDataVisual(newTask.dueDate)
                                : "Definir data..."}
                            </span>
                          </div>
                        }
                      >
                        {renderCalendarNewTask()}
                      </SmartPopover>
                    </div>
                  </div>

                  {/* DESCRIÇÃO (OPCIONAL) COMPACTA (rows={2} h-16 resize-none) */}
                  <div>
                    <label
                      className="text-muted fw-bold mb-1 text-uppercase d-block"
                      style={{ fontSize: "0.72rem", letterSpacing: "0.5px" }}
                    >
                      <i className="bi bi-justify-left me-1 text-secondary"></i> Descrição (Opcional)
                    </label>
                    <textarea
                      className="form-control shadow-sm border border-secondary border-opacity-25 focus-within-border-primary rounded-3 text-dark h-16 resize-none text-sm"
                      rows={2}
                      value={newTask.description}
                      onChange={(e) =>
                        setNewTask({ ...newTask, description: e.target.value })
                      }
                      placeholder="Adicione escopo, motivo ou detalhes..."
                      style={{
                        backgroundColor: "#fff",
                        fontSize: "0.875rem",
                        height: "64px",
                        minHeight: "64px",
                        resize: "none",
                        padding: "0.45rem 0.75rem",
                      }}
                    />
                  </div>
                </form>
              </div>

              {/* 4. FOOTER COMPACTO (px-6 py-3) */}
              <div
                className="app-modal-footer card-footer bg-white d-flex justify-content-end gap-2.5 border-top px-6 py-3 flex-shrink-0"
                style={{
                  padding: "0.75rem 1.5rem",
                  gap: "0.65rem",
                  borderBottomLeftRadius: "16px",
                  borderBottomRightRadius: "16px",
                  flexShrink: 0,
                }}
              >
                <button
                  type="button"
                  className="btn btn-sm bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light"
                  style={{ height: "36px" }}
                  onClick={() => setShowModalNew(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="taskForm"
                  className="btn btn-sm btn-primary px-4 fw-bold shadow-sm transition-all d-inline-flex align-items-center"
                  style={{ height: "36px" }}
                >
                  <i className="bi bi-send-fill me-2"></i> Criar Demanda
                </button>
              </div>
            </div>
          </div>
        )}

        {taskPath.length > 0 && (
          <TaskModal
            key={taskPath[taskPath.length - 1].id}
            task={taskPath[taskPath.length - 1]}
            taskPath={taskPath}
            onBack={() => setTaskPath(prev => prev.slice(0, -1))}
            tasks={tasks}
            onSelectTask={(t) => setTaskPath(prev => {
              if (!initialSessionSubtasksMap.current.has(t.id)) {
                const childSubs = tasks.filter(child => child.parentId === t.id);
                initialSessionSubtasksMap.current.set(t.id, JSON.parse(JSON.stringify(childSubs)));
              }
              const idx = prev.findIndex(p => p.id === t.id);
              if (idx !== -1) return prev.slice(0, idx + 1);
              return [...prev, t];
            })}
            onCreateTask={handleCreateSubtask}
            columns={COLUMNS as any}
            allUsers={allUsers}
            loggedUser={loggedUser}
            onClose={() => {
              initialSessionSubtasksMap.current.clear();
              setTaskPath([]);
            }}
            onUpdate={handleUpdateTask}
            onDelete={handleDeleteTask}
            showToast={showToast}
            onViewAttachment={setViewingFile}
            initialSessionSubtasks={initialSessionSubtasksMap.current.get(taskPath[taskPath.length - 1].id)}
            onSaveSessionSubtasks={(taskId, savedSubs) => {
              initialSessionSubtasksMap.current.set(taskId, JSON.parse(JSON.stringify(savedSubs)));
            }}
            onSyncComments={(taskId, syncedComments) => {
              setTasks((prev) =>
                prev.map((t) => (t.id === taskId ? { ...t, comments: syncedComments } : t))
              );
              setTaskPath((prev) =>
                prev.map((p) => (p.id === taskId ? { ...p, comments: syncedComments } : p))
              );
            }}
          />
        )}

        {contextMenu && createPortal(
          (() => {
            const currentTask = tasks.find(t => t.id === contextMenu.task.id) || contextMenu.task;
            return (
              <div
                style={{ position: "fixed", inset: 0, zIndex: 99999 }}
                onClick={(e) => { e.preventDefault(); e.stopPropagation(); setContextMenu(null); }}
                onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); setContextMenu(null); }}
              >
                <div
                  ref={(el) => {
                    if (!el) return;
                    const margin = 20;
                    const rect = el.getBoundingClientRect();
                    let newTop = contextMenu.mouseY;
                    let newLeft = contextMenu.mouseX;

                    if (newLeft + rect.width > window.innerWidth - margin) {
                      newLeft = window.innerWidth - rect.width - margin;
                    }
                    if (newTop + rect.height > window.innerHeight - margin) {
                      newTop = window.innerHeight - rect.height - margin;
                    }
                    if (newTop < margin) newTop = margin;
                    if (newLeft < margin) newLeft = margin;

                    el.style.top = `${newTop}px`;
                    el.style.left = `${newLeft}px`;
                  }}
                  className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg d-flex flex-column py-2 custom-scroll"
                  style={{
                    position: "fixed",
                    top: contextMenu.mouseY,
                    left: contextMenu.mouseX,
                    width: "250px",
                    maxHeight: "calc(100vh - 40px)",
                    overflowY: "auto",
                    animation: "fadeIn 0.15s ease-out"
                  }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="px-3 pb-2 mb-1 border-bottom d-flex flex-column">
                    <span className="fw-bold text-dark text-truncate" style={{ fontSize: '0.85rem' }}>
                      {currentTask.title}
                    </span>
                    <span className="text-primary fw-bold" style={{ fontSize: '0.65rem' }}>AÇÕES RÁPIDAS</span>
                  </div>

                  <div
                    className="dropdown-item-pill d-flex align-items-center mt-1 cursor-pointer"
                    style={{ gap: '10px' }}
                    onClick={() => { handleOpenTask(currentTask); setContextMenu(null); }}
                  >
                    <i className="bi bi-arrows-angle-expand text-muted"></i>
                    <span>Abrir Detalhes da Tarefa</span>
                  </div>

                  {currentTask.columnId === "concluido" ? (
                    <div
                      className="dropdown-item-pill d-flex align-items-center text-success cursor-pointer fw-semibold"
                      style={{ gap: '10px' }}
                      onClick={() => {
                        moveTask(currentTask.id, "exact", "execucao");
                        showToast("Demanda Reaberta", "Tarefa devolvida para a coluna Execução.", "success");
                        setContextMenu(null);
                      }}
                    >
                      <i className="bi bi-arrow-counterclockwise"></i>
                      <span>Reabrir Demanda (Execução)</span>
                    </div>
                  ) : (
                    <div
                      className="dropdown-item-pill d-flex align-items-center text-success cursor-pointer fw-semibold"
                      style={{ gap: '10px' }}
                      onClick={() => {
                        moveTask(currentTask.id, "exact", "concluido");
                        setContextMenu(null);
                      }}
                    >
                      <i className="bi bi-check2-circle"></i>
                      <span>Concluir e Arquivar</span>
                    </div>
                  )}

                  <div
                    className="dropdown-item-pill d-flex align-items-center text-primary cursor-pointer"
                    style={{ gap: '10px' }}
                    onClick={() => {
                      handleDuplicateTask(currentTask);
                      setContextMenu(null);
                    }}
                  >
                    <i className="bi bi-copy"></i>
                    <span>Duplicar Tarefa</span>
                  </div>

                  <div
                    className="dropdown-item-pill d-flex align-items-center cursor-pointer"
                    style={{ gap: '10px' }}
                    onClick={() => {
                      const currentUser = loggedUser;
                      const isAssigned = currentTask.assignees.some(a => a.id === currentUser.id);
                      const newAssignees = isAssigned
                        ? currentTask.assignees.filter(a => a.id !== currentUser.id)
                        : [...currentTask.assignees, currentUser];

                      const sysLog: Comment = {
                        id: String(Date.now()), user: currentUser.name, avatar: currentUser.avatarUrl,
                        text: isAssigned ? `removeu a própria atribuição` : `assumiu a tarefa`,
                        time: obterHoraAtual(), isSystem: true
                      };

                      handleUpdateTask({ ...currentTask, assignees: newAssignees, comments: [...currentTask.comments, sysLog] });
                      showToast("Atribuição", isAssigned ? "Você deixou a tarefa." : "Tarefa atribuída a você com sucesso.", "success");
                      setContextMenu(null);
                    }}
                  >
                    <i className={`bi ${currentTask.assignees.some(a => a.id === loggedUser.id) ? 'bi-person-dash text-warning' : 'bi-person-add text-primary'}`}></i>
                    <span className={currentTask.assignees.some(a => a.id === loggedUser.id) ? 'text-warning fw-bold' : ''}>
                      {currentTask.assignees.some(a => a.id === loggedUser.id) ? 'Deixar Tarefa' : 'Atribuir a Mim'}
                    </span>
                  </div>

                  <hr className="my-1 opacity-10" />

                  <div className="px-3 py-1 mt-1 text-muted fw-bold" style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Mover para a etapa
                  </div>
                  {COLUMNS.map(col => {
                    const isCurrent = col.id === currentTask.columnId;
                    return (
                      <div
                        key={col.id}
                        className={`dropdown-item-pill d-flex align-items-center ${isCurrent ? 'bg-light opacity-50 pe-none' : 'cursor-pointer'}`}
                        style={{ gap: '10px' }}
                        onClick={() => {
                          if (!isCurrent) {
                            if (col.id === "execucao") {
                              const execTasksCount = tasks.filter(t => t.columnId === "execucao").length;
                              const limit = col.wipLimit || Infinity;
                              if (execTasksCount >= limit) {
                                showToast("Bloqueio de WIP", `A coluna Execução atingiu o limite de ${limit} tarefas.`, "danger");
                                setContextMenu(null);
                                return;
                              }
                            }
                            const sysLog: Comment = {
                              id: String(Date.now()), user: loggedUser.name, avatar: loggedUser.avatarUrl,
                              text: `moveu a tarefa para a coluna "${col.title}" pelo Menu Rápido`,
                              time: obterHoraAtual(),
                              isSystem: true,
                              ...(col.id === "concluido" ? { completionDate: obterDataHoraLocalISO() } : {}),
                            };
                            handleUpdateTask({ ...currentTask, columnId: col.id, comments: [...currentTask.comments, sysLog] });
                            showToast("Status atualizado", `Tarefa movida para "${col.title}".`, "success");
                            setContextMenu(null);
                          }
                        }}
                      >
                        <div className="rounded-circle shadow-sm" style={{ width: '8px', height: '8px', backgroundColor: col.color, flexShrink: 0 }}></div>
                        <span className={isCurrent ? 'text-muted' : 'text-dark'}>{col.title}</span>
                        {isCurrent && <i className="bi bi-check2 ms-auto text-muted"></i>}
                      </div>
                    );
                  })}

                  <hr className="my-1 opacity-10" />

                  <div className="px-3 py-1 mt-1 text-muted fw-bold" style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    Ajustar Prioridade
                  </div>
                  <div className="px-3 py-1 d-flex gap-1 justify-content-between">
                    {["Baixa", "Média", "Alta", "Urgente"].map(p => {
                      const isSelected = currentTask.priority === p;
                      return (
                        <button
                          key={p}
                          className={`btn btn-sm d-flex justify-content-center align-items-center rounded ${isSelected ? 'bg-light border border-secondary border-opacity-25 shadow-sm' : 'border-0 hover-bg-light'}`}
                          style={{ width: '42px', height: '34px', backgroundColor: isSelected ? '#f8fafc' : 'transparent' }}
                          title={`Definir como ${p}`}
                          onClick={() => {
                            if (!isSelected) {
                              const sysLog: Comment = {
                                id: String(Date.now()),
                                user: loggedUser.name,
                                avatar: loggedUser.avatarUrl,
                                text: `alterou a prioridade para ${p} (Ação Rápida)`,
                                time: obterHoraAtual(),
                                isSystem: true
                              };
                              handleUpdateTask({ ...currentTask, priority: p as any, comments: [...currentTask.comments, sysLog] });
                              showToast("Prioridade alterada", `Prioridade definida como ${p}.`, "success");
                              setContextMenu(null);
                            }
                          }}
                        >
                          <i className={`bi ${isSelected ? 'bi-flag-fill' : 'bi-flag'}`} style={{ color: getPriorityIconColor(p), fontSize: '0.95rem' }}></i>
                        </button>
                      );
                    })}
                  </div>

                  <hr className="my-1 opacity-10" />

                  <div
                    className="dropdown-item-pill d-flex align-items-center mt-1 text-danger hover-text-danger transition-all mx-2 cursor-pointer"
                    style={{ backgroundColor: 'rgba(239, 68, 68, 0.05)', gap: '10px' }}
                    onClick={() => {
                      setTaskToDelete(currentTask);
                      setContextMenu(null);
                    }}
                  >
                    <i className="bi bi-trash3-fill"></i>
                    <span>Excluir Tarefa</span>
                  </div>
                </div>
              </div>
            );
          })(),
          document.body
        )}

        {taskToDelete && (
          <div
            className="app-modal-backdrop"
            style={{
              zIndex: 99999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
            onClick={() => setTaskToDelete(null)}
          >
            <div
              className="bg-white rounded-4 shadow-lg d-flex flex-column overflow-hidden app-adaptive-modal"
              style={{ width: "min(94vw, 420px)", maxWidth: "420px", maxHeight: "calc(100dvh - 32px)", animation: "slideDownControl 0.2s ease-out" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="app-modal-header bg-danger bg-opacity-10 px-4 py-3 border-bottom border-danger border-opacity-25 d-flex align-items-center gap-3 flex-shrink-0">
                <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '40px', height: '40px' }}>
                  <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                </div>
                <div>
                  <h5 className="fw-bold text-danger mb-0 fs-5">Excluir Tarefa</h5>
                  <span className="text-danger opacity-75 small fw-bold">Ação irreversível</span>
                </div>
              </div>

              <div className="app-modal-body app-modal-scroll p-4" style={{ flex: "1 1 auto", minHeight: 0, overflowY: "auto" }}>
                <p className="text-dark mb-1" style={{ fontSize: '0.95rem' }}>
                  Tem certeza que deseja excluir permanentemente a tarefa:
                </p>
                <p className="fw-bold text-dark border-start border-3 border-danger ps-2 bg-light py-2 px-3 rounded-end mb-3" style={{ fontSize: '0.9rem' }}>
                  {taskToDelete.title}
                </p>
                <p className="text-muted small mb-0">
                  <i className="bi bi-info-circle me-1"></i>
                  Todos os arquivos anexados, histórico de atividades e checklists vinculados serão apagados.
                </p>
              </div>

              <div className="app-modal-footer bg-light px-4 py-3 border-top d-flex justify-content-end gap-2 flex-shrink-0">
                <button
                  className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light"
                  onClick={() => setTaskToDelete(null)}
                >
                  Cancelar
                </button>
                <button
                  className="btn btn-danger px-4 fw-bold shadow-sm transition-all d-flex align-items-center gap-2"
                  onClick={() => {
                    handleDeleteTask(taskToDelete.id);
                    setTaskToDelete(null);
                    showToast("Excluído", "A tarefa foi removida com sucesso.", "success");
                  }}
                >
                  <i className="bi bi-trash3-fill"></i> Excluir Definitivamente
                </button>
              </div>
            </div>
          </div>
        )}

        {viewingFile && (
          <div
            className="position-fixed top-0 start-0 w-100 h-100 d-flex flex-column"
            style={{ zIndex: 9999, backgroundColor: '#0f172a', animation: 'fadeIn 0.2s ease-out' }}
          >
            <div className="d-flex align-items-center justify-content-between p-3 border-bottom border-light border-opacity-10 bg-dark text-white shadow-sm">
              <div className="d-flex align-items-center gap-3">
                <button
                  className="btn btn-outline-light rounded-circle d-flex align-items-center justify-content-center transition-all hover-bg-secondary"
                  style={{ width: '40px', height: '40px' }}
                  onClick={() => { setViewingFile(null); resetZoom(); }}
                  title="Voltar para o sistema"
                >
                  <i className="bi bi-arrow-left fs-5"></i>
                </button>
                <div>
                  <h5 className="mb-0 fw-bold">{viewingFile.name}</h5>
                  <span className="text-muted small">Visualização Nativa • {viewingFile.size}</span>
                </div>
              </div>

              <a
                href={viewingFile.url}
                download={viewingFile.name}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary d-flex align-items-center gap-2 px-4 rounded-pill fw-bold shadow-sm"
              >
                <i className="bi bi-download"></i> Baixar Arquivo
              </a>
            </div>

            <div
              className="flex-grow-1 overflow-hidden d-flex justify-content-center align-items-center position-relative"
              style={{ cursor: isDraggingImage ? 'grabbing' : 'grab' }}
              onWheel={(e) => {
                if (viewingFile && /\.(jpg|jpeg|png|gif|webp)$/i.test(viewingFile.name)) {
                  const zoomChange = e.deltaY > 0 ? 0.9 : 1.1;
                  handleZoom(zoomChange);
                }
              }}
              onMouseDown={(e) => {
                setIsDraggingImage(true);
                setStartPan({ x: e.clientX - pan.x, y: e.clientY - pan.y });
              }}
              onMouseMove={(e) => {
                if (isDraggingImage) {
                  setPan({ x: e.clientX - startPan.x, y: e.clientY - startPan.y });
                }
              }}
              onMouseUp={() => setIsDraggingImage(false)}
              onMouseLeave={() => setIsDraggingImage(false)}
            >
              {/\.(jpg|jpeg|png|gif|webp)$/i.test(viewingFile.name) ? (
                <>
                  <img
                    src={viewingFile.url}
                    alt={viewingFile.name}
                    draggable={false}
                    style={{
                      maxWidth: '90%',
                      maxHeight: '90%',
                      objectFit: 'contain',
                      borderRadius: '8px',
                      boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)',
                      transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoomScale})`,
                      transition: isDraggingImage ? 'none' : 'transform 0.1s ease-out'
                    }}
                  />

                  <div className="position-absolute bottom-0 start-50 translate-middle-x mb-4 d-flex align-items-center gap-2 bg-dark bg-opacity-75 p-2 rounded-pill shadow-lg border border-secondary border-opacity-50" style={{ zIndex: 10 }}>
                    <button className="btn btn-sm btn-outline-light rounded-circle d-flex align-items-center justify-content-center border-0" style={{ width: '36px', height: '36px' }} onClick={(e) => { e.stopPropagation(); handleZoom(0.8); }} title="Reduzir">
                      <i className="bi bi-dash-lg"></i>
                    </button>
                    <span className="text-white fw-bold mx-2 small" style={{ minWidth: '45px', textAlign: 'center' }}>
                      {Math.round(zoomScale * 100)}%
                    </span>
                    <button className="btn btn-sm btn-outline-light rounded-circle d-flex align-items-center justify-content-center border-0" style={{ width: '36px', height: '36px' }} onClick={(e) => { e.stopPropagation(); handleZoom(1.2); }} title="Ampliar">
                      <i className="bi bi-plus-lg"></i>
                    </button>
                    <div className="vr bg-secondary opacity-50 mx-1"></div>
                    <button className="btn btn-sm btn-outline-light rounded-circle d-flex align-items-center justify-content-center border-0" style={{ width: '36px', height: '36px' }} onClick={(e) => { e.stopPropagation(); resetZoom(); }} title="Tamanho Original">
                      <i className="bi bi-arrows-fullscreen"></i>
                    </button>
                  </div>
                </>
              ) : (
                <iframe
                  src={viewingFile.url}
                  className="w-100 h-100 bg-white rounded-3 shadow-lg m-4"
                  style={{ border: 'none', maxWidth: '1200px' }}
                  title="Visualizador de Documentos"
                ></iframe>
              )}
            </div>
          </div>
        )}

      </div>
    </>
  );
};