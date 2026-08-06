import { useState, useEffect } from 'react';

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
    <div className="col-xl-3 col-lg-4 col-md-6 mb-4">
      <div 
        className="kpi-card h-100 bg-white p-4" 
        onClick={onClick}
        style={{ 
          borderLeft: `6px solid ${colorHex}`, borderRadius: '16px', cursor: 'pointer',
          boxShadow: '0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03)', 
          transition: 'transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.transform = 'translateY(-5px)';
          e.currentTarget.style.boxShadow = '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.1)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.transform = 'translateY(0)';
          e.currentTarget.style.boxShadow = '0 4px 6px -1px rgba(0,0,0,0.05), 0 2px 4px -1px rgba(0,0,0,0.03)';
        }}
        onMouseDown={(e) => {
          e.currentTarget.style.transform = 'translateY(2px) scale(0.98)';
        }}
        onMouseUp={(e) => {
          e.currentTarget.style.transform = 'translateY(-5px) scale(1)';
        }}
      >
        <div className="d-flex justify-content-between align-items-center pb-2">
          <div className="fw-bold text-secondary small text-uppercase" style={{ letterSpacing: '0.5px' }}>{title}</div>
          <div className="rounded-circle d-flex align-items-center justify-content-center" style={{ width: '40px', height: '40px', backgroundColor: `${colorHex}15` }}>
            <i className={`bi ${icon} fs-5`} style={{ color: colorHex }}></i>
          </div>
        </div>
        <div className="mt-2">
          <div className="fw-bold text-dark" style={{ fontSize: '2.5rem', lineHeight: '1' }}>{value}</div>
          <div className="text-muted mt-2 fw-medium" style={{ fontSize: '0.8rem' }}>
            {meta} <i className="bi bi-arrow-right-short ms-1 text-primary transition-all"></i>
          </div>
        </div>
      </div>
    </div>
  );
};

export const Indicadores = () => {
  const hoje = new Date();
  const mesAtual = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
  
  const [mes, setMes] = useState(mesAtual);
  const [carregando, setCarregando] = useState(true);
  
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(hoje.getFullYear());
  
  const [modalAtivo, setModalAtivo] = useState<string | null>(null);
  const [itemExpandidoModal, setItemExpandidoModal] = useState<string | null>(null);

  const [modalGraficos, setModalGraficos] = useState(false);
  const [periodoGraficos, setPeriodoGraficos] = useState<number>(6); 
  const [graficoExpandido, setGraficoExpandido] = useState<string | null>(null); 
  
  const [showBars, setShowBars] = useState(false);

  const [rawGabaritos, setRawGabaritos] = useState<GabaritoItem[]>([]);
  const [rawITs, setRawITs] = useState<ITItem[]>([]);

  const [dados, setDados] = useState({
    novosGabLib: [] as GabaritoItem[],
    atuGabLib: [] as GabaritoItem[],
    tryoutGab: [] as GabaritoItem[],
    andamentoGab: [] as GabaritoItem[],
    novasITs: [] as ITItem[],
    revITs: [] as ITItem[]
  });

  useEffect(() => {
    fetch('http://localhost:3000/api/dashboard')
      .then(res => res.json())
      .then(data => {
        setRawGabaritos(data.gabaritos || []);
        setRawITs(data.its || []);
        setCarregando(false);
      })
      .catch(err => {
        console.error("Erro ao carregar indicadores:", err);
        setCarregando(false);
      });
  }, []);

  useEffect(() => {
    if (rawGabaritos.length === 0 && rawITs.length === 0) return;

    const [anoSelecionado, mesSelecionado] = mes.split('-');
    const mesAnoFormatado = `${mesSelecionado}/${anoSelecionado}`; 

    const liberadosMes = rawGabaritos.filter(g => {
      if (g.status !== 'Liberado') return false;
      if (!g.historico || g.historico.length === 0) return false;
      const dataDaLiberacao = g.historico[g.historico.length - 1].data;
      return dataDaLiberacao.includes(mesAnoFormatado);
    });

    const novosGabLib = liberadosMes.filter(g => !g.revisao || g.revisao === 'Rev 00');
    const atuGabLib = liberadosMes.filter(g => g.revisao && g.revisao !== 'Rev 00');

    const teveMovimentacaoNoMes = (historico?: HistoricoGabarito[]) => {
      if (!historico) return false;
      return historico.some(h => h.data.includes(mesAnoFormatado));
    };

    const tryoutGab = rawGabaritos.filter(g => g.status === 'Tryout' && teveMovimentacaoNoMes(g.historico));
    const andamentoGab = rawGabaritos.filter(g => (g.status === 'Projeto' || g.status === 'Fabricação') && teveMovimentacaoNoMes(g.historico));

    const itsMes = rawITs.filter(it => it.data.includes(mesAnoFormatado));
    const novasITs = itsMes.filter(it => it.revisao === 'Rev 00');
    const revITs = itsMes.filter(it => it.revisao !== 'Rev 00');

    setDados({
      novosGabLib, atuGabLib, tryoutGab, andamentoGab, novasITs, revITs
    });

  }, [mes, rawGabaritos, rawITs]);

  useEffect(() => {
    if (modalGraficos) {
      setShowBars(false); 
      const t = setTimeout(() => setShowBars(true), 50); 
      return () => clearTimeout(t);
    } else {
      setShowBars(false);
      setGraficoExpandido(null); 
    }
  }, [modalGraficos, periodoGraficos]);

  const gerarDadosGrafico = () => {
    const result = [];
    const [anoStr, mesStr] = mes.split('-');
    let dataAtual = new Date(parseInt(anoStr), parseInt(mesStr) - 1, 1);
    const nomeMesesAbvLocal = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    for (let i = periodoGraficos - 1; i >= 0; i--) {
      const d = new Date(dataAtual.getFullYear(), dataAtual.getMonth() - i, 1);
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const yStr = d.getFullYear();
      const mesAnoFormatado = `${mStr}/${yStr}`; 
      const labelMes = nomeMesesAbvLocal[d.getMonth()];

      const gabLiberadosMes = rawGabaritos.filter(g => {
        if (g.status !== 'Liberado' || !g.historico || g.historico.length === 0) return false;
        return g.historico[g.historico.length - 1].data.includes(mesAnoFormatado);
      });
      
      const gabNovos = gabLiberadosMes.filter(g => !g.revisao || g.revisao === 'Rev 00').length;
      const gabAtu = gabLiberadosMes.filter(g => g.revisao && g.revisao !== 'Rev 00').length;

      const itsMes = rawITs.filter(it => it.data.includes(mesAnoFormatado));
      const itsNovas = itsMes.filter(it => it.revisao === 'Rev 00').length;
      const itsRev = itsMes.filter(it => it.revisao !== 'Rev 00').length;

      result.push({
        label: `${labelMes}/${String(yStr).slice(2)}`,
        mesAno: mesAnoFormatado,
        gabNovos,
        gabAtu,
        itsNovas,
        itsRev
      });
    }
    return result;
  };

  const dadosGrafico = gerarDadosGrafico();
  const maxGabNovos = Math.max(...dadosGrafico.map(d => d.gabNovos), 4);
  const maxGabAtu = Math.max(...dadosGrafico.map(d => d.gabAtu), 4);
  const maxITsNovas = Math.max(...dadosGrafico.map(d => d.itsNovas), 4);
  const maxITsRev = Math.max(...dadosGrafico.map(d => d.itsRev), 4);

  const renderGraficoCard = (
    id: string, 
    titulo: string, 
    badgeIcon: string, 
    badgeText: string, 
    color: string, 
    gradColor: string,
    dataKey: 'gabNovos' | 'gabAtu' | 'itsNovas' | 'itsRev', 
    maxValue: number
  ) => {
    
    const isExpanded = graficoExpandido === id;
    const isHidden = graficoExpandido && graficoExpandido !== id;
    
    const maxBarWidth = periodoGraficos === 12 ? '24px' : '40px';
    const labelFontSize = periodoGraficos === 12 && !isExpanded ? '0.65rem' : '0.75rem';

    return (
      <div 
        className={`chart-grid-item ${isExpanded ? 'expanded' : (isHidden ? 'hidden' : 'normal')}`}
      >
        <div 
          className="bg-white p-3 p-md-4 rounded-4 shadow-sm border position-relative h-100 w-100 d-flex flex-column chart-interactive-card"
          onClick={() => setGraficoExpandido(isExpanded ? null : id)}
          style={{ cursor: 'pointer' }}
          title={isExpanded ? "Clique para restaurar" : "Clique para expandir"}
        >
          <div className="d-flex justify-content-between align-items-center mb-4 pe-5 flex-shrink-0">
            <h6 className="fw-bold text-secondary text-uppercase mb-0" style={{ letterSpacing: '0.5px' }}>{titulo}</h6>
            <span className="badge bg-light text-muted border" style={{color}}>
              <i className={`bi ${badgeIcon} me-1`}></i> {badgeText}
            </span>
          </div>
          
          <button 
            className="btn btn-light border position-absolute rounded-circle shadow-sm d-flex align-items-center justify-content-center btn-expand-icon"
            style={{ top: '16px', right: '16px', width: '36px', height: '36px', zIndex: 10 }}
            onClick={(e) => { e.stopPropagation(); setGraficoExpandido(isExpanded ? null : id); }}
            title={isExpanded ? "Restaurar" : "Expandir"}
          >
            <i className={`bi ${isExpanded ? 'bi-fullscreen-exit' : 'bi-arrows-fullscreen'} text-muted fs-6`}></i>
          </button>
          
          <div className="chart-wrapper flex-grow-1">
            {dadosGrafico.map((d, i) => {
              const val = d[dataKey];
              const h = Math.max((val / maxValue) * 100, 1); 
              const animDelay = `${i * 0.04}s`; 

              return (
                <div className="chart-bar-container" key={i}>
                  
                  {/* CORREÇÃO DO TOOLTIP: Posição calculada dinamicamente via React e alinhada à barra */}
                  <div 
                    className="chart-tooltip" 
                    style={{ bottom: `calc(${showBars ? h : 0}% + 30px)` }}
                  >
                    <div className="fw-bold mb-1 border-bottom border-secondary pb-1 text-center">{d.mesAno}</div>
                    <div className="d-flex justify-content-between gap-3 pt-1">
                      <span>Total:</span> <strong style={{color}}>{val}</strong>
                    </div>
                  </div>

                  <div className="chart-bar-track">
                    <div className="chart-value-top" style={{ 
                      opacity: showBars && val > 0 ? 1 : 0, 
                      bottom: showBars ? `${h}%` : '0%',
                      transitionDelay: showBars ? animDelay : '0s' 
                    }}>
                      {val}
                    </div>
                    
                    <div 
                      className="chart-segment" 
                      style={{ 
                        height: showBars ? `${h}%` : '0%', 
                        background: `linear-gradient(180deg, ${gradColor} 0%, ${color} 100%)`,
                        maxWidth: maxBarWidth,
                        transitionDelay: showBars ? animDelay : '0s'
                      }}>
                    </div>
                  </div>
                  
                  <div className="chart-label-x" style={{ fontSize: labelFontSize }}>{d.label}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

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

  const handleOpenModal = (modalName: string | null) => {
    setModalAtivo(modalName);
    setItemExpandidoModal(null);
  };

  const nomeMesesAbv = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const nomeMesesCompletos = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

  const getMesFormatado = () => {
    const [ano, mesStr] = mes.split('-');
    return `${nomeMesesCompletos[parseInt(mesStr) - 1]} de ${ano}`;
  };

  const handleMonthSelect = (monthIndex: number) => {
    const newMonth = `${pickerYear}-${String(monthIndex + 1).padStart(2, '0')}`;
    setMes(newMonth);
    setIsCalendarOpen(false);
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

  const renderConteudoModal = () => {
    let lista: any[] = [];
    let isIT = false;

    if (modalAtivo === 'Novos Gabaritos (Liberados)') lista = dados.novosGabLib;
    if (modalAtivo === 'Atualizações (Liberadas)') lista = dados.atuGabLib;
    if (modalAtivo === 'Gabaritos em Tryout') lista = dados.tryoutGab;
    if (modalAtivo === 'Gabaritos em Andamento') lista = dados.andamentoGab;
    
    if (modalAtivo === 'Novas Instruções (ITs)') { lista = dados.novasITs; isIT = true; }
    if (modalAtivo === 'Revisões de ITs') { lista = dados.revITs; isIT = true; }
    
    if (lista.length === 0) {
      return (
        <div className="d-flex flex-column align-items-center justify-content-center py-5 text-center" style={{ minHeight: '250px' }}>
          <div className="rounded-circle bg-light d-flex align-items-center justify-content-center mb-3" style={{ width: '70px', height: '70px' }}>
            <i className="bi bi-folder2-open text-muted fs-2"></i>
          </div>
          <h6 className="fw-bold text-dark mb-1">Nenhum registro correspondente</h6>
          <p className="text-muted small mb-0" style={{ maxWidth: '300px' }}>
            Não houve movimentação desta métrica durante o mês selecionado.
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
          const hexColor = isIT ? (modalAtivo?.includes('Novas') ? '#8b5cf6' : '#6366f1') : getStatusColorHex(item.status);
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

  const handleOverlayClick = () => {
    if (isCalendarOpen) setIsCalendarOpen(false);
  };

  if (carregando) {
    return <div className="p-5 text-center fw-bold text-muted">Processando BI...</div>;
  }

  return (
    <>
      <style>{`
        .hover-row:hover { background-color: #f8fafc !important; }
        .month-btn:hover { background-color: #e2e8f0; }
        
        .chart-grid-item {
          transition: all 0.4s cubic-bezier(0.25, 1, 0.5, 1);
          overflow: hidden;
        }
        .chart-grid-item.normal {
          width: 50%; height: 50%; opacity: 1; padding: 12px; pointer-events: auto;
        }
        .chart-grid-item.expanded {
          width: 100% !important; height: 100% !important; opacity: 1 !important; padding: 12px !important; pointer-events: auto !important;
        }
        .chart-grid-item.hidden {
          width: 0% !important; height: 0% !important; opacity: 0 !important; padding: 0 !important; pointer-events: none !important; margin: 0 !important; border: 0 !important;
        }
        @media (max-width: 991px) {
          .chart-grid-item.normal { width: 100%; height: 50%; }
        }

        .chart-interactive-card {
          transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), box-shadow 0.2s ease;
        }
        .chart-grid-item.normal .chart-interactive-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 10px 20px -5px rgba(0,0,0,0.08), 0 8px 10px -6px rgba(0,0,0,0.05) !important;
        }
        .chart-grid-item.normal .chart-interactive-card:active {
          transform: translateY(2px) scale(0.98);
        }

        .chart-wrapper {
          position: relative;
          width: 100%;
          min-height: 150px;
          display: flex;
          align-items: flex-end;
          padding-bottom: 25px;
          justify-content: space-around; 
          border-bottom: 2px solid #cbd5e1;
          background-size: 100% 25%;
          background-image: linear-gradient(to top, rgba(203, 213, 225, 0.4) 1px, transparent 1px);
        }
        
        .chart-bar-container {
          flex: 1; 
          height: 100%;
          display: flex;
          justify-content: center;
          position: relative;
        }

        .chart-bar-track {
          position: relative;
          height: 100%;
          width: 100%;
          display: flex;
          align-items: flex-end;
          justify-content: center;
        }

        .chart-value-top {
          position: absolute;
          left: 50%;
          transform: translateX(-50%);
          margin-bottom: 8px;
          font-size: 0.8rem;
          font-weight: 800;
          color: #334155;
          transition: bottom 0.8s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.3s ease;
        }

        .chart-segment {
          width: 100%;
          border-radius: 4px 4px 0 0;
          transition: height 0.8s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .chart-bar-container:hover .chart-segment { filter: brightness(1.15); }
        
        .chart-label-x {
          position: absolute;
          bottom: -22px;
          width: 150%;
          left: -25%;
          text-align: center;
          font-weight: 600;
          color: #64748b;
          white-space: nowrap;
          transition: font-size 0.3s ease;
        }
        
        .btn-expand-icon:hover { background-color: #e2e8f0 !important; }
        
        /* CORREÇÃO DO TOOLTIP: Agora ele usa a posição dinâmica do React e apenas desliza para cima no hover */
        .chart-tooltip {
          position: absolute;
          left: 50%;
          background: #1e293b;
          color: white;
          padding: 8px 12px;
          border-radius: 8px;
          font-size: 0.75rem;
          white-space: nowrap;
          opacity: 0;
          pointer-events: none;
          transform: translateX(-50%) translateY(10px);
          transition: all 0.3s cubic-bezier(0.34, 1.56, 0.64, 1);
          box-shadow: 0 10px 15px -3px rgba(0,0,0,0.2);
          z-index: 10;
        }
        .chart-tooltip::after {
          content: '';
          position: absolute;
          top: 100%;
          left: 50%;
          transform: translateX(-50%);
          border-width: 5px;
          border-style: solid;
          border-color: #1e293b transparent transparent transparent;
        }
        .chart-bar-container:hover .chart-tooltip {
          opacity: 1;
          transform: translateX(-50%) translateY(0);
        }
      `}</style>

      {isCalendarOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1040 }} onClick={handleOverlayClick}></div>
      )}

      <div className="container-fluid p-4 d-flex flex-column" style={{ height: '100vh', overflowY: 'auto', backgroundColor: '#f8fafc' }}>
        
        <div className="d-flex justify-content-between align-items-center mb-4 flex-shrink-0">
          <div>
            <h4 className="fw-bold text-dark mb-1"><i className="bi bi-graph-up-arrow me-2 text-primary"></i>Business Intelligence</h4>
            <p className="text-muted mb-0 small">Indicadores de desempenho filtrados por período de fechamento.</p>
          </div>
          
          <div className="d-flex align-items-center gap-3">
            
            <button 
              className="btn btn-primary fw-bold shadow-sm d-flex align-items-center transition-all" 
              style={{ borderRadius: '14px', padding: '12px 24px', height: '60px' }}
              onClick={() => setModalGraficos(true)}
            >
              <i className="bi bi-bar-chart-fill me-2 fs-5"></i> 
              <span style={{ letterSpacing: '0.5px' }}>Gerar Gráficos</span>
            </button>

            <div className="position-relative">
              <div 
                className="d-flex bg-white p-2 shadow-sm border align-items-center position-relative" 
                style={{ borderRadius: '14px', cursor: 'pointer', minWidth: '240px', height: '60px', zIndex: isCalendarOpen ? 1050 : 1, transition: 'all 0.2s', borderColor: isCalendarOpen ? '#3b82f6' : '#e2e8f0' }}
                onClick={() => setIsCalendarOpen(!isCalendarOpen)}
              >
                <div className="rounded-circle bg-light d-flex align-items-center justify-content-center me-3 ms-1" style={{ width: '40px', height: '40px' }}>
                  <i className="bi bi-calendar3 text-primary"></i>
                </div>
                <div className="d-flex flex-column pe-3">
                  <label className="text-muted fw-bold mb-0" style={{ fontSize: '0.65rem', letterSpacing: '0.5px', cursor: 'pointer' }}>PERÍODO DE ANÁLISE</label>
                  <div className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>{getMesFormatado()}</div>
                </div>
                <i className={`bi bi-chevron-${isCalendarOpen ? 'up' : 'down'} text-muted ms-auto pe-2`}></i>
              </div>

              {isCalendarOpen && (
                <div className="position-absolute bg-white shadow-lg border mt-2 p-3" style={{ top: '100%', right: 0, width: '280px', zIndex: 1050, borderRadius: '16px', animation: 'fadeInSlide 0.2s ease-out' }}>
                  
                  <div className="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
                    <button className="btn btn-sm btn-light rounded-circle" onClick={(e) => { e.stopPropagation(); setPickerYear(y => y - 1); }}><i className="bi bi-chevron-left"></i></button>
                    <span className="fw-bold text-dark fs-5">{pickerYear}</span>
                    <button className="btn btn-sm btn-light rounded-circle" onClick={(e) => { e.stopPropagation(); setPickerYear(y => y + 1); }}><i className="bi bi-chevron-right"></i></button>
                  </div>
                  
                  <div className="row g-2">
                    {nomeMesesAbv.map((nome, idx) => {
                      const isActive = mes === `${pickerYear}-${String(idx + 1).padStart(2, '0')}`;
                      return (
                        <div className="col-4" key={idx}>
                          <button 
                            className={`btn btn-sm w-100 fw-bold rounded-pill month-btn ${isActive ? 'btn-primary shadow-sm' : 'btn-light text-muted'}`}
                            onClick={(e) => { e.stopPropagation(); handleMonthSelect(idx); }}
                            style={{ padding: '8px 0' }}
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
        </div>

        <h6 className="fw-bold text-secondary mb-3 mt-2 text-uppercase"><i className="bi bi-tools me-2"></i>Engenharia de Dispositivos (Gabaritos)</h6>
        <div className="row mb-4">
          <KpiCard title="Novos Liberados" value={String(dados.novosGabLib.length)} meta="Ver lista completa" icon="bi-check-circle-fill" colorHex="#10b981" onClick={() => handleOpenModal('Novos Gabaritos (Liberados)')} />
          <KpiCard title="Atualizações Liberadas" value={String(dados.atuGabLib.length)} meta="Ver lista completa" icon="bi-wrench-adjustable-circle" colorHex="#0ea5e9" onClick={() => handleOpenModal('Atualizações (Liberadas)')} />
          <KpiCard title="Em Tryout (Testes)" value={String(dados.tryoutGab.length)} meta="Processos pendentes" icon="bi-play-circle-fill" colorHex="#f59e0b" onClick={() => handleOpenModal('Gabaritos em Tryout')} />
          <KpiCard title="Projetos em Andamento" value={String(dados.andamentoGab.length)} meta="Fabricação / Projeto" icon="bi-gear-wide-connected" colorHex="#3b82f6" onClick={() => handleOpenModal('Gabaritos em Andamento')} />
        </div>

        <h6 className="fw-bold text-secondary mb-3 mt-2 text-uppercase"><i className="bi bi-journal-text me-2"></i>Engenharia de Processos (ITs)</h6>
        <div className="row">
          <KpiCard title="Novas Instruções (Rev 00)" value={String(dados.novasITs.length)} meta="ITs emitidas no mês" icon="bi-file-earmark-plus-fill" colorHex="#8b5cf6" onClick={() => handleOpenModal('Novas Instruções (ITs)')} />
          <KpiCard title="Revisões Concluídas" value={String(dados.revITs.length)} meta="Alterações de ITs no mês" icon="bi-file-earmark-diff-fill" colorHex="#6366f1" onClick={() => handleOpenModal('Revisões de ITs')} />
        </div>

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
                <h5 className="fw-bold text-dark mb-0">Detalhamento: {modalAtivo}</h5>
                <button className="btn-close" onClick={() => handleOpenModal(null)} style={{ cursor: 'pointer' }}></button>
              </div>
              <div className="card-body px-4 pb-4 pt-0">
                {renderConteudoModal()}
              </div>
            </div>
          </div>
        )}

        {/* MODAL DE GRÁFICOS */}
        {modalGraficos && (
          <div 
            style={{
              position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh',
              backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1040,
              display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)'
            }}
            onClick={() => { setModalGraficos(false); setGraficoExpandido(null); }}
          >
            <div 
              className="card border-0 shadow-lg d-flex flex-column" 
              style={{ width: '95%', maxWidth: '1200px', borderRadius: '16px', height: '85vh', backgroundColor: '#f8fafc', overflow: 'hidden' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="card-header border-bottom-0 pt-4 pb-2 px-4 px-md-5 d-flex justify-content-between align-items-center flex-shrink-0" style={{ backgroundColor: '#f8fafc', zIndex: 60 }}>
                <div>
                  <h4 className="fw-bold text-dark mb-1"><i className="bi bi-bar-chart-line-fill me-2 text-primary"></i>Análise Comparativa</h4>
                  <p className="text-muted small mb-0">Histórico de desempenho isolado (até {getMesFormatado()})</p>
                </div>
                
                <div className="d-flex align-items-center gap-4">
                  <div className="d-none d-md-flex align-items-center bg-white border p-1 rounded-pill shadow-sm">
                    <button className={`btn btn-sm rounded-pill border-0 px-3 fw-bold transition-all ${periodoGraficos === 3 ? 'btn-primary shadow-sm' : 'text-muted hover-row'}`} onClick={() => setPeriodoGraficos(3)}>3M</button>
                    <button className={`btn btn-sm rounded-pill border-0 px-3 fw-bold transition-all ${periodoGraficos === 6 ? 'btn-primary shadow-sm' : 'text-muted hover-row'}`} onClick={() => setPeriodoGraficos(6)}>6M</button>
                    <button className={`btn btn-sm rounded-pill border-0 px-3 fw-bold transition-all ${periodoGraficos === 12 ? 'btn-primary shadow-sm' : 'text-muted hover-row'}`} onClick={() => setPeriodoGraficos(12)}>12M</button>
                  </div>
                  <button className="btn-close" onClick={() => { setModalGraficos(false); setGraficoExpandido(null); }} style={{ cursor: 'pointer' }}></button>
                </div>
              </div>
              
              <div className="card-body p-0 d-flex flex-column position-relative flex-grow-1" style={{ overflow: 'hidden' }}>
                <div className="d-flex flex-wrap w-100 h-100 px-3 px-md-4 pb-4 align-content-start">
                  {renderGraficoCard('gabNovos', 'Novos Gabaritos', 'bi-check-circle-fill', 'Liberados', '#10b981', '#34d399', 'gabNovos', maxGabNovos)}
                  {renderGraficoCard('gabAtu', 'Atualizações de Gabaritos', 'bi-wrench-adjustable-circle', 'Liberadas', '#0ea5e9', '#38bdf8', 'gabAtu', maxGabAtu)}
                  {renderGraficoCard('itsNovas', 'Novas Instruções (ITs)', 'bi-file-earmark-plus-fill', 'Emitidas', '#8b5cf6', '#a78bfa', 'itsNovas', maxITsNovas)}
                  {renderGraficoCard('itsRev', 'Revisões de ITs', 'bi-file-earmark-diff-fill', 'Concluídas', '#6366f1', '#818cf8', 'itsRev', maxITsRev)}
                </div>
              </div>

            </div>
          </div>
        )}

      </div>
    </>
  );
};