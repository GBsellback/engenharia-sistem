import React, { useState, useEffect } from 'react';

// =========================================================================
// INTERFACES
// =========================================================================
interface TaskCard {
  id: string;
  title: string;
  description: string;
  area: string;
  priority: 'Baixa' | 'Média' | 'Alta' | 'Crítica (Safety)';
  tag: 'Lean' | 'Segurança' | 'Qualidade' | 'Processo';
  column: 'backlog' | 'analise' | 'aprovacao' | 'execucao' | 'validacao' | 'concluido';
  approved?: boolean; // Controle de Hard Stop para ECO/EHS
  originId?: string; // Para rastrear se veio de um Gabarito
}

const COLUMNS = [
  { id: 'backlog', title: 'Backlog (Fila)', color: '#64748b' },
  { id: 'analise', title: 'Análise Técnica', color: '#0ea5e9' },
  { id: 'aprovacao', title: 'Aprovação (ECO/EHS)', color: '#f59e0b' },
  { id: 'execucao', title: 'Execução (Gemba)', color: '#3b82f6', wipLimit: 3 }, // Limite de WIP Aplicado
  { id: 'validacao', title: 'Validação', color: '#8b5cf6' },
  { id: 'concluido', title: 'Concluído', color: '#10b981' },
] as const;

export const Kanban = () => {
  const [tasks, setTasks] = useState<TaskCard[]>([
    { id: '1', title: 'Adequação de Proteção NR12', description: 'Instrução de segurança na dobradeira hidráulica.', area: 'Prensa', priority: 'Crítica (Safety)', tag: 'Segurança', column: 'backlog', approved: false },
    { id: '2', title: 'Redesenho do Fluxo de Solda', description: 'Otimização de layout para reduzir desperdício de transporte.', area: 'Soldagem', priority: 'Alta', tag: 'Lean', column: 'analise' },
    { id: '3', title: 'Validação de Dispositivo', description: 'Aguardando assinatura ECO da qualidade.', area: 'Chassi 4500', priority: 'Crítica (Safety)', tag: 'Qualidade', column: 'aprovacao', approved: false },
    { id: '4', title: 'Manutenção Preventiva Robô 02', description: 'Troca de atuador pneumático.', area: 'Robótica', priority: 'Média', tag: 'Processo', column: 'execucao' },
  ]);

  const [showModal, setShowModal] = useState(false);
  const [newTask, setNewTask] = useState({ title: '', description: '', area: '', priority: 'Média' as const, tag: 'Processo' as const });
  const [toastMsg, setToastMsg] = useState<{title: string, msg: string, type: 'danger'|'success'} | null>(null);

  // =========================================================================
  // REGRAS DE NEGÓCIO E MOVIMENTAÇÃO
  // =========================================================================
  const showToast = (title: string, msg: string, type: 'danger'|'success' = 'danger') => {
    setToastMsg({ title, msg, type });
    setTimeout(() => setToastMsg(null), 4500);
  };

  const moveTask = (taskId: string, direction: 'next' | 'prev') => {
    const columnOrder = COLUMNS.map(c => c.id);
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;

    const currentIndex = columnOrder.indexOf(task.column);
    const newIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    
    if (newIndex >= 0 && newIndex < columnOrder.length) {
      const newColumn = columnOrder[newIndex];

      // REGRA 1: Limite de WIP na Execução
      if (newColumn === 'execucao') {
        const execTasksCount = tasks.filter(t => t.column === 'execucao').length;
        const limit = COLUMNS.find(c => c.id === 'execucao')?.wipLimit || 3;
        
        if (execTasksCount >= limit) {
          showToast("Bloqueio de WIP", `A coluna de Execução atingiu o limite de ${limit} tarefas. Conclua uma atividade antes de puxar outra.`, "danger");
          return;
        }

        // REGRA 2: Hard Stop de Segurança/ECO
        if (task.priority === 'Crítica (Safety)' && !task.approved) {
          showToast("Bloqueio de Qualidade/EHS", "Tarefas críticas exigem aprovação formal antes de descerem para o chão de fábrica.", "danger");
          return;
        }
      }

      setTasks(tasks.map(t => t.id === taskId ? { ...t, column: newColumn } : t));
    }
  };

  const handleApprove = (taskId: string) => {
    setTasks(tasks.map(t => t.id === taskId ? { ...t, approved: true } : t));
    showToast("Aprovação Registrada", "A documentação foi assinada e o card está liberado para execução.", "success");
  };

  const handleCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.title) return;
    const task: TaskCard = { id: String(Date.now()), ...newTask, column: 'backlog', approved: false };
    setTasks([task, ...tasks]);
    setNewTask({ title: '', description: '', area: '', priority: 'Média', tag: 'Processo' });
    setShowModal(false);
  };

  // =========================================================================
  // INTEGRAÇÃO COM GABARITOS
  // =========================================================================
  const handleSyncGabaritos = async () => {
    try {
      const res = await fetch('http://localhost:3000/api/gabaritos');
      if (!res.ok) throw new Error("Falha na comunicação com a API");
      
      const gabaritos: any[] = await res.json();
      let importedCount = 0;
      let newTasksToAdd: TaskCard[] = [];

      gabaritos.forEach(gab => {
        if (gab.lista_alteracoes && Array.isArray(gab.lista_alteracoes)) {
          gab.lista_alteracoes.forEach((alt: any) => {
            // Se a alteração ainda está em "Projeto" e não existe no Kanban
            if (alt.status === 'Projeto' && !tasks.some(t => t.originId === `${gab.id}-${alt.revisao}`)) {
              newTasksToAdd.push({
                id: `sync-${gab.id}-${alt.revisao}`,
                originId: `${gab.id}-${alt.revisao}`,
                title: `[${alt.revisao}] ${gab.referencia}`,
                description: alt.motivo || 'Manutenção/Melhoria solicitada via Inventário.',
                area: gab.conjunto || 'Fábrica',
                priority: 'Média',
                tag: 'Processo',
                column: 'backlog',
                approved: false
              });
              importedCount++;
            }
          });
        }
      });

      if (importedCount > 0) {
        setTasks([...newTasksToAdd, ...tasks]);
        showToast("Sincronização Concluída", `${importedCount} novas solicitações de gabaritos foram importadas para o Backlog.`, "success");
      } else {
        showToast("Sincronização", "Nenhuma nova solicitação pendente encontrada no inventário.", "success");
      }
    } catch (err) {
      showToast("Erro de Sincronização", "Não foi possível conectar à base de Gabaritos.", "danger");
    }
  };

  const getPriorityBadge = (priority: TaskCard['priority']) => {
    switch (priority) {
      case 'Crítica (Safety)': return <span className="badge bg-danger fw-bold shadow-sm" style={{ letterSpacing: '0.5px' }}><i className="bi bi-exclamation-triangle-fill me-1"></i>Crítica</span>;
      case 'Alta': return <span className="badge bg-warning text-dark fw-bold">Alta</span>;
      case 'Média': return <span className="badge bg-info text-dark fw-bold">Média</span>;
      default: return <span className="badge bg-secondary fw-bold">Baixa</span>;
    }
  };

  return (
    <>
      <style>{`
        .kanban-board { display: flex; gap: 1.25rem; overflow-x: auto; padding-bottom: 1rem; height: calc(100vh - 140px); align-items: flex-start; }
        .kanban-column { min-width: 320px; width: 320px; background: #f1f5f9; border-radius: 12px; display: flex; flex-direction: column; max-height: 100%; border: 1px solid #e2e8f0; }
        .kanban-cards { overflow-y: auto; padding: 0.75rem; flex-grow: 1; }
        .kanban-card { background: #ffffff; border-radius: 10px; padding: 1.25rem; margin-bottom: 0.75rem; box-shadow: 0 2px 4px rgba(0,0,0,0.05); transition: transform 0.2s, box-shadow 0.2s; border: 1px solid #e2e8f0; border-left-width: 5px !important; }
        .kanban-card:hover { transform: translateY(-3px); box-shadow: 0 8px 16px -4px rgba(0,0,0,0.1); }
        .kanban-card.critical { background: #fff5f5; border-color: #fecaca; border-left-color: #ef4444 !important; }
        
        /* Custom Scrollbar */
        .custom-scrollbar::-webkit-scrollbar { width: 8px; height: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }

        @keyframes slideInRight { from { transform: translateX(100%); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
        .toast-container { position: fixed; bottom: 24px; right: 24px; z-index: 9999; animation: slideInRight 0.3s cubic-bezier(0.25, 0.8, 0.25, 1); }
      `}</style>

      {/* TOAST DE NOTIFICAÇÕES (WIP e Aprovações) */}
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

      <div className="container-fluid p-4 d-flex flex-column" style={{ height: '100vh', overflow: 'hidden', backgroundColor: '#f8fafc' }}>
        
        {/* CABEÇALHO */}
        <div className="d-flex justify-content-between align-items-center mb-4 flex-shrink-0">
          <div>
            <h4 className="fw-bold text-dark mb-1"><i className="bi bi-kanban me-2 text-primary"></i>Kanban Operacional</h4>
            <p className="text-muted mb-0 small">Engenharia de Processos - Gestão e Aprovação de Demandas</p>
          </div>
          <div className="d-flex gap-3">
            <button className="btn bg-white border shadow-sm fw-bold text-secondary px-4 transition-all" style={{ borderRadius: '10px' }} onClick={handleSyncGabaritos}>
              <i className="bi bi-arrow-repeat me-2 text-primary"></i> Sincronizar Inventário
            </button>
            <button className="btn btn-primary fw-bold shadow-sm d-flex align-items-center px-4 transition-all" style={{ borderRadius: '10px' }} onClick={() => setShowModal(true)}>
              <i className="bi bi-plus-lg me-2"></i> Criar Card
            </button>
          </div>
        </div>

        {/* QUADRO KANBAN */}
        <div className="kanban-board custom-scrollbar px-1">
          {COLUMNS.map(col => {
            // Algoritmo Estrutural de Ordenação Estável (Prioridade: Critical > Resto)
            const colTasks = tasks
              .filter(t => t.column === col.id)
              .sort((a, b) => {
                if (a.priority === 'Crítica (Safety)' && b.priority !== 'Crítica (Safety)') return -1;
                if (b.priority === 'Crítica (Safety)' && a.priority !== 'Crítica (Safety)') return 1;
                return 0;
              });

            const currentWIP = colTasks.length;
            const wipLimit = col.wipLimit;
            const isOverloaded = wipLimit && currentWIP >= wipLimit;

            return (
              <div key={col.id} className="kanban-column shadow-sm">
                
                {/* Header da Coluna */}
                <div className={`p-3 border-bottom d-flex justify-content-between align-items-center ${isOverloaded ? 'bg-danger bg-opacity-10' : 'bg-white'}`} style={{ borderTopLeftRadius: '12px', borderTopRightRadius: '12px', borderTop: `4px solid ${col.color}` }}>
                  <h6 className="fw-bold text-dark mb-0 fs-6" style={{ letterSpacing: '0.3px' }}>{col.title}</h6>
                  <span className={`badge ${isOverloaded ? 'bg-danger' : 'bg-light text-secondary border'} rounded-pill`} title={wipLimit ? `Limite WIP: ${wipLimit}` : ''}>
                    {currentWIP} {wipLimit && `/ ${wipLimit}`}
                  </span>
                </div>

                {/* Área de Cards */}
                <div className="kanban-cards custom-scrollbar">
                  {colTasks.map(task => {
                    const isCritical = task.priority === 'Crítica (Safety)';
                    const needsApproval = col.id === 'aprovacao' && isCritical && !task.approved;

                    return (
                      <div key={task.id} className={`kanban-card border-start border-4 ${isCritical ? 'critical' : ''}`} style={{ borderLeftColor: isCritical ? '#ef4444' : col.color }}>
                        <div className="d-flex justify-content-between align-items-start mb-2">
                          <span className={`badge border ${isCritical ? 'bg-white text-danger border-danger' : 'bg-light text-dark'} fw-bold`} style={{ fontSize: '0.7rem' }}>
                            <i className="bi bi-geo-alt-fill me-1"></i>{task.area}
                          </span>
                          {getPriorityBadge(task.priority)}
                        </div>
                        
                        <h6 className="fw-bold text-dark mb-1 lh-sm" style={{ fontSize: '0.95rem' }}>{task.title}</h6>
                        <p className={`small mb-3 ${isCritical ? 'text-danger opacity-75' : 'text-muted'}`} style={{ fontSize: '0.8rem', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {task.description}
                        </p>
                        
                        {/* Botão de Aprovação de Hard Stop */}
                        {needsApproval && (
                          <div className="mb-3">
                            <button className="btn btn-sm btn-danger w-100 fw-bold d-flex align-items-center justify-content-center shadow-sm" onClick={() => handleApprove(task.id)}>
                              <i className="bi bi-lock-fill me-2"></i> Assinar ECO/EHS
                            </button>
                          </div>
                        )}

                        {/* Rodapé do Card: Tag e Ações */}
                        <div className="d-flex justify-content-between align-items-center pt-2 border-top border-secondary border-opacity-10 mt-auto">
                          <span className="text-secondary fw-bold text-uppercase" style={{ fontSize: '0.7rem', letterSpacing: '0.5px' }}>
                            <i className="bi bi-hash"></i>{task.tag}
                          </span>
                          
                          <div className="d-flex gap-1">
                            <button 
                              className="btn btn-light border btn-sm py-0 px-2 d-flex align-items-center justify-content-center text-secondary hover-bg-light" 
                              style={{ width: '28px', height: '28px' }} 
                              onClick={() => moveTask(task.id, 'prev')} 
                              disabled={col.id === 'backlog'}
                            >
                              <i className="bi bi-chevron-left"></i>
                            </button>
                            <button 
                              className={`btn btn-sm py-0 px-2 d-flex align-items-center justify-content-center transition-all ${needsApproval ? 'btn-secondary opacity-50' : 'btn-light border text-primary hover-bg-light'}`}
                              style={{ width: '28px', height: '28px' }} 
                              onClick={() => moveTask(task.id, 'next')} 
                              disabled={col.id === 'concluido' || needsApproval}
                              title={needsApproval ? 'Aprovação Pendente' : 'Mover para frente'}
                            >
                              {needsApproval ? <i className="bi bi-lock-fill"></i> : <i className="bi bi-chevron-right fw-bold"></i>}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  
                  {colTasks.length === 0 && (
                    <div className="d-flex flex-column align-items-center justify-content-center h-100 py-5 opacity-50">
                      <i className="bi bi-inbox fs-2 text-secondary mb-2"></i>
                      <span className="fw-bold text-secondary small">Vazio</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* MODAL: NOVA DEMANDA */}
        {showModal && (
          <div style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }} onClick={() => setShowModal(false)}>
            <div className="card border-0 shadow-lg d-flex flex-column" style={{ width: '90%', maxWidth: '600px', borderRadius: '16px', maxHeight: '90vh' }} onClick={e => e.stopPropagation()}>
              
              <div className="card-header bg-white py-3 px-4 border-bottom d-flex justify-content-between align-items-center flex-shrink-0" style={{ borderTopLeftRadius: '16px', borderTopRightRadius: '16px' }}>
                <div>
                  <h5 className="fw-bold text-dark mb-0 d-flex align-items-center fs-5"><i className="bi bi-plus-circle me-2 text-primary"></i>Nova Demanda</h5>
                  <div className="text-muted small mt-1">Insira a tarefa manualmente no fluxo do Backlog.</div>
                </div>
                <button className="btn-close" onClick={() => setShowModal(false)}></button>
              </div>

              <div className="card-body p-4 bg-light custom-scrollbar" style={{ overflowY: 'auto' }}>
                <form id="taskForm" onSubmit={handleCreateTask}>
                  <div className="mb-3">
                    <label className="text-muted small fw-bold mb-1">Título da Tarefa</label>
                    <input type="text" className="form-control shadow-none border-secondary border-opacity-25 rounded-3" required value={newTask.title} onChange={e => setNewTask({...newTask, title: e.target.value})} placeholder="Ex: Adequação de segurança estrutural..." />
                  </div>
                  
                  <div className="mb-3">
                    <label className="text-muted small fw-bold mb-1">Descrição Técnica</label>
                    <textarea className="form-control shadow-none border-secondary border-opacity-25 rounded-3 custom-scrollbar" rows={4} value={newTask.description} onChange={e => setNewTask({...newTask, description: e.target.value})} placeholder="Descreva os detalhes e os requisitos da demanda..." />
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
                        <option value="Alta">Alta (Produção parada)</option>
                        <option value="Crítica (Safety)" className="text-danger fw-bold">Crítica (Risco de Segurança)</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-muted small fw-bold mb-1">Tag Organizacional</label>
                    <div className="d-flex gap-2 flex-wrap mt-1">
                      {['Processo', 'Segurança', 'Lean', 'Qualidade'].map(tag => (
                        <button
                          key={tag}
                          type="button"
                          className={`btn btn-sm rounded-pill fw-bold px-3 transition-all ${newTask.tag === tag ? 'btn-primary text-white shadow-sm' : 'bg-white border text-secondary hover-bg-light'}`}
                          onClick={() => setNewTask({...newTask, tag: tag as any})}
                        >
                          {tag}
                        </button>
                      ))}
                    </div>
                  </div>
                </form>
              </div>

              <div className="card-footer bg-white py-3 px-4 d-flex justify-content-end gap-2 flex-shrink-0" style={{ borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px' }}>
                <button type="button" className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" form="taskForm" className="btn btn-primary px-4 fw-bold shadow-sm transition-all"><i className="bi bi-save me-2"></i>Registrar</button>
              </div>
            </div>
          </div>
        )}

      </div>
    </>
  );
};