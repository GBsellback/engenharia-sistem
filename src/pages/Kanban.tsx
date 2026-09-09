import React, { useState, useMemo, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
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
  placement = "bottom-start",
}: {
  isOpen: boolean;
  onClose: () => void;
  trigger: React.ReactNode;
  children: React.ReactNode;
  matchWidth?: boolean;
  placement?: any;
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
      flip({
        fallbackPlacements: ["top-start", "top-end", "bottom-end", "top"],
        padding: 16,
      }),
      shift({ padding: 16 }),
      matchWidth
        ? size({
          apply({ rects, elements }) {
            Object.assign(elements.floating.style, {
              width: `${rects.reference.width}px`,
            });
          },
        })
        : undefined,
    ].filter(Boolean) as any,
  });

  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  return (
    <>
      <div
        ref={refs.setReference}
        {...getReferenceProps()}
        className={matchWidth ? "w-100" : ""}
      >
        {trigger}
      </div>
      {isOpen &&
        createPortal(
          <div
            ref={refs.setFloating}
            style={{ ...floatingStyles, zIndex: 1060 }}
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
}
export interface Tag {
  id: string;
  label: string;
  color: string;
}
export interface Subtask {
  id: string;
  title: string;
  completed: boolean;
  assignee?: User;
  priority?: string;
}
export interface Comment {
  id: string;
  user: string;
  avatar: string;
  text: string;
  time: string;
  isSystem?: boolean;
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

export interface Task {
  id: string;
  title: string;
  description: string;
  columnId: string;
  priority: "Baixa" | "Média" | "Alta" | "Urgente";
  tag: "Processo" | "Dispositivo" | "Melhoria" | "Rotina";
  area: string;
  assignees: User[];
  startDate: string;
  dueDate: string;
  subtasks: Subtask[];
  comments: Comment[];
  attachments: Attachment[];
  originId?: string;
  approved?: boolean;
}

const COLUMNS: Column[] = [
  { id: "backlog", title: "Backlog (Fila)", color: "#64748b" },
  { id: "execucao", title: "Execução (Gemba)", color: "#3b82f6", wipLimit: 10 },
  { id: "validacao", title: "Validação", color: "#8b5cf6" },
  { id: "concluido", title: "Concluído", color: "#10b981" },
];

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
  const [ano, mes, dia] = dataStr.split("-");
  return `${dia}/${mes}/${ano}`;
};

const safeDate = (dateStr: string) =>
  dateStr ? new Date(dateStr + "T00:00:00") : new Date();

const obterHoraAtual = () => {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, '0');
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const h = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${d}/${m} às ${h}:${min}`;
};

const getPriorityIconColor = (prio: string) => {
  switch (prio) {
    case "Urgente": return "#ef4444";
    case "Alta": return "#f59e0b";
    case "Média": return "#0ea5e9";
    default: return "#94a3b8";
  }
};

// =========================================================================
// 3. COMPONENTE MODAL DE DETALHES DA TAREFA
// =========================================================================
const TaskModal = ({
  task,
  onClose,
  onUpdate,
  onDelete,
  columns,
  allUsers,
  showToast,
  onViewAttachment,
  loggedUser,
}: {
  task: Task;
  onClose: () => void;
  onUpdate: (updatedTask: Task) => void;
  onDelete: (id: string) => void;
  columns: Column[];
  allUsers: User[];
  showToast: any;
  onViewAttachment: (att: Attachment) => void;
  loggedUser: User;
}) => {

  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [newSubtaskAssignee, setNewSubtaskAssignee] = useState<User | undefined>(undefined);
  const [newSubtaskPriority, setNewSubtaskPriority] = useState<string>("Baixa");
  const [openNewSubAssigneePop, setOpenNewSubAssigneePop] = useState(false);
  const [openNewSubPriorityPop, setOpenNewSubPriorityPop] = useState(false);

  const [dropdownStatus, setDropdownStatus] = useState(false);
  const [dropdownAssignee, setDropdownAssignee] = useState(false);
  const [dropdownPriority, setDropdownPriority] = useState(false);
  const [dropdownTag, setDropdownTag] = useState(false);

  const [openSubtaskAssignee, setOpenSubtaskAssignee] = useState<string | null>(
    null,
  );
  const [openSubtaskPriority, setOpenSubtaskPriority] = useState<string | null>(
    null,
  );

  const [newSubtask, setNewSubtask] = useState("");
  const [newComment, setNewComment] = useState("");
  const [isFullScreen, setIsFullScreen] = useState(true);
  const [showClosedSubtasks, setShowClosedSubtasks] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);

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
  const subtaskInputRef = useRef<HTMLInputElement>(null);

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

  const handleDuplicateSubtask = (sub: Subtask) => {
    const duplicated: Subtask = {
      id: String(Date.now()),
      title: sub.title,
      completed: false,
      assignee: sub.assignee,
      priority: sub.priority
    };

    onUpdate({
      ...task,
      subtasks: [...task.subtasks, duplicated],
      comments: [...task.comments, logActivity(`duplicou a subtarefa "${sub.title}"`)]
    });
  };

  const [localDesc, setLocalDesc] = useState(task.description);

  useEffect(() => {
    setLocalDesc(task.description);
  }, [task.id, task.description]);

  const [openStartDatePicker, setOpenStartDatePicker] = useState(false);
  const [openDueDatePicker, setOpenDueDatePicker] = useState(false);
  const [calendarViewStart, setCalendarViewStart] = useState(
    safeDate(task.startDate),
  );
  const [calendarViewDue, setCalendarViewDue] = useState(
    safeDate(task.dueDate),
  );

  const openSubtasks = task.subtasks.filter((s) => !s.completed);
  const closedSubtasks = task.subtasks.filter((s) => s.completed);
  const progressPercent =
    task.subtasks.length === 0
      ? 0
      : Math.round((closedSubtasks.length / task.subtasks.length) * 100);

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

  const handleUpdateSubtask = (subId: string, updates: Partial<Subtask>, logMsg?: string) => {
    onUpdate({
      ...task,
      subtasks: task.subtasks.map((s) =>
        s.id === subId ? { ...s, ...updates } : s,
      ),
      comments: logMsg ? [...task.comments, logActivity(logMsg)] : task.comments
    });
  };

  const handleRemoveAttachment = async (attId: string, e: React.MouseEvent) => {
    e.stopPropagation(); e.preventDefault();

    const attToRemove = task.attachments.find((a) => a.id === attId);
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
      text: `removeu o anexo "${attToRemove?.name}"`,
      time: obterHoraAtual(),
      isSystem: true
    };

    onUpdate({
      ...task,
      attachments: updatedAttachments,
      comments: [...updatedComments, deleteLog]
    });

    if (attToRemove && attToRemove.url) {
      try {
        const urlParts = attToRemove.url.split('/');
        const filename = decodeURIComponent(urlParts[urlParts.length - 1]);
        await fetch(`http://localhost:3000/api/upload/${filename}`, { method: 'DELETE' });
      } catch (error) {
        console.error("Erro ao deletar arquivo físico no servidor:", error);
      }
    }

    showToast("Removido", "Arquivo excluído permanentemente.", "success");
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setIsScrolled(e.currentTarget.scrollTop > 80);
  };

  const handleStatusChange = (newColId: string) => {
    const isCritical = task.priority === "Urgente";
    if (newColId === "execucao" && isCritical && !task.approved) {
      showToast("Bloqueio", "Tarefas urgentes exigem aprovação formal.", "danger");
      setDropdownStatus(false);
      return;
    }
    const newCol = columns.find((c) => c.id === newColId);
    onUpdate({
      ...task,
      columnId: newColId,
      comments: [...task.comments, logActivity(`moveu a tarefa para a coluna "${newCol?.title}"`)]
    });
    setDropdownStatus(false);
  };

  const handleCreateSubtask = () => {
    if (!newSubtaskTitle.trim()) return;
    onUpdate({
      ...task,
      subtasks: [
        ...task.subtasks,
        {
          id: String(Date.now()),
          title: newSubtaskTitle,
          completed: false,
          assignee: newSubtaskAssignee,
          priority: newSubtaskPriority !== "Baixa" ? newSubtaskPriority : undefined
        }
      ],
      comments: [...task.comments, logActivity(`criou a subtarefa "${newSubtaskTitle}"`)]
    });
    setNewSubtaskTitle("");
    setNewSubtaskAssignee(undefined);
    setNewSubtaskPriority("Baixa");
  };

  const toggleSubtask = (subId: string) => {
    const sub = task.subtasks.find((s) => s.id === subId);
    const isCompleting = !sub?.completed;

    onUpdate({
      ...task,
      subtasks: task.subtasks.map((s) => s.id === subId ? { ...s, completed: !s.completed } : s),
      comments: [...task.comments, logActivity(`marcou a subtarefa "${sub?.title}" como ${isCompleting ? 'concluída' : 'pendente'}`)]
    });
  };

  const addComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const comment: Comment = {
      id: String(Date.now()), user: loggedUser.name, avatar: loggedUser.avatarUrl,
      text: newComment, time: obterHoraAtual(), isSystem: false
    };
    onUpdate({ ...task, comments: [...task.comments, comment] });
    setNewComment("");
  };

  const toggleReaction = (commentId: string) => {
    const currentUser = loggedUser.name;
    onUpdate({
      ...task,
      comments: task.comments.map(c => {
        if (c.id === commentId) {
          const hasReacted = c.reactions?.includes(currentUser);
          const newReactions = hasReacted
            ? c.reactions?.filter(r => r !== currentUser)
            : [...(c.reactions || []), currentUser];
          return { ...c, reactions: newReactions };
        }
        return c;
      })
    });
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

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("http://localhost:3000/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Erro no servidor ao salvar arquivo");

      const data = await response.json();

      const newAtt: Attachment = {
        id: String(Date.now()),
        name: file.name,
        size: (file.size / 1024).toFixed(1) + " KB",
        url: data.url,
      };

      onUpdate({
        ...task,
        attachments: [...task.attachments, newAtt],
        comments: [...task.comments, logActivity(`anexou o documento "${newAtt.name}"`)]
      });
      showToast("Sucesso", "Arquivo salvo no servidor e anexado.", "success");

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }

    } catch (error) {
      console.error("Falha no upload:", error);
      showToast("Erro", "Falha ao enviar o arquivo para o servidor.", "danger");
    }
  };

  const getStatusVisuals = (colId: string) => {
    const col = columns.find((c) => c.id === colId);
    if (!col) return { title: "Desconhecido", bg: "#e2e8f0", color: "#64748b" };
    return { title: col.title, bg: col.color, color: "#fff" };
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        backgroundColor: "rgba(15, 23, 42, 0.4)",
        zIndex: 1050,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        backdropFilter: "blur(3px)",
      }}
      onClick={onClose}
    >
      <style>{`
        .task-modal-bg { background-color: #ffffff; }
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
        className={`task-modal-bg shadow-lg d-flex flex-row overflow-hidden rounded-4`}
        style={{
          width: isFullScreen ? "95%" : "85%",
          maxWidth: "1400px",
          height: "95vh",
          animation: "slideDownControl 0.2s",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="d-flex flex-column position-relative border-end bg-white"
          style={{ flex: "65", overflowY: "auto" }}
          onScroll={handleScroll}
        >
          <div
            className={`position-sticky top-0 bg-white border-bottom shadow-sm px-4 py-2 d-flex justify-content-between align-items-center transition-all`}
            style={{
              zIndex: 50,
              opacity: isScrolled ? 1 : 0,
              pointerEvents: isScrolled ? "auto" : "none",
            }}
          >
            <div className="d-flex align-items-center gap-2 overflow-hidden">
              <div
                className="rounded-circle shadow-sm"
                style={{
                  width: "12px",
                  height: "12px",
                  backgroundColor: getStatusVisuals(task.columnId).bg,
                }}
              ></div>
              <span
                className="fw-bold text-dark text-truncate"
                style={{ maxWidth: "400px", fontSize: "0.9rem" }}
              >
                {task.title}
              </span>
            </div>
            <div className="d-flex align-items-center">
              {task.assignees.map((u) => (
                <div
                  key={u.id}
                  className="avatar-overlap shadow-sm"
                  style={{
                    backgroundColor: "#1e293b",
                    width: "22px",
                    height: "22px",
                    fontSize: "0.6rem",
                  }}
                  title={u.name}
                >
                  {u.initials}
                </div>
              ))}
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

            <textarea
              className="form-control border-0 shadow-none px-0 mb-4 fw-bolder text-dark w-100 bg-transparent transition-all"
              style={{
                fontSize: "1.85rem",
                resize: "none",
                overflow: "hidden",
                lineHeight: "1.2",
                letterSpacing: "-0.5px",
              }}
              value={task.title}
              onChange={(e) => {
                e.target.style.height = "auto";
                e.target.style.height = e.target.scrollHeight + "px";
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
                          task.assignees.map((u) => (
                            <div
                              key={u.id}
                              className="avatar-overlap shadow-sm"
                              style={{ backgroundColor: "#1e293b" }}
                              title={u.name}
                            >
                              {u.initials}
                            </div>
                          ))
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
                            <div
                              className="rounded-circle d-flex align-items-center justify-content-center text-white shadow-sm me-2"
                              style={{
                                backgroundColor: "#1e293b",
                                width: "24px",
                                height: "24px",
                                fontSize: "0.7rem",
                              }}
                            >
                              {u.initials}
                            </div>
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
                          <span className="text-secondary fw-bold small">
                            <i className="bi bi-tag-fill me-1"></i>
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
                      {["Processo", "Dispositivo", "Melhoria", "Rotina"].map(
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
                            <i className="bi bi-tag-fill text-muted"></i> {t}
                          </div>
                        ),
                      )}
                    </div>
                  </SmartPopover>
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
                className="form-control border border-secondary border-opacity-10 shadow-none p-3 custom-scroll text-dark w-100 rounded-4 bg-light transition-all focus-within-border-primary"
                style={{ minHeight: "120px", resize: "vertical", fontSize: "0.95rem" }}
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

            <div className="mb-4 bg-white border border-secondary border-opacity-10 rounded-4 p-3 p-md-4 shadow-sm">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center">
                  <i className="bi bi-ui-checks me-2 text-primary fs-5"></i>
                  <h6 className="fw-bold text-dark mb-0">Checklist de Execução</h6>
                  <span className="badge bg-light text-muted border ms-2">
                    {task.subtasks.length} itens
                  </span>
                </div>
              </div>

              {task.subtasks.length > 0 && (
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

              <div className="d-flex flex-column gap-1">
                <div
                  className="d-flex text-muted small border-bottom pb-2 mb-2 px-2 fw-bold text-uppercase"
                  style={{ fontSize: "0.7rem" }}
                >
                  <div style={{ flex: "1" }}>Descrição da Etapa</div>
                  <div style={{ width: "130px", textAlign: "center" }}>Responsável</div>
                  <div style={{ width: "110px", textAlign: "center" }}>Prioridade</div>
                  <div style={{ width: "70px", textAlign: "center" }}>Ações</div>
                </div>

                {openSubtasks.map((sub) => (
                  <div
                    key={sub.id}
                    className="d-flex align-items-center py-2 px-2 border-bottom border-light hover-bg-light rounded-3 transition-all"
                  >
                    <div
                      style={{ flex: "1" }}
                      className="d-flex align-items-center gap-3"
                    >
                      <i
                        className="bi bi-circle text-muted cursor-pointer fs-5 hover-text-success transition-all"
                        onClick={() => toggleSubtask(sub.id)}
                      ></i>
                      <input
                        type="text"
                        className="seamless-input fw-medium text-dark py-1 w-100"
                        value={sub.title}
                        onChange={(e) =>
                          handleUpdateSubtask(sub.id, { title: e.target.value })
                        }
                      />
                    </div>

                    <div
                      style={{ width: "130px" }}
                      className="d-flex justify-content-center"
                    >
                      <SmartPopover
                        isOpen={openSubtaskAssignee === sub.id}
                        onClose={() => setOpenSubtaskAssignee(null)}
                        trigger={
                          <div
                            onClick={() => setOpenSubtaskAssignee(sub.id)}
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
                                handleUpdateSubtask(sub.id, { assignee: u }, `atribuiu a subtarefa "${sub.title}" para ${u.name}`);
                                setOpenSubtaskAssignee(null);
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
                      style={{ width: "110px" }}
                      className="d-flex justify-content-center"
                    >
                      <SmartPopover
                        isOpen={openSubtaskPriority === sub.id}
                        onClose={() => setOpenSubtaskPriority(null)}
                        trigger={
                          <div
                            onClick={() => setOpenSubtaskPriority(sub.id)}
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
                                handleUpdateSubtask(sub.id, { priority: p }, `alterou a prioridade da subtarefa "${sub.title}" para ${p}`);
                                setOpenSubtaskPriority(null);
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
                      style={{ width: "70px" }}
                      className="d-flex justify-content-center align-items-center gap-1"
                    >
                      <i
                        className="bi bi-files text-muted cursor-pointer hover-text-primary fs-6 p-1"
                        onClick={() => handleDuplicateSubtask(sub)}
                        title="Duplicar item"
                      ></i>
                      <i
                        className="bi bi-trash text-muted cursor-pointer hover-text-danger fs-6 p-1"
                        onClick={() =>
                          onUpdate({
                            ...task,
                            subtasks: task.subtasks.filter(
                              (s) => s.id !== sub.id,
                            ),
                            comments: [...task.comments, logActivity(`removeu a subtarefa "${sub.title}"`)]
                          })
                        }
                        title="Excluir item"
                      ></i>
                    </div>
                  </div>
                ))}

                <div className="d-flex align-items-center py-2 px-2 bg-light rounded-3 border border-secondary border-opacity-10 mt-2 gap-2">
                  <div style={{ flex: "1" }} className="d-flex align-items-center gap-2">
                    <i className="bi bi-plus text-primary fs-5 ms-1"></i>
                    <input
                      type="text"
                      className="seamless-input border-0 bg-transparent text-dark fw-medium w-100"
                      placeholder="Adicionar novo item ao checklist..."
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleCreateSubtask();
                        }
                      }}
                    />
                  </div>

                  <div style={{ width: "130px" }} className="d-flex justify-content-center">
                    <SmartPopover
                      isOpen={openNewSubAssigneePop}
                      onClose={() => setOpenNewSubAssigneePop(false)}
                      trigger={
                        <div
                          onClick={() => setOpenNewSubAssigneePop(!openNewSubAssigneePop)}
                          className="cursor-pointer p-1 rounded hover-bg-light transition-all d-flex align-items-center justify-content-center"
                        >
                          {newSubtaskAssignee ? (
                            <div
                              className="avatar-overlap shadow-sm"
                              style={{ backgroundColor: "#3b82f6" }}
                              title={newSubtaskAssignee.name}
                            >
                              {newSubtaskAssignee.initials}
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
                            setNewSubtaskAssignee(undefined);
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
                              setNewSubtaskAssignee(u);
                              setOpenNewSubAssigneePop(false);
                            }}
                          >
                            <div
                              className="avatar-overlap position-relative ms-0 me-2"
                              style={{ backgroundColor: "#1e293b", border: "none" }}
                            >
                              {u.initials}
                            </div>
                            <span className={newSubtaskAssignee?.id === u.id ? "text-primary fw-bold" : ""}>
                              {u.name}
                            </span>
                          </div>
                        ))}
                      </div>
                    </SmartPopover>
                  </div>

                  <div style={{ width: "110px" }} className="d-flex justify-content-center">
                    <SmartPopover
                      isOpen={openNewSubPriorityPop}
                      onClose={() => setOpenNewSubPriorityPop(false)}
                      trigger={
                        <div
                          onClick={() => setOpenNewSubPriorityPop(!openNewSubPriorityPop)}
                          className="cursor-pointer p-1 rounded hover-bg-light transition-all d-flex align-items-center justify-content-center"
                        >
                          {newSubtaskPriority && newSubtaskPriority !== "Baixa" ? (
                            <i
                              className="bi bi-flag-fill fs-5"
                              style={{ color: getPriorityIconColor(newSubtaskPriority) }}
                              title={newSubtaskPriority}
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
                              setNewSubtaskPriority(p);
                              setOpenNewSubPriorityPop(false);
                            }}
                          >
                            <i className="bi bi-flag-fill" style={{ color: getPriorityIconColor(p) }}></i> {p}
                          </div>
                        ))}
                      </div>
                    </SmartPopover>
                  </div>

                  <div style={{ width: "40px" }} className="d-flex justify-content-center">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary rounded-circle d-flex align-items-center justify-content-center shadow-sm p-0"
                      style={{ width: "26px", height: "26px" }}
                      onClick={handleCreateSubtask}
                    >
                      <i className="bi bi-check-lg" style={{ fontSize: "0.85rem" }}></i>
                    </button>
                  </div>
                </div>

                {closedSubtasks.length > 0 && (
                  <div className="mt-3 border-top pt-3">
                    <div
                      className="text-muted small fw-bold cursor-pointer d-inline-flex align-items-center hover-text-dark transition-all px-2"
                      onClick={() => setShowClosedSubtasks(!showClosedSubtasks)}
                    >
                      <i
                        className={`bi bi-chevron-${showClosedSubtasks ? "down" : "right"} me-2`}
                      ></i>{" "}
                      {closedSubtasks.length} itens concluídos
                    </div>
                    {showClosedSubtasks && (
                      <div className="mt-2 opacity-75">
                        {closedSubtasks.map((sub) => (
                          <div
                            key={sub.id}
                            className="d-flex align-items-center py-1 px-2 group"
                          >
                            <i
                              className="bi bi-check-circle-fill text-success cursor-pointer fs-5 me-3"
                              onClick={() => toggleSubtask(sub.id)}
                            ></i>
                            <span className="text-muted text-decoration-line-through fw-medium">
                              {sub.title}
                            </span>
                            <i
                              className="bi bi-trash text-muted cursor-pointer hover-text-danger ms-auto p-1"
                              onClick={() =>
                                onUpdate({
                                  ...task,
                                  subtasks: task.subtasks.filter(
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

            <div className="bg-white border border-secondary border-opacity-10 rounded-4 p-3 p-md-4 shadow-sm mb-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center">
                  <i className="bi bi-paperclip me-2 text-primary fs-5"></i>
                  <h6 className="fw-bold text-dark mb-0">Arquivos Anexados</h6>
                </div>

                <button
                  className="btn btn-sm btn-light border fw-bold text-secondary shadow-sm transition-all hover-text-primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <i className="bi bi-upload me-1"></i> Novo Arquivo
                </button>
                <input
                  type="file"
                  ref={fileInputRef}
                  className="d-none"
                  onChange={handleFileUpload}
                />
              </div>

              {task.attachments.length === 0 ? (
                <div className="text-center py-4 bg-light rounded-3 border border-dashed">
                  <i className="bi bi-cloud-arrow-up text-muted fs-3 mb-2 d-block opacity-50"></i>
                  <span className="text-muted small fw-medium">
                    Nenhum documento anexado a esta tarefa.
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
                            className="btn btn-sm btn-light text-muted position-absolute border shadow-sm rounded-circle d-flex align-items-center justify-content-center hover-text-danger hover-bg-white"
                            style={{
                              right: "-8px",
                              top: "-8px",
                              width: "26px",
                              height: "26px",
                              opacity: 0.9,
                            }}
                            onClick={(e) => handleRemoveAttachment(att.id, e)}
                          >
                            <i className="bi bi-x"></i>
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
          style={{ flex: "35", minWidth: "320px", borderLeft: "1px solid #e2e8f0" }}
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

          <div className="flex-grow-1 p-4 custom-scroll position-relative" style={{ overflowY: "auto", backgroundColor: "#f8fafc" }}>
            <div className="activity-feed d-flex flex-column gap-3 position-relative z-1 pb-3">
              {task.comments.filter(c => !c.isSystem).length === 0 ? (
                <div className="text-center text-muted py-5 opacity-50 mt-4">
                  <i className="bi bi-chat-dots fs-1 d-block mb-2"></i>
                  <span className="small fw-bold">Nenhum comentário ainda.</span>
                </div>
              ) : (
                task.comments.filter(c => !c.isSystem).map((c) => (
                  <div key={c.id} className="d-flex align-items-start mt-2 group pe-2">
                    <img
                      src={c.avatar}
                      alt={c.user}
                      className="rounded-circle shadow-sm border border-white flex-shrink-0"
                      style={{ width: "36px", height: "36px", margin: '0 3px', zIndex: 2 }}
                    />
                    <div className="ms-3 w-100">
                      <div className="d-flex justify-content-between align-items-center mb-1">
                        <span className="fw-bold text-dark" style={{ fontSize: "0.85rem" }}>
                          {c.user}
                        </span>
                        <span className="text-muted fw-medium" style={{ fontSize: "0.65rem" }}>
                          {c.time}
                        </span>
                      </div>

                      <div className="bg-white border border-primary border-opacity-25 rounded-4 p-3 text-dark shadow-sm position-relative" style={{ fontSize: '0.9rem', lineHeight: '1.4', borderTopLeftRadius: 0 }}>
                        {c.text}
                      </div>

                      <div className="d-flex justify-content-end mt-2">
                        <div className="reaction-container">
                          <button
                            className={`btn btn-sm rounded-pill d-flex align-items-center gap-1 shadow-sm transition-all ${c.reactions && c.reactions.length > 0 ? 'bg-primary bg-opacity-10 border-primary text-primary fw-bold' : 'bg-white border text-muted hover-bg-light'}`}
                            style={{ fontSize: '0.7rem', padding: '2px 8px' }}
                            onClick={() => toggleReaction(c.id)}
                          >
                            <i className="bi bi-eye-fill"></i>
                            {c.reactions && c.reactions.length > 0 ? `Visto por ${c.reactions.length}` : 'Marcar como visto'}
                          </button>

                          {c.reactions && c.reactions.length > 0 && (
                            <div className="reaction-tooltip text-start">
                              <div className="fw-bold text-white mb-2" style={{ fontSize: '0.75rem', borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: '4px' }}>
                                <i className="bi bi-people-fill me-1"></i> Visualizado por:
                              </div>
                              <div className="d-flex flex-column gap-1">
                                {c.reactions.map((userLog, idx) => (
                                  <div key={idx} className="d-flex align-items-center gap-2 text-light" style={{ fontSize: '0.75rem' }}>
                                    <i className="bi bi-check2-circle text-info"></i> {userLog}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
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
                  e.target.style.height = "auto";
                  e.target.style.height = Math.min(e.target.scrollHeight, 120) + "px";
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
                    className="btn btn-primary btn-sm px-3 shadow-sm d-flex align-items-center gap-1 rounded-pill fw-bold"
                    onClick={(e) => {
                      if (newComment.trim()) {
                        addComment(e as any);
                        const ta = e.currentTarget.closest('.bg-light')?.querySelector('textarea');
                        if (ta) ta.style.height = 'auto';
                      }
                    }}
                    disabled={!newComment.trim()}
                  >
                    <i className="bi bi-send-fill"></i> Enviar
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showHistoryModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.6)",
            zIndex: 1100,
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            backdropFilter: "blur(4px)",
          }}
          onClick={() => setShowHistoryModal(false)}
        >
          <div
            className="bg-light rounded-4 shadow-lg d-flex flex-column overflow-hidden border border-secondary border-opacity-25"
            style={{ width: "90%", maxWidth: "550px", height: "80vh", animation: "slideDownControl 0.2s ease-out" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-white px-4 py-3 border-bottom d-flex justify-content-between align-items-center shadow-sm z-1">
              <h6 className="fw-bold text-dark mb-0 d-flex align-items-center gap-2">
                <i className="bi bi-clock-history text-primary fs-5"></i> Histórico de Atividades
              </h6>
              <button className="btn-close" onClick={() => setShowHistoryModal(false)}></button>
            </div>

            <div className="p-4 flex-grow-1 custom-scroll position-relative" style={{ overflowY: "auto", backgroundColor: "#f8fafc" }}>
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
                      <div className="ms-3 pt-1 w-100">
                        <div className="bg-white px-3 py-2 border border-secondary border-opacity-10 rounded-3 shadow-sm" style={{ fontSize: '0.85rem', lineHeight: '1.2' }}>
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
    </div>
  );
};

// =========================================================================
// 4. COMPONENTE PRINCIPAL KANBAN BOARD
// =========================================================================
export const Kanban = ({ loggedUser }: { loggedUser: User }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [allUsers, setAllUsers] = useState<User[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Estados para a Lista Aprimorada
  const [selectedTaskIds, setSelectedTaskIds] = useState<string[]>([]);
  const [quickFilter, setQuickFilter] = useState<'all' | 'mine' | 'overdue' | 'urgent'>('all');
  const [sortField, setSortField] = useState<'title' | 'dueDate' | 'priority' | 'status'>('dueDate');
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
        setTasks(tasksData);
        const validUsers = usersData.length > 0 ? usersData : [loggedUser];
        setAllUsers(validUsers);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error("Erro ao carregar dados do Kanban:", err);
        setAllUsers([loggedUser]);
        setIsLoading(false);
      });
  }, [loggedUser]);

  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [showModalNew, setShowModalNew] = useState(false);

  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    priority: "Média" as const,
    tag: "Processo" as const,
    dueDate: "",
    assigneeId: "",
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
  const [groupBy, setGroupBy] = useState<"column" | "priority" | "dueDate">("column");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");

  const [showFilterDrop, setShowFilterDrop] = useState(false);
  const [showGroupDrop, setShowGroupDrop] = useState(false);

  const [openNewTaskAssignee, setOpenNewTaskAssignee] = useState(false);
  const [openNewTaskDatePicker, setOpenNewTaskDatePicker] = useState(false);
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
  const [hoveredAvatar, setHoveredAvatar] = useState<string | null>(null);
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
        const limit = COLUMNS.find((c) => c.id === "execucao")?.wipLimit || 10;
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
        isSystem: true
      };

      const updatedTask = {
        ...task,
        columnId: newColumnId,
        comments: [...task.comments, moveLog]
      };

      setTasks(tasks.map((t) => (t.id === taskId ? updatedTask : t)));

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
    e: React.DragEvent<HTMLDivElement>,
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

    const selectedAssignee = allUsers.find((u) => u.id === newTask.assigneeId);
    const assignees = selectedAssignee ? [selectedAssignee] : [];

    const task: Task = {
      id: String(Date.now()),
      title: newTask.title,
      description: newTask.description,
      priority: newTask.priority,
      tag: newTask.tag,
      area: "",
      columnId: "backlog",
      assignees: assignees,
      startDate: new Date().toISOString().split("T")[0],
      dueDate: newTask.dueDate || new Date().toISOString().split("T")[0],
      subtasks: [],
      comments: [],
      attachments: [],
      approved: false,
    };

    setTasks([task, ...tasks]);
    setNewTask({
      title: "",
      description: "",
      priority: "Média" as const,
      tag: "Processo" as const,
      dueDate: "",
      assigneeId: "",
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
        "Nova demanda inserida e salva no banco.",
        "success",
      );
    } catch (e) {
      console.error(e);
      showToast("Erro", "Falha ao gravar tarefa no banco de dados.", "danger");
    }
  };

  const handleUpdateTask = async (updatedTask: Task) => {
    setTasks(tasks.map((t) => (t.id === updatedTask.id ? updatedTask : t)));
    setActiveTask((prevActive) => (prevActive?.id === updatedTask.id ? updatedTask : prevActive));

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
    setTasks(tasks.filter((t) => t.id !== taskId));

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

  const getPriorityBadge = (priority: Task["priority"]) => {
    switch (priority) {
      case "Urgente":
        return (
          <span className="badge bg-danger text-white shadow-sm px-2 py-1" style={{ fontSize: "0.65rem", letterSpacing: "0.5px" }}>
            <i className="bi bi-exclamation-triangle-fill me-1"></i>URGENTE
          </span>
        );
      case "Alta":
        return (
          <span className="badge bg-warning text-dark shadow-sm px-2 py-1" style={{ fontSize: "0.65rem", letterSpacing: "0.5px" }}>
            <i className="bi bi-chevron-double-up me-1"></i>ALTA
          </span>
        );
      case "Média":
        return (
          <span className="badge bg-info text-dark shadow-sm px-2 py-1" style={{ fontSize: "0.65rem", letterSpacing: "0.5px" }}>
            <i className="bi bi-dash fw-bold me-1" style={{ fontSize: '0.8rem' }}></i>MÉDIA
          </span>
        );
      default:
        return (
          <span className="badge bg-secondary text-white shadow-sm px-2 py-1" style={{ fontSize: "0.65rem", letterSpacing: "0.5px" }}>
            <i className="bi bi-chevron-down me-1"></i>BAIXA
          </span>
        );
    }
  };

  const getCardStyle = (task: Task, col: Column) => {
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
      const limit = COLUMNS.find((c) => c.id === "execucao")?.wipLimit || 10;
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
      isSystem: true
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

  const filteredTasks = useMemo(() => {
    let list = tasks.filter((t) => {
      const matchesSearch = !searchQuery || t.title.toLowerCase().includes(searchQuery.toLowerCase()) || t.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = filterTag === "Todas" || t.tag === filterTag;
      const matchesPriority = filterPriority === "Todas" || t.priority === filterPriority;
      const matchesAssignee = filterAssignee === "Todos"
        ? true
        : filterAssignee === "Unassigned"
          ? t.assignees.length === 0
          : t.assignees.some(a => a.id === filterAssignee);

      let matchesQuick = true;
      if (quickFilter === 'mine') {
        matchesQuick = t.assignees.some(a => a.id === loggedUser.id);
      } else if (quickFilter === 'overdue') {
        matchesQuick = Boolean(t.dueDate && t.dueDate <= "2026-09-09" && t.columnId !== "concluido");
      } else if (quickFilter === 'urgent') {
        matchesQuick = t.priority === "Urgente";
      }

      return matchesSearch && matchesTag && matchesPriority && matchesAssignee && matchesQuick;
    });

    if (viewMode === 'list') {
      list.sort((a, b) => {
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
  }, [tasks, searchQuery, filterTag, filterPriority, filterAssignee, quickFilter, viewMode, sortField, sortDirection, loggedUser.id]);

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
          isSystem: true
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

  const handleBulkDelete = async () => {
    if (!window.confirm(`Tem certeza que deseja excluir ${selectedTaskIds.length} tarefas selecionadas?`)) return;
    const idsToDelete = [...selectedTaskIds];
    setTasks(prev => prev.filter(t => !idsToDelete.includes(t.id)));
    setSelectedTaskIds([]);
    showToast("Excluído", `${idsToDelete.length} tarefas excluídas com sucesso.`, "success");

    for (const id of idsToDelete) {
      fetch(`http://localhost:3000/api/kanban/${id}`, {
        method: "DELETE",
      }).catch(err => console.error(err));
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
        .workspace-bg { background-color: #F7F8F9; height: 100vh; overflow: hidden; display: flex; flex-direction: column; }
        .board-container { display: flex; gap: 1.25rem; overflow-x: auto; padding-bottom: 1rem; flex-grow: 1; align-items: flex-start; padding: 1.5rem; } 
        .board-column { min-width: 320px; width: 320px; background: #f8fafc; border-radius: 12px; display: flex; flex-direction: column; max-height: 100%; border: 1px solid #e2e8f0; }
        .kanban-cards { overflow-y: auto; padding: 0.75rem; flex-grow: 1; min-height: 250px; }
        .task-card { border-radius: 8px; padding: 1rem; margin-bottom: 0.75rem; box-shadow: 0 1px 3px rgba(0,0,0,0.06); transition: all 0.2s ease; border: 1px solid; border-left-width: 4px !important; cursor: pointer; display: flex; flex-direction: column; gap: 0.5rem; }
        .task-card:hover { transform: translateY(-2px); box-shadow: 0 6px 12px -2px rgba(0,0,0,0.1); filter: brightness(0.98); }
        
        .custom-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
        .custom-scroll::-webkit-scrollbar-track { background: transparent; }
        .custom-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        
        .board-container::-webkit-scrollbar { height: 0px; display: none; }
        
        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes slideDownControl { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } }
        .toast-container { position: fixed; bottom: 24px; right: 24px; z-index: 9999; animation: slideInRight 0.3s cubic-bezier(0.25, 0.8, 0.25, 1); }
        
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
        .board-avatar { width: 24px; height: 24px; border-radius: 50%; background-color: #1e293b; color: #ffffff; display: flex; align-items: center; justify-content: center; font-size: 0.65rem; font-weight: bold; border: 2px solid #ffffff; margin-left: -8px; }
        .board-avatar:first-child { margin-left: 0; }
      `}</style>

      {toastMsg && (
        <div className="toast-container">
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
        </div>
      )}

      <div className="workspace-bg custom-scroll">
        <div className="bg-white border-bottom px-4 py-3 flex-shrink-0 z-2 shadow-sm d-flex justify-content-between align-items-center">
          <div>
            <h4 className="fw-bold text-dark mb-1">
              <i className="bi bi-kanban me-2 text-primary"></i>Kanban Operacional
            </h4>
          </div>

          <div className="d-flex align-items-center gap-3">
            <div className="position-relative">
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
                className="form-control shadow-sm ps-5 bg-light rounded-pill border-secondary border-opacity-25"
                placeholder="Buscar tarefas..."
                style={{ width: "250px" }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            <SmartPopover
              isOpen={showFilterDrop}
              onClose={() => setShowFilterDrop(false)}
              matchWidth={false}
              trigger={
                <button
                  className={`btn border fw-bold rounded-pill px-3 transition-all d-flex align-items-center gap-2 ${(filterTag !== "Todas" || filterPriority !== "Todas" || filterAssignee !== "Todos") ? "btn-primary shadow-sm text-white border-primary" : "bg-white text-secondary hover-bg-light border-secondary border-opacity-25"}`}
                  onClick={() => setShowFilterDrop(!showFilterDrop)}
                >
                  <i className={`bi ${(filterTag !== "Todas" || filterPriority !== "Todas" || filterAssignee !== "Todos") ? "bi-funnel-fill" : "bi-funnel"}`}></i>
                  {(filterTag !== "Todas" || filterPriority !== "Todas" || filterAssignee !== "Todos") ? "Filtrado" : "Filtros"}
                </button>
              }
            >
              <div
                className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg pb-3 custom-scroll"
                style={{ width: "300px", maxHeight: "80vh", overflowY: "auto", animation: "slideDownControl 0.2s ease-out" }}
              >
                <div className="px-4 py-3 mb-2 border-bottom border-secondary border-opacity-10 d-flex justify-content-between align-items-center bg-light z-1 position-sticky top-0" style={{ borderTopLeftRadius: '16px', borderTopRightRadius: '16px' }}>
                  <span className="text-dark fw-bold d-flex align-items-center gap-2">
                    <i className="bi bi-sliders"></i> Filtros
                  </span>
                  {(filterTag !== "Todas" || filterPriority !== "Todas" || filterAssignee !== "Todos") && (
                    <span
                      className="badge bg-danger bg-opacity-10 text-danger cursor-pointer hover-bg-danger hover-text-white transition-all border border-danger border-opacity-25"
                      onClick={() => { setFilterTag("Todas"); setFilterPriority("Todas"); setFilterAssignee("Todos"); }}
                    >
                      <i className="bi bi-x-circle me-1"></i> Limpar
                    </span>
                  )}
                </div>

                <div className="px-4">
                  <div className="text-muted fw-bold text-uppercase mb-2 mt-2" style={{ letterSpacing: '0.5px', fontSize: '0.65rem' }}>Categoria</div>
                  <div className="d-flex flex-wrap gap-2 mb-4">
                    {["Todas", "Processo", "Dispositivo", "Melhoria", "Rotina"].map(tag => (
                      <span
                        key={tag}
                        className={`badge cursor-pointer border fw-bold transition-all ${filterTag === tag ? 'bg-primary text-white border-primary shadow-sm' : 'bg-white text-secondary border-secondary border-opacity-25 hover-bg-light'}`}
                        onClick={() => setFilterTag(tag)}
                        style={{ padding: '6px 10px' }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>

                  <div className="text-muted fw-bold text-uppercase mb-2" style={{ letterSpacing: '0.5px', fontSize: '0.65rem' }}>Prioridade / Risco</div>
                  <div className="d-flex flex-wrap gap-2 mb-4">
                    {["Todas", "Baixa", "Média", "Alta", "Urgente"].map(prio => {
                      let badgeClass = 'bg-white text-secondary border-secondary border-opacity-25 hover-bg-light';
                      if (filterPriority === prio) {
                        if (prio === 'Urgente') badgeClass = 'bg-danger text-white border-danger shadow-sm';
                        else if (prio === 'Alta') badgeClass = 'bg-warning text-dark border-warning shadow-sm';
                        else if (prio === 'Média') badgeClass = 'bg-info text-dark border-info shadow-sm';
                        else if (prio === 'Baixa') badgeClass = 'bg-secondary text-white border-secondary shadow-sm';
                      }
                      return (
                        <span
                          key={prio}
                          className={`badge cursor-pointer border fw-bold transition-all ${badgeClass}`}
                          onClick={() => setFilterPriority(prio)}
                          style={{ padding: '6px 10px' }}
                        >
                          {prio}
                        </span>
                      )
                    })}
                  </div>

                  <div className="text-muted fw-bold text-uppercase mb-2" style={{ letterSpacing: '0.5px', fontSize: '0.65rem' }}>Responsável</div>
                  <select
                    className="form-select form-select-sm border-secondary border-opacity-25 shadow-none fw-medium text-dark rounded-3"
                    value={filterAssignee}
                    onChange={e => setFilterAssignee(e.target.value)}
                    style={{ height: '36px' }}
                  >
                    <option value="Todos">Qualquer responsável</option>
                    <option value="Unassigned">Sem atribuição (Órfãs)</option>
                    {allUsers.map(u => (
                      <option key={u.id} value={u.id}>{u.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            </SmartPopover>

            <SmartPopover
              isOpen={showGroupDrop}
              onClose={() => setShowGroupDrop(false)}
              trigger={
                <button
                  className={`btn border fw-bold rounded-pill px-3 transition-all d-flex align-items-center gap-2 ${groupBy !== "column" ? "btn-dark shadow-sm text-white border-dark" : "bg-white text-secondary hover-bg-light border-secondary border-opacity-25"}`}
                  onClick={() => setShowGroupDrop(!showGroupDrop)}
                >
                  <i className="bi bi-collection"></i>
                  {groupBy === "column" ? "Agrupar" : groupBy === "priority" ? "Por Risco" : "Por Prazo"}
                </button>
              }
            >
              <div
                className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg py-2"
                style={{ minWidth: "230px", animation: "slideDownControl 0.2s ease-out" }}
              >
                <div className="px-3 pb-2 mb-2 border-bottom border-secondary border-opacity-10">
                  <span className="text-muted fw-bold text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.65rem' }}>
                    Visualização do Quadro
                  </span>
                </div>

                <div
                  className={`dropdown-item-pill d-flex align-items-center gap-3 mx-2 mb-1 py-2 ${groupBy === "column" ? "bg-primary bg-opacity-10 text-primary fw-bold" : "text-dark hover-bg-light"}`}
                  onClick={() => { setGroupBy("column"); setShowGroupDrop(false); }}
                >
                  <div className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${groupBy === "column" ? "bg-primary text-white" : "bg-light text-muted border"}`} style={{ width: '32px', height: '32px' }}>
                    <i className="bi bi-kanban"></i>
                  </div>
                  <div>
                    <div style={{ lineHeight: '1', fontSize: '0.85rem' }}>Fluxo Padrão</div>
                    <small className={groupBy === "column" ? "text-primary opacity-75" : "text-muted"} style={{ fontSize: '0.65rem' }}>Agrupar por etapa (WIP)</small>
                  </div>
                  {groupBy === "column" && <i className="bi bi-check2 ms-auto fs-5"></i>}
                </div>

                <div
                  className={`dropdown-item-pill d-flex align-items-center gap-3 mx-2 mb-1 py-2 ${groupBy === "priority" ? "bg-dark text-white fw-bold shadow-sm" : "text-dark hover-bg-light"}`}
                  onClick={() => { setGroupBy("priority"); setShowGroupDrop(false); }}
                >
                  <div className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${groupBy === "priority" ? "bg-white text-dark" : "bg-light text-muted border"}`} style={{ width: '32px', height: '32px' }}>
                    <i className="bi bi-flag-fill"></i>
                  </div>
                  <div>
                    <div style={{ lineHeight: '1', fontSize: '0.85rem' }}>Matriz de Risco</div>
                    <small className={groupBy === "priority" ? "text-white opacity-75" : "text-muted"} style={{ fontSize: '0.65rem' }}>Agrupar por gravidade</small>
                  </div>
                  {groupBy === "priority" && <i className="bi bi-check2 ms-auto fs-5"></i>}
                </div>

                <div
                  className={`dropdown-item-pill d-flex align-items-center gap-3 mx-2 py-2 ${groupBy === "dueDate" ? "bg-info text-white fw-bold shadow-sm" : "text-dark hover-bg-light"}`}
                  onClick={() => { setGroupBy("dueDate"); setShowGroupDrop(false); }}
                >
                  <div className={`rounded-circle d-flex align-items-center justify-content-center flex-shrink-0 ${groupBy === "dueDate" ? "bg-white text-info" : "bg-light text-muted border"}`} style={{ width: '32px', height: '32px' }}>
                    <i className="bi bi-calendar-range"></i>
                  </div>
                  <div>
                    <div style={{ lineHeight: '1', fontSize: '0.85rem' }}>Linha do Tempo</div>
                    <small className={groupBy === "dueDate" ? "text-white opacity-75" : "text-muted"} style={{ fontSize: '0.65rem' }}>Agrupar por prazos</small>
                  </div>
                  {groupBy === "dueDate" && <i className="bi bi-check2 ms-auto fs-5"></i>}
                </div>
              </div>
            </SmartPopover>

            <button
              className="btn btn-primary fw-bold shadow-sm rounded-pill px-4 transition-all"
              onClick={() => setShowModalNew(true)}
            >
              <i className="bi bi-plus-lg me-1"></i> Nova Demanda
            </button>
          </div>
        </div>

        <div className="bg-white px-4 pt-3 flex-shrink-0 border-bottom d-flex gap-4">
          <div
            className={`fw-bold transition-all ${viewMode === "list" ? "text-primary border-bottom border-primary border-3" : "text-muted hover-text-dark"}`}
            style={{ cursor: "pointer", paddingBottom: "10px" }}
            onClick={() => setViewMode("list")}
          >
            <i className="bi bi-list-ul me-2"></i>Lista
          </div>
          <div
            className={`fw-bold transition-all ${viewMode === "board" ? "text-primary border-bottom border-primary border-3" : "text-muted hover-text-dark"}`}
            style={{ cursor: "pointer", paddingBottom: "10px" }}
            onClick={() => setViewMode("board")}
          >
            <i className="bi bi-kanban me-2"></i>Quadro Kanban
          </div>
        </div>

        {/* =======================================================
            VIEW: LISTA APRIMORADA (COM CHIPS, BULK, EDIT INLINE, SORT)
        ======================================================= */}
{viewMode === "list" && (
          <div
            className="flex-grow-1 p-4 custom-scroll d-flex flex-column"
            style={{ overflowY: "auto", backgroundColor: "#f8fafc" }}
          >
            {/* =========================================
                1. CHIPS DE FILTRO RÁPIDO E AÇÕES EM MASSA
            ========================================= */}
            <div className="d-flex align-items-center justify-content-between mb-4 flex-wrap gap-3">
              
              {/* Grupo de Filtros Rápidos */}
<div className="d-inline-flex align-items-center p-1 bg-light rounded-pill border border-secondary border-opacity-10 shadow-none">
                <span className="text-secondary fw-bold ms-3 me-3 text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: '0.8px', opacity: 0.7 }}>
                  Visualizar
                </span>
                <div className="d-flex gap-1">
                  {[
                    { id: 'all', label: 'Todas', icon: 'bi-list-task', activeColor: 'text-primary' },
                    { id: 'mine', label: 'Minhas Tarefas', icon: 'bi-person-fill', activeColor: 'text-info' },
                    { id: 'overdue', label: 'Atrasadas / Hoje', icon: 'bi-clock-fill', activeColor: 'text-warning' },
                    { id: 'urgent', label: 'Urgentes', icon: 'bi-flag-fill', activeColor: 'text-danger' },
                  ].map(chip => {
                    const isActive = quickFilter === chip.id;
                    return (
                      <button
                        key={chip.id}
                        className={`btn btn-sm rounded-pill fw-bold transition-all d-flex align-items-center gap-2 px-3 py-1.5 border-0 ${
                          isActive 
                            ? 'bg-white text-dark shadow-sm' 
                            : 'bg-transparent text-muted hover-bg-white hover-text-dark'
                        }`}
                        style={{ fontSize: '0.75rem' }}
                        onClick={() => setQuickFilter(chip.id as any)}
                      >
                        <i className={`bi ${chip.icon} ${isActive ? chip.activeColor : 'opacity-50'}`}></i> 
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {showBulkDeleteConfirm && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 23, 42, 0.6)",
              zIndex: 99999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setShowBulkDeleteConfirm(false)}
          >
            <div
              className="bg-white rounded-4 shadow-lg d-flex flex-column overflow-hidden"
              style={{ width: "90%", maxWidth: "420px", animation: "slideDownControl 0.2s ease-out" }}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Cabeçalho Vermelho de Alerta */}
              <div className="bg-danger bg-opacity-10 px-4 py-3 border-bottom border-danger border-opacity-25 d-flex align-items-center gap-3">
                <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '40px', height: '40px' }}>
                  <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                </div>
                <div>
                  <h5 className="fw-bold text-danger mb-0 fs-5">Exclusão em Massa</h5>
                  <span className="text-danger opacity-75 small fw-bold">Ação irreversível</span>
                </div>
              </div>

              {/* Corpo do Alerta */}
              <div className="p-4">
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

              {/* Rodapé com os Botões de Ação */}
              <div className="bg-light px-4 py-3 border-top d-flex justify-content-end gap-2">
                <button
                  className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light"
                  onClick={() => setShowBulkDeleteConfirm(false)}
                >
                  Cancelar
                </button>
                <button
                  className="btn btn-danger px-4 fw-bold shadow-sm transition-all d-flex align-items-center gap-2"
                  onClick={confirmBulkDelete} // <--- CHAMA A FUNÇÃO QUE DELETA TUDO
                >
                  <i className="bi bi-trash3-fill"></i> Excluir Tudo
                </button>
              </div>
            </div>
          </div>
        )}

              {/* Ações em Massa (Visível apenas quando há itens selecionados) */}
{selectedTaskIds.length > 0 && (
                <div className="d-inline-flex align-items-center p-1 bg-light rounded-pill border border-secondary border-opacity-10 shadow-none animate-fade ms-auto">
                  
                  {/* Agrupamento com gap idêntico ao do Filtro Visualizar */}
                  <div className="d-flex gap-1">
                    
                    {/* Etiqueta de Seleção (Clone exato da "Pílula Ativa") */}
                    <div 
                      className="btn btn-sm rounded-pill fw-bold d-flex align-items-center gap-2 px-3 py-1.5 border-0 bg-white text-dark shadow-sm"
                      style={{ fontSize: '0.75rem', cursor: 'default', pointerEvents: 'none' }}
                    >
                      <i className="bi bi-check-circle-fill text-primary"></i>
                      {selectedTaskIds.length} selecionadas
                    </div>

                    {/* Botão: Mover Etapa */}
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

                    {/* Botão: Prioridade */}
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

                    {/* Divisória sutil alinhada */}
                    <div className="d-flex align-items-center px-1">
                      <div className="vr bg-secondary opacity-25" style={{ height: '16px', width: '1.5px' }}></div>
                    </div>

                    {/* Botão: Excluir */}
                    <button
                      className="btn btn-sm rounded-pill fw-bold transition-all d-flex align-items-center justify-content-center px-3 py-1.5 border-0 bg-transparent text-danger hover-bg-white shadow-none"
                      style={{ fontSize: '0.75rem' }}
                      onClick={handleBulkDeleteClick}
                      title="Excluir selecionadas"
                    >
                      <i className="bi bi-trash3-fill"></i>
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* =========================================
                2. TABELA APRIMORADA (SAAS LOOK)
            ========================================= */}
            <div className="bg-white rounded-4 shadow-sm border border-secondary border-opacity-10 flex-grow-1 overflow-hidden d-flex flex-column">
              <div className="table-responsive flex-grow-1 custom-scroll">
                <table className="table align-middle mb-0" style={{ borderCollapse: 'separate', borderSpacing: 0 }}>
                  
                  {/* CABEÇALHO DA TABELA */}
                  <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                    <tr className="bg-light">
                      <th className="py-3 ps-4 border-bottom border-secondary border-opacity-10" style={{ width: '50px', backgroundColor: '#f8fafc' }}>
                        <input
                          type="checkbox"
                          className="form-check-input cursor-pointer shadow-sm border-secondary border-opacity-50"
                          style={{ width: '18px', height: '18px' }}
                          onChange={handleSelectAllList}
                          checked={filteredTasks.length > 0 && selectedTaskIds.length === filteredTasks.length}
                        />
                      </th>
                      <th
                        className="text-secondary fw-bold text-uppercase py-3 border-bottom border-secondary border-opacity-10 cursor-pointer hover-text-primary transition-all"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.5px', backgroundColor: '#f8fafc' }}
                        onClick={() => handleSortClick('title')}
                      >
                        <div className="d-flex align-items-center gap-1">
                          Tarefa / Escopo {sortField === 'title' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                        </div>
                      </th>
                      <th
                        className="text-secondary fw-bold text-uppercase py-3 border-bottom border-secondary border-opacity-10 cursor-pointer hover-text-primary transition-all"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.5px', width: '180px', backgroundColor: '#f8fafc' }}
                        onClick={() => handleSortClick('status')}
                      >
                        <div className="d-flex align-items-center gap-1">
                          Status {sortField === 'status' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                        </div>
                      </th>
                      <th
                        className="text-secondary fw-bold text-uppercase py-3 border-bottom border-secondary border-opacity-10 cursor-pointer hover-text-primary transition-all"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.5px', width: '150px', backgroundColor: '#f8fafc' }}
                        onClick={() => handleSortClick('priority')}
                      >
                        <div className="d-flex align-items-center gap-1">
                          Prioridade {sortField === 'priority' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                        </div>
                      </th>
                      <th className="text-secondary fw-bold text-uppercase py-3 border-bottom border-secondary border-opacity-10" style={{ fontSize: '0.68rem', letterSpacing: '0.5px', width: '140px', backgroundColor: '#f8fafc' }}>
                        Categoria
                      </th>
                      <th className="text-secondary fw-bold text-uppercase py-3 border-bottom border-secondary border-opacity-10" style={{ fontSize: '0.68rem', letterSpacing: '0.5px', width: '160px', backgroundColor: '#f8fafc' }}>
                        Checklist
                      </th>
                      <th
                        className="text-secondary fw-bold text-uppercase py-3 border-bottom border-secondary border-opacity-10 cursor-pointer hover-text-primary transition-all"
                        style={{ fontSize: '0.68rem', letterSpacing: '0.5px', width: '150px', backgroundColor: '#f8fafc' }}
                        onClick={() => handleSortClick('dueDate')}
                      >
                        <div className="d-flex align-items-center gap-1">
                          Vencimento {sortField === 'dueDate' && <i className={`bi bi-arrow-${sortDirection === 'asc' ? 'up' : 'down'} text-primary`}></i>}
                        </div>
                      </th>
                      <th className="text-secondary fw-bold text-uppercase py-3 pe-4 text-end border-bottom border-secondary border-opacity-10" style={{ fontSize: '0.68rem', letterSpacing: '0.5px', width: '120px', backgroundColor: '#f8fafc' }}>
                        Equipe
                      </th>
                    </tr>
                  </thead>

                  {/* CORPO DA TABELA */}
                  <tbody>
                    {filteredTasks.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-5">
                          <div className="d-flex flex-column align-items-center justify-content-center opacity-50 my-4">
                            <div className="bg-light rounded-circle d-flex justify-content-center align-items-center mb-3" style={{ width: '64px', height: '64px' }}>
                              <i className="bi bi-inbox text-secondary fs-2"></i>
                            </div>
                            <h6 className="fw-bold text-dark mb-1">Nenhuma tarefa encontrada</h6>
                            <span className="text-muted small">Tente ajustar os filtros ou busque por outro termo.</span>
                          </div>
                        </td>
                      </tr>
                    ) : (
                      filteredTasks.map((t) => {
                        const currentColumn = COLUMNS.find((c) => c.id === t.columnId) || COLUMNS[0];
                        const isSelected = selectedTaskIds.includes(t.id);

                        const totalSubtasks = t.subtasks.length;
                        const completedSubtasks = t.subtasks.filter((s) => s.completed).length;
                        const progressPercent = totalSubtasks === 0 ? 0 : Math.round((completedSubtasks / totalSubtasks) * 100);

                        // Lógica de Vencimento
                        const today = new Date();
                        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
                        const isOverdue = t.dueDate && t.dueDate < todayStr && t.columnId !== "concluido";
                        const isDueToday = t.dueDate && t.dueDate === todayStr && t.columnId !== "concluido";

                        return (
                          <tr
                            key={t.id}
                            className="transition-all"
                            style={{ 
                              cursor: "pointer", 
                              backgroundColor: isSelected ? 'rgba(59, 130, 246, 0.03)' : '#fff',
                            }}
                            onMouseEnter={(e) => { if(!isSelected) e.currentTarget.style.backgroundColor = '#f8fafc'; }}
                            onMouseLeave={(e) => { if(!isSelected) e.currentTarget.style.backgroundColor = '#fff'; }}
                            onClick={() => setActiveTask(t)}
                          >
                            {/* CHECKBOX */}
                            <td className="ps-4 py-3 border-bottom border-secondary border-opacity-10" onClick={(e) => e.stopPropagation()}>
                              <input
                                type="checkbox"
                                className="form-check-input cursor-pointer shadow-none border-secondary border-opacity-50"
                                style={{ width: '18px', height: '18px' }}
                                checked={isSelected}
                                onClick={(e) => handleToggleSelectTask(t.id, e)}
                                onChange={() => {}}
                              />
                            </td>

                            {/* TAREFA / ESCOPO */}
                            <td className="py-3 border-bottom border-secondary border-opacity-10">
                              <div className="fw-bold text-dark mb-1" style={{ fontSize: '0.9rem', color: '#1e293b' }}>
                                {t.title}
                              </div>
                              {t.description && (
                                <div className="text-muted text-truncate" style={{ fontSize: '0.75rem', maxWidth: '350px' }}>
                                  {t.description}
                                </div>
                              )}
                            </td>

                            {/* STATUS (INLINE EDIT) */}
                            <td className="border-bottom border-secondary border-opacity-10" onClick={(e) => e.stopPropagation()}>
                              <SmartPopover
                                isOpen={inlineStatusPopId === t.id}
                                onClose={() => setInlineStatusPopId(null)}
                                trigger={
                                  <div
                                    onClick={() => setInlineStatusPopId(inlineStatusPopId === t.id ? null : t.id)}
                                    className="d-inline-block cursor-pointer"
                                  >
                                    <span
                                      className="badge fw-bold d-inline-flex align-items-center gap-2 px-3 py-2 rounded-pill transition-all"
                                      style={{
                                        backgroundColor: `${currentColumn.color}15`,
                                        color: currentColumn.color === '#64748b' ? '#334155' : currentColumn.color,
                                        border: `1px solid ${currentColumn.color}30`,
                                        fontSize: '0.7rem'
                                      }}
                                    >
                                      <div className="rounded-circle shadow-sm" style={{ width: "8px", height: "8px", backgroundColor: currentColumn.color }}></div>
                                      {currentColumn.title} 
                                      <i className="bi bi-chevron-down ms-1 opacity-50" style={{ fontSize: '0.55rem' }}></i>
                                    </span>
                                  </div>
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
                            </td>

                            {/* PRIORIDADE (INLINE EDIT) */}
                            <td className="border-bottom border-secondary border-opacity-10" onClick={(e) => e.stopPropagation()}>
                              <SmartPopover
                                isOpen={inlinePrioPopId === t.id}
                                onClose={() => setInlinePrioPopId(null)}
                                trigger={
                                  <div
                                    onClick={() => setInlinePrioPopId(inlinePrioPopId === t.id ? null : t.id)}
                                    className="d-inline-block cursor-pointer hover-opacity-75 transition-all"
                                  >
                                    {getPriorityBadge(t.priority)}
                                  </div>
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
                            </td>

                            {/* CATEGORIA */}
                            <td className="border-bottom border-secondary border-opacity-10">
                              <span className="badge bg-light text-secondary border border-secondary border-opacity-25 px-2.5 py-1.5 rounded-pill fw-medium" style={{ fontSize: "0.7rem" }}>
                                <i className="bi bi-tag-fill me-1 text-primary opacity-50"></i>
                                {t.tag}
                              </span>
                            </td>

                            {/* CHECKLIST PROGRESS */}
                            <td className="border-bottom border-secondary border-opacity-10">
                              {totalSubtasks === 0 ? (
                                <span className="text-muted opacity-50" style={{ fontSize: '0.75rem' }}>—</span>
                              ) : (
                                <div className="d-flex flex-column gap-1.5" style={{ width: '130px' }}>
                                  <div className="d-flex justify-content-between align-items-center text-muted fw-bold" style={{ fontSize: '0.68rem' }}>
                                    <span className="d-flex align-items-center gap-1">
                                      <i className="bi bi-ui-checks text-secondary"></i> {completedSubtasks}/{totalSubtasks}
                                    </span>
                                    <span className={progressPercent === 100 ? 'text-success' : ''}>{progressPercent}%</span>
                                  </div>
                                  <div className="progress shadow-none bg-secondary bg-opacity-10 overflow-hidden" style={{ height: "4px", borderRadius: "2px" }}>
                                    <div
                                      className={`progress-bar transition-all ${progressPercent === 100 ? 'bg-success' : 'bg-primary'}`}
                                      style={{ width: `${progressPercent}%` }}
                                    ></div>
                                  </div>
                                </div>
                              )}
                            </td>

                            {/* VENCIMENTO */}
                            <td className="border-bottom border-secondary border-opacity-10">
                              <div className="d-flex align-items-center gap-1.5 fw-bold" style={{ fontSize: "0.75rem" }}>
                                {isOverdue ? (
                                  <span className="badge bg-danger bg-opacity-10 text-danger border border-danger border-opacity-25 px-2.5 py-1.5 rounded-pill d-flex align-items-center gap-1.5">
                                    <i className="bi bi-exclamation-triangle-fill"></i> {formatarDataVisual(t.dueDate)}
                                  </span>
                                ) : isDueToday ? (
                                  <span className="badge bg-warning bg-opacity-10 text-dark border border-warning border-opacity-50 px-2.5 py-1.5 rounded-pill d-flex align-items-center gap-1.5">
                                    <i className="bi bi-clock-fill text-warning"></i> Hoje
                                  </span>
                                ) : (
                                  <span className="text-secondary d-flex align-items-center gap-1.5 bg-light px-2.5 py-1.5 rounded-pill border border-secondary border-opacity-10">
                                    <i className="bi bi-calendar2-event text-muted"></i> {t.dueDate ? formatarDataVisual(t.dueDate) : "Sem prazo"}
                                  </span>
                                )}
                              </div>
                            </td>

                            {/* EQUIPE (AVATARS) */}
                            <td className="pe-4 text-end border-bottom border-secondary border-opacity-10">
                              <div className="d-flex align-items-center justify-content-end">
                                {t.assignees.length > 0 ? (
                                  t.assignees.map((user, index) => (
                                    <div
                                      key={user.id}
                                      className="board-avatar shadow-sm border border-2 border-white"
                                      style={{ width: '28px', height: '28px', fontSize: '0.65rem', marginLeft: index > 0 ? '-10px' : '0' }}
                                      title={user.name}
                                    >
                                      {user.initials}
                                    </div>
                                  ))
                                ) : (
                                  <div className="rounded-circle bg-light border border-secondary border-opacity-25 d-flex align-items-center justify-content-center text-muted" style={{ width: "28px", height: "28px" }} title="Não atribuído">
                                    <i className="bi bi-person-dash" style={{ fontSize: "0.8rem" }}></i>
                                  </div>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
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
              cursor: isDraggingBoard ? "grabbing" : "default",
              userSelect: isDraggingBoard ? "none" : "auto" 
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
                const colTasks = filteredTasks.filter((t) => {
                  if (groupBy === "column") return t.columnId === col.id;
                  if (groupBy === "priority") return t.priority === col.id;

                  if (groupBy === "dueDate") {
                    if (!t.dueDate) return col.id === "Sem Prazo";

                    const today = new Date();
                    today.setHours(0, 0, 0, 0);

                    const [year, month, day] = t.dueDate.split("-").map(Number);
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
                });

                const currentWIP = colTasks.length;
                const wipLimit = groupBy === "column" ? col.wipLimit : undefined;
                const isOverloaded = wipLimit && currentWIP >= wipLimit;

                return (
                  <div key={col.id} className="board-column shadow-sm">
                    <div
                      className={`p-3 d-flex justify-content-between align-items-center ${isOverloaded ? "bg-danger bg-opacity-10" : "bg-transparent"}`}
                      style={{
                        borderTopLeftRadius: "12px",
                        borderTopRightRadius: "12px",
                        borderBottom: "1px solid #e2e8f0",
                      }}
                    >
                      <div className="d-flex align-items-center gap-2">
                        <div
                          className="rounded-circle shadow-sm"
                          style={{
                            width: "10px",
                            height: "10px",
                            backgroundColor: col.color,
                          }}
                        ></div>
                        <h6
                          className="fw-bold text-dark mb-0 text-uppercase"
                          style={{ letterSpacing: "0.5px", fontSize: "0.8rem" }}
                        >
                          {col.title}
                        </h6>
                      </div>
                      <span
                        className={`badge ${isOverloaded ? "bg-danger text-white" : "bg-white text-secondary border"} rounded-pill shadow-sm px-2`}
                        title={wipLimit ? `Limite WIP: ${wipLimit}` : ""}
                        style={{ fontSize: "0.7rem" }}
                      >
                        {currentWIP} {wipLimit && `/ ${wipLimit}`}
                      </span>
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
                      {colTasks.map((task) => {
                        const isCritical = task.priority === "Urgente";
                        const completedSubtasks = task.subtasks.filter(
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
                            onClick={() => setActiveTask(task)}
                            onContextMenu={(e) => {
                              e.preventDefault();
                              const menuWidth = 260;
                              const menuHeight = 550;
                              let x = e.clientX;
                              let y = e.clientY;

                              if (x + menuWidth > window.innerWidth) {
                                x = window.innerWidth - menuWidth - 15;
                              }
                              if (y + menuHeight > window.innerHeight) {
                                y = window.innerHeight - menuHeight - 15;
                              }
                              if (y < 15) y = 15;

                              setContextMenu({ mouseX: x, mouseY: y, task: task });
                            }}
                          >
                            <div className="d-flex justify-content-between align-items-start">
                              <span className="badge bg-white text-secondary border border-secondary border-opacity-25 px-2 py-1 fw-bold shadow-sm" style={{ fontSize: "0.65rem", letterSpacing: "0.5px" }}>
                                {task.tag}
                              </span>
                              {groupBy === "column" && getPriorityBadge(task.priority)}
                            </div>

                            <h6 className="card-title fw-bold text-dark mb-0 lh-base mt-2" style={{ fontSize: "0.9rem" }}>
                              {task.title}
                            </h6>

                            <div className="d-flex flex-column gap-2 mt-2 pt-3 border-top border-secondary border-opacity-10">
                              <div className="d-flex align-items-center gap-2">
                                {task.subtasks.length > 0 && (
                                  <SmartPopover
                                    isOpen={activePopover?.taskId === task.id && activePopover?.type === 'checklist'}
                                    onClose={() => setActivePopover(null)}
                                    placement="top-start"
                                    trigger={
                                      <div
                                        className={`cursor-pointer fw-bold d-flex align-items-center gap-1 p-1 px-2 rounded-pill shadow-sm transition-all border ${(activePopover?.taskId === task.id && activePopover?.type === 'checklist') ? 'bg-primary text-white border-primary' : (completedSubtasks === task.subtasks.length ? 'bg-success bg-opacity-10 text-success border-success border-opacity-50' : 'bg-white text-muted hover-bg-light border-secondary border-opacity-25')}`}
                                        style={{ fontSize: "0.7rem" }}
                                        onClick={(e) => {
                                          e.stopPropagation(); e.preventDefault();
                                          setActivePopover(activePopover?.taskId === task.id && activePopover?.type === 'checklist' ? null : { taskId: task.id, type: 'checklist' });
                                        }}
                                      >
                                        <i className={`bi ${completedSubtasks === task.subtasks.length ? 'bi-check-all' : 'bi-ui-checks'}`}></i>
                                        {completedSubtasks}/{task.subtasks.length}
                                      </div>
                                    }
                                  >
                                    <div
                                      className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3"
                                      style={{ width: '320px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default' }}
                                      onClick={e => e.stopPropagation()}
                                      onMouseDown={e => e.stopPropagation()}
                                      onMouseUp={e => e.stopPropagation()}
                                    >
                                      <h6 className="fw-bold text-dark small mb-3 border-bottom pb-2 d-flex align-items-center"><div className="bg-primary bg-opacity-10 text-primary rounded d-flex align-items-center justify-content-center me-2" style={{ width: '24px', height: '24px' }}><i className="bi bi-ui-checks"></i></div> Pendências</h6>
                                      <div className="d-flex flex-column gap-2 custom-scroll" style={{ maxHeight: '220px', overflowY: 'auto', paddingRight: '4px' }}>
                                        {task.subtasks.filter(sub => !sub.completed).length === 0 ? (
                                          <div className="text-center p-3 bg-success bg-opacity-10 rounded-3 border border-success border-opacity-25">
                                            <i className="bi bi-check-circle-fill text-success fs-4 mb-1 d-block"></i>
                                            <span className="text-success fw-bold" style={{ fontSize: '0.75rem' }}>Tudo concluído!</span>
                                          </div>
                                        ) : (
                                          task.subtasks.filter(sub => !sub.completed).map(sub => (
                                            <div
                                              key={sub.id}
                                              className="d-flex flex-column p-2 rounded-3 hover-bg-light transition-all border border-secondary border-opacity-10 cursor-pointer group"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                const updatedTask = { ...task, subtasks: task.subtasks.map(s => s.id === sub.id ? { ...s, completed: true } : s) };
                                                handleUpdateTask(updatedTask);
                                              }}
                                            >
                                              <div className="d-flex align-items-start gap-2">
                                                <i className="bi bi-square text-secondary opacity-50 fs-5 mt-n1 transition-all hover-text-success"></i>
                                                <span className="fw-bold text-dark" style={{ fontSize: '0.80rem', lineHeight: '1.2' }}>{sub.title}</span>
                                              </div>

                                              <div className="d-flex align-items-center gap-3 ms-4 ps-1 mt-1">
                                                {sub.assignee ? (
                                                  <div className="d-flex align-items-center gap-1 text-secondary fw-medium" style={{ fontSize: '0.65rem' }}>
                                                    <div className="rounded-circle d-flex align-items-center justify-content-center text-white" style={{ backgroundColor: '#1e293b', width: '16px', height: '16px', fontSize: '0.5rem' }}>{sub.assignee.initials}</div>
                                                    {sub.assignee.name.split(' ')[0]}
                                                  </div>
                                                ) : (
                                                  <div className="d-flex align-items-center gap-1 text-muted opacity-50 fw-medium" style={{ fontSize: '0.65rem' }}>
                                                    <i className="bi bi-person-dash"></i> Sem dono
                                                  </div>
                                                )}

                                                {sub.priority && sub.priority !== 'Baixa' && (
                                                  <div className="d-flex align-items-center gap-1 fw-bold" style={{ fontSize: '0.65rem', color: getPriorityIconColor(sub.priority) }}>
                                                    <i className="bi bi-flag-fill"></i> {sub.priority}
                                                  </div>
                                                )}
                                              </div>
                                            </div>
                                          ))
                                        )}
                                      </div>
                                    </div>
                                  </SmartPopover>
                                )}

                                <SmartPopover
                                  isOpen={activePopover?.taskId === task.id && activePopover?.type === 'comments'}
                                  onClose={() => { setActivePopover(null); setQuickComment(""); }}
                                  placement="top"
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
                                      style={{ maxHeight: '320px', overflowY: 'auto' }}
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
                                                  <div className="text-secondary" style={{ fontSize: '0.75rem', lineHeight: '1.2' }}>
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
                                                      <img src={c.avatar} alt={c.user} className="rounded-circle" style={{ width: "18px", height: "18px" }} />
                                                      <span className="fw-bold text-dark" style={{ fontSize: "0.75rem" }}>{c.user.split(' ')[0]}</span>
                                                    </div>
                                                    <span className="text-muted" style={{ fontSize: "0.65rem" }}>{c.time}</span>
                                                  </div>
                                                  <div className="text-dark px-1 pb-1" style={{ fontSize: '0.85rem', lineHeight: '1.3' }}>{c.text}</div>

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
                                                  user: loggedUser.name,
                                                  avatar: loggedUser.avatarUrl,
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
                                                user: loggedUser.name,
                                                avatar: loggedUser.avatarUrl,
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
                                    placement="top-end"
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
                                      className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3"
                                      style={{ width: '320px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default' }}
                                      onClick={e => e.stopPropagation()}
                                      onMouseDown={e => e.stopPropagation()}
                                      onMouseUp={e => e.stopPropagation()}
                                    >
                                      <h6 className="fw-bold text-dark small mb-3 border-bottom pb-2 d-flex align-items-center"><div className="bg-primary bg-opacity-10 text-primary rounded d-flex align-items-center justify-content-center me-2" style={{ width: '24px', height: '24px' }}><i className="bi bi-paperclip"></i></div> Arquivos Anexados</h6>
                                      <div className="d-flex flex-column gap-2 custom-scroll" style={{ maxHeight: '240px', overflowY: 'auto', paddingRight: '4px' }}>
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
                                                  alert("Arquivo antigo sem dados. Reanexe para visualizar.");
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

                              <div className="d-flex justify-content-between align-items-center">
                                <div className="d-flex justify-content-between align-items-center mt-1 w-100">
                                  <div className="d-flex align-items-center">
                                    {task.dueDate && (
                                      <span className="fw-bold d-flex align-items-center px-2 py-1 rounded shadow-sm transition-all text-muted bg-white border border-secondary border-opacity-25" style={{ fontSize: "0.65rem" }}>
                                        <i className="bi bi-calendar-event me-1"></i>
                                        {new Date(task.dueDate).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                                      </span>
                                    )}
                                  </div>

                                  <div className="d-flex align-items-center ms-auto">
                                    {task.assignees.length > 0 ? (
                                      task.assignees.map((user) => {
                                        const avatarKey = `${task.id}-${user.id}`;
                                        return (
                                          <div
                                            key={user.id}
                                            className="board-avatar shadow-sm cursor-pointer position-relative transition-all"
                                            onMouseEnter={() => setHoveredAvatar(avatarKey)}
                                            onMouseLeave={() => setHoveredAvatar(null)}
                                          >
                                            {user.initials}

                                            {hoveredAvatar === avatarKey && (
                                              <div
                                                className="position-absolute shadow-lg d-flex align-items-center gap-2"
                                                style={{
                                                  bottom: '135%',
                                                  right: '0',
                                                  backgroundColor: '#0f172a',
                                                  color: '#f8fafc',
                                                  padding: '6px 10px',
                                                  borderRadius: '6px',
                                                  whiteSpace: 'nowrap',
                                                  zIndex: 99999,
                                                  pointerEvents: 'none',
                                                  lineHeight: '1'
                                                }}
                                              >
                                                <img src={user.avatarUrl} alt={user.name} className="rounded-circle border border-secondary border-opacity-50" style={{ width: '16px', height: '16px' }} />
                                                <span className="fw-bold" style={{ fontSize: '0.7rem' }}>{user.name}</span>

                                                <div style={{
                                                  position: 'absolute',
                                                  top: '100%',
                                                  right: '10px',
                                                  borderWidth: '5px',
                                                  borderStyle: 'solid',
                                                  borderColor: '#0f172a transparent transparent transparent'
                                                }}></div>
                                              </div>
                                            )}
                                          </div>
                                        );
                                      })
                                    ) : (
                                      <div className="rounded-circle bg-white border border-secondary border-opacity-25 d-flex align-items-center justify-content-center text-muted shadow-sm" style={{ width: "24px", height: "24px" }} title="Sem responsável">
                                        <i className="bi bi-person" style={{ fontSize: "0.7rem" }}></i>
                                      </div>
                                    )}
                                  </div>
                                </div>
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
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 23, 42, 0.5)",
              zIndex: 1050,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setShowModalNew(false)}
          >
            <div
              className="card border-0 shadow-lg d-flex flex-column"
              style={{
                width: "90%",
                maxWidth: "700px",
                borderRadius: "16px",
                animation: "slideDownControl 0.2s ease-out",
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div
                className="card-header bg-white pt-4 pb-3 px-4 px-md-5 border-bottom d-flex justify-content-between align-items-center"
                style={{
                  borderTopLeftRadius: "16px",
                  borderTopRightRadius: "16px",
                }}
              >
                <div>
                  <h5 className="fw-bold text-dark mb-0 d-flex align-items-center fs-5">
                    <i className="bi bi-plus-circle-fill me-2 text-primary"></i>
                    Nova Demanda Operacional
                  </h5>
                  <div className="text-muted small mt-1">
                    Configure os dados iniciais para a fila do Backlog.
                  </div>
                </div>
                <button
                  className="btn-close"
                  onClick={() => setShowModalNew(false)}
                ></button>
              </div>

              <div
                className="card-body p-4 p-md-5 bg-light custom-scroll"
                style={{ overflowY: "auto", maxHeight: "75vh" }}
              >
                <form id="taskForm" onSubmit={handleCreateTask}>
                  <div className="mb-4">
                    <label
                      className="text-muted fw-bold mb-2 text-uppercase"
                      style={{ fontSize: "0.75rem", letterSpacing: "0.5px" }}
                    >
                      Título da Tarefa
                    </label>
                    <input
                      type="text"
                      className="form-control form-control-lg shadow-sm border border-secondary border-opacity-25 focus-within-border-primary text-dark fw-bold rounded-3"
                      required
                      value={newTask.title}
                      onChange={(e) =>
                        setNewTask({ ...newTask, title: e.target.value })
                      }
                      placeholder="Ex: Adequação de segurança estrutural..."
                      style={{ fontSize: "1.05rem", backgroundColor: "#fff" }}
                    />
                  </div>

                  <div className="row g-4 mb-4">
                    <div className="col-12 col-md-6">
                      <label
                        className="text-muted fw-bold mb-2 text-uppercase"
                        style={{ fontSize: "0.75rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-tags-fill me-1 text-secondary"></i> Categoria
                      </label>
                      <div className="d-flex flex-wrap gap-2">
                        {["Processo", "Dispositivo", "Melhoria", "Rotina"].map(
                          (t) => (
                            <button
                              type="button"
                              key={t}
                              className={`btn btn-sm rounded-pill fw-bold transition-all px-3 ${newTask.tag === t ? "btn-primary shadow-sm" : "btn-outline-secondary border-opacity-50 bg-white text-muted hover-bg-light"}`}
                              onClick={() =>
                                setNewTask({ ...newTask, tag: t as any })
                              }
                            >
                              {t}
                            </button>
                          ),
                        )}
                      </div>
                    </div>

                    <div className="col-12 col-md-6">
                      <label
                        className="text-muted fw-bold mb-2 text-uppercase"
                        style={{ fontSize: "0.75rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-flag-fill me-1 text-secondary"></i> Prioridade
                      </label>
                      <div className="d-flex flex-wrap gap-2">
                        {["Baixa", "Média", "Alta", "Urgente"].map((p) => {
                          const isSelected = newTask.priority === p;
                          const isUrgente = p === "Urgente";
                          return (
                            <button
                              type="button"
                              key={p}
                              className={`btn btn-sm rounded-pill fw-bold transition-all px-3 ${isSelected ? (isUrgente ? "btn-danger shadow-sm" : "btn-dark shadow-sm") : "btn-outline-secondary border-opacity-50 bg-white text-muted hover-bg-light"}`}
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

                    <div className="col-12 col-md-6">
                      <label
                        className="text-muted fw-bold mb-2 text-uppercase"
                        style={{ fontSize: "0.75rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-person-fill me-1 text-secondary"></i> Responsável
                      </label>
                      <SmartPopover
                        isOpen={openNewTaskAssignee}
                        onClose={() => setOpenNewTaskAssignee(false)}
                        trigger={
                          <div
                            className="d-flex align-items-center cursor-pointer p-2 rounded-3 hover-bg-light transition-all border border-secondary border-opacity-25 bg-white shadow-sm"
                            onClick={() =>
                              setOpenNewTaskAssignee(!openNewTaskAssignee)
                            }
                            style={{ minHeight: "40px" }}
                          >
                            {newTask.assigneeId === "" ? (
                              <span className="text-muted small fw-bold">
                                <i className="bi bi-person-plus me-2 text-primary"></i> Atribuir membro...
                              </span>
                            ) : (
                              allUsers
                                .filter((u) => u.id === newTask.assigneeId)
                                .map((u) => (
                                  <div
                                    key={u.id}
                                    className="d-flex align-items-center gap-2"
                                  >
                                    <div
                                      className="rounded-circle d-flex align-items-center justify-content-center text-white shadow-sm"
                                      style={{
                                        backgroundColor: "#1e293b",
                                        width: "24px",
                                        height: "24px",
                                        fontSize: "0.7rem",
                                      }}
                                    >
                                      {u.initials}
                                    </div>
                                    <span className="text-dark fw-bold small">
                                      {u.name}
                                    </span>
                                  </div>
                                ))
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
                              setNewTask({ ...newTask, assigneeId: "" });
                              setOpenNewTaskAssignee(false);
                            }}
                          >
                            <i className="bi bi-dash-circle me-2"></i> Não atribuído
                          </div>
                          {allUsers.map((u) => {
                            const isSelected = newTask.assigneeId === u.id;
                            return (
                              <div
                                key={u.id}
                                className="dropdown-item-pill d-flex align-items-center"
                                onClick={() => {
                                  setNewTask({ ...newTask, assigneeId: u.id });
                                  setOpenNewTaskAssignee(false);
                                }}
                              >
                                <div
                                  className="rounded-circle d-flex align-items-center justify-content-center text-white shadow-sm me-2"
                                  style={{
                                    backgroundColor: "#1e293b",
                                    width: "24px",
                                    height: "24px",
                                    fontSize: "0.7rem",
                                  }}
                                >
                                  {u.initials}
                                </div>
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

                    <div className="col-12 col-md-6">
                      <label
                        className="text-muted fw-bold mb-2 text-uppercase"
                        style={{ fontSize: "0.75rem", letterSpacing: "0.5px" }}
                      >
                        <i className="bi bi-calendar-event-fill me-1 text-secondary"></i> Prazo de Conclusão
                      </label>
                      <SmartPopover
                        isOpen={openNewTaskDatePicker}
                        onClose={() => setOpenNewTaskDatePicker(false)}
                        trigger={
                          <div
                            className="d-flex align-items-center cursor-pointer p-2 rounded-3 hover-bg-light transition-all border border-secondary border-opacity-25 bg-white shadow-sm"
                            onClick={() =>
                              setOpenNewTaskDatePicker(!openNewTaskDatePicker)
                            }
                            style={{ minHeight: "40px" }}
                          >
                            <i className="bi bi-calendar3 text-primary me-2 ms-1"></i>
                            <span
                              className={
                                newTask.dueDate
                                  ? "text-dark fw-bold small"
                                  : "text-muted small fw-bold"
                              }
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

                  <div className="mb-2">
                    <label
                      className="text-muted fw-bold mb-2 text-uppercase"
                      style={{ fontSize: "0.75rem", letterSpacing: "0.5px" }}
                    >
                      <i className="bi bi-justify-left me-1 text-secondary"></i> Descrição (Opcional)
                    </label>
                    <textarea
                      className="form-control shadow-sm border border-secondary border-opacity-25 focus-within-border-primary rounded-3 custom-scroll p-3 text-dark"
                      rows={3}
                      value={newTask.description}
                      onChange={(e) =>
                        setNewTask({ ...newTask, description: e.target.value })
                      }
                      placeholder="Adicione escopo, motivo ou detalhes..."
                      style={{ backgroundColor: "#fff", fontSize: "0.95rem" }}
                    />
                  </div>
                </form>
              </div>

              <div
                className="card-footer bg-white py-3 px-4 px-md-5 d-flex justify-content-end gap-3 border-top"
                style={{
                  borderBottomLeftRadius: "16px",
                  borderBottomRightRadius: "16px",
                }}
              >
                <button
                  type="button"
                  className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light"
                  onClick={() => setShowModalNew(false)}
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  form="taskForm"
                  className="btn btn-primary px-5 fw-bold shadow-sm transition-all"
                >
                  <i className="bi bi-send-fill me-2"></i> Criar Demanda
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTask && (
          <TaskModal
            task={activeTask}
            columns={COLUMNS as any}
            allUsers={allUsers}
            loggedUser={loggedUser}
            onClose={() => setActiveTask(null)}
            onUpdate={handleUpdateTask}
            onDelete={handleDeleteTask}
            showToast={showToast}
            onViewAttachment={setViewingFile}
          />
        )}

        {contextMenu && (
          <div
            style={{ position: "fixed", inset: 0, zIndex: 1060 }}
            onClick={(e) => { e.preventDefault(); setContextMenu(null); }}
            onContextMenu={(e) => { e.preventDefault(); setContextMenu(null); }}
          >
            <div
              className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg d-flex flex-column py-2 custom-scroll"
              style={{
                position: "absolute",
                top: contextMenu.mouseY,
                left: contextMenu.mouseX,
                width: "250px",
                maxHeight: "90vh",
                overflowY: "auto",
                animation: "fadeIn 0.15s ease-out"
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-3 pb-2 mb-1 border-bottom d-flex flex-column">
                <span className="fw-bold text-dark text-truncate" style={{ fontSize: '0.85rem' }}>
                  {contextMenu.task.title}
                </span>
                <span className="text-primary fw-bold" style={{ fontSize: '0.65rem' }}>AÇÕES RÁPIDAS</span>
              </div>

              <div
                className="dropdown-item-pill d-flex align-items-center gap-2 mt-1"
                onClick={() => { setActiveTask(contextMenu.task); setContextMenu(null); }}
              >
                <i className="bi bi-arrows-angle-expand text-muted"></i> Abrir Detalhes da Tarefa
              </div>

              <div
                className="dropdown-item-pill d-flex align-items-center gap-2"
                onClick={() => {
                  const currentUser = loggedUser;
                  const isAssigned = contextMenu.task.assignees.some(a => a.id === currentUser.id);
                  const newAssignees = isAssigned
                    ? contextMenu.task.assignees.filter(a => a.id !== currentUser.id)
                    : [...contextMenu.task.assignees, currentUser];

                  const sysLog: Comment = {
                    id: String(Date.now()), user: currentUser.name, avatar: currentUser.avatarUrl,
                    text: isAssigned ? `removeu a própria atribuição` : `assumiu a tarefa`,
                    time: obterHoraAtual(), isSystem: true
                  };

                  handleUpdateTask({ ...contextMenu.task, assignees: newAssignees, comments: [...contextMenu.task.comments, sysLog] });
                  setContextMenu(null);
                }}
              >
                <i className={`bi ${contextMenu.task.assignees.some(a => a.id === loggedUser.id) ? 'bi-person-dash text-warning' : 'bi-person-add text-primary'}`}></i>
                <span className={contextMenu.task.assignees.some(a => a.id === loggedUser.id) ? 'text-warning fw-bold' : ''}>
                  {contextMenu.task.assignees.some(a => a.id === loggedUser.id) ? 'Deixar Tarefa' : 'Atribuir a Mim'}
                </span>
              </div>

              <hr className="my-1 opacity-10" />

              <div className="px-3 py-1 mt-1 text-muted fw-bold" style={{ fontSize: '0.65rem', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Mover para a etapa
              </div>
              {COLUMNS.map(col => {
                const isCurrent = col.id === contextMenu.task.columnId;
                return (
                  <div
                    key={col.id}
                    className={`dropdown-item-pill d-flex align-items-center gap-2 ${isCurrent ? 'bg-light opacity-50 pe-none' : ''}`}
                    onClick={() => {
                      if (!isCurrent) {
                        if (col.id === "execucao") {
                          const execTasksCount = tasks.filter(t => t.columnId === "execucao").length;
                          const limit = col.wipLimit || 10;
                          if (execTasksCount >= limit) {
                            showToast("Bloqueio de WIP", `A coluna Execução atingiu o limite de ${limit} tarefas.`, "danger");
                            setContextMenu(null);
                            return;
                          }
                        }
                        const sysLog: Comment = {
                          id: String(Date.now()), user: allUsers[0]?.name || 'Usuário Desconhecido', avatar: '',
                          text: `moveu a tarefa para a coluna "${col.title}" pelo Menu Rápido`,
                          time: obterHoraAtual(), isSystem: true
                        };
                        handleUpdateTask({ ...contextMenu.task, columnId: col.id, comments: [...contextMenu.task.comments, sysLog] });
                        setContextMenu(null);
                      }
                    }}
                  >
                    <div className="rounded-circle shadow-sm" style={{ width: '8px', height: '8px', backgroundColor: col.color }}></div>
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
                  const isSelected = contextMenu.task.priority === p;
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
                          handleUpdateTask({ ...contextMenu.task, priority: p as any, comments: [...contextMenu.task.comments, sysLog] });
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
                className="dropdown-item-pill d-flex align-items-center gap-2 mt-1 text-danger hover-text-danger transition-all mx-2"
                style={{ backgroundColor: 'rgba(239, 68, 68, 0.05)' }}
                onClick={() => {
                  setTaskToDelete(contextMenu.task);
                  setContextMenu(null);
                }}
              >
                <i className="bi bi-trash3-fill"></i> Excluir Tarefa
              </div>
            </div>
          </div>
        )}

        {taskToDelete && (
          <div
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 23, 42, 0.6)",
              zIndex: 99999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              backdropFilter: "blur(4px)",
            }}
            onClick={() => setTaskToDelete(null)}
          >
            <div
              className="bg-white rounded-4 shadow-lg d-flex flex-column overflow-hidden"
              style={{ width: "90%", maxWidth: "420px", animation: "slideDownControl 0.2s ease-out" }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bg-danger bg-opacity-10 px-4 py-3 border-bottom border-danger border-opacity-25 d-flex align-items-center gap-3">
                <div className="bg-danger text-white rounded-circle d-flex align-items-center justify-content-center shadow-sm" style={{ width: '40px', height: '40px' }}>
                  <i className="bi bi-exclamation-triangle-fill fs-5"></i>
                </div>
                <div>
                  <h5 className="fw-bold text-danger mb-0 fs-5">Excluir Tarefa</h5>
                  <span className="text-danger opacity-75 small fw-bold">Ação irreversível</span>
                </div>
              </div>

              <div className="p-4">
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

              <div className="bg-light px-4 py-3 border-top d-flex justify-content-end gap-2">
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