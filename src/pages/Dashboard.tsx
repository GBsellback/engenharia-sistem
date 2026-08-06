import React, { useState, useEffect } from 'react';

interface KPIProps {
  title: string;
  value: string;
  meta: string;
  icon: string;
  colorHex: string;
  onClick: () => void;
}

interface HistoricoGabarito {
  status: string;
  data: string;
}

interface HistoricoIT {
  revisao: string;
  motivo: string;
  data: string;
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
}

interface ITItem {
  id: string;
  codigo: string;
  titulo: string;
  aplicacao: string;
  revisao: string;
  data: string;
  autor: string;
  status?: string; 
  historico?: HistoricoIT[];
}

const KpiCard = ({ title, value, meta, icon, colorHex, onClick }: KPIProps) => {
  return (
    <div className="col-xl-3 col-lg-3 col-md-6 mb-3">
      <div 
        className="kpi-card h-100 bg-white p-3" 
        onClick={onClick}
        style={{ 
          borderLeft: `5px solid ${colorHex}`, borderRadius: '12px', cursor: 'pointer',
          boxShadow: '0 0.125rem 0.25rem rgba(0,0,0,0.075)', transition: 'transform 0.2s ease, box-shadow 0.2s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-4px)';
          e.currentTarget.style.boxShadow = '0 10px 15px rgba(0,0,0,0.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 0.125rem 0.25rem rgba(0,0,0,0.075)';
        }}
      >
        <div className="d-flex justify-content-between align-items-center pb-1">
          <div className="fw-bold text-secondary small text-uppercase">{title}</div>
          <i className={`bi ${icon} fs-5`} style={{ color: colorHex }}></i>
        </div>
        <div>
          <div className="fw-bold fs-3" style={{ color: colorHex, lineHeight: '1' }}>{value}</div>
          <div className="text-muted mt-1" style={{ fontSize: '0.75rem' }}>{meta}</div>
        </div>
      </div>
    </div>
  );
};

export const Dashboard = () => {
  const [modalAtivo, setModalAtivo] = useState<string | null>(null);
  const [itemExpandidoModal, setItemExpandidoModal] = useState<string | null>(null);
  
  const [itemAcaoModal, setItemAcaoModal] = useState<GabaritoItem | null>(null);

  const [dados, setDados] = useState({
    pendentesNovos: [] as GabaritoItem[],
    pendentesAtu: [] as GabaritoItem[],
    concluidosNovos: [] as GabaritoItem[],
    concluidosAtu: [] as GabaritoItem[],
    pendentesITsNovas: [] as ITItem[],
    pendentesITsRev: [] as ITItem[],
    concluidasITsNovas: [] as ITItem[],
    concluidasITsRev: [] as ITItem[]
  });
  
  const [carregando, setCarregando] = useState(true);
  const [abaTabela, setAbaTabela] = useState<'gabaritos' | 'atualizacoes' | 'novasITs' | 'revisoesITs'>('gabaritos');

  const hoje = new Date();
  const mesAnoAtual = `${String(hoje.getMonth() + 1).padStart(2, '0')}/${hoje.getFullYear()}`;
  
  const dataHojeInput = hoje.toISOString().split('T')[0];
  const [updateStatus, setUpdateStatus] = useState('Liberado');
  const [updateData, setUpdateData] = useState(dataHojeInput);

  const carregarDashboard = () => {
    fetch('http://localhost:3000/api/dashboard')
      .then((res) => res.json())
      .then((data) => {
        const todosGab: GabaritoItem[] = data.gabaritos || []; 
        const todasITs: ITItem[] = data.its || [];

        const pendentesGab = todosGab.filter(g => g.status !== 'Liberado');
        const pendentesNovos = pendentesGab.filter(g => !g.revisao || g.revisao === 'Rev 00');
        const pendentesAtu = pendentesGab.filter(g => g.revisao && g.revisao !== 'Rev 00');

        const concluidosGabMes = todosGab.filter(g => {
          if (g.status !== 'Liberado') return false;
          if (!g.historico || g.historico.length === 0) return true; 
          const ultimaData = g.historico[g.historico.length - 1].data;
          return ultimaData.includes(mesAnoAtual);
        });
        const concluidosNovos = concluidosGabMes.filter(g => !g.revisao || g.revisao === 'Rev 00');
        const concluidosAtu = concluidosGabMes.filter(g => g.revisao && g.revisao !== 'Rev 00');

        const pendentesITs = todasITs.filter(it => it.status !== 'Liberado' && it.status !== 'Concluído');
        const pendentesITsNovas = pendentesITs.filter(it => it.revisao === 'Rev 00');
        const pendentesITsRev = pendentesITs.filter(it => it.revisao !== 'Rev 00');

        const concluidasITsMes = todasITs.filter(it => {
          if (it.status !== 'Liberado' && it.status !== 'Concluído' && it.status) return false;
          return it.data.includes(mesAnoAtual);
        });
        const concluidasITsNovas = concluidasITsMes.filter(it => it.revisao === 'Rev 00');
        const concluidasITsRev = concluidasITsMes.filter(it => it.revisao !== 'Rev 00');

        setDados({ 
          pendentesNovos, pendentesAtu, concluidosNovos, concluidosAtu,
          pendentesITsNovas, pendentesITsRev, concluidasITsNovas, concluidasITsRev
        });
        setCarregando(false);
      })
      .catch((err) => {
        console.error("Erro ao conectar com o backend:", err);
        setCarregando(false);
      });
  };

  useEffect(() => {
    carregarDashboard();
  }, []);

  const getStatusColorHex = (status: string | undefined) => {
    switch(status) {
      case 'Liberado': return '#10b981';
      case 'Concluído': return '#8b5cf6';
      case 'Tryout': return '#f59e0b';
      case 'Fabricação': return '#3b82f6';
      case 'Projeto': return '#0ea5e9';
      default: return '#6c757d';
    }
  };

  const getProximoStatus = (statusAtual: string) => {
    if (statusAtual === 'Projeto') return 'Fabricação';
    if (statusAtual === 'Fabricação') return 'Tryout';
    if (statusAtual === 'Tryout') return 'Concluído';
    if (statusAtual === 'Concluído') return 'Liberado';
    return 'Liberado';
  };

  const handleOpenModal = (modalName: string | null) => {
    setModalAtivo(modalName);
    setItemExpandidoModal(null);
  };

  const handleAbrirAcaoModal = (item: GabaritoItem) => {
    setItemAcaoModal(item);
    setUpdateStatus(getProximoStatus(item.status));
    setUpdateData(dataHojeInput);
  };

  const handleSalvarStatus = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const res = await fetch(`http://localhost:3000/api/gabaritos/${id}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ novoStatus: updateStatus, dataMudanca: updateData })
      });
      if (res.ok) {
        carregarDashboard();
        setItemAcaoModal(null);
      }
    } catch (error) {
      console.error("Erro ao salvar status:", error);
    }
  };

  const renderTimeline = (historico?: HistoricoGabarito[]) => {
    return (
      <div className="mt-4 pt-3 border-top">
        <h6 className="fw-bold text-secondary mb-3 small text-uppercase"><i className="bi bi-clock-history me-2"></i>Histórico de Produção</h6>
        <div className="d-flex position-relative justify-content-between align-items-start px-4">
          <div className="position-absolute" style={{ top: '6px', left: '2rem', right: '2rem', height: '2px', backgroundColor: '#eef2f6', zIndex: 0 }}></div>
          {historico?.map((h, index) => (
            <div key={index} className="d-flex flex-column align-items-center position-relative" style={{ zIndex: 1 }}>
              <div className="rounded-circle mb-2" style={{ width: '14px', height: '14px', backgroundColor: getStatusColorHex(h.status), border: '2px solid #fff', boxShadow: '0 0 0 2px #eef2f6' }}></div>
              <div className="fw-bold text-dark" style={{ fontSize: '0.8rem' }}>{h.status}</div>
              <div className="text-muted" style={{ fontSize: '0.7rem' }}>{h.data}</div>
            </div>
          ))}
        </div>
      </div>
    );
  };

  const renderLista = (listaAtual: any[], isIT: boolean) => {
    if (listaAtual.length === 0) {
      return (
        <div className="d-flex flex-column align-items-center justify-content-center h-100 pb-5" style={{ opacity: 0.6 }}>
          <i className="bi bi-inbox-fill fs-1 mb-2 text-secondary"></i>
          <h6 className="fw-bold text-secondary mb-1">Nenhuma pendência encontrada</h6>
          <span className="small text-muted">Todos os processos desta categoria estão concluídos.</span>
        </div>
      );
    }

    return (
      <div className="d-flex flex-column gap-2 pe-1 pb-2">
        {listaAtual.map((item) => {
          const hexColor = isIT ? '#8b5cf6' : getStatusColorHex(item.status);

          return (
            <div 
              key={isIT ? `it-${item.id}` : `gab-${item.id}`} 
              className="d-flex align-items-center bg-white p-3 shadow-sm card-interativo hover-row" 
              style={{ borderRadius: '10px', border: '1px solid #eef2f6', borderLeft: `6px solid ${hexColor}`, cursor: isIT ? 'default' : 'pointer' }}
              onClick={() => !isIT && handleAbrirAcaoModal(item)}
            >
              <div style={{ width: '15%' }} className="text-muted fw-medium">{item.data}</div>
              <div style={{ width: '20%' }} className="fw-bold text-dark">{item.referencia || item.codigo}</div>
              <div style={{ width: '35%' }} className="pe-2">
                <div className="text-secondary fw-medium">
                  {item.nome || item.titulo} 
                  <span className="badge bg-light text-secondary border rounded-pill px-2 py-0 ms-1">{item.revisao}</span>
                </div>
              </div>
              <div style={{ width: '15%' }}>
                <div className="text-dark fw-medium" style={{ fontSize: '0.85rem' }}>{item.conjunto || item.aplicacao}</div>
                {!isIT && <div className="text-muted" style={{ fontSize: '0.75rem' }}>Ref: {item.refConjunto}</div>}
              </div>
              <div style={{ width: '15%', textAlign: 'center' }}>
                <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: hexColor, color: '#fff' }}>
                  {isIT ? item.revisao : item.status}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderConteudoModal = () => {
    let lista: any[] = [];
    let isIT = false;

    if (modalAtivo === 'Novos Gabaritos') lista = dados.concluidosNovos;
    if (modalAtivo === 'Atualizações de Gabaritos') lista = dados.concluidosAtu;
    if (modalAtivo === 'Novas ITs') { lista = dados.concluidasITsNovas; isIT = true; }
    if (modalAtivo === 'Revisões de ITs') { lista = dados.concluidasITsRev; isIT = true; }
    
    // NOVO: Tratamento de Estado Vazio Profissional dentro do Modal
    if (lista.length === 0) {
      return (
        <div className="d-flex flex-column align-items-center justify-content-center py-5 text-center" style={{ minHeight: '250px' }}>
          <div className="rounded-circle bg-light d-flex align-items-center justify-content-center mb-3" style={{ width: '70px', height: '70px' }}>
            <i className="bi bi-folder2-open text-muted fs-2"></i>
          </div>
          <h6 className="fw-bold text-dark mb-1">Nenhum registro encontrado</h6>
          <p className="text-muted small mb-0" style={{ maxWidth: '300px' }}>
            Não há itens liberados ou concluídos nesta categoria durante o mês de {mesAnoAtual}.
          </p>
        </div>
      );
    }

    return (
      <div className="d-flex flex-column gap-2 pb-2">
        <div className="d-flex text-muted fw-bold text-uppercase px-3 mb-1 small">
          <div style={{ width: '15%' }}>Referência</div>
          <div style={{ width: '40%' }}>Descrição</div>
          <div style={{ width: '20%' }}>Aplicação</div>
          <div style={{ width: '10%' }}>Data</div>
          <div style={{ width: '15%', textAlign: 'center' }}>Status</div>
        </div>
        
        {lista.map(item => {
          const hexColor = isIT ? (modalAtivo === 'Novas ITs' ? '#8b5cf6' : '#6366f1') : getStatusColorHex(item.status);
          const isExpanded = itemExpandidoModal === item.id;

          return (
            <div 
              key={item.id} 
              className="d-flex flex-column bg-white p-3 shadow-sm hover-row"
              style={{ borderRadius: '10px', border: '1px solid #eef2f6', borderLeft: `6px solid ${hexColor}`, cursor: 'pointer', transition: 'background-color 0.2s ease' }}
              onClick={() => setItemExpandidoModal(isExpanded ? null : item.id)}
            >
              <div className="d-flex align-items-center">
                <div style={{ width: '15%' }} className="fw-bold text-dark">{item.referencia || item.codigo}</div>
                <div style={{ width: '40%' }} className="pe-2">
                  <div className="text-secondary fw-medium">
                    {item.nome || item.titulo} {!isIT && item.revisao && <span className="badge bg-light text-secondary border rounded-pill px-2 py-0 ms-1">{item.revisao}</span>}
                  </div>
                </div>
                <div style={{ width: '20%' }} className="d-flex flex-column justify-content-center pe-2">
                  <span className="text-dark fw-medium" style={{ fontSize: '0.85rem' }}>{item.conjunto || item.aplicacao}</span>
                  {!isIT && <span className="text-muted" style={{ fontSize: '0.75rem' }}>Ref: {item.refConjunto}</span>}
                </div>
                <div style={{ width: '10%' }} className="text-muted fw-medium small">{item.data}</div>
                <div style={{ width: '15%', textAlign: 'center' }}>
                  <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: hexColor, color: '#fff' }}>{isIT ? item.revisao : item.status}</span>
                </div>
              </div>
              {isExpanded && !isIT && renderTimeline(item.historico)}
            </div>
          );
        })}
      </div>
    );
  };

  if (carregando) {
    return <div className="p-5 text-center fw-bold text-muted">Sincronizando com o banco de dados...</div>;
  }

  const getPosicaoCarrossel = () => {
    const abas = ['gabaritos', 'atualizacoes', 'novasITs', 'revisoesITs'];
    const index = abas.indexOf(abaTabela);
    return `-${index * 25}%`;
  };

  const getEstiloPagina = (nomeAba: string): React.CSSProperties => {
    const isAtiva = abaTabela === nomeAba;
    return {
      width: '25%',
      overflowY: 'auto',
      opacity: isAtiva ? 1 : 0,
      transform: isAtiva ? 'scale(1)' : 'scale(0.95)',
      pointerEvents: isAtiva ? 'auto' : 'none',
      transition: 'opacity 0.4s ease, transform 0.4s ease'
    };
  };

  return (
    <>
      <style>{`
        @keyframes slideDownFade {
          from { opacity: 0; transform: translateY(-5px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .hover-row:hover { background-color: #f8fafc !important; }
        .card-interativo { transition: transform 0.2s ease, box-shadow 0.2s ease; }
        .card-interativo:hover { transform: translateY(-2px); box-shadow: 0 4px 8px rgba(0,0,0,0.06) !important; }
        
        .tabela-scroll::-webkit-scrollbar { width: 6px; }
        .tabela-scroll::-webkit-scrollbar-track { background: transparent; }
        .tabela-scroll::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 10px; }
        .tabela-scroll::-webkit-scrollbar-thumb:hover { background-color: #94a3b8; }
      `}</style>

      <div className="container-fluid p-4 d-flex flex-column" style={{ height: '100vh', overflow: 'hidden' }}>
        
        <div className="row mb-3 align-items-center flex-shrink-0">
          <div className="col-12">
            <h4 className="mb-0 fw-bold text-dark"><i className="bi bi-speedometer2 me-2 text-primary"></i>Visão Geral</h4>
            <p className="text-muted mb-0 small mt-1">Fechamento Mensal ({mesAnoAtual}) - Engenharia de Processos</p>
          </div>
        </div>

        <div className="row mb-2 flex-shrink-0">
          <KpiCard title="Novos Gabaritos" value={String(dados.concluidosNovos.length)} meta="Liberados neste mês" icon="bi-tools" colorHex="#10b981" onClick={() => handleOpenModal('Novos Gabaritos')} />
          <KpiCard title="Atualizações Gabaritos" value={String(dados.concluidosAtu.length)} meta="Liberadas neste mês" icon="bi-wrench-adjustable-circle" colorHex="#0ea5e9" onClick={() => handleOpenModal('Atualizações de Gabaritos')} />
          <KpiCard title="Novas ITs" value={String(dados.concluidasITsNovas.length)} meta="Emitidas neste mês" icon="bi-file-earmark-plus" colorHex="#8b5cf6" onClick={() => handleOpenModal('Novas ITs')} />
          <KpiCard title="Revisões de ITs" value={String(dados.concluidasITsRev.length)} meta="Concluídas neste mês" icon="bi-file-earmark-diff" colorHex="#6366f1" onClick={() => handleOpenModal('Revisões de ITs')} />
        </div>
        
        <div className="row flex-grow-1" style={{ minHeight: 0 }}>
          <div className="col-12 h-100">
            <div className="card border-0 shadow-sm d-flex flex-column h-100" style={{ borderRadius: '16px', backgroundColor: '#f8fafc' }}>
              <div className="card-body p-3 p-md-4 d-flex flex-column h-100">
                
                <div className="d-flex justify-content-between align-items-center mb-4 flex-shrink-0">
                  <div className="d-flex align-items-center gap-3">
                    <h6 className="fw-bold text-dark mb-0 fs-5">
                      <i className="bi bi-exclamation-circle me-2 text-warning"></i>
                      Quadro de Pendências
                    </h6>
                  </div>

                  <div className="d-flex position-relative bg-white rounded-pill border shadow-sm" style={{ width: '520px', padding: '3px' }}>
                    <div 
                      className="position-absolute" 
                      style={{ top: '3px', bottom: '3px', left: '3px', width: 'calc(100% - 6px)', pointerEvents: 'none', zIndex: 1 }}
                    >
                      <div style={{
                        width: '25%', height: '100%',
                        transform: `translateX(${['gabaritos', 'atualizacoes', 'novasITs', 'revisoesITs'].indexOf(abaTabela) * 100}%)`,
                        transition: 'transform 0.3s cubic-bezier(0.25, 0.8, 0.25, 1)' 
                      }}>
                         <div className="bg-primary rounded-pill shadow-sm w-100 h-100"></div>
                      </div>
                    </div>

                    <button className={`btn btn-sm rounded-pill border-0 position-relative text-nowrap ${abaTabela === 'gabaritos' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, flex: 1, transition: 'color 0.3s', fontSize: '0.8rem' }} onClick={() => setAbaTabela('gabaritos')}>Gabaritos</button>
                    <button className={`btn btn-sm rounded-pill border-0 position-relative text-nowrap ${abaTabela === 'atualizacoes' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, flex: 1, transition: 'color 0.3s', fontSize: '0.8rem' }} onClick={() => setAbaTabela('atualizacoes')}>Atualizações</button>
                    <button className={`btn btn-sm rounded-pill border-0 position-relative text-nowrap ${abaTabela === 'novasITs' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, flex: 1, transition: 'color 0.3s', fontSize: '0.8rem' }} onClick={() => setAbaTabela('novasITs')}>Novas ITs</button>
                    <button className={`btn btn-sm rounded-pill border-0 position-relative text-nowrap ${abaTabela === 'revisoesITs' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, flex: 1, transition: 'color 0.3s', fontSize: '0.8rem' }} onClick={() => setAbaTabela('revisoesITs')}>Revisões ITs</button>
                  </div>
                </div>

                <div className="d-flex text-muted fw-bold text-uppercase px-3 mb-2 flex-shrink-0 small">
                  <div style={{ width: '15%' }}>Data Início</div>
                  <div style={{ width: '20%' }}>Referência / Código</div>
                  <div style={{ width: '35%' }}>Descrição / Título</div>
                  <div style={{ width: '15%' }}>Aplicação</div>
                  <div style={{ width: '15%', textAlign: 'center' }}>Status Pendente</div>
                </div>

                <div className="flex-grow-1 overflow-hidden position-relative">
                  <div className="d-flex h-100" style={{ width: '400%', transform: `translateX(${getPosicaoCarrossel()})`, transition: 'transform 0.4s cubic-bezier(0.25, 0.8, 0.25, 1)' }}>
                    
                    <div style={getEstiloPagina('gabaritos')} className="h-100 tabela-scroll pe-2">
                      {renderLista(dados.pendentesNovos, false)}
                    </div>

                    <div style={getEstiloPagina('atualizacoes')} className="h-100 tabela-scroll pe-2">
                      {renderLista(dados.pendentesAtu, false)}
                    </div>
                    
                    <div style={getEstiloPagina('novasITs')} className="h-100 tabela-scroll pe-2">
                      {renderLista(dados.pendentesITsNovas, true)}
                    </div>
                    
                    <div style={getEstiloPagina('revisoesITs')} className="h-100 tabela-scroll pe-2">
                      {renderLista(dados.pendentesITsRev, true)}
                    </div>
                    
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>

        {/* MODAL 1: Lista de Concluídos/KPIs */}
        {modalAtivo && (
          <div 
            style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1040,
              display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)'
            }}
            onClick={() => handleOpenModal(null)}
          >
            <div 
              className="card border-0 shadow-lg" 
              style={{ width: '95%', maxWidth: '1050px', borderRadius: '16px', maxHeight: '90vh', overflowY: 'auto', backgroundColor: '#f8fafc' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="card-header border-bottom-0 pt-4 pb-3 px-4 d-flex justify-content-between align-items-center" style={{ backgroundColor: '#f8fafc' }}>
                <h5 className="fw-bold text-dark mb-0">{modalAtivo} Liberados do Mês</h5>
                <button className="btn-close" onClick={() => handleOpenModal(null)} style={{ cursor: 'pointer' }}></button>
              </div>
              <div className="card-body px-4 pb-4 pt-0">
                {renderConteudoModal()}
              </div>
            </div>
          </div>
        )}

        {/* MODAL 2: Ação - Avançar Processo */}
        {itemAcaoModal && (
          <div 
            style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050,
              display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)'
            }}
            onClick={() => setItemAcaoModal(null)}
          >
            <div 
              className="card border-0 shadow-lg" 
              style={{ width: '90%', maxWidth: '650px', borderRadius: '16px', overflow: 'hidden' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="card-header bg-white pt-4 pb-3 px-4 border-bottom d-flex justify-content-between align-items-center">
                <div>
                  <h5 className="fw-bold text-dark mb-0 d-flex align-items-center">
                    <i className="bi bi-pencil-square me-2 text-primary"></i> 
                    {itemAcaoModal.referencia}
                  </h5>
                  <div className="text-muted small mt-1">{itemAcaoModal.nome}</div>
                </div>
                <button className="btn-close" onClick={() => setItemAcaoModal(null)} style={{ cursor: 'pointer' }}></button>
              </div>
              <div className="card-body p-4 bg-light">
                
                <h6 className="fw-bold text-dark small mb-3 text-uppercase">
                  Avançar Processo
                </h6>
                <div className="row g-3 align-items-end p-3 rounded bg-white shadow-sm border mb-4">
                  <div className="col-md-5">
                    <label className="text-muted small fw-bold mb-2">Novo Status (Sugerido)</label>
                    <select className="form-select shadow-none" value={updateStatus} onChange={(e) => setUpdateStatus(e.target.value)}>
                      <option value="Projeto">Projeto</option>
                      <option value="Fabricação">Fabricação</option>
                      <option value="Tryout">Tryout</option>
                      <option value="Concluído">Concluído</option>
                      <option value="Liberado">Liberado</option>
                    </select>
                  </div>
                  <div className="col-md-4">
                    <label className="text-muted small fw-bold mb-2">Data Retroativa</label>
                    <input type="date" className="form-control shadow-none" value={updateData} onChange={(e) => setUpdateData(e.target.value)} />
                  </div>
                  <div className="col-md-3">
                    <button className="btn btn-primary w-100 fw-bold shadow-sm" onClick={(e) => handleSalvarStatus(itemAcaoModal.id, e)}>
                      Salvar
                    </button>
                  </div>
                </div>

                <div className="bg-white p-3 rounded shadow-sm border">
                  {renderTimeline(itemAcaoModal.historico)}
                </div>

              </div>
            </div>
          </div>
        )}

      </div>
    </>
  );
};