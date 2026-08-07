import React, { useState, useEffect } from 'react';

interface HistoricoGabarito {
  status: string;
  data: string;
}

interface AlteracaoItem {
  revisao: string;
  motivo: string;
  data: string;
  status: string; 
}

interface GabaritoItem {
  id: string;
  referencia: string;
  nome: string;
  conjunto: string;
  refConjunto: string; 
  data: string;        
  status: string;      
  revisao?: string; 
  motivo?: string;
  historico?: HistoricoGabarito[];
  listaAlteracoes?: AlteracaoItem[]; 
  
  tamanho?: string;
  qtd?: number;
  custoTransformacao?: number; 
  horasExecucao?: number;      
  custoExecucao?: number;      
  valorTotal?: number;         
  tipoCadastro?: string; 
}

export const Gabaritos = () => {
  const [gabaritos, setGabaritos] = useState<GabaritoItem[]>([]);
  const [carregando, setCarregando] = useState(true);
  
  const [abaAtiva, setAbaAtiva] = useState<'base' | 'alteracoes'>('base');
  const [termoBusca, setTermoBusca] = useState('');

  const [modalAcao, setModalAcao] = useState<'painel' | 'editar' | 'alteracao' | 'historico_alteracoes' | 'status' | 'detalhes' | 'novo' | null>(null);
  const [itemSelecionado, setItemSelecionado] = useState<GabaritoItem | null>(null);
  const [formData, setFormData] = useState<any>({});
  
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarView, setCalendarView] = useState(new Date());

  const statusList = ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
  const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const diasSemana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  const carregarGabaritos = () => {
    fetch('http://localhost:3000/api/gabaritos')
      .then((res) => res.json())
      .then((data) => {
        const arraySeguro = Array.isArray(data) ? data : [];
        
        const dadosReais = arraySeguro.map((gab: any) => {
          const h = Number(gab.horas) || 0;
          const transf = Number(gab.mp_custo_transformacao) || 0;
          const custoExecucaoCalc = Number(gab.media_projeto_execucao) || (60 * 1.4 * h);
          const valorTotalCalc = Number(gab.valor_total) || (transf + custoExecucaoCalc);

          return {
            id: gab.id,
            referencia: gab.referencia || '',
            nome: gab.nome || '',
            conjunto: gab.conjunto || '',
            refConjunto: gab.ref_conjunto || '', 
            data: gab.data_criacao || '',        
            status: gab.status_atual || 'Projeto',
            revisao: gab.revisao || 'Rev 00', 
            motivo: gab.motivo || '',         
            listaAlteracoes: gab.lista_alteracoes || [], 
            tamanho: gab.tamanho || 'M',
            qtd: Number(gab.qtd) || 1,
            custoTransformacao: transf,
            horasExecucao: h,
            custoExecucao: custoExecucaoCalc,
            valorTotal: valorTotalCalc,
            historico: gab.historico || []
          };
        });
        
        setGabaritos(dadosReais);
        setCarregando(false);
      })
      .catch((err) => {
        console.error("Erro ao carregar gabaritos:", err);
        setCarregando(false);
      });
  };

  useEffect(() => {
    carregarGabaritos();
  }, []);

  const gabaritosFiltrados = gabaritos.filter((gab) => {
    const buscaMatch = 
      gab.referencia.toLowerCase().includes(termoBusca.toLowerCase()) ||
      gab.nome.toLowerCase().includes(termoBusca.toLowerCase()) ||
      gab.conjunto.toLowerCase().includes(termoBusca.toLowerCase());

    if (!buscaMatch) return false;

    if (abaAtiva === 'base') {
      return true; 
    } else {
      return gab.revisao && gab.revisao !== 'Rev 00'; 
    }
  });

  const getStatusColorHex = (status: string | undefined) => {
    switch(status) {
      case 'Concluído': return '#10b981'; 
      case 'Tryout': return '#f59e0b';
      case 'Fabricação': return '#3b82f6';
      case 'Projeto': return '#0ea5e9';
      default: return '#6c757d';
    }
  };

  const getProximoStatus = (statusAtual: string) => {
    const indice = statusList.indexOf(statusAtual);
    if (indice === -1 || indice === statusList.length - 1) return statusAtual; 
    return statusList[indice + 1];
  };

  const abrirModalAcao = (acao: 'painel' | 'editar' | 'alteracao' | 'historico_alteracoes' | 'status' | 'detalhes' | 'novo', item?: GabaritoItem | null, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setItemSelecionado(item || null);
    setModalAcao(acao);
    setShowStatusDropdown(false); 
    setShowDatePicker(false);
    
    if (acao === 'novo') {
      setFormData({ 
        tipoCadastro: 'novo', 
        nome: '', referencia: '', conjunto: '', refConjunto: '', 
        tamanho: 'M', qtd: 1, horasExecucao: '', custoTransformacao: '' 
      });
    } else if (acao === 'editar' && item) {
      setFormData({ 
        nome: item.nome, referencia: item.referencia, conjunto: item.conjunto, refConjunto: item.refConjunto,
        tamanho: item.tamanho, qtd: item.qtd, horasExecucao: item.horasExecucao, custoTransformacao: item.custoTransformacao
      });
    } else if (acao === 'alteracao') {
      setFormData({ motivo: '' });
    } else if (acao === 'status' && item) {
      
      // INTELIGÊNCIA RESTAURADA: Identifica contexto e busca o status correspondente
      const isContextoAlteracao = abaAtiva === 'alteracoes' && item.listaAlteracoes && item.listaAlteracoes.length > 0;
      const statusAlvo = isContextoAlteracao ? item.listaAlteracoes![0].status : item.status;
      
      const todayStr = new Date().toISOString().split('T')[0];
      setFormData({ 
        status: getProximoStatus(statusAlvo || 'Projeto'), 
        data: todayStr,
        isContextoAlteracao // Memoriza a flag para o momento do clique em "Salvar"
      });
      setCalendarView(new Date()); 
    }
  };

  const parseDecimalSeguro = (valor: string | number) => {
    if (!valor) return 0;
    if (typeof valor === 'number') return valor;
    return Number(valor.replace(/\./g, '').replace(',', '.')) || 0;
  };

  const handleSalvarAcao = async () => {
    if (modalAcao === 'detalhes' || modalAcao === 'painel' || modalAcao === 'historico_alteracoes') {
      setModalAcao(null);
      return;
    }
    
    try {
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
        tamanho: formData.tamanho || 'M',
        qtd: Number(formData.qtd) || 1,
        horas: horasNumber,
        mp_custo_transformacao: transformacaoNumber,
        media_projeto_execucao: execucaoCalculada,
        valor_total: totalCalculado
      };

      if (modalAcao === 'novo') {
        body.status_atual = formData.tipoCadastro === 'existente' ? 'Concluído' : 'Projeto';
        body.data_criacao = new Date().toISOString().split('T')[0];
      } else if (itemSelecionado) {
        url += `/${itemSelecionado.id}`;
        method = 'PUT';
        
        if (modalAcao === 'status') {
          // DIREÇÃO CORRETA: Redireciona para atualizar Alteração ou Projeto Base
          url += formData.isContextoAlteracao ? '/status-alteracao' : '/status';
          
          // ADAPTADOR: Envia os parâmetros para cobrir qualquer versão do seu backend
          body.status_atual = formData.status;
          body.data_criacao = formData.data; 
          body.novoStatus = formData.status; 
          body.dataMudanca = formData.data;
          
        } else if (modalAcao === 'alteracao') {
          url += '/alteracao'; 
          body.motivo = formData.motivo;
        }
      }

      const response = await fetch(url, {
        method: method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      
      if (!response.ok) {
        throw new Error(`Erro ${response.status}: ${await response.text()}`);
      }

      carregarGabaritos();
      if (modalAcao === 'novo' || modalAcao === 'status' || modalAcao === 'alteracao' || modalAcao === 'editar') {
         setModalAcao(null);
      }
      
    } catch (error) {
      console.error("Erro ao salvar no banco:", error);
      alert(`Erro de comunicação com o Banco de Dados.\nVerifique se o backend está mapeando as colunas corretamente.\n\nDetalhe: ${error}`);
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

  const renderCalendarDays = () => {
    const year = calendarView.getFullYear();
    const month = calendarView.getMonth();
    const daysCount = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();

    const days = [];
    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`} style={{ width: '14.28%', padding: '4px' }}></div>);
    }
    for (let d = 1; d <= daysCount; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSelected = formData.data === dateStr;

      days.push(
        <div key={d} className="text-center" style={{ width: '14.28%', padding: '4px' }}>
          <button
            className={`btn btn-sm w-100 rounded-pill fw-bold transition-all ${isSelected ? 'btn-primary shadow-sm text-white' : 'btn-light text-secondary hover-bg-light border-0 bg-transparent'}`}
            onClick={(e) => {
              e.preventDefault();
              setFormData({...formData, data: dateStr});
              setShowDatePicker(false);
            }}
            style={{ height: '38px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto', fontSize: '0.9rem' }}
          >
            {d}
          </button>
        </div>
      );
    }
    return days;
  };

  if (carregando) {
    return <div className="p-5 text-center fw-bold text-muted">Carregando inventário...</div>;
  }

  const isModoAlteracaoUI = abaAtiva === 'alteracoes' && itemSelecionado?.listaAlteracoes && itemSelecionado.listaAlteracoes.length > 0;
  const statusExibicaoVisual = isModoAlteracaoUI ? (itemSelecionado?.listaAlteracoes![0].status || 'Projeto') : itemSelecionado?.status;

  return (
    <>
      <style>{`
        .hover-row:hover { background-color: #f8fafc !important; }
        .card-gabarito { transition: transform 0.2s ease, box-shadow 0.2s ease; }
        .card-gabarito:hover { transform: translateY(-2px); box-shadow: 0 4px 12px rgba(0,0,0,0.05) !important; }
        
        .btn-action-circle {
          width: 32px; height: 32px;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          background-color: #f8fafc; border: 1px solid #e2e8f0;
          color: #64748b; transition: all 0.2s;
        }
        .card-gabarito:hover .btn-action-circle { background-color: #e2e8f0; color: #334155; }
        
        .btn-gestao {
          background-color: #fff;
          border: 1px solid #e2e8f0;
          color: #475569;
          transition: all 0.2s cubic-bezier(0.16, 1, 0.3, 1);
        }
        .btn-gestao:hover { transform: translateY(-2px); box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); }
        .btn-gestao-edit:hover { border-color: #3b82f6; color: #3b82f6; background-color: #eff6ff; }
        .btn-gestao-warn:hover { border-color: #f59e0b; color: #f59e0b; background-color: #fffbeb; }
        .btn-gestao-success:hover { border-color: #10b981; color: #10b981; background-color: #ecfdf5; }
        .btn-gestao-info:hover { border-color: #06b6d4; color: #06b6d4; background-color: #ecfeff; }

        @keyframes slideDownControl {
          from { opacity: 0; transform: translateY(-10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .custom-date-input::-webkit-calendar-picker-indicator {
          background: transparent;
          bottom: 0;
          color: transparent;
          cursor: pointer;
          height: auto;
          left: 0;
          position: absolute;
          right: 0;
          top: 0;
          width: auto;
        }
        .custom-date-input:focus {
          box-shadow: none !important;
          outline: none !important;
        }
        .hover-bg-light:hover {
          background-color: #f1f5f9 !important;
        }
      `}</style>

      <div className="container-fluid p-4 d-flex flex-column" style={{ height: '100vh', overflowY: 'auto', backgroundColor: '#f8fafc' }}>
        
        <div className="d-flex justify-content-between align-items-center mb-4 flex-shrink-0">
          <div>
            <h4 className="fw-bold text-dark mb-1"><i className="bi bi-tools me-2 text-primary"></i>Inventário de Gabaritos</h4>
            <p className="text-muted mb-0 small">Gerenciamento e controle de dispositivos de produção</p>
          </div>
          
          <div className="d-flex gap-3">
            <button className="btn btn-light border bg-white fw-bold shadow-sm text-secondary d-flex align-items-center px-4 transition-all hover-row" style={{ borderRadius: '10px' }}>
              <i className="bi bi-printer me-2"></i> Emitir Relatório
            </button>
            <button 
              className="btn btn-primary fw-bold shadow-sm d-flex align-items-center px-4 transition-all" 
              style={{ borderRadius: '10px' }}
              onClick={() => abrirModalAcao('novo')}
            >
              <i className="bi bi-plus-lg me-2"></i> Novo Gabarito
            </button>
          </div>
        </div>

        <div className="bg-white p-3 rounded-4 shadow-sm border mb-4 flex-shrink-0">
          <div className="position-relative mb-3">
            <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '16px', transform: 'translateY(-50%)' }}></i>
            <input 
              type="text" 
              className="form-control form-control-lg border-light bg-light shadow-none" 
              placeholder="Pesquisar por referência, nome do dispositivo ou conjunto..." 
              style={{ paddingLeft: '45px', fontSize: '0.95rem' }}
              value={termoBusca}
              onChange={(e) => setTermoBusca(e.target.value)}
            />
          </div>

          <div className="d-flex align-items-center border-top pt-3 mt-1">
            <div className="d-flex bg-light rounded-pill border p-1 position-relative" style={{ width: '400px' }}>
              <div 
                className="position-absolute bg-primary rounded-pill shadow-sm" 
                style={{ 
                  top: '4px', bottom: '4px', width: 'calc(50% - 4px)',
                  left: abaAtiva === 'base' ? '4px' : '50%',
                  transition: 'left 0.3s cubic-bezier(0.25, 1, 0.5, 1)', zIndex: 1
                }}
              ></div>
              <button className={`btn btn-sm rounded-pill border-0 position-relative w-50 ${abaAtiva === 'base' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, transition: 'color 0.3s' }} onClick={() => setAbaAtiva('base')}>Projetos</button>
              <button className={`btn btn-sm rounded-pill border-0 position-relative w-50 ${abaAtiva === 'alteracoes' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, transition: 'color 0.3s' }} onClick={() => setAbaAtiva('alteracoes')}>Alterações / Melhorias</button>
            </div>
            
            <div className="ms-auto text-muted small fw-bold">
              {gabaritosFiltrados.length} registro(s) encontrado(s)
            </div>
          </div>
        </div>

        <div className="flex-grow-1" style={{ paddingRight: '4px' }}>
          
          {abaAtiva === 'base' ? (
            <div className="d-flex text-muted fw-bold text-uppercase px-4 mb-2 small" style={{ letterSpacing: '0.5px' }}>
              <div style={{ width: '20%' }}>Referência</div>
              <div style={{ width: '35%' }}>Dispositivo</div>
              <div style={{ width: '20%' }}>Aplicação</div>
              <div style={{ width: '15%', textAlign: 'center' }}>Status Atual</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Ações</div>
            </div>
          ) : (
            <div className="d-flex text-muted fw-bold text-uppercase px-4 mb-2 small" style={{ letterSpacing: '0.5px' }}>
              <div style={{ width: '25%' }}>Gabarito (Ref)</div>
              <div style={{ width: '15%' }}>Revisão</div>
              <div style={{ width: '35%' }}>Motivo da Alteração</div>
              <div style={{ width: '15%', textAlign: 'center' }}>Etapa Alteração</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Ações</div>
            </div>
          )}

          <div className="d-flex flex-column gap-2 pb-5">
            {gabaritosFiltrados.length === 0 ? (
              <div className="text-center py-5">
                <i className="bi bi-inbox text-muted" style={{ fontSize: '3rem', opacity: 0.5 }}></i>
                <h6 className="fw-bold text-muted mt-3">Nenhum registro encontrado nesta categoria.</h6>
              </div>
            ) : (
              gabaritosFiltrados.map((item) => {
                
                const itemContextoAlt = item.listaAlteracoes && item.listaAlteracoes.length > 0;
                const statusListagem = abaAtiva === 'alteracoes' && itemContextoAlt ? (item.listaAlteracoes![0].status || 'Projeto') : item.status;
                const hexColor = getStatusColorHex(statusListagem);

                return abaAtiva === 'base' ? (
                  <div 
                    key={item.id} 
                    className="bg-white p-3 shadow-sm rounded-4 border card-gabarito hover-row" 
                    style={{ borderLeft: `6px solid ${hexColor}`, cursor: 'pointer' }} 
                    onClick={(e) => abrirModalAcao('painel', item, e)}
                  >
                    <div className="d-flex align-items-center">
                      <div style={{ width: '20%' }} className="fw-bold text-dark fs-6">{item.referencia}</div>
                      <div style={{ width: '35%' }} className="pe-3">
                        <div className="text-secondary fw-medium">{item.nome}</div>
                      </div>
                      <div style={{ width: '20%' }} className="d-flex flex-column justify-content-center pe-2">
                        <span className="text-dark fw-medium" style={{ fontSize: '0.9rem' }}>{item.conjunto}</span>
                        <span className="text-muted" style={{ fontSize: '0.75rem' }}>Ref: {item.refConjunto}</span>
                      </div>
                      <div style={{ width: '15%', textAlign: 'center' }}>
                        <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: hexColor, color: '#fff' }}>{statusListagem}</span>
                      </div>
                      <div style={{ width: '10%' }} className="d-flex justify-content-center">
                        <div className="btn-action-circle">
                          <i className="bi bi-three-dots"></i>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div 
                    key={item.id} 
                    className="bg-white p-3 shadow-sm rounded-4 border card-gabarito hover-row" 
                    style={{ borderLeft: `6px solid #f59e0b`, cursor: 'pointer' }} 
                    onClick={(e) => abrirModalAcao('painel', item, e)}
                  >
                    <div className="d-flex align-items-center">
                      <div style={{ width: '25%' }} className="pe-2">
                        <div className="fw-bold text-dark fs-6">{item.referencia}</div>
                        <div className="text-muted" style={{ fontSize: '0.75rem' }} title={item.nome}>
                          {item.nome.length > 35 ? item.nome.substring(0, 35) + '...' : item.nome}
                        </div>
                      </div>
                      <div style={{ width: '15%' }}>
                        <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                          {item.revisao}
                        </span>
                      </div>
                      <div style={{ width: '35%' }} className="pe-3">
                        <div className="text-secondary fw-medium" style={{ fontSize: '0.9rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                          {item.motivo || "Nenhum motivo registrado."}
                        </div>
                      </div>
                      <div style={{ width: '15%', textAlign: 'center' }}>
                        <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: hexColor, color: '#fff' }}>{statusListagem}</span>
                      </div>
                      <div style={{ width: '10%' }} className="d-flex justify-content-center">
                        <div className="btn-action-circle">
                          <i className="bi bi-three-dots"></i>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {modalAcao && (
          <div 
            style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050,
              display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)'
            }}
            onClick={() => setModalAcao(null)}
          >
            <div 
              className="card border-0 shadow-lg" 
              style={{ 
                width: '95%', 
                maxWidth: (modalAcao === 'detalhes' || modalAcao === 'novo' || modalAcao === 'editar' || modalAcao === 'painel' || modalAcao === 'historico_alteracoes' || modalAcao === 'status') ? '900px' : '500px', 
                borderRadius: '16px', 
                overflow: modalAcao === 'status' ? 'visible' : 'hidden', 
                animation: 'slideDownControl 0.2s ease-out',
                maxHeight: '95vh'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              
              <div className="card-header bg-white pt-4 pb-3 px-4 px-md-5 border-bottom d-flex justify-content-between align-items-center flex-shrink-0">
                <div>
                  <h5 className="fw-bold text-dark mb-0 d-flex align-items-center">
                    {modalAcao === 'novo' && <><i className="bi bi-node-plus-fill me-2 text-primary"></i> Cadastrar Novo Gabarito</>}
                    {modalAcao === 'editar' && <><i className="bi bi-pencil-square me-2 text-primary"></i> Editar Cadastro</>}
                    {modalAcao === 'alteracao' && <><i className="bi bi-tools me-2 text-warning"></i> Registrar Nova Alteração</>}
                    {modalAcao === 'historico_alteracoes' && <><i className="bi bi-clock-history me-2 text-warning"></i> Histórico de Alterações e Melhorias</>}
                    {modalAcao === 'status' && <><i className="bi bi-check2-circle me-2 text-success"></i> Atualizar Etapa {formData.isContextoAlteracao ? 'da Alteração' : 'do Projeto'}</>}
                    {modalAcao === 'detalhes' && <><i className="bi bi-bar-chart-steps me-2 text-info"></i> Detalhamento e Relatório de Custos</>}
                    {modalAcao === 'painel' && <><i className="bi bi-gear-wide-connected me-2 text-primary"></i> Gestão do Gabarito</>}
                  </h5>
                  {modalAcao !== 'novo' && <div className="text-muted small mt-1">{itemSelecionado?.referencia} - {itemSelecionado?.nome}</div>}
                  {modalAcao === 'novo' && <div className="text-muted small mt-1">Preencha os dados base e as especificações de manufatura.</div>}
                </div>
                <button className="btn-close" onClick={() => setModalAcao(null)} style={{ cursor: 'pointer' }}></button>
              </div>

              <div className="card-body p-4 p-md-5 bg-light" style={{ overflowY: modalAcao === 'status' ? 'visible' : 'auto' }}>
                
                {modalAcao === 'painel' && itemSelecionado && (
                   <div className="row g-4 align-items-stretch justify-content-center">
                     
                     <div className="col-md-6">
                       <h6 className="fw-bold text-secondary small mb-3 text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-info-circle-fill me-2 text-primary"></i>Detalhes do Cadastro</h6>
                       <div className="bg-white p-4 rounded-4 shadow-sm border h-100 d-flex flex-column">
                         <div className="d-flex justify-content-between mb-3 pb-3 border-bottom">
                           <span className="text-muted fw-bold">Data de Registro:</span>
                           <span className="text-dark fw-bold">{itemSelecionado.data}</span>
                         </div>
                         <div className="d-flex justify-content-between mb-3 pb-3 border-bottom">
                           <span className="text-muted fw-bold">ID do Sistema:</span>
                           <span className="text-dark fw-bold">{String(itemSelecionado.id).padStart(4, '0')}</span>
                         </div>
                         <div className="d-flex justify-content-between mb-3 pb-3 border-bottom">
                           <span className="text-muted fw-bold">Tamanho Base:</span>
                           <span className="badge bg-dark rounded-pill px-3 py-1">{itemSelecionado.tamanho}</span>
                         </div>
                         <div className="d-flex justify-content-between mt-auto pt-3 bg-light px-3 py-2 rounded">
                           <span className="text-dark fw-bold">Etapa de Trabalho:</span>
                           <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: getStatusColorHex(statusExibicaoVisual), color: '#fff' }}>{statusExibicaoVisual}</span>
                         </div>
                       </div>
                     </div>

                     <div className="col-md-6">
                       <h6 className="fw-bold text-secondary small mb-3 text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-lightning-charge-fill me-2 text-warning"></i>Ações de Gestão</h6>
                       <div className="bg-white p-4 rounded-4 shadow-sm border h-100 d-flex flex-column justify-content-center gap-3">
                         
                         <button className="btn fw-bold w-100 text-start py-3 px-4 btn-gestao btn-gestao-edit rounded-3" onClick={(e) => abrirModalAcao('editar', itemSelecionado, e)}>
                           <i className="bi bi-pencil-square me-3 fs-5"></i> Editar Cadastro
                         </button>
                         
                         <button className="btn fw-bold w-100 text-start py-3 px-4 btn-gestao btn-gestao-warn rounded-3" onClick={(e) => abrirModalAcao('historico_alteracoes', itemSelecionado, e)}>
                           <i className="bi bi-clock-history me-3 fs-5"></i> Histórico de Alterações
                         </button>

                         <button className="btn fw-bold w-100 text-start py-3 px-4 btn-gestao btn-gestao-success rounded-3" onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}>
                           <i className="bi bi-check2-circle me-3 fs-5"></i> Atualizar Etapa {isModoAlteracaoUI && '(Alteração)'}
                         </button>
                         
                         <button className="btn fw-bold w-100 text-start py-3 px-4 btn-gestao btn-gestao-info rounded-3" onClick={(e) => abrirModalAcao('detalhes', itemSelecionado, e)}>
                           <i className="bi bi-file-earmark-bar-graph me-3 fs-5"></i> Detalhamento de Custos
                         </button>
                       </div>
                     </div>

                   </div>
                )}

                {modalAcao === 'historico_alteracoes' && itemSelecionado && (
                  <div className="row g-4">
                    <div className="col-12">
                      <div className="d-flex justify-content-between align-items-center mb-4">
                         <h6 className="fw-bold text-secondary mb-0 text-uppercase" style={{ letterSpacing: '0.5px' }}>Linha do Tempo de Manutenções</h6>
                         <button className="btn btn-success fw-bold shadow-sm px-4" onClick={(e) => abrirModalAcao('alteracao', itemSelecionado, e)}>
                           <i className="bi bi-plus-lg me-2"></i> Nova Alteração
                         </button>
                      </div>

                      <div className="bg-white p-4 p-md-5 rounded-4 shadow-sm border">
                         {itemSelecionado.listaAlteracoes && itemSelecionado.listaAlteracoes.length > 0 ? (
                           <div className="position-relative">
                             <div className="position-absolute" style={{ left: '9px', top: '10px', bottom: '10px', width: '2px', backgroundColor: '#e2e8f0' }}></div>
                             
                             {itemSelecionado.listaAlteracoes.map((alt, index) => {
                                const isUltima = index === 0; 
                                
                                return (
                                 <div key={index} className="ms-4 position-relative mb-5">
                                   <div className={`position-absolute rounded-circle shadow-sm ${isUltima ? 'bg-warning' : 'bg-secondary'}`} style={{ width: '20px', height: '20px', left: '-33px', top: '2px', border: '4px solid white' }}></div>
                                   
                                   <div className="d-flex justify-content-between align-items-center mb-2">
                                     <div className="d-flex align-items-center gap-2">
                                         <span className="badge rounded-pill px-3 py-2" style={{ backgroundColor: isUltima ? '#fef3c7' : '#f1f5f9', color: isUltima ? '#b45309' : '#64748b', border: `1px solid ${isUltima ? '#fde68a' : '#e2e8f0'}` }}>
                                            {alt.revisao}
                                         </span>
                                         <span className="text-muted small fw-bold"><i className="bi bi-calendar-event me-1"></i> {alt.data}</span>
                                     </div>

                                     {isUltima ? (
                                        <div className="d-flex align-items-center gap-2">
                                            <span className="text-muted small fw-bold me-1">Etapa Atual:</span>
                                            <span className="badge rounded-pill px-3 py-1 shadow-sm fs-6" style={{ backgroundColor: getStatusColorHex(alt.status || 'Projeto'), color: '#fff' }}>{alt.status || 'Projeto'}</span>
                                        </div>
                                     ) : (
                                         <span className="badge rounded-pill px-3 py-1 bg-success text-white shadow-sm"><i className="bi bi-check-all me-1"></i> Concluído</span>
                                     )}
                                   </div>

                                   <div className="bg-light p-3 rounded-3 border">
                                     <p className="text-dark mb-0 fw-medium">{alt.motivo}</p>
                                   </div>
                                 </div>
                               )
                             })}
                           </div>
                         ) : (
                           <div className="text-center py-5">
                             <i className="bi bi-inbox text-muted mb-3" style={{ fontSize: '3rem', opacity: 0.5 }}></i>
                             <h6 className="fw-bold text-muted">Nenhuma alteração registrada para este gabarito.</h6>
                             <p className="text-muted small">A peça ainda se encontra no seu projeto original base (Rev 00).</p>
                           </div>
                         )}
                      </div>
                    </div>
                  </div>
                )}

                {modalAcao === 'status' && (
                  <div 
                    className="row justify-content-center position-relative"
                    style={{ 
                      paddingBottom: showDatePicker ? '310px' : showStatusDropdown ? '110px' : '0', 
                      transition: 'padding-bottom 0.3s cubic-bezier(0.4, 0, 0.2, 1)' 
                    }}
                  >
                    
                    {(showStatusDropdown || showDatePicker) && (
                       <div 
                         className="position-fixed top-0 start-0 w-100 h-100" 
                         style={{ zIndex: 9998 }} 
                         onClick={(e) => { e.stopPropagation(); setShowStatusDropdown(false); setShowDatePicker(false); }}
                       ></div>
                    )}

                    <div className="col-md-11">
                      <div className="d-flex flex-column flex-md-row gap-4">
                        
                        <div className="flex-grow-1 position-relative">
                           <div 
                             className="bg-white border border-2 border-light rounded-4 d-flex align-items-center p-2 transition-all shadow-sm" 
                             onClick={() => { setShowDatePicker(false); setShowStatusDropdown(!showStatusDropdown); }} 
                             style={{ cursor: 'pointer' }}
                           >
                              <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}>
                                 <i className="bi bi-tag-fill fs-5"></i>
                              </div>
                              <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                                 <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: '0.5px' }}>Etapa do Projeto</span>
                                 <span className="fw-bold text-dark" style={{ fontSize: '1.1rem', marginTop: '-2px' }}>{formData.status}</span>
                              </div>
                              <div className="me-3 text-muted">
                                 <i className={`bi bi-chevron-${showStatusDropdown ? 'up' : 'down'}`}></i>
                              </div>
                           </div>
                           
                           {showStatusDropdown && (
                              <div className="position-absolute bg-white border border-light rounded-4 shadow-lg p-3 w-100" style={{ top: '105%', left: '0', zIndex: 9999 }}>
                                <div className="row g-2">
                                  {statusList.map(s => (
                                    <div className="col-6" key={s}>
                                      <button
                                        className={`btn w-100 rounded-pill fw-bold py-2 transition-all ${formData.status === s ? 'btn-primary shadow-sm' : 'bg-light text-muted border-0 hover-bg-light'}`}
                                        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFormData({...formData, status: s}); setShowStatusDropdown(false); }}
                                      >
                                        {s}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              </div>
                           )}
                        </div>

                        <div className="flex-grow-1 position-relative">
                           <div 
                             className="bg-white border border-2 border-light rounded-4 shadow-sm d-flex align-items-center p-2 position-relative"
                             onClick={() => { setShowStatusDropdown(false); setShowDatePicker(!showDatePicker); }}
                             style={{ cursor: 'pointer' }}
                           >
                              <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}>
                                 <i className="bi bi-calendar3 fs-5"></i>
                              </div>
                              <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                                 <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.65rem', letterSpacing: '0.5px' }}>Data Efetiva</span>
                                 <span className="fw-bold text-dark" style={{ fontSize: '1.1rem', marginTop: '-2px' }}>
                                    {formatarDataVisual(formData.data)}
                                 </span>
                              </div>
                              <div className="me-3 text-muted">
                                 <i className={`bi bi-chevron-${showDatePicker ? 'up' : 'down'}`}></i>
                              </div>
                           </div>

                           {showDatePicker && (
                             <div className="position-absolute bg-white border border-light rounded-4 shadow-lg p-3" style={{ top: '105%', left: '50%', transform: 'translateX(-50%)', zIndex: 9999, width: '340px' }}>
                               
                               <div className="d-flex justify-content-between align-items-center mb-3 pb-3 border-bottom border-light">
                                 <button 
                                    className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0" 
                                    style={{ width: '38px', height: '38px' }} 
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(calendarView.getFullYear(), calendarView.getMonth() - 1, 1)); }}
                                 >
                                   <i className="bi bi-chevron-left"></i>
                                 </button>
                                 <span className="fw-bold fs-5 text-dark">
                                   {meses[calendarView.getMonth()]} {calendarView.getFullYear()}
                                 </span>
                                 <button 
                                    className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0" 
                                    style={{ width: '38px', height: '38px' }} 
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(calendarView.getFullYear(), calendarView.getMonth() + 1, 1)); }}
                                 >
                                   <i className="bi bi-chevron-right"></i>
                                 </button>
                               </div>

                               <div className="d-flex text-muted small fw-bold mb-2">
                                 {diasSemana.map((d, i) => <div key={i} className="text-center" style={{ width: '14.28%' }}>{d}</div>)}
                               </div>
                               <div className="d-flex flex-wrap">
                                 {renderCalendarDays()}
                               </div>

                             </div>
                           )}

                        </div>

                      </div>

                    </div>
                  </div>
                )}

                {(modalAcao === 'editar' || modalAcao === 'novo') && (
                  <>
                    {modalAcao === 'novo' && (
                      <div className="d-flex justify-content-center mb-4 pb-3 border-bottom border-light">
                        <div className="d-flex bg-white rounded-pill border p-1 position-relative shadow-sm" style={{ width: '380px' }}>
                           <div 
                             className="position-absolute bg-primary rounded-pill shadow-sm" 
                             style={{ 
                               top: '4px', bottom: '4px', width: 'calc(50% - 4px)',
                               left: formData.tipoCadastro === 'novo' ? '4px' : '50%',
                               transition: 'left 0.3s cubic-bezier(0.25, 1, 0.5, 1)', zIndex: 1
                             }}
                           ></div>
                           <button 
                             className={`btn btn-sm rounded-pill w-50 position-relative fw-bold transition-all border-0 ${formData.tipoCadastro === 'novo' ? 'text-white' : 'text-muted'}`}
                             style={{ zIndex: 2 }}
                             onClick={(e) => { e.preventDefault(); setFormData({...formData, tipoCadastro: 'novo'}); }}
                           >
                             <i className="bi bi-asterisk me-2"></i>Projeto Novo
                           </button>
                           <button 
                             className={`btn btn-sm rounded-pill w-50 position-relative fw-bold transition-all border-0 ${formData.tipoCadastro === 'existente' ? 'text-white' : 'text-muted'}`}
                             style={{ zIndex: 2 }}
                             onClick={(e) => { e.preventDefault(); setFormData({...formData, tipoCadastro: 'existente'}); }}
                           >
                             <i className="bi bi-box-arrow-in-down me-2"></i>Existente
                           </button>
                        </div>
                      </div>
                    )}

                    <div className="row g-4 align-items-stretch">
                      <div className="col-md-6">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase"><i className="bi bi-info-square me-2 text-primary"></i>Dados Base</h6>
                        <div className="bg-white p-3 p-md-4 rounded-4 border shadow-sm h-100 d-flex flex-column gap-3">
                          <div>
                            <label className="text-muted small fw-bold mb-1">Nome do Dispositivo</label>
                            <input type="text" className="form-control shadow-none" placeholder="Ex: Gabarito de Furação" value={formData.nome || ''} onChange={e => setFormData({...formData, nome: e.target.value})} />
                          </div>
                          <div>
                            <label className="text-muted small fw-bold mb-1">Referência</label>
                            <input type="text" className="form-control shadow-none" placeholder="Ex: GAB-001" value={formData.referencia || ''} onChange={e => setFormData({...formData, referencia: e.target.value})} />
                          </div>
                          <div>
                            <label className="text-muted small fw-bold mb-1">Conjunto de Aplicação</label>
                            <input type="text" className="form-control shadow-none" placeholder="Ex: Suporte Motor" value={formData.conjunto || ''} onChange={e => setFormData({...formData, conjunto: e.target.value})} />
                          </div>
                          <div>
                            <label className="text-muted small fw-bold mb-1">Ref. do Conjunto</label>
                            <input type="text" className="form-control shadow-none" placeholder="Ex: CJ-100" value={formData.refConjunto || ''} onChange={e => setFormData({...formData, refConjunto: e.target.value})} />
                          </div>
                        </div>
                      </div>

                      <div className="col-md-6">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase"><i className="bi bi-calculator me-2 text-warning"></i>Especificações e Custos</h6>
                        <div className="bg-white p-3 p-md-4 rounded-4 border shadow-sm h-100 d-flex flex-column gap-3">
                          
                          <div className="row g-2">
                            <div className="col-6">
                              <label className="text-muted small fw-bold mb-1">Tamanho</label>
                              <select className="form-select shadow-none" value={formData.tamanho || 'M'} onChange={e => setFormData({...formData, tamanho: e.target.value})}>
                                <option value="PP">Muito Pequeno (PP)</option>
                                <option value="P">Pequeno (P)</option>
                                <option value="M">Médio (M)</option>
                                <option value="G1">Grande (G1)</option>
                                <option value="G2">Extra Grande (G2)</option>
                              </select>
                            </div>
                            <div className="col-6">
                              <label className="text-muted small fw-bold mb-1">Unidades (QTD)</label>
                              <input type="number" className="form-control shadow-none" min="1" value={formData.qtd || 1} onChange={e => setFormData({...formData, qtd: Number(e.target.value)})} />
                            </div>
                          </div>

                          <div className="row g-2">
                            <div className="col-6">
                              <label className="text-muted small fw-bold mb-1">Horas de Execução</label>
                              <div className="input-group">
                                <input type="text" className="form-control shadow-none" placeholder="Ex: 10,5" value={formData.horasExecucao} onChange={e => setFormData({...formData, horasExecucao: e.target.value})} />
                                <span className="input-group-text bg-light text-muted fw-bold">h</span>
                              </div>
                            </div>
                            <div className="col-6">
                              <label className="text-muted small fw-bold mb-1">MP + Transformação</label>
                              <div className="input-group">
                                <span className="input-group-text bg-light text-muted fw-bold">R$</span>
                                <input type="text" className="form-control shadow-none" placeholder="Ex: 1500,00" value={formData.custoTransformacao} onChange={e => setFormData({...formData, custoTransformacao: e.target.value})} />
                              </div>
                            </div>
                          </div>

                          <div className="mt-auto pt-3 border-top border-2 border-light">
                            <div className="d-flex justify-content-between align-items-center mb-2">
                              <span className="text-muted small fw-bold">Custo de Execução <span className="opacity-50">(60 * 1.4 * H)</span>:</span>
                              <span className="text-secondary fw-bold small">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.custoExec)}</span>
                            </div>
                            <div className="d-flex justify-content-between align-items-center bg-light p-2 rounded border border-success border-opacity-50">
                              <span className="text-dark fw-bold text-uppercase" style={{ fontSize: '0.85rem' }}>Valor Total Lançado:</span>
                              <span className="text-success fw-bold fs-6">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.total)}</span>
                            </div>
                          </div>

                        </div>
                      </div>
                    </div>
                  </>
                )}

                {modalAcao === 'alteracao' && (
                  <div className="row g-3 justify-content-center">
                    <div className="col-md-10">
                      <div className="alert alert-warning border-warning small mb-4">
                        <i className="bi bi-info-circle-fill me-2"></i>
                        A manutenção criará um novo registro independente na tabela e retornará a etapa de trabalho para <strong>Projeto</strong>.
                      </div>
                      <label className="text-muted small fw-bold mb-2">Descreva os detalhes e o motivo da manutenção/melhoria solicitada</label>
                      <textarea className="form-control shadow-none border-light bg-white p-3 rounded-4 shadow-sm" rows={6} placeholder="Ex: Reforço da solda no pino base..." value={formData.motivo || ''} onChange={e => setFormData({...formData, motivo: e.target.value})}></textarea>
                    </div>
                  </div>
                )}

                {modalAcao === 'detalhes' && itemSelecionado && (
                  <div className="row g-4 align-items-stretch">
                    <div className="col-md-6">
                      <div className="bg-white p-3 p-md-4 rounded-4 border shadow-sm h-100 d-flex flex-column">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-box-seam me-2 text-primary"></i>Especificações Físicas</h6>
                        <div className="d-flex justify-content-between mb-3 pb-2 border-bottom">
                          <span className="text-muted small fw-bold">Tamanho do Gabarito:</span>
                          <span className="badge bg-dark rounded-pill px-3 py-2">{itemSelecionado.tamanho}</span>
                        </div>
                        <div className="d-flex justify-content-between mt-auto">
                          <span className="text-muted small fw-bold">Dispositivos Produzidos (QTD):</span>
                          <span className="text-dark small fw-bold">{itemSelecionado.qtd} un</span>
                        </div>
                      </div>
                    </div>
                    
                    <div className="col-md-6">
                      <div className="bg-white p-3 p-md-4 rounded-4 border shadow-sm h-100 d-flex flex-column">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-stopwatch me-2 text-warning"></i>Tempo de Execução</h6>
                        <div className="d-flex justify-content-between mb-3 pb-2 border-bottom">
                          <span className="text-muted small fw-bold">Horas Investidas:</span>
                          <span className="text-dark small fw-bold">{itemSelecionado.horasExecucao} h</span>
                        </div>
                        <div className="d-flex justify-content-between mt-auto">
                          <span className="text-muted small fw-bold">Média Custo/Hora:</span>
                          <span className="text-dark small fw-bold">
                            {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((itemSelecionado.custoExecucao || 0) / (itemSelecionado.horasExecucao || 1))}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="col-12">
                      <div className="bg-white p-4 rounded-4 border shadow-sm border-start border-4 border-info">
                         <h6 className="fw-bold text-secondary mb-3 small text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-cash-coin me-2 text-success"></i>Composição do Valor Total do Imobilizado</h6>
                         
                         <div className="d-flex justify-content-between align-items-center mb-2">
                            <span className="text-muted small fw-bold">MP + Custo de Transformação:</span>
                            <span className="text-dark fw-medium">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoTransformacao || 0)}</span>
                         </div>
                         <div className="d-flex justify-content-between align-items-center mb-3">
                            <span className="text-muted small fw-bold">Média de Projeto e Execução <span className="opacity-50">(60 * 1.4 * H)</span>:</span>
                            <span className="text-dark fw-medium">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoExecucao || 0)}</span>
                         </div>
                         
                         <div className="d-flex justify-content-between align-items-center mt-3 pt-3 border-top border-2">
                            <span className="text-dark fw-bold text-uppercase">Valor Total Lançado:</span>
                            <span className="text-primary fw-bold fs-4">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.valorTotal || 0)}</span>
                         </div>
                       </div>
                    </div>
                  </div>
                )}

              </div>

              <div className="card-footer bg-white p-3 px-md-4 d-flex justify-content-end border-top flex-shrink-0">
                {modalAcao === 'detalhes' || modalAcao === 'painel' || modalAcao === 'historico_alteracoes' ? (
                  <button className="btn btn-primary fw-bold px-4 shadow-sm" onClick={() => setModalAcao(null)}>Fechar Janela</button>
                ) : (
                  <>
                    <button className="btn btn-light fw-bold text-muted me-2 border shadow-sm px-4" onClick={() => setModalAcao(null)}>Cancelar</button>
                    <button 
                      className={`btn fw-bold px-4 shadow-sm ${modalAcao === 'novo' || modalAcao === 'editar' ? 'btn-primary' : 'btn-success'}`} 
                      onClick={handleSalvarAcao}
                    >
                      {modalAcao === 'novo' ? 'Salvar Cadastro' : 'Confirmar Ação'}
                    </button>
                  </>
                )}
              </div>

            </div>
          </div>
        )}

      </div>
    </>
  );
};