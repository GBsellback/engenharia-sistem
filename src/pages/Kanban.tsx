import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useFloating, autoUpdate, offset, flip, shift, size, useDismiss, useInteractions } from '@floating-ui/react';

// =========================================================================
// 1. INFRAESTRUTURA: SMART POPOVER (PORTAL + DISMISS + FLOATING UI)
// =========================================================================
const SmartPopover = ({ isOpen, onClose, trigger, children, matchWidth = false, placement = 'bottom-start' }: { isOpen: boolean, onClose: () => void, trigger: React.ReactNode, children: React.ReactNode, matchWidth?: boolean, placement?: any }) => {
  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: (open) => { if (!open) onClose(); },
    placement: placement,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ fallbackPlacements: ['top-start', 'top-end', 'bottom-end', 'top'], padding: 16 }),
      shift({ padding: 16 }),
      matchWidth ? size({
        apply({ rects, elements }) {
          Object.assign(elements.floating.style, { width: `${rects.reference.width}px` });
        },
      }) : undefined,
    ].filter(Boolean) as any,
  });

  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  return (
    <>
      <div ref={refs.setReference} {...getReferenceProps()} className={matchWidth ? "w-100" : ""}>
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

// =========================================================================
// 2. TIPAGENS (INTERFACES E TYPES)
// =========================================================================
export interface User { id: string; name: string; avatarUrl: string; initials: string; }
export interface Tag { id: string; label: string; color: string; }
export interface Subtask { id: string; title: string; completed: boolean; assignee?: User; priority?: string; }
export interface Comment { id: string; user: string; avatar: string; text: string; time: string; }
export interface Attachment { id: string; name: string; size: string; }
export interface Column { id: string; title: string; color: string; wipLimit?: number; }

export interface Task {
  id: string;
  title: string;
  description: string;
  columnId: string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'Crítica (Safety)';
  tag: 'Lean' | 'Segurança' | 'Qualidade' | 'Processo';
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
  { id: 'backlog', title: 'Backlog (Fila)', color: '#64748b' },
  { id: 'execucao', title: 'Execução (Gemba)', color: '#3b82f6', wipLimit: 4 },
  { id: 'validacao', title: 'Validação', color: '#8b5cf6' },
  { id: 'concluido', title: 'Concluído', color: '#10b981' },
];

const mockUsers: User[] = [
  { id: 'u1', name: 'Gabriel S.', initials: 'GS', avatarUrl: 'https://ui-avatars.com/api/?name=Gabriel+S&background=1e293b&color=fff' },
  { id: 'u2', name: 'Ana P.', initials: 'AP', avatarUrl: 'https://ui-avatars.com/api/?name=Ana+P&background=3b82f6&color=fff' },
  { id: 'u3', name: 'David Z.', initials: 'DZ', avatarUrl: 'https://ui-avatars.com/api/?name=David+Z&background=0ea5e9&color=fff' },
];

// =========================================================================
// 3. COMPONENTE MODAL DE DETALHES
// =========================================================================
const TaskModal = ({ task, onClose, onUpdate, onDelete, columns, allUsers, showToast }: { task: Task, onClose: () => void, onUpdate: (updatedTask: Task) => void, onDelete: (id: string) => void, columns: Column[], allUsers: User[], showToast: any }) => {
  const [dropdownStatus, setDropdownStatus] = useState(false);
  const [dropdownAssignee, setDropdownAssignee] = useState(false);
  const [dropdownPriority, setDropdownPriority] = useState(false);
  
  const [newSubtask, setNewSubtask] = useState('');
  const [newComment, setNewComment] = useState('');
  const [isFullScreen, setIsFullScreen] = useState(true);
  
  const [showClosedSubtasks, setShowClosedSubtasks] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const openSubtasks = task.subtasks.filter(s => !s.completed);
  const closedSubtasks = task.subtasks.filter(s => s.completed);
  const progressPercent = task.subtasks.length === 0 ? 0 : Math.round((closedSubtasks.length / task.subtasks.length) * 100);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    setIsScrolled(e.currentTarget.scrollTop > 80);
  };

  const handleStatusChange = (newColId: string) => {
    const isCritical = task.priority === 'Crítica (Safety)';
    if (newColId === 'execucao' && isCritical && !task.approved) {
      showToast("Bloqueio de Qualidade/EHS", "Tarefas críticas exigem aprovação formal antes da execução.", "danger");
      setDropdownStatus(false);
      return;
    }
    onUpdate({ ...task, columnId: newColId });
    setDropdownStatus(false);
  };

  const addSubtask = (e: React.KeyboardEvent | React.MouseEvent) => {
    if (('key' in e && e.key === 'Enter') || e.type === 'click') {
      if (!newSubtask.trim()) return;
      onUpdate({ ...task, subtasks: [...task.subtasks, { id: String(Date.now()), title: newSubtask, completed: false }] });
      setNewSubtask('');
    }
  };

  const toggleSubtask = (subId: string) => {
    onUpdate({ ...task, subtasks: task.subtasks.map(s => s.id === subId ? { ...s, completed: !s.completed } : s) });
  };

  const addComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim()) return;
    const comment: Comment = { id: String(Date.now()), user: allUsers[0].name, avatar: allUsers[0].avatarUrl, text: newComment, time: 'Agora mesmo' };
    onUpdate({ ...task, comments: [...task.comments, comment] });
    setNewComment('');
  };

  const toggleAssignee = (user: User) => {
    const exists = task.assignees.find(a => a.id === user.id);
    if (exists) {
      onUpdate({ ...task, assignees: task.assignees.filter(a => a.id !== user.id) });
    } else {
      onUpdate({ ...task, assignees: [...task.assignees, user] });
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const newAtt: Attachment = { id: String(Date.now()), name: file.name, size: (file.size / 1024).toFixed(1) + ' KB' };
      onUpdate({ ...task, attachments: [...task.attachments, newAtt] });
      showToast("Sucesso", "Arquivo anexado.", "success");
    }
  };

  const getStatusVisuals = (colId: string) => {
    const col = columns.find(c => c.id === colId);
    if (!col) return { title: 'Desconhecido', bg: '#e2e8f0', color: '#64748b' };
    return { title: col.title, bg: col.color, color: '#fff' };
  };

  const getPriorityIconColor = (prio: string) => {
    switch (prio) {
      case 'Crítica (Safety)': return '#ef4444';
      case 'Alta': return '#f59e0b';
      case 'Média': return '#0ea5e9';
      default: return '#94a3b8';
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15, 23, 42, 0.4)', zIndex: 1050, display: 'flex', justifyContent: 'center', alignItems: 'center', backdropFilter: 'blur(3px)' }} onClick={onClose}>
      
      <style>{`
        .task-modal-bg { background-color: #ffffff; }
        .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 0.5rem 1rem; margin-bottom: 2rem; }
        .meta-row { display: flex; align-items: center; padding: 0.25rem 0; min-height: 36px; }
        .meta-label { width: 130px; display: flex; align-items: center; color: #64748b; font-size: 0.85rem; font-weight: 500; }
        .meta-value { flex-grow: 1; display: flex; align-items: center; color: #1e293b; font-size: 0.9rem; }
        
        .seamless-input { border: 1px solid transparent; background: transparent; padding: 4px 8px; border-radius: 6px; transition: all 0.2s; width: 100%; outline: none; }
        .seamless-input:hover { border-color: #e2e8f0; background: #f8fafc; }
        .seamless-input:focus { border-color: #3b82f6; background: #fff; box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1); }
        
        .clickup-status-btn { display: inline-flex; align-items: center; padding: 4px 12px; border-radius: 4px; font-weight: 700; font-size: 0.75rem; text-transform: uppercase; cursor: pointer; border: none; }
        
        .avatar-overlap { width: 26px; height: 26px; border-radius: 50%; border: 2px solid #fff; margin-left: -8px; display: flex; align-items: center; justify-content: center; font-size: 0.7rem; font-weight: bold; color: #fff; }
        .avatar-overlap:first-child { margin-left: 0; }
        
        .activity-feed { font-size: 0.85rem; color: #64748b; }
        .activity-feed .bullet { width: 6px; height: 6px; background-color: #cbd5e1; border-radius: 50%; margin-right: 12px; margin-top: 6px; flex-shrink: 0; }
        
        .subtask-row { display: flex; align-items: center; padding: 0.5rem 0; border-bottom: 1px solid #f1f5f9; }
        .subtask-row:last-child { border-bottom: none; }
      `}</style>

      <div className={`task-modal-bg shadow-lg d-flex flex-row overflow-hidden ${isFullScreen ? 'rounded-4' : 'rounded-4'}`} style={{ width: isFullScreen ? '95%' : '85%', maxWidth: '1400px', height: '95vh', animation: 'slideDownControl 0.2s' }} onClick={e => e.stopPropagation()}>
        
        {/* ==========================================
            PAINEL PRINCIPAL (ESQUERDA 65%)
        ========================================== */}
        <div className="d-flex flex-column position-relative border-end bg-white" style={{ flex: '65', overflowY: 'auto' }} onScroll={handleScroll}>
          
          {/* STICKY HEADER */}
          <div className={`position-sticky top-0 bg-white border-bottom shadow-sm px-4 py-2 d-flex justify-content-between align-items-center transition-all`} style={{ zIndex: 50, opacity: isScrolled ? 1 : 0, pointerEvents: isScrolled ? 'auto' : 'none' }}>
            <div className="d-flex align-items-center gap-2 overflow-hidden">
               <div className="rounded-circle shadow-sm" style={{ width: '12px', height: '12px', backgroundColor: getStatusVisuals(task.columnId).bg }}></div>
               <span className="fw-bold text-dark text-truncate" style={{ maxWidth: '400px', fontSize: '0.9rem' }}>{task.title}</span>
            </div>
            <div className="d-flex align-items-center">
              {task.assignees.map(u => (
                 <div key={u.id} className="avatar-overlap shadow-sm" style={{ backgroundColor: '#1e293b', width: '22px', height: '22px', fontSize: '0.6rem' }} title={u.name}>{u.initials}</div>
              ))}
            </div>
          </div>

          <div className="p-4 pt-3 pb-5">
            <div className="d-flex justify-content-between align-items-center mb-4 text-muted small">
              <div className="d-flex align-items-center">
                <i className="bi bi-record-circle me-2 text-primary"></i> <span className="fw-medium">Tarefa</span> <i className="bi bi-chevron-down ms-1 cursor-pointer hover-bg-light rounded px-1"></i>
              </div>
            </div>

            <textarea 
              className="form-control border-0 shadow-none px-0 mb-4 fw-bold text-dark w-100" 
              style={{ fontSize: '1.75rem', resize: 'none', overflow: 'hidden', lineHeight: '1.2' }} 
              value={task.title} 
              onChange={e => {
                e.target.style.height = 'auto';
                e.target.style.height = e.target.scrollHeight + 'px';
                onUpdate({...task, title: e.target.value});
              }}
              rows={2}
            />

            <div className="meta-grid">
              <div className="meta-row">
                <div className="meta-label"><i className="bi bi-record-circle me-2"></i> Status</div>
                <div className="meta-value">
                  <SmartPopover isOpen={dropdownStatus} onClose={() => setDropdownStatus(false)} trigger={
                    <button 
                      className="clickup-status-btn shadow-sm" 
                      style={{ backgroundColor: getStatusVisuals(task.columnId).bg, color: getStatusVisuals(task.columnId).color }}
                      onClick={() => setDropdownStatus(!dropdownStatus)}
                    >
                      {getStatusVisuals(task.columnId).title} <i className="bi bi-caret-right-fill ms-2" style={{ fontSize: '0.6rem' }}></i>
                    </button>
                  }>
                    <div className="bg-white border rounded-3 shadow-lg p-2 custom-scrollbar" style={{ minWidth: '200px' }}>
                      {columns.map(c => (
                        <div key={c.id} className="dropdown-item-pill d-flex align-items-center gap-2" onClick={() => handleStatusChange(c.id)}>
                          <div className="rounded-circle shadow-sm" style={{ width: '10px', height: '10px', backgroundColor: c.color }}></div>
                          {c.title}
                        </div>
                      ))}
                    </div>
                  </SmartPopover>
                  <i className="bi bi-check2 btn btn-sm btn-light border ms-2 py-0 px-1 text-muted"></i>
                </div>
              </div>

              <div className="meta-row">
                <div className="meta-label"><i className="bi bi-person me-2"></i> Responsáveis</div>
                <div className="meta-value">
                  <SmartPopover isOpen={dropdownAssignee} onClose={() => setDropdownAssignee(false)} trigger={
                    <div className="d-flex align-items-center cursor-pointer p-1 hover-bg-light rounded transition-all" onClick={() => setDropdownAssignee(!dropdownAssignee)}>
                      {task.assignees.length === 0 ? (
                        <span className="text-muted small px-2">Vazio</span>
                      ) : (
                        task.assignees.map(u => (
                          <div key={u.id} className="avatar-overlap" style={{ backgroundColor: '#1e293b' }} title={u.name}>{u.initials}</div>
                        ))
                      )}
                    </div>
                  }>
                    <div className="bg-white border rounded-3 shadow-lg py-2" style={{ minWidth: '200px' }}>
                      <h6 className="px-3 text-muted small fw-bold mb-2">Atribuir a</h6>
                      {allUsers.map(u => {
                        const isAssigned = task.assignees.some(a => a.id === u.id);
                        return (
                          <div key={u.id} className="dropdown-item-pill d-flex align-items-center" onClick={() => toggleAssignee(u)}>
                            <div className="avatar-overlap position-relative ms-0 me-2" style={{ backgroundColor: '#1e293b', border: 'none' }}>{u.initials}</div>
                            <span className={isAssigned ? 'text-primary fw-bold' : ''}>{u.name}</span>
                            {isAssigned && <i className="bi bi-check-lg ms-auto text-primary"></i>}
                          </div>
                        )
                      })}
                    </div>
                  </SmartPopover>
                </div>
              </div>

              <div className="meta-row">
                <div className="meta-label"><i className="bi bi-calendar3 me-2"></i> Datas</div>
                <div className="meta-value d-flex align-items-center gap-2">
                   <input type="date" className="seamless-input text-muted cursor-pointer" style={{ width: '125px' }} value={task.startDate} onChange={e => onUpdate({...task, startDate: e.target.value})} title="Início" />
                   <i className="bi bi-arrow-right text-muted" style={{ fontSize: '0.7rem' }}></i>
                   <input type="date" className="seamless-input fw-medium text-dark cursor-pointer" style={{ width: '125px' }} value={task.dueDate} onChange={e => onUpdate({...task, dueDate: e.target.value})} title="Vencimento" />
                </div>
              </div>

              <div className="meta-row">
                <div className="meta-label"><i className="bi bi-flag me-2"></i> Prioridade</div>
                <div className="meta-value">
                  <SmartPopover isOpen={dropdownPriority} onClose={() => setDropdownPriority(false)} trigger={
                    <div className="d-flex align-items-center cursor-pointer seamless-input w-auto hover-bg-light transition-all" onClick={() => setDropdownPriority(!dropdownPriority)}>
                      {task.priority === 'Baixa' ? (
                         <span className="text-muted small">Vazio</span>
                      ) : (
                         <>
                           <i className="bi bi-flag-fill me-2" style={{ color: getPriorityIconColor(task.priority) }}></i>
                           <span className="fw-medium text-dark" style={{fontSize:'0.85rem'}}>{task.priority}</span>
                         </>
                      )}
                    </div>
                  }>
                    <div className="bg-white border rounded-3 shadow-lg p-2" style={{ minWidth: '160px' }}>
                      {['Baixa', 'Média', 'Alta', 'Crítica (Safety)'].map(p => (
                         <div key={p} className="dropdown-item-pill d-flex align-items-center gap-2" onClick={() => { onUpdate({...task, priority: p as any}); setDropdownPriority(false); }}>
                           <i className="bi bi-flag-fill" style={{ color: getPriorityIconColor(p) }}></i> {p === 'Baixa' ? 'Limpar (Baixa)' : p}
                         </div>
                      ))}
                    </div>
                  </SmartPopover>
                </div>
              </div>

              <div className="meta-row">
                <div className="meta-label"><i className="bi bi-tags me-2"></i> Etiquetas</div>
                <div className="meta-value">
                   <div className="seamless-input d-flex align-items-center w-auto cursor-pointer hover-bg-light">
                     {task.tag ? <span className="text-secondary fw-medium small">{task.tag}</span> : <span className="text-muted small">Vazio</span>}
                   </div>
                </div>
              </div>
            </div>

            <hr className="text-secondary opacity-10 my-4" />

            <div className="mb-5">
              <textarea 
                className="form-control border-0 shadow-none px-0 custom-scroll text-dark w-100" 
                style={{ minHeight: '100px', resize: 'vertical', fontSize: '0.95rem' }}
                value={task.description}
                onChange={e => onUpdate({...task, description: e.target.value})}
                placeholder="Adicione uma descrição ou escreva com IA..."
              />
            </div>

            {/* SUBTAREFAS */}
            <div className="mb-5">
              <div className="d-flex align-items-center mb-3">
                <i className="bi bi-caret-down-fill me-2 text-dark" style={{ fontSize: '0.7rem' }}></i>
                <h6 className="fw-bold text-dark mb-0 fs-6">Subtarefas</h6>
                <span className="text-muted fw-normal ms-2 small">{task.subtasks.length} disponível</span>
                
                {task.subtasks.length > 0 && (
                  <div className="progress ms-3" style={{ height: '4px', width: '60px', borderRadius: '2px' }}>
                    <div className="progress-bar bg-dark" style={{ width: `${progressPercent}%` }}></div>
                  </div>
                )}
              </div>
              
              <div className="ps-4">
                <div className="d-flex text-muted small border-bottom pb-2 mb-2 pe-2">
                   <div style={{ flex: '1' }}>Nome</div>
                   <div style={{ width: '130px', textAlign: 'center' }}>Responsável</div>
                   <div style={{ width: '110px', textAlign: 'center' }}>Prioridade</div>
                   <div style={{ width: '30px' }}></div>
                </div>

                {openSubtasks.map(sub => (
                  <div key={sub.id} className="subtask-row group pe-2">
                    <div style={{ flex: '1' }} className="d-flex align-items-center gap-2">
                      <i className="bi bi-circle text-muted cursor-pointer fs-5" onClick={() => toggleSubtask(sub.id)}></i>
                      <input type="text" className="seamless-input fw-medium text-dark py-1" value={sub.title} readOnly />
                    </div>
                    <div style={{ width: '130px' }} className="d-flex justify-content-center"><i className="bi bi-person-plus text-muted cursor-pointer hover-text-primary fs-5"></i></div>
                    <div style={{ width: '110px' }} className="d-flex justify-content-center"><i className="bi bi-flag text-muted cursor-pointer hover-text-warning fs-5"></i></div>
                    <div style={{ width: '30px' }} className="d-flex justify-content-center"><i className="bi bi-trash text-muted cursor-pointer hover-text-danger" onClick={() => onUpdate({...task, subtasks: task.subtasks.filter(s => s.id !== sub.id)})}></i></div>
                  </div>
                ))}

                <div className="d-flex align-items-center gap-2 mt-2 py-1">
                  <i className="bi bi-plus text-muted fs-5"></i>
                  <input 
                    type="text" 
                    className="seamless-input border-0 bg-transparent text-muted small fw-medium w-100" 
                    placeholder="Add Tarefa" 
                    value={newSubtask}
                    onChange={e => setNewSubtask(e.target.value)}
                    onKeyDown={addSubtask}
                  />
                </div>

                {closedSubtasks.length > 0 && (
                  <div className="mt-3 border-top pt-2">
                     <div 
                       className="text-muted small fw-medium cursor-pointer d-inline-flex align-items-center hover-text-dark transition-all"
                       onClick={() => setShowClosedSubtasks(!showClosedSubtasks)}
                     >
                       <i className={`bi bi-chevron-${showClosedSubtasks ? 'down' : 'up'} me-2`}></i> Mostrar {closedSubtasks.length} Fechados
                     </div>
                     
                     {showClosedSubtasks && (
                       <div className="mt-2 opacity-75">
                         {closedSubtasks.map(sub => (
                            <div key={sub.id} className="subtask-row group pe-2">
                              <div style={{ flex: '1' }} className="d-flex align-items-center gap-2">
                                <i className="bi bi-check-circle-fill text-success cursor-pointer fs-5" onClick={() => toggleSubtask(sub.id)}></i>
                                <span className="text-muted text-decoration-line-through px-2 py-1">{sub.title}</span>
                              </div>
                              <div style={{ width: '30px' }} className="ms-auto d-flex justify-content-center">
                                <i className="bi bi-trash text-muted cursor-pointer hover-text-danger" onClick={() => onUpdate({...task, subtasks: task.subtasks.filter(s => s.id !== sub.id)})}></i>
                              </div>
                            </div>
                         ))}
                       </div>
                     )}
                  </div>
                )}
              </div>
            </div>

            {/* AÇÕES RÁPIDAS (FOOTER DO CONTEÚDO) */}
            <div className="d-flex flex-column gap-3 mt-5 text-dark fw-medium small">
               <div className="cursor-pointer hover-text-primary d-inline-flex align-items-center w-auto"><i className="bi bi-check2-square me-3 text-muted fs-5"></i> Criar checklist</div>
               <div className="cursor-pointer hover-text-primary d-inline-flex align-items-center w-auto" onClick={() => fileInputRef.current?.click()}>
                 <i className="bi bi-paperclip me-3 text-muted fs-5"></i> Anexar arquivo
                 <input type="file" ref={fileInputRef} className="d-none" onChange={handleFileUpload} />
               </div>
               
               {task.attachments.length > 0 && (
                 <div className="d-flex flex-wrap gap-2 mt-2 ps-4">
                   {task.attachments.map(att => (
                      <div key={att.id} className="badge bg-white border text-dark p-2 d-flex align-items-center shadow-sm">
                         <i className="bi bi-file-earmark-text me-2 text-primary fs-6"></i>
                         <div className="text-start me-3">
                           <div className="fw-bold">{att.name}</div>
                           <div className="text-muted" style={{fontSize:'0.65rem'}}>{att.size}</div>
                         </div>
                      </div>
                   ))}
                 </div>
              )}
            </div>

          </div>

          {/* ==========================================
              COLUNA DIREITA (ACTIVITY BAR 35% - FIXA)
          ========================================== */}
          <div className="bg-light d-flex flex-column" style={{ flex: '35', minWidth: '320px' }}>
            
            {/* Header Right */}
            <div className="px-4 py-3 d-flex justify-content-between align-items-center flex-shrink-0 border-bottom bg-light">
              <span className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>Activity</span>
            </div>

            {/* Feed List (Scrollable) */}
            <div className="flex-grow-1 p-4 custom-scroll" style={{ overflowY: 'auto' }}>
              <div className="activity-feed d-flex flex-column gap-3">
                 
                 {/* Logs de Sistema */}
                 <div className="d-flex">
                   <div className="bullet"></div>
                   <div>
                     <span className="text-dark">Sistema</span> criou/atualizou esta tarefa
                     <div className="text-muted small mt-1">Hoje</div>
                   </div>
                 </div>

                 {/* Comentários Dinâmicos */}
                 {task.comments.map(c => (
                   <div key={c.id} className="d-flex mt-3">
                     <img src={c.avatar} alt={c.user} className="rounded-circle me-2 mt-1 shadow-sm border border-white" style={{ width:'28px', height:'28px' }} />
                     <div className="w-100">
                       <div className="d-flex justify-content-between align-items-center mb-1">
                         <span className="fw-bold text-dark" style={{fontSize: '0.80rem'}}>{c.user}</span>
                         <span className="text-muted" style={{fontSize: '0.70rem'}}>{c.time}</span>
                       </div>
                       <div className="bg-white border border-secondary border-opacity-25 rounded-3 p-2 text-dark shadow-sm position-relative">
                         {c.text}
                       </div>
                     </div>
                   </div>
                 ))}
              </div>
            </div>

            {/* Comment Input Footer (Fixed) */}
            <div className="p-3 bg-white border-top flex-shrink-0">
               <div className="border border-secondary border-opacity-25 rounded-3 p-2 shadow-sm focus-within-border-primary transition-all bg-white">
                 <input 
                   type="text" 
                   className="form-control border-0 shadow-none px-2 mb-2" 
                   placeholder="Escreva um comentário..." 
                   value={newComment}
                   onChange={e => setNewComment(e.target.value)}
                   onKeyDown={e => e.key === 'Enter' && addComment(e)}
                 />
                 <div className="d-flex justify-content-between align-items-center px-1">
                    <div className="d-flex gap-2 text-muted align-items-center">
                      <button className="btn btn-sm btn-light rounded-circle p-0 d-flex align-items-center justify-content-center" style={{ width:'24px', height:'24px' }}><i className="bi bi-plus"></i></button>
                      <span className="badge bg-light text-dark border px-2 py-1 d-flex align-items-center cursor-pointer hover-bg-secondary hover-text-white transition-all">Comentário <i className="bi bi-chevron-down ms-1"></i></span>
                    </div>
                    <div className="d-flex gap-2 align-items-center">
                      <button className="btn btn-primary btn-sm px-3 shadow-sm d-flex align-items-center gap-1" onClick={addComment} disabled={!newComment.trim()}>
                        <i className="bi bi-send-fill"></i> Enviar
                      </button>
                    </div>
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
// 4. COMPONENTE PRINCIPAL KANBAN BOARD (CONECTADO AO MYSQL)
// =========================================================================
export const Kanban = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [showModalNew, setShowModalNew] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', area: '', priority: 'Média' as const, tag: 'Processo' as const });
  const [toastMsg, setToastMsg] = useState<{title: string, msg: string, type: 'danger'|'success'} | null>(null);
  
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTag, setFilterTag] = useState<string>('Todas');
  const [groupBy, setGroupBy] = useState<'column' | 'priority'>('column');
  const [viewMode, setViewMode] = useState<'board' | 'list'>('board');

  const [showFilterDrop, setShowFilterDrop] = useState(false);
  const [showGroupDrop, setShowGroupDrop] = useState(false);

  // FETCH INICIAL DAS TAREFAS DO MYSQL
  useEffect(() => {
    fetch('http://localhost:3000/api/kanban')
      .then(res => res.json())
      .then(data => { setTasks(data); setIsLoading(false); })
      .catch(err => { console.error(err); setIsLoading(false); showToast("Erro de Conexão", "Não foi possível carregar as tarefas do banco de dados.", "danger"); });
  }, []);

  const showToast = (title: string, msg: string, type: 'danger'|'success' = 'danger') => {
    setToastMsg({ title, msg, type });
    setTimeout(() => setToastMsg(null), 4000);
  };

  const moveTask = async (taskId: string, direction: 'next' | 'prev' | 'exact', targetColId?: string) => {
    const columnOrder = COLUMNS.map(c => c.id);
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    let newColumnId = task.columnId;

    if (direction === 'exact' && targetColId) {
      newColumnId = targetColId;
    } else {
      const currentIndex = columnOrder.indexOf(task.columnId);
      const newIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
      if (newIndex >= 0 && newIndex < columnOrder.length) newColumnId = columnOrder[newIndex];
    }

    if (newColumnId !== task.columnId) {
      if (newColumnId === 'execucao') {
        const execTasksCount = tasks.filter(t => t.columnId === 'execucao').length;
        const limit = COLUMNS.find(c => c.id === 'execucao')?.wipLimit || 4;
        if (execTasksCount >= limit) {
          showToast("Bloqueio de WIP", `A coluna de Execução atingiu o limite de ${limit} tarefas.`, "danger");
          return;
        }
      }
      
      // UI Otimista
      const updatedTask = { ...task, columnId: newColumnId };
      setTasks(tasks.map(t => t.id === taskId ? updatedTask : t));

      // Persiste no Banco de Dados
      try {
        await fetch(`http://localhost:3000/api/kanban/${taskId}`, {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updatedTask)
        });
      } catch (e) {
        showToast("Erro", "Não foi possível salvar o movimento no banco.", "danger");
      }
    }
  };

  // Funções DRAG AND DROP
  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    setDraggedTaskId(taskId);
    e.dataTransfer.effectAllowed = 'move';
    setTimeout(() => { const el = document.getElementById(`card-${taskId}`); if (el) el.style.opacity = '0.4'; }, 0);
  };
  const handleDragEnd = (e: React.DragEvent<HTMLDivElement>, taskId: string) => {
    setDraggedTaskId(null);
    const el = document.getElementById(`card-${taskId}`); if (el) el.style.opacity = '1';
  };
  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };
  const handleDrop = (e: React.DragEvent<HTMLDivElement>, columnId: string) => {
    e.preventDefault();
    if (draggedTaskId) moveTask(draggedTaskId, 'exact', columnId);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;
    
    const task: Task = { 
      id: String(Date.now()), ...newTask, columnId: 'backlog', assignees: [], 
      startDate: new Date().toISOString().split('T')[0], dueDate: new Date().toISOString().split('T')[0], 
      subtasks: [], comments: [], attachments: [], approved: false 
    };
    
    // UI Otimista
    setTasks([task, ...tasks]);
    setNewTask({ title: '', description: '', area: '', priority: 'Média', tag: 'Processo' });
    setShowModalNew(false);

    // Persiste no Banco
    try {
      await fetch('http://localhost:3000/api/kanban', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(task)
      });
      showToast("Sucesso", "Nova demanda inserida e salva no banco.", "success");
    } catch (e) {
      showToast("Erro", "Falha ao gravar tarefa no banco de dados.", "danger");
    }
  };

  const handleUpdateTask = async (updatedTask: Task) => {
    // UI Otimista
    setTasks(tasks.map(t => t.id === updatedTask.id ? updatedTask : t));
    setActiveTask(updatedTask); 
    
    // Persiste no Banco
    try {
      await fetch(`http://localhost:3000/api/kanban/${updatedTask.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(updatedTask)
      });
    } catch (e) { console.error("Erro no Update DB", e); }
  };

  const handleDeleteTask = async (taskId: string) => {
    // UI Otimista
    setTasks(tasks.filter(t => t.id !== taskId));
    
    // Persiste no Banco
    try {
      await fetch(`http://localhost:3000/api/kanban/${taskId}`, { method: 'DELETE' });
    } catch (e) { console.error("Erro no Delete DB", e); }
  };

  const handleSyncGabaritos = async () => {
    try {
      const res = await fetch('http://localhost:3000/api/gabaritos');
      if (!res.ok) throw new Error("Falha na comunicação");
      const gabaritos: any[] = await res.json();
      let importedCount = 0;
      let newTasksToAdd: Task[] = [];

      for (const gab of gabaritos) {
        if (gab.lista_alteracoes && Array.isArray(gab.lista_alteracoes)) {
          for (const alt of gab.lista_alteracoes) {
            if (alt.status === 'Projeto' && !tasks.some(t => t.originId === `${gab.id}-${alt.revisao}`)) {
              const newTaskSync: Task = {
                id: String(Date.now() + Math.random()), originId: `${gab.id}-${alt.revisao}`,
                title: `[${alt.revisao}] ${gab.referencia}`, description: alt.motivo || 'Solicitada via Inventário.',
                area: gab.conjunto || 'Fábrica', priority: 'Média', tag: 'Processo', columnId: 'backlog',
                assignees: [], startDate: new Date().toISOString().split('T')[0], dueDate: new Date().toISOString().split('T')[0], 
                subtasks: [], comments: [], attachments: [], approved: false
              };
              newTasksToAdd.push(newTaskSync);
              importedCount++;
              
              // Salva no banco cada nova tarefa importada
              await fetch('http://localhost:3000/api/kanban', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newTaskSync)
              });
            }
          }
        }
      }
      if (importedCount > 0) {
        setTasks([...newTasksToAdd, ...tasks]);
        showToast("Sincronização Concluída", `${importedCount} solicitações importadas e salvas.`, "success");
      } else {
        showToast("Sincronização", "Nenhuma pendência nova no inventário.", "success");
      }
    } catch (err) {
      showToast("Erro", "Não foi possível conectar à base.", "danger");
    }
  };

  const getPriorityBadge = (priority: Task['priority']) => {
    switch (priority) {
      case 'Crítica (Safety)': return <span className="badge bg-danger fw-bold shadow-sm"><i className="bi bi-exclamation-triangle-fill me-1"></i>Crítica</span>;
      case 'Alta': return <span className="badge bg-warning text-dark fw-bold">Alta</span>;
      case 'Média': return <span className="badge bg-info text-dark fw-bold">Média</span>;
      default: return <span className="badge bg-secondary fw-bold">Baixa</span>;
    }
  };

  // MOTOR DE BUSCA E FILTROS (Tempo Real)
  const filteredTasks = useMemo(() => {
    return tasks.filter(t => {
      const matchesSearch = !searchQuery || t.title.toLowerCase().includes(searchQuery.toLowerCase()) || t.description.toLowerCase().includes(searchQuery.toLowerCase()) || t.area.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesTag = filterTag === 'Todas' || t.tag === filterTag;
      return matchesSearch && matchesTag;
    });
  }, [tasks, searchQuery, filterTag]);

  // TELA DE CARREGAMENTO INICIAL
  if (isLoading) {
    return <div className="d-flex align-items-center justify-content-center h-100 w-100 text-muted fw-bold" style={{minHeight: '100vh', backgroundColor: '#F7F8F9'}}>Conectando ao Banco de Dados...</div>;
  }

  return (
    <>
      <style>{`
        .workspace-bg { background-color: #F7F8F9; height: 100vh; overflow: hidden; display: flex; flex-direction: column; }
        .board-container { display: flex; gap: 1.25rem; overflow-x: auto; padding-bottom: 1rem; flex-grow: 1; align-items: flex-start; padding: 1.5rem; }
        .board-column { min-width: 320px; width: 320px; background: #f1f5f9; border-radius: 12px; display: flex; flex-direction: column; max-height: 100%; border: 1px solid #e2e8f0; }
        .kanban-cards { overflow-y: auto; padding: 0.75rem; flex-grow: 1; min-height: 250px; }
        .task-card { background: #ffffff; border-radius: 10px; padding: 1.25rem; margin-bottom: 0.75rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05); transition: transform 0.2s, box-shadow 0.2s; border: 1px solid #e2e8f0; border-left-width: 5px !important; cursor: pointer; }
        .task-card:hover { transform: translateY(-3px); box-shadow: 0 8px 16px -4px rgba(0,0,0,0.1); }
        .task-card.critical { background: #fff5f5; border-color: #fecaca; border-left-color: #ef4444 !important; }
        
        .custom-scroll::-webkit-scrollbar { width: 8px; height: 8px; }
        .custom-scroll::-webkit-scrollbar-track { background: transparent; }
        .custom-scroll::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scroll::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
        
        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        @keyframes slideDownControl { from { opacity: 0; transform: translateY(-20px); } to { opacity: 1; transform: translateY(0); } }
        .toast-container { position: fixed; bottom: 24px; right: 24px; z-index: 9999; animation: slideInRight 0.3s cubic-bezier(0.25, 0.8, 0.25, 1); }
        
        .dropdown-item-pill { margin: 2px 6px; padding: 8px 12px; border-radius: 6px; cursor: pointer; transition: all 0.2s ease; font-size: 0.9rem; font-weight: 500; color: #334155; }
        .dropdown-item-pill:hover { background-color: #f1f5f9; color: #0f172a; }
        .hover-bg-light:hover { background-color: #f1f5f9 !important; }
        .hover-bg-secondary:hover { background-color: #6c757d !important; }
        .hover-text-primary:hover { color: #3b82f6 !important; }
        .hover-text-danger:hover { color: #ef4444 !important; }
        .hover-text-warning:hover { color: #f59e0b !important; }
        .hover-text-dark:hover { color: #1e293b !important; }
        .cursor-pointer { cursor: pointer; }
        
        .focus-within-border-primary:focus-within { border-color: #3b82f6 !important; box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1); }
      `}</style>

      {/* TOAST DE NOTIFICAÇÕES */}
      {toastMsg && (
        <div className="toast-container">
          <div className={`bg-white border-start border-4 border-${toastMsg.type} shadow-lg rounded-3 p-3`} style={{ minWidth: '300px', maxWidth: '400px' }}>
            <div className="d-flex align-items-center mb-1">
              <i className={`bi bi-${toastMsg.type === 'danger' ? 'x-octagon-fill text-danger' : 'check-circle-fill text-success'} fs-5 me-2`}></i>
              <strong className="text-dark fs-6">{toastMsg.title}</strong>
              <button type="button" className="btn-close ms-auto small" onClick={() => setToastMsg(null)}></button>
            </div>
            <div className="text-muted small ms-4 lh-sm">{toastMsg.msg}</div>
          </div>
        </div>
      )}

      <div className="workspace-bg custom-scroll">
        
        {/* CABEÇALHO SUPERIOR E FILTROS */}
        <div className="bg-white border-bottom px-4 py-3 flex-shrink-0 z-2 shadow-sm d-flex justify-content-between align-items-center">
          <div>
            <h4 className="fw-bold text-dark mb-1"><i className="bi bi-kanban me-2 text-primary"></i>Kanban Operacional</h4>
            <div className="text-muted small fw-medium">Workspace <i className="bi bi-chevron-right mx-1" style={{fontSize: '10px'}}></i> Engenharia <i className="bi bi-chevron-right mx-1" style={{fontSize: '10px'}}></i> <span className="text-dark fw-bold">Gestão de Demandas</span></div>
          </div>
          
          <div className="d-flex align-items-center gap-3">
            <div className="position-relative">
              <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
              <input 
                type="text" 
                className="form-control shadow-sm ps-5 bg-light rounded-pill border-secondary border-opacity-25" 
                placeholder="Buscar tarefas..." 
                style={{ width: '250px' }} 
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Botão de Filtro Inteligente */}
            <SmartPopover isOpen={showFilterDrop} onClose={() => setShowFilterDrop(false)} matchWidth={false} trigger={
              <button className={`btn border fw-bold rounded-pill px-3 transition-all ${filterTag !== 'Todas' ? 'btn-primary shadow-sm text-white' : 'btn-light text-secondary hover-bg-light'}`} onClick={() => setShowFilterDrop(!showFilterDrop)}>
                <i className="bi bi-funnel me-1"></i> {filterTag !== 'Todas' ? filterTag : 'Filtro'}
              </button>
            }>
              <div className="bg-white border rounded-4 shadow-lg py-2" style={{ minWidth: '180px' }}>
                 <h6 className="px-3 text-muted small fw-bold mb-2">Filtrar por Tag</h6>
                 {['Todas', 'Segurança', 'Processo', 'Lean', 'Qualidade'].map(tag => (
                   <div key={tag} className={`dropdown-item-pill d-flex align-items-center ${filterTag === tag ? 'selected' : ''}`} onClick={() => { setFilterTag(tag); setShowFilterDrop(false); }}>
                     {tag} {filterTag === tag && <i className="bi bi-check-lg ms-auto text-white"></i>}
                   </div>
                 ))}
              </div>
            </SmartPopover>

            {/* Botão de Agrupar */}
            <SmartPopover isOpen={showGroupDrop} onClose={() => setShowGroupDrop(false)} trigger={
               <button className={`btn border fw-bold rounded-pill px-3 transition-all ${groupBy !== 'column' ? 'btn-primary shadow-sm text-white' : 'btn-light text-secondary hover-bg-light'}`} onClick={() => setShowGroupDrop(!showGroupDrop)}>
                 <i className="bi bi-collection me-1"></i> Agrupar
               </button>
            }>
               <div className="bg-white border rounded-4 shadow-lg py-2" style={{ minWidth: '220px' }}>
                 <h6 className="px-3 text-muted small fw-bold mb-2">Agrupar por</h6>
                 <div className={`dropdown-item-pill d-flex align-items-center ${groupBy === 'column' ? 'selected' : ''}`} onClick={() => { setGroupBy('column'); setShowGroupDrop(false); }}>Coluna (Status) {groupBy === 'column' && <i className="bi bi-check-lg ms-auto text-white"></i>}</div>
                 <div className={`dropdown-item-pill d-flex align-items-center ${groupBy === 'priority' ? 'selected' : ''}`} onClick={() => { setGroupBy('priority'); setShowGroupDrop(false); }}>Prioridade (Risco) {groupBy === 'priority' && <i className="bi bi-check-lg ms-auto text-white"></i>}</div>
               </div>
            </SmartPopover>

            <button className="btn btn-light border text-secondary fw-bold rounded-pill px-3 ms-2 shadow-sm hover-bg-light transition-all" onClick={handleSyncGabaritos} title="Puxar Projetos do Inventário"><i className="bi bi-arrow-repeat me-1 text-primary"></i> Sincronizar</button>
            <button className="btn btn-primary fw-bold shadow-sm rounded-pill px-4 transition-all" onClick={() => setShowModalNew(true)}><i className="bi bi-plus-lg me-1"></i> Nova Demanda</button>
          </div>
        </div>

        {/* Toggles de Visualização List / Board */}
        <div className="bg-white px-4 pt-3 flex-shrink-0 border-bottom d-flex gap-4">
          <div className={`fw-bold transition-all ${viewMode === 'list' ? 'text-primary border-bottom border-primary border-3' : 'text-muted hover-text-dark'}`} style={{ cursor: 'pointer', paddingBottom: '10px' }} onClick={() => setViewMode('list')}><i className="bi bi-list-ul me-2"></i>Lista</div>
          <div className={`fw-bold transition-all ${viewMode === 'board' ? 'text-primary border-bottom border-primary border-3' : 'text-muted hover-text-dark'}`} style={{ cursor: 'pointer', paddingBottom: '10px' }} onClick={() => setViewMode('board')}><i className="bi bi-kanban me-2"></i>Quadro Kanban</div>
        </div>

        {/* =======================================================
            VIEW: LISTA DE ALTA DENSIDADE
        ======================================================= */}
        {viewMode === 'list' && (
          <div className="flex-grow-1 p-4 custom-scroll" style={{ overflowY: 'auto' }}>
            <div className="bg-white rounded-4 shadow-sm border overflow-hidden">
               <table className="table table-hover align-middle mb-0">
                 <thead className="bg-light">
                   <tr>
                     <th className="text-muted small fw-bold text-uppercase py-3 ps-4 border-bottom-0">Tarefa</th>
                     <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">Status</th>
                     <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">Prioridade</th>
                     <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">Área</th>
                     <th className="text-muted small fw-bold text-uppercase py-3 border-bottom-0">Vencimento</th>
                   </tr>
                 </thead>
                 <tbody>
                   {filteredTasks.length === 0 ? (
                     <tr><td colSpan={5} className="text-center py-5 text-muted fw-bold"><i className="bi bi-inbox fs-2 d-block mb-2 opacity-50"></i>Nenhuma tarefa encontrada.</td></tr>
                   ) : (
                     filteredTasks.map(t => (
                       <tr key={t.id} style={{ cursor: 'pointer' }} onClick={() => setActiveTask(t)}>
                         <td className="ps-4 py-3 fw-bold text-dark">{t.title}</td>
                         <td><span className="badge bg-light text-secondary border px-3 py-2 rounded-pill"><div className="rounded-circle d-inline-block me-2" style={{width:'8px', height:'8px', backgroundColor: COLUMNS.find(c=>c.id === t.columnId)?.color}}></div>{COLUMNS.find(c=>c.id === t.columnId)?.title}</span></td>
                         <td>{getPriorityBadge(t.priority)}</td>
                         <td className="text-muted fw-medium small"><i className="bi bi-geo-alt-fill text-primary me-1"></i>{t.area}</td>
                         <td className="fw-bold text-secondary small">{t.dueDate ? new Date(t.dueDate).toLocaleDateString('pt-BR') : '-'}</td>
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
        {viewMode === 'board' && (
          <div className="board-container custom-scroll">
            
            {(() => {
              let columnsToRender: any[] = [];
              if (groupBy === 'column') {
                columnsToRender = COLUMNS;
              } else {
                columnsToRender = [
                  { id: 'Crítica (Safety)', title: 'Crítica (Safety)', color: '#ef4444' },
                  { id: 'Alta', title: 'Alta Prioridade', color: '#f59e0b' },
                  { id: 'Média', title: 'Média Prioridade', color: '#0ea5e9' },
                  { id: 'Baixa', title: 'Baixa Prioridade', color: '#64748b' }
                ];
              }

              return columnsToRender.map(col => {
                const colTasks = filteredTasks.filter(t => groupBy === 'column' ? t.columnId === col.id : t.priority === col.id);
                const currentWIP = colTasks.length;
                const wipLimit = groupBy === 'column' ? col.wipLimit : undefined;
                const isOverloaded = wipLimit && currentWIP >= wipLimit;

                return (
                  <div key={col.id} className="board-column shadow-sm">
                    
                    {/* Header da Coluna */}
                    <div className={`p-3 border-bottom d-flex justify-content-between align-items-center ${isOverloaded ? 'bg-danger bg-opacity-10' : 'bg-white'}`} style={{ borderTopLeftRadius: '12px', borderTopRightRadius: '12px', borderTop: `4px solid ${col.color}` }}>
                      <div className="d-flex align-items-center gap-2">
                         <div className="rounded-circle" style={{ width: '12px', height: '12px', backgroundColor: col.color }}></div>
                         <h6 className="fw-bold text-dark mb-0 fs-6" style={{ letterSpacing: '0.3px' }}>{col.title}</h6>
                      </div>
                      <span className={`badge ${isOverloaded ? 'bg-danger' : 'bg-light text-secondary border'} rounded-pill`} title={wipLimit ? `Limite WIP: ${wipLimit}` : ''}>
                        {currentWIP} {wipLimit && `/ ${wipLimit}`}
                      </span>
                    </div>

                    {/* Corpo (Dropzone) */}
                    <div className="kanban-cards custom-scroll" onDragOver={groupBy === 'column' ? handleDragOver : undefined} onDrop={(e) => groupBy === 'column' ? handleDrop(e, col.id) : undefined}>
                      {colTasks.map(task => {
                        const isCritical = task.priority === 'Crítica (Safety)';
                        const overdue = task.dueDate && new Date(task.dueDate).getTime() < new Date().setHours(0,0,0,0);
                        const completedSubtasks = task.subtasks.filter(s => s.completed).length;

                        return (
                          <div 
                            key={task.id} 
                            id={`card-${task.id}`} 
                            className={`task-card border-start border-4 ${isCritical ? 'critical' : ''}`} 
                            style={{ borderLeftColor: isCritical ? '#ef4444' : (groupBy === 'column' ? col.color : COLUMNS.find(c=>c.id === task.columnId)?.color) }}
                            draggable={groupBy === 'column'}
                            onDragStart={(e) => groupBy === 'column' ? handleDragStart(e, task.id) : undefined}
                            onDragEnd={(e) => groupBy === 'column' ? handleDragEnd(e, task.id) : undefined}
                            onClick={() => setActiveTask(task)}
                          >
                            <div className="d-flex justify-content-between align-items-start mb-2">
                              <span className={`badge border ${isCritical ? 'bg-white text-danger border-danger' : 'bg-light text-dark'} fw-bold`} style={{ fontSize: '0.7rem' }}>
                                <i className="bi bi-geo-alt-fill me-1"></i>{task.area}
                              </span>
                              {groupBy === 'column' && getPriorityBadge(task.priority)}
                            </div>
                            
                            <h6 className="card-title">{task.title}</h6>

                            <div className="d-flex justify-content-between align-items-center pt-3 mt-auto">
                              <div className="d-flex align-items-center gap-2">
                                 <span className={`fw-bold d-flex align-items-center ${overdue ? 'text-danger' : 'text-muted'}`} style={{ fontSize: '0.70rem' }}>
                                    <i className={`bi ${overdue ? 'bi-exclamation-circle-fill' : 'bi-calendar-event'} me-1`}></i>
                                    {task.dueDate ? new Date(task.dueDate).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }) : 'Sem data'}
                                 </span>
                                 {task.subtasks.length > 0 && (
                                   <span className="text-muted fw-bold d-flex align-items-center" style={{ fontSize: '0.70rem' }} title="Checklist">
                                     <i className="bi bi-check2-square me-1"></i> {completedSubtasks}/{task.subtasks.length}
                                   </span>
                                 )}
                              </div>
                              
                              <div className="d-flex align-items-center">
                                 {task.assignees.map(user => (
                                    <div key={user.id} className="avatar-overlap shadow-sm" style={{ backgroundColor: '#1e293b', width: '22px', height: '22px', fontSize: '0.6rem' }} title={user.name}>{user.initials}</div>
                                 ))}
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

        {/* MODAL DE CRIAÇÃO (SIMPLES) */}
        {showModalNew && (
          <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(3px)' }} onClick={() => setShowModalNew(false)}>
            <div className="card border-0 shadow-lg d-flex flex-column" style={{ width: '90%', maxWidth: '600px', borderRadius: '16px' }} onClick={e => e.stopPropagation()}>
              <div className="card-header bg-white py-3 px-4 border-bottom d-flex justify-content-between align-items-center">
                <div>
                  <h5 className="fw-bold text-dark mb-0 d-flex align-items-center fs-5"><i className="bi bi-plus-circle me-2 text-primary"></i>Nova Demanda</h5>
                  <div className="text-muted small mt-1">Insira a tarefa no fluxo do Backlog.</div>
                </div>
                <button className="btn-close" onClick={() => setShowModalNew(false)}></button>
              </div>
              <div className="card-body p-4 bg-light custom-scroll">
                <form id="taskForm" onSubmit={handleCreateTask}>
                  <div className="mb-3">
                    <label className="text-muted small fw-bold mb-1">Título da Tarefa</label>
                    <input type="text" className="form-control shadow-none border-secondary border-opacity-25 rounded-3" required value={newTask.title} onChange={e => setNewTask({...newTask, title: e.target.value})} placeholder="Ex: Adequação de segurança estrutural..." />
                  </div>
                  <div className="row g-3 mb-3">
                    <div className="col-md-6">
                      <label className="text-muted small fw-bold mb-1">Área / Máquina</label>
                      <input type="text" className="form-control shadow-none border-secondary border-opacity-25 rounded-3" required value={newTask.area} onChange={e => setNewTask({...newTask, area: e.target.value})} placeholder="Ex: Linha de Montagem" />
                    </div>
                    <div className="col-md-6">
                      <label className="text-muted small fw-bold mb-1">Prioridade</label>
                      <select className="form-select shadow-none border-secondary border-opacity-25 rounded-3 fw-bold text-dark" value={newTask.priority} onChange={e => setNewTask({...newTask, priority: e.target.value as any})}>
                        <option value="Baixa">Baixa (Rotina)</option>
                        <option value="Média">Média (Melhoria)</option>
                        <option value="Alta">Alta (Urgência)</option>
                        <option value="Crítica (Safety)" className="text-danger fw-bold">Crítica (Risco Safety)</option>
                      </select>
                    </div>
                  </div>
                </form>
              </div>
              <div className="card-footer bg-white py-3 px-4 d-flex justify-content-end gap-2">
                <button type="button" className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light" onClick={() => setShowModalNew(false)}>Cancelar</button>
                <button type="submit" form="taskForm" className="btn btn-primary px-4 fw-bold shadow-sm transition-all"><i className="bi bi-save me-2"></i> Registrar</button>
              </div>
            </div>
          </div>
        )}

        {/* MODAL PRINCIPAL DE EDIÇÃO DA TAREFA (NÚCLEO CLICKUP) */}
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