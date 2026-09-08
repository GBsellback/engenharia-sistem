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
  { id: "execucao", title: "Execução (Gemba)", color: "#3b82f6", wipLimit: 4 },
  { id: "validacao", title: "Validação", color: "#8b5cf6" },
  { id: "concluido", title: "Concluído", color: "#10b981" },
];

const mockUsers: User[] = [
  {
    id: "u1",
    name: "Gabriel S.",
    initials: "GS",
    avatarUrl:
      "https://ui-avatars.com/api/?name=Gabriel+S&background=1e293b&color=fff",
  },
  {
    id: "u2",
    name: "Ana P.",
    initials: "AP",
    avatarUrl:
      "https://ui-avatars.com/api/?name=Ana+P&background=3b82f6&color=fff",
  },
  {
    id: "u3",
    name: "David Z.",
    initials: "DZ",
    avatarUrl:
      "https://ui-avatars.com/api/?name=David+Z&background=0ea5e9&color=fff",
  },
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
}: {
  task: Task;
  onClose: () => void;
  onUpdate: (updatedTask: Task) => void;
  onDelete: (id: string) => void;
  columns: Column[];
  allUsers: User[];
  showToast: any;
}) => {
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

  const fileInputRef = useRef<HTMLInputElement>(null);
  const subtaskInputRef = useRef<HTMLInputElement>(null);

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
                onUpdate({ ...task, startDate: dateStr });
                setOpenStartDatePicker(false);
              } else {
                onUpdate({ ...task, dueDate: dateStr });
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

  const handleUpdateSubtask = (subId: string, updates: Partial<Subtask>) => {
    onUpdate({
      ...task,
      subtasks: task.subtasks.map((s) =>
        s.id === subId ? { ...s, ...updates } : s,
      ),
    });
  };

  const handleRemoveAttachment = (attId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onUpdate({
      ...task,
      attachments: task.attachments.filter((a) => a.id !== attId),
    });
    showToast("Removido", "Arquivo excluído do projeto.", "success");
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setIsScrolled(e.currentTarget.scrollTop > 80);
  };

  const handleStatusChange = (newColId: string) => {
    const isCritical = task.priority === "Urgente";
    if (newColId === "execucao" && isCritical && !task.approved) {
      showToast(
        "Bloqueio de Qualidade/EHS",
        "Tarefas urgentes exigem aprovação formal antes da execução.",
        "danger",
      );
      setDropdownStatus(false);
      return;
    }
    onUpdate({ ...task, columnId: newColId });
    setDropdownStatus(false);
  };

  const addSubtask = (e: React.KeyboardEvent | React.MouseEvent) => {
    if (("key" in e && e.key === "Enter") || e.type === "click") {
      if (!newSubtask.trim()) return;
      onUpdate({
        ...task,
        subtasks: [
          ...task.subtasks,
          { id: String(Date.now()), title: newSubtask, completed: false },
        ],
      });
      setNewSubtask("");
    }
  };

  const toggleSubtask = (subId: string) => {
    onUpdate({
      ...task,
      subtasks: task.subtasks.map((s) =>
        s.id === subId ? { ...s, completed: !s.completed } : s,
      ),
    });
  };

  const addComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const comment: Comment = {
      id: String(Date.now()),
      user: allUsers[0].name,
      avatar: allUsers[0].avatarUrl,
      text: newComment,
      time: "Agora mesmo",
    };
    onUpdate({ ...task, comments: [...task.comments, comment] });
    setNewComment("");
  };

  const toggleAssignee = (user: User) => {
    const exists = task.assignees.find((a) => a.id === user.id);
    if (exists) {
      onUpdate({
        ...task,
        assignees: task.assignees.filter((a) => a.id !== user.id),
      });
    } else {
      onUpdate({ ...task, assignees: [...task.assignees, user] });
    }
  };

const handleViewAttachment = (att: Attachment) => {
    if (att.url) {
      // Abre o arquivo Base64 de forma segura em um iframe numa nova aba (evita bloqueios do Chrome)
      const win = window.open();
      if (win) {
        win.document.write(`<title>${att.name}</title><iframe src="${att.url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%; position:absolute;" allowfullscreen></iframe>`);
      } else {
        showToast("Aviso", "O navegador bloqueou a nova aba. Permita pop-ups.", "danger");
      }
    } else {
      showToast("Erro", "Este arquivo antigo não possui dados. Anexe-o novamente.", "danger");
    }
  };

//--------------------------------------------------------------------------
 
const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // 1. Prepara o arquivo como um pacote de formulário físico
    const formData = new FormData();
    formData.append("file", file);

    try {
      // 2. Envia para uma rota exclusiva de upload no seu Backend
      // Nota: Não defina o 'Content-Type' manualmente aqui. O fetch faz isso sozinho com FormData.
      const response = await fetch("http://localhost:3000/api/upload", {
        method: "POST",
        body: formData,
      });

      if (!response.ok) throw new Error("Erro no servidor ao salvar arquivo");

      // 3. O Backend deve devolver a URL final de onde ele salvou o arquivo
      const data = await response.json(); 
      // Exemplo esperado de retorno do backend: { url: "http://localhost:3000/uploads/desenho_tecnico.pdf" }

      // 4. Cria o anexo com a URL real e atualiza a tarefa
      const newAtt: Attachment = {
        id: String(Date.now()),
        name: file.name,
        size: (file.size / 1024).toFixed(1) + " KB",
        url: data.url, // O link real gerado pelo servidor!
      };

      // Ao chamar onUpdate, o React já dispara o PUT atualizando a tarefa no banco de dados
      onUpdate({ ...task, attachments: [...task.attachments, newAtt] });
      showToast("Sucesso", "Arquivo salvo no servidor e anexado.", "success");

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

  const getPriorityIconColor = (prio: string) => {
    switch (prio) {
      case "Urgente":
        return "#ef4444";
      case "Alta":
        return "#f59e0b";
      case "Média":
        return "#0ea5e9";
      default:
        return "#94a3b8";
    }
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
        {/* PAINEL PRINCIPAL (ESQUERDA 65%) */}
        <div
          className="d-flex flex-column position-relative border-end bg-white"
          style={{ flex: "65", overflowY: "auto" }}
          onScroll={handleScroll}
        >
          {/* STICKY HEADER */}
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
                    <i className="bi bi-circle-half me-2 text-secondary"></i>{" "}
                    Status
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
                    <i className="bi bi-people-fill me-2 text-secondary"></i>{" "}
                    Responsáveis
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
                    <i className="bi bi-calendar-event me-2 text-secondary"></i>{" "}
                    Prazos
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
                          title="Data de Início"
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
                          title="Data de Vencimento"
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
                    <i className="bi bi-flag-fill me-2 text-secondary"></i>{" "}
                    Prioridade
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
                            onUpdate({ ...task, priority: p as any });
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
                    <i className="bi bi-tags-fill me-2 text-secondary"></i>{" "}
                    Etiqueta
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
                          <span className="text-muted small">
                            Adicionar tag...
                          </span>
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
                              onUpdate({ ...task, tag: t as any });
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
                <i className="bi bi-justify-left me-2 text-primary"></i>{" "}
                Descrição detalhada
              </label>
              <textarea
                className="form-control border border-secondary border-opacity-10 shadow-none p-3 custom-scroll text-dark w-100 rounded-4 bg-light transition-all focus-within-border-primary"
                style={{
                  minHeight: "120px",
                  resize: "vertical",
                  fontSize: "0.95rem",
                }}
                value={task.description}
                onChange={(e) =>
                  onUpdate({ ...task, description: e.target.value })
                }
                placeholder="Qual o escopo desta tarefa? Descreva os detalhes, referências ou o motivo da execução..."
              />
            </div>

            {/* CHECKLIST */}
            <div className="mb-4 bg-white border border-secondary border-opacity-10 rounded-4 p-3 p-md-4 shadow-sm">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <div className="d-flex align-items-center">
                  <i className="bi bi-ui-checks me-2 text-primary fs-5"></i>
                  <h6 className="fw-bold text-dark mb-0">
                    Checklist de Execução
                  </h6>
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
                  <span className="text-muted fw-bold small">
                    {progressPercent}%
                  </span>
                </div>
              )}

              <div className="d-flex flex-column gap-1">
                <div
                  className="d-flex text-muted small border-bottom pb-2 mb-2 px-2 fw-bold text-uppercase"
                  style={{ fontSize: "0.7rem" }}
                >
                  <div style={{ flex: "1" }}>Descrição da Etapa</div>
                  <div style={{ width: "130px", textAlign: "center" }}>
                    Responsável
                  </div>
                  <div style={{ width: "110px", textAlign: "center" }}>
                    Prioridade
                  </div>
                  <div style={{ width: "40px" }}></div>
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
                        placeholder="Descreva a subtarefa..."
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
                          <h6 className="px-3 text-muted small fw-bold mb-2">
                            Atribuir a
                          </h6>
                          {allUsers.map((u) => (
                            <div
                              key={u.id}
                              className="dropdown-item-pill d-flex align-items-center"
                              onClick={() => {
                                handleUpdateSubtask(sub.id, { assignee: u });
                                setOpenSubtaskAssignee(null);
                              }}
                            >
                              <div
                                className="avatar-overlap position-relative ms-0 me-2"
                                style={{
                                  backgroundColor: "#1e293b",
                                  border: "none",
                                }}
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
                                handleUpdateSubtask(sub.id, { priority: p });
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
                      style={{ width: "40px" }}
                      className="d-flex justify-content-center"
                    >
                      <i
                        className="bi bi-trash text-muted cursor-pointer hover-text-danger fs-6 p-1"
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
                  </div>
                ))}

                <div className="d-flex align-items-center gap-3 mt-2 py-2 px-2 bg-light rounded-3 border border-secondary border-opacity-10">
                  <i className="bi bi-plus text-primary fs-5"></i>
                  <input
                    ref={subtaskInputRef}
                    type="text"
                    className="seamless-input border-0 bg-transparent text-dark fw-medium w-100"
                    placeholder="Adicionar novo item ao checklist..."
                    value={newSubtask}
                    onChange={(e) => setNewSubtask(e.target.value)}
                    onKeyDown={addSubtask}
                  />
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

            {/* ANEXOS */}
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
                  {task.attachments.map((att) => (
                    <div className="col-12 col-md-6 col-lg-4" key={att.id}>
                      <div
                        className="bg-light border rounded-3 p-3 d-flex align-items-center shadow-sm position-relative group transition-all hover-bg-white cursor-pointer"
                        onClick={() => handleViewAttachment(att)}
                      >
                        <div
                          className="rounded-circle bg-white shadow-sm d-flex justify-content-center align-items-center me-3 flex-shrink-0"
                          style={{ width: "40px", height: "40px" }}
                        >
                          <i className="bi bi-file-earmark-pdf-fill text-danger fs-5"></i>
                        </div>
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
                          className="btn btn-sm btn-light text-muted position-absolute border shadow-sm rounded-circle d-flex align-items-center justify-content-center hover-text-danger"
                          style={{
                            right: "-8px",
                            top: "-8px",
                            width: "26px",
                            height: "26px",
                            opacity: 0.8,
                          }}
                          onClick={(e) => handleRemoveAttachment(att.id, e)}
                          title="Excluir arquivo"
                        >
                          <i className="bi bi-x"></i>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* COLUNA DIREITA (ACTIVITY) */}
        <div
          className="bg-light d-flex flex-column"
          style={{ flex: "35", minWidth: "320px" }}
        >
          <div className="px-4 py-3 d-flex justify-content-between align-items-center flex-shrink-0 border-bottom bg-light">
            <span className="fw-bold text-dark" style={{ fontSize: "0.95rem" }}>
              Activity
            </span>
          </div>

          <div
            className="flex-grow-1 p-4 custom-scroll"
            style={{ overflowY: "auto" }}
          >
            <div className="activity-feed d-flex flex-column gap-3">
              <div className="d-flex">
                <div className="bullet"></div>
                <div>
                  <span className="text-dark">Sistema</span> criou/atualizou
                  esta tarefa
                  <div className="text-muted small mt-1">Hoje</div>
                </div>
              </div>

              {task.comments.map((c) => (
                <div key={c.id} className="d-flex mt-3">
                  <img
                    src={c.avatar}
                    alt={c.user}
                    className="rounded-circle me-2 mt-1 shadow-sm border border-white"
                    style={{ width: "28px", height: "28px" }}
                  />
                  <div className="w-100">
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <span
                        className="fw-bold text-dark"
                        style={{ fontSize: "0.80rem" }}
                      >
                        {c.user}
                      </span>
                      <span
                        className="text-muted"
                        style={{ fontSize: "0.70rem" }}
                      >
                        {c.time}
                      </span>
                    </div>
                    <div className="bg-white border border-secondary border-opacity-25 rounded-3 p-2 text-dark shadow-sm position-relative">
                      {c.text}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="p-3 bg-white border-top flex-shrink-0">
            <div className="border border-secondary border-opacity-25 rounded-3 p-2 shadow-sm focus-within-border-primary transition-all bg-white">
              <input
                type="text"
                className="form-control border-0 shadow-none px-2 mb-2"
                placeholder="Escreva um comentário..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addComment(e)}
              />
              <div className="d-flex justify-content-between align-items-center px-1">
                <div className="d-flex gap-2 text-muted align-items-center">
                  <button
                    className="btn btn-sm btn-light rounded-circle p-0 d-flex align-items-center justify-content-center"
                    style={{ width: "24px", height: "24px" }}
                  >
                    <i className="bi bi-plus"></i>
                  </button>
                  <span className="badge bg-light text-dark border px-2 py-1 d-flex align-items-center cursor-pointer hover-bg-secondary hover-text-white transition-all">
                    Comentário <i className="bi bi-chevron-down ms-1"></i>
                  </span>
                </div>
                <div className="d-flex gap-2 align-items-center">
                  <button
                    className="btn btn-primary btn-sm px-3 shadow-sm d-flex align-items-center gap-1"
                    onClick={addComment}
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
    </div>
  );
};

// =========================================================================
// 4. COMPONENTE PRINCIPAL KANBAN BOARD
// =========================================================================
export const Kanban = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);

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
  const [groupBy, setGroupBy] = useState<"column" | "priority">("column");
  const [viewMode, setViewMode] = useState<"board" | "list">("board");

  const [showFilterDrop, setShowFilterDrop] = useState(false);
  const [showGroupDrop, setShowGroupDrop] = useState(false);

  // ESTADOS DO NOVO CALENDÁRIO E USUÁRIO (NOVA DEMANDA)
  const [openNewTaskAssignee, setOpenNewTaskAssignee] = useState(false);
  const [openNewTaskDatePicker, setOpenNewTaskDatePicker] = useState(false);
  const [calendarViewNewTask, setCalendarViewNewTask] = useState(new Date());

  const [activePopover, setActivePopover] = useState<{taskId: string, type: 'checklist' | 'comments' | 'attachments'} | null>(null);
  const [quickComment, setQuickComment] = useState("");

  useEffect(() => {
    fetch("http://localhost:3000/api/kanban")
      .then((res) => res.json())
      .then((data) => {
        setTasks(data);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error(err);
        setIsLoading(false);
        showToast(
          "Erro de Conexão",
          "Não foi possível carregar as tarefas do banco de dados.",
          "danger",
        );
      });
  }, []);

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
        const limit = COLUMNS.find((c) => c.id === "execucao")?.wipLimit || 4;
        if (execTasksCount >= limit) {
          showToast(
            "Bloqueio de WIP",
            `A coluna de Execução atingiu o limite de ${limit} tarefas.`,
            "danger",
          );
          return;
        }
      }

      const updatedTask = { ...task, columnId: newColumnId };
      setTasks(tasks.map((t) => (t.id === taskId ? updatedTask : t)));

      try {
        await fetch(`http://localhost:3000/api/kanban/${taskId}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(updatedTask),
        });
      } catch (e) {
        showToast(
          "Erro",
          "Não foi possível salvar o movimento no banco.",
          "danger",
        );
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

    const selectedAssignee = mockUsers.find((u) => u.id === newTask.assigneeId);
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
    setTasks(tasks.filter((t) => t.id !== taskId));
    try {
      await fetch(`http://localhost:3000/api/kanban/${taskId}`, {
        method: "DELETE",
      });
    } catch (e) {
      console.error("Erro no Delete DB", e);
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

// Função para gerar Cores de Fundo e Bordas Suaves para todos os cartões
  const getCardStyle = (task: Task, col: Column) => {
    // 1. Urgente sempre sobrescreve qualquer coluna e fica vermelho vivo
    if (task.priority === "Urgente") {
      return {
        backgroundColor: "#fee2e2", // Vermelho mais forte
        borderColor: "#fca5a5",     
        borderLeftColor: "#ef4444", 
      };
    }

    // 2. Cores sólidas e distintas para cada coluna (tons mais intensos)
    switch (col.color) {
      case "#64748b": // Coluna: Backlog (Cinza)
        return {
          backgroundColor: "#f1f5f9", // Cinza visível
          borderColor: "#cbd5e1",
          borderLeftColor: "#64748b",
        };
      case "#3b82f6": // Coluna: Execução (Azul)
        return {
          backgroundColor: "#dbeafe", // Azul visível
          borderColor: "#93c5fd",
          borderLeftColor: "#3b82f6",
        };
      case "#8b5cf6": // Coluna: Validação (Roxo)
        return {
          backgroundColor: "#f3e8ff", // Roxo visível
          borderColor: "#d8b4fe",
          borderLeftColor: "#8b5cf6",
        };
      case "#10b981": // Coluna: Concluído (Verde)
        return {
          backgroundColor: "#dcfce7", // Verde visível
          borderColor: "#86efac",
          borderLeftColor: "#10b981",
        };
      case "#f59e0b": // Agrupamento: Alta Prioridade (Laranja)
        return {
          backgroundColor: "#fef3c7",
          borderColor: "#fcd34d",
          borderLeftColor: "#f59e0b",
        };
      case "#0ea5e9": // Agrupamento: Média Prioridade (Azul Céu)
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

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      const matchesSearch =
        !searchQuery ||
        t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.description.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = filterTag === "Todas" || t.tag === filterTag;
      return matchesSearch && matchesTag;
    });
  }, [tasks, searchQuery, filterTag]);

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
        
        .custom-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
        .custom-scroll::-webkit-scrollbar-track { background: transparent; }
        .custom-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        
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
              <i className="bi bi-kanban me-2 text-primary"></i>Kanban
              Operacional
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
                  className={`btn border fw-bold rounded-pill px-3 transition-all ${filterTag !== "Todas" ? "btn-primary shadow-sm text-white" : "btn-light text-secondary hover-bg-light"}`}
                  onClick={() => setShowFilterDrop(!showFilterDrop)}
                >
                  <i className="bi bi-funnel me-1"></i>{" "}
                  {filterTag !== "Todas" ? filterTag : "Filtro"}
                </button>
              }
            >
              <div
                className="bg-white border rounded-4 shadow-lg py-2"
                style={{ minWidth: "180px" }}
              >
                <h6 className="px-3 text-muted small fw-bold mb-2">
                  Filtrar por Tag
                </h6>
                {["Todas", "Processo", "Dispositivo", "Melhoria", "Rotina"].map(
                  (tag) => (
                    <div
                      key={tag}
                      className={`dropdown-item-pill d-flex align-items-center ${filterTag === tag ? "selected" : ""}`}
                      onClick={() => {
                        setFilterTag(tag);
                        setShowFilterDrop(false);
                      }}
                    >
                      {tag}{" "}
                      {filterTag === tag && (
                        <i className="bi bi-check-lg ms-auto text-white"></i>
                      )}
                    </div>
                  ),
                )}
              </div>
            </SmartPopover>

            <SmartPopover
              isOpen={showGroupDrop}
              onClose={() => setShowGroupDrop(false)}
              trigger={
                <button
                  className={`btn border fw-bold rounded-pill px-3 transition-all ${groupBy !== "column" ? "btn-primary shadow-sm text-white" : "btn-light text-secondary hover-bg-light"}`}
                  onClick={() => setShowGroupDrop(!showGroupDrop)}
                >
                  <i className="bi bi-collection me-1"></i> Agrupar
                </button>
              }
            >
              <div
                className="bg-white border rounded-4 shadow-lg py-2"
                style={{ minWidth: "220px" }}
              >
                <h6 className="px-3 text-muted small fw-bold mb-2">
                  Agrupar por
                </h6>
                <div
                  className={`dropdown-item-pill d-flex align-items-center ${groupBy === "column" ? "selected" : ""}`}
                  onClick={() => {
                    setGroupBy("column");
                    setShowGroupDrop(false);
                  }}
                >
                  Coluna (Status){" "}
                  {groupBy === "column" && (
                    <i className="bi bi-check-lg ms-auto text-white"></i>
                  )}
                </div>
                <div
                  className={`dropdown-item-pill d-flex align-items-center ${groupBy === "priority" ? "selected" : ""}`}
                  onClick={() => {
                    setGroupBy("priority");
                    setShowGroupDrop(false);
                  }}
                >
                  Prioridade (Risco){" "}
                  {groupBy === "priority" && (
                    <i className="bi bi-check-lg ms-auto text-white"></i>
                  )}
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

        {viewMode === "list" && (
          <div
            className="flex-grow-1 p-4 custom-scroll"
            style={{ overflowY: "auto" }}
          >
            <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
              <table className="table table-hover align-middle mb-0">
                <thead className="bg-light">
                  <tr>
                    <th className="text-muted small fw-bold text-uppercase py-3 ps-4 border-bottom-0">
                      Tarefa
                    </th>
                    <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">
                      Status
                    </th>
                    <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">
                      Prioridade
                    </th>
                    <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">
                      Etiqueta
                    </th>
                    <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">
                      Vencimento
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTasks.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="text-center py-5 text-muted fw-bold"
                      >
                        <i className="bi bi-inbox fs-2 d-block mb-2 opacity-50"></i>
                        Nenhuma tarefa encontrada.
                      </td>
                    </tr>
                  ) : (
                    filteredTasks.map((t) => (
                      <tr
                        key={t.id}
                        style={{ cursor: "pointer" }}
                        onClick={() => setActiveTask(t)}
                      >
                        <td className="ps-4 py-3 fw-bold text-dark">
                          {t.title}
                        </td>
                        <td>
                          <span className="badge bg-light text-secondary border px-3 py-2 rounded-pill">
                            <div
                              className="rounded-circle d-inline-block me-2"
                              style={{
                                width: "8px",
                                height: "8px",
                                backgroundColor: COLUMNS.find(
                                  (c) => c.id === t.columnId,
                                )?.color,
                              }}
                            ></div>
                            {COLUMNS.find((c) => c.id === t.columnId)?.title}
                          </span>
                        </td>
                        <td>{getPriorityBadge(t.priority)}</td>
                        <td className="text-muted fw-bold small">
                          <i className="bi bi-tag-fill text-primary me-2"></i>
                          {t.tag}
                        </td>
                        <td className="fw-bold text-secondary small">
                          {t.dueDate
                            ? new Date(t.dueDate).toLocaleDateString("pt-BR")
                            : "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* =======================================================
            VIEW: QUADRO KANBAN (BOARD)
        ======================================================= */}
        {viewMode === "board" && (
          <div className="board-container custom-scroll">
            {(() => {
              let columnsToRender: any[] = [];
              if (groupBy === "column") {
                columnsToRender = COLUMNS;
              } else {
                columnsToRender = [
                  { id: "Urgente", title: "Urgente", color: "#ef4444" },
                  { id: "Alta", title: "Alta Prioridade", color: "#f59e0b" },
                  { id: "Média", title: "Média Prioridade", color: "#0ea5e9" },
                  { id: "Baixa", title: "Baixa Prioridade", color: "#64748b" },
                ];
              }

              return columnsToRender.map((col) => {
                const colTasks = filteredTasks.filter((t) =>
                  groupBy === "column"
                    ? t.columnId === col.id
                    : t.priority === col.id,
                );
                const currentWIP = colTasks.length;
                const wipLimit =
                  groupBy === "column" ? col.wipLimit : undefined;
                const isOverloaded = wipLimit && currentWIP >= wipLimit;

                return (
                  <div key={col.id} className="board-column shadow-sm">
                    {/* Header da Coluna Integrado ao Fundo */}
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

                    {/* Corpo (Dropzone) */}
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
                        const overdue =
                          task.dueDate &&
                          new Date(task.dueDate).getTime() <
                            new Date().setHours(0, 0, 0, 0);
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
                          >
{/* Linha Superior: Categoria e Prioridade */}
                            <div className="d-flex justify-content-between align-items-start">
                              <span className="badge bg-white text-secondary border border-secondary border-opacity-25 px-2 py-1 fw-bold shadow-sm" style={{ fontSize: "0.65rem", letterSpacing: "0.5px" }}>
                                {task.tag}
                              </span>
                              {groupBy === "column" && getPriorityBadge(task.priority)}
                            </div>

                            {/* Título Principal */}
                            <h6 className="card-title fw-bold text-dark mb-0 lh-base mt-2" style={{ fontSize: "0.9rem" }}>
                              {task.title}
                            </h6>

                            {/* Rodapé: Informações Secundárias e Indicadores */}
                            <div className="d-flex flex-column gap-2 mt-2 pt-3 border-top border-secondary border-opacity-10">
                              
{/* 1. Linha de Indicadores Interativos (Anti-Bubbling e Pendências) */}
                              <div className="d-flex align-items-center gap-2">
                                
{/* POPOVER: CHECKLIST (SÓ PENDÊNCIAS COM DETALHES) */}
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
                                      /* Bloqueio correto: Deixa o clique interno funcionar, mas não vaza pro Card */
                                      onClick={e => e.stopPropagation()}
                                      onMouseDown={e => e.stopPropagation()}
                                      onMouseUp={e => e.stopPropagation()}
                                    >
                                      <h6 className="fw-bold text-dark small mb-3 border-bottom pb-2 d-flex align-items-center"><div className="bg-primary bg-opacity-10 text-primary rounded d-flex align-items-center justify-content-center me-2" style={{width: '24px', height: '24px'}}><i className="bi bi-ui-checks"></i></div> Pendências</h6>
                                      <div className="d-flex flex-column gap-2 custom-scroll" style={{maxHeight: '220px', overflowY: 'auto', paddingRight: '4px'}}>
                                        
                                        {/* Renderiza apenas os itens NÃO concluídos */}
                                        {task.subtasks.filter(sub => !sub.completed).length === 0 ? (
                                          <div className="text-center p-3 bg-success bg-opacity-10 rounded-3 border border-success border-opacity-25">
                                            <i className="bi bi-check-circle-fill text-success fs-4 mb-1 d-block"></i>
                                            <span className="text-success fw-bold" style={{fontSize: '0.75rem'}}>Tudo concluído!</span>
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
                                              {/* Checkbox e Título */}
                                              <div className="d-flex align-items-start gap-2">
                                                <i className="bi bi-square text-secondary opacity-50 fs-5 mt-n1 transition-all hover-text-success"></i>
                                                <span className="fw-bold text-dark" style={{fontSize: '0.80rem', lineHeight: '1.2'}}>{sub.title}</span>
                                              </div>
                                              
                                              {/* Nova Linha: Responsável e Criticidade */}
                                              <div className="d-flex align-items-center gap-3 ms-4 ps-1 mt-1">
                                                
                                                {/* Responsável da Subtarefa */}
                                                {sub.assignee ? (
                                                  <div className="d-flex align-items-center gap-1 text-secondary fw-medium" style={{fontSize: '0.65rem'}} title="Responsável">
                                                    <div className="rounded-circle d-flex align-items-center justify-content-center text-white" style={{backgroundColor: '#1e293b', width: '16px', height: '16px', fontSize: '0.5rem'}}>{sub.assignee.initials}</div>
                                                    {sub.assignee.name.split(' ')[0]}
                                                  </div>
                                                ) : (
                                                  <div className="d-flex align-items-center gap-1 text-muted opacity-50 fw-medium" style={{fontSize: '0.65rem'}}>
                                                    <i className="bi bi-person-dash"></i> Sem dono
                                                  </div>
                                                )}

                                                {/* Prioridade da Subtarefa */}
                                                {sub.priority && sub.priority !== 'Baixa' && (
                                                  <div className="d-flex align-items-center gap-1 fw-bold" style={{fontSize: '0.65rem', color: getPriorityIconColor(sub.priority)}} title="Prioridade">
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
                                
{/* POPOVER: COMENTÁRIOS (LEITURA E ESCRITA RÁPIDA) */}
                                <SmartPopover
                                  isOpen={activePopover?.taskId === task.id && activePopover?.type === 'comments'}
                                  onClose={() => { setActivePopover(null); setQuickComment(""); }}
                                  placement="top"
                                  trigger={
                                    <div 
                                      className={`cursor-pointer fw-bold d-flex align-items-center gap-1 p-1 px-2 rounded-pill shadow-sm transition-all border ${(activePopover?.taskId === task.id && activePopover?.type === 'comments') ? 'bg-primary text-white border-primary' : (task.comments.length > 0 ? 'bg-white text-primary border-primary border-opacity-25' : 'bg-white text-muted hover-bg-light border-secondary border-opacity-25')}`} 
                                      style={{ fontSize: "0.7rem" }} 
                                      onClick={(e) => { 
                                        e.stopPropagation(); e.preventDefault(); 
                                        if (activePopover?.taskId === task.id && activePopover?.type === 'comments') {
                                          setActivePopover(null);
                                        } else {
                                          setActivePopover({ taskId: task.id, type: 'comments' });
                                          setQuickComment("");
                                        }
                                      }}
                                    >
                                      <i className={`bi ${task.comments.length > 0 ? 'bi-chat-fill' : 'bi-chat-text'}`}></i> {task.comments.length}
                                    </div>
                                  }
                                >
                                  <div 
                                    className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg d-flex flex-column overflow-hidden" 
                                    style={{ width: '340px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default' }} 
                                    /* CORREÇÃO: Usando a trava simples que deixa os botões internos funcionarem! */
                                    onClick={e => e.stopPropagation()}
                                    onMouseDown={e => e.stopPropagation()}
                                    onMouseUp={e => e.stopPropagation()}
                                  >
                                    {/* Cabeçalho do Popover */}
                                    <div className="bg-light px-3 py-2 border-bottom d-flex align-items-center justify-content-between">
                                      <h6 className="fw-bold text-dark small mb-0 d-flex align-items-center">
                                        <i className="bi bi-chat-text text-primary me-2"></i> Diário da Tarefa
                                      </h6>
                                    </div>
                                    
                                    {/* Corpo (Mensagens) */}
<div 
                                      className="d-flex flex-column-reverse gap-3 p-3 custom-scroll bg-white" 
                                      style={{maxHeight: '250px', overflowY: 'auto'}}
                                    >
                                      {task.comments.length === 0 ? (
                                        <div className="text-center text-muted small py-4 opacity-75">
                                          <i className="bi bi-chat-dots fs-3 d-block mb-1"></i>
                                          Nenhuma atualização ainda.
                                        </div>
                                      ) : (
                                        task.comments.slice().reverse().map(c => (
                                          <div key={c.id} className="d-flex gap-2">
                                            <div className="rounded-circle bg-dark text-white d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" style={{ width: '28px', height: '28px', fontSize: '0.65rem', fontWeight: 'bold' }}>
                                              {c.user.substring(0, 2).toUpperCase()}
                                            </div>
                                            <div className="bg-light p-2 px-3 rounded-3 border border-secondary border-opacity-10 w-100 position-relative" style={{ borderTopLeftRadius: 0 }}>
                                              <div className="d-flex justify-content-between align-items-center mb-1">
                                                <span className="fw-bold text-dark" style={{fontSize: '0.75rem'}}>{c.user.split(' ')[0]}</span>
                                                <span className="text-muted" style={{fontSize: '0.65rem'}}>{c.time}</span>
                                              </div>
                                              <div className="text-secondary lh-sm" style={{fontSize: '0.8rem'}}>{c.text}</div>
                                            </div>
                                          </div>
                                        ))
                                      )}
                                    </div>

                                    {/* Rodapé (Input de Envio Rápido) */}
                                    <div className="p-2 border-top bg-light">
                                      <div className="d-flex gap-2">
                                        <input 
                                          type="text" 
                                          className="form-control form-control-sm border-secondary border-opacity-25 shadow-none focus-within-border-primary" 
                                          placeholder="Escreva uma atualização..." 
                                          value={quickComment}
                                          onChange={(e) => setQuickComment(e.target.value)}
                                          onKeyDown={(e) => {
                                            e.stopPropagation();
                                            // Lógica explícita para a tecla ENTER
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              if (!quickComment.trim()) return;
                                              const newCommentObj: Comment = {
                                                id: String(Date.now()),
                                                user: mockUsers[0].name, 
                                                avatar: mockUsers[0].avatarUrl,
                                                text: quickComment,
                                                time: "Agora mesmo"
                                              };
                                              handleUpdateTask({ ...task, comments: [...task.comments, newCommentObj] });
                                              setQuickComment("");
                                            }
                                          }}
                                          style={{ fontSize: '0.8rem', borderRadius: '20px', paddingLeft: '12px' }}
                                        />
                                        <button 
                                          type="button" 
                                          className="btn btn-primary btn-sm rounded-circle d-flex align-items-center justify-content-center shadow-sm flex-shrink-0" 
                                          disabled={!quickComment.trim()}
                                          onClick={(e) => {
                                            // Lógica explícita para o BOTÃO DE ENVIAR
                                            e.preventDefault(); e.stopPropagation();
                                            if (!quickComment.trim()) return;
                                            const newCommentObj: Comment = {
                                              id: String(Date.now()),
                                              user: mockUsers[0].name, 
                                              avatar: mockUsers[0].avatarUrl,
                                              text: quickComment,
                                              time: "Agora mesmo"
                                            };
                                            handleUpdateTask({ ...task, comments: [...task.comments, newCommentObj] });
                                            setQuickComment("");
                                          }}
                                          style={{ width: '32px', height: '32px' }}
                                        >
                                          <i className="bi bi-send-fill" style={{ fontSize: '0.8rem', marginLeft: '-2px' }}></i>
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                </SmartPopover>

                                {/* POPOVER: ANEXOS RÁPIDOS */}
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
                                      style={{ width: '280px', zIndex: 1100, animation: 'slideDownControl 0.2s ease-out', cursor: 'default' }} 
                                      /* BLOQUEIO ABSOLUTO DE BUBBLING */
                                      onClickCapture={e => { e.stopPropagation(); e.preventDefault(); }}
                                      onMouseDownCapture={e => e.stopPropagation()}
                                      onMouseUpCapture={e => e.stopPropagation()}
                                    >
                                      <h6 className="fw-bold text-dark small mb-3 border-bottom pb-2 d-flex align-items-center"><div className="bg-primary bg-opacity-10 text-primary rounded d-flex align-items-center justify-content-center me-2" style={{width: '24px', height: '24px'}}><i className="bi bi-paperclip"></i></div> Arquivos Anexados</h6>
                                      <div className="d-flex flex-column gap-2 custom-scroll" style={{maxHeight: '180px', overflowY: 'auto', paddingRight: '4px'}}>
                                        {task.attachments.map(att => (
                                          <div 
                                            key={att.id} 
                                            className="d-flex align-items-center gap-3 p-2 rounded-3 hover-bg-light transition-all border border-transparent hover-border-secondary cursor-pointer" 
                                            onClick={(e) => { 
  e.stopPropagation(); e.preventDefault(); 
  if (att.url) {
    const win = window.open();
    if (win) {
      win.document.write(`<title>${att.name}</title><iframe src="${att.url}" frameborder="0" style="border:0; top:0px; left:0px; bottom:0px; right:0px; width:100%; height:100%; position:absolute;" allowfullscreen></iframe>`);
    }
  } else {
    alert("Arquivo antigo sem dados. Reanexe para visualizar.");
  }
}}
                                          >
                                            <div className="bg-danger bg-opacity-10 text-danger rounded d-flex align-items-center justify-content-center flex-shrink-0" style={{ width: '32px', height: '32px' }}>
                                              <i className="bi bi-file-earmark-pdf-fill fs-6"></i>
                                            </div>
                                            <div className="overflow-hidden">
                                              <div className="text-dark fw-bold text-truncate" style={{fontSize: '0.8rem'}} title={att.name}>{att.name}</div>
                                              <div className="text-muted" style={{fontSize: '0.7rem'}}>{att.size}</div>
                                            </div>
                                          </div>
                                        ))}
                                      </div>
                                    </div>
                                  </SmartPopover>
                                )}
                              </div>

                              {/* 2. Linha de Prazos e Responsáveis */}
                              <div className="d-flex justify-content-between align-items-center">
                                {/* Prazos */}
                                <div className="d-flex align-items-center">
                                  {task.dueDate ? (
                                    <span className={`fw-bold d-flex align-items-center px-2 py-1 rounded shadow-sm transition-all ${overdue ? "text-danger bg-white border border-danger border-opacity-25" : "text-muted bg-white border border-secondary border-opacity-25"}`} style={{ fontSize: "0.65rem" }}>
                                      <i className={`bi ${overdue ? "bi-exclamation-circle-fill" : "bi-calendar-event"} me-1`}></i>
                                      {new Date(task.dueDate).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" })}
                                    </span>
                                  ) : (
                                    <span className="text-muted opacity-50 fw-bold" style={{ fontSize: "0.65rem" }}>Sem prazo</span>
                                  )}
                                </div>

                                {/* Responsáveis */}
                                <div className="d-flex align-items-center">
                                  {task.assignees.length > 0 ? (
                                    task.assignees.map((user) => (
                                      <div key={user.id} className="board-avatar shadow-sm" title={user.name}>
                                        {user.initials}
                                      </div>
                                    ))
                                  ) : (
                                    <div className="rounded-circle bg-white border border-secondary border-opacity-25 d-flex align-items-center justify-content-center text-muted shadow-sm" style={{ width: "24px", height: "24px" }} title="Sem responsável">
                                      <i className="bi bi-person" style={{ fontSize: "0.7rem" }}></i>
                                    </div>
                                  )}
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

        {/* MODAL DE CRIAÇÃO (MODERNO E COMPLETO) */}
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
                        <i className="bi bi-tags-fill me-1 text-secondary"></i>{" "}
                        Categoria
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
                        <i className="bi bi-flag-fill me-1 text-secondary"></i>{" "}
                        Prioridade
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
                        <i className="bi bi-person-fill me-1 text-secondary"></i>{" "}
                        Responsável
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
                                <i className="bi bi-person-plus me-2 text-primary"></i>{" "}
                                Atribuir membro...
                              </span>
                            ) : (
                              mockUsers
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
                            <i className="bi bi-dash-circle me-2"></i> Não
                            atribuído
                          </div>
                          {mockUsers.map((u) => {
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
                        <i className="bi bi-calendar-event-fill me-1 text-secondary"></i>{" "}
                        Prazo de Conclusão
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
                      <i className="bi bi-justify-left me-1 text-secondary"></i>{" "}
                      Descrição (Opcional)
                    </label>
                    <textarea
                      className="form-control shadow-sm border border-secondary border-opacity-25 focus-within-border-primary rounded-3 custom-scroll p-3 text-dark"
                      rows={3}
                      value={newTask.description}
                      onChange={(e) =>
                        setNewTask({ ...newTask, description: e.target.value })
                      }
                      placeholder="Adicione escopo, motivo ou detalhes adicionais (pode ser preenchido depois)..."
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

        {/* MODAL PRINCIPAL DE EDIÇÃO DA TAREFA */}
        {activeTask && (
          <TaskModal
            task={activeTask}
            columns={COLUMNS as any}
            allUsers={mockUsers}
            onClose={() => setActiveTask(null)}
            onUpdate={handleUpdateTask}
            onDelete={handleDeleteTask}
            showToast={showToast}
          />
        )}
      </div>
    </>
  );
};
