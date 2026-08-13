import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useFloating, autoUpdate, offset, flip, shift, size, useDismiss, useInteractions } from '@floating-ui/react';

// =========================================================================
// 🚀 ARQUITETURA DE UI: SMART POPOVER (PORTAL + DISMISS + FLOATING UI)
// =========================================================================
const SmartPopover = ({ isOpen, onClose, trigger, children, matchWidth = false, placement = 'bottom-start' }: { isOpen: boolean, onClose: () => void, trigger: React.ReactNode, children: React.ReactNode, matchWidth?: boolean, placement?: any }) => {
  const { refs, floatingStyles, context } = useFloating({
    open: isOpen,
    onOpenChange: (open) => {
      if (!open) onClose();
    },
    placement: placement,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(6),
      flip({ fallbackPlacements: ['top-start', 'top-end', 'bottom-end', 'top'], padding: 16 }),
      shift({ padding: 16 }),
      matchWidth ? size({
        apply({ rects, elements }) {
          Object.assign(elements.floating.style, {
            width: `${rects.reference.width}px`,
          });
        },
      }) : undefined,
    ].filter(Boolean) as any,
  });

  const dismiss = useDismiss(context);
  const { getReferenceProps, getFloatingProps } = useInteractions([dismiss]);

  return (
    <>
      <div ref={refs.setReference} {...getReferenceProps()} className="w-100">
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
  refMaquina?: string;
  descMaquina?: string;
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
  
  const [buscaGabaritoModal, setBuscaGabaritoModal] = useState('');
  const [dropdownAberto, setDropdownAberto] = useState(false);
  
  const [dropdownTamanhoAberto, setDropdownTamanhoAberto] = useState(false);
  
  const [modalAcao, setModalAcao] = useState<'painel' | 'editar' | 'historico_alteracoes' | 'status' | 'detalhes' | 'novo' | 'painel_alteracao' | 'editar_alteracao' | 'excluir_alteracao' | 'nova_alteracao_global' | 'excluir_gabarito' | 'relatorios' | null>(null);
  const [itemSelecionado, setItemSelecionado] = useState<GabaritoItem | null>(null);
  const [alteracaoSelecionada, setAlteracaoSelecionada] = useState<AlteracaoItem | null>(null);
  
  const [formData, setFormData] = useState<any>({});
  const [showStatusDropdown, setShowStatusDropdown] = useState(false);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [calendarView, setCalendarView] = useState(new Date());

  const [tituloRelatorio, setTituloRelatorio] = useState('Relatório AGROSS');
  const [filtroRel, setFiltroRel] = useState({
    fonteDados: 'gabaritos', 
    gabaritoId: '',
    status: '',
    dataInicio: '',
    dataFim: ''
  });
  
  const [colunasBase, setColunasBase] = useState({
    referencia: true, nome: true, conjunto: true, refConjunto: true,
    refMaquina: true, descMaquina: true,
    tamanho: true, qtd: true, horas: true, custo: true, valor: true,
    status: true, data: true
  });

  const [colunasAlt, setColunasAlt] = useState({
    gabarito: true, nome: true, revisao: true, motivo: true, status: true, data: true
  });

  const statusList = ['Projeto', 'Fabricação', 'Tryout', 'Concluído', 'Liberado'];
  const meses = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
  const diasSemana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

  const rastrearErro = (contexto: string, erro: any) => {
    const timestamp = new Date().toLocaleTimeString('pt-BR');
    console.group(`%c🚨 ALERTA CRÍTICO: Falha em [${contexto}] às ${timestamp}`, 'color: #ef4444; font-weight: bold; font-size: 14px;');
    console.log("%c1️⃣ DESCRIÇÃO DO ERRO:", "color: #f59e0b; font-weight: bold;");
    console.error(erro.message || erro);
    console.log("%c2️⃣ MAPA DE EXECUÇÃO (STACK TRACE):", "color: #3b82f6; font-weight: bold;");
    if (erro.stack) { console.log(erro.stack); } else { console.trace("Rastro da chamada:"); }
    console.log("%c3️⃣ ESTADO ATUAL DO SISTEMA:", "color: #10b981; font-weight: bold;");
    console.table({
      'Aba Ativa': abaAtiva,
      'Modal Aberto': modalAcao || 'Nenhum',
      'Item Selecionado': itemSelecionado?.referencia || 'Nenhum',
      'Alteração Selecionada': alteracaoSelecionada?.revisao || 'Nenhuma'
    });
    console.groupEnd();
    alert(`⚠️ ATENÇÃO: Falha em ${contexto}.\n\nDetalhe: ${erro.message || erro}\n\nPressione F12 e abra a aba "Console" para ver o mapa completo do erro.`);
  };

  const carregarGabaritos = () => {
    fetch('http://localhost:3000/api/gabaritos')
      .then((res) => {
        if (!res.ok) throw new Error(`Falha HTTP: ${res.status} ${res.statusText}`);
        return res.json();
      })
      .then((data) => {
        try {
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
              refMaquina: gab.ref_maquina || '',
              descMaquina: gab.desc_maquina || '',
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
        } catch (errorMap) {
          rastrearErro('Mapeamento dos Dados do Inventário', errorMap);
          setCarregando(false);
        }
      })
      .catch((err) => {
        rastrearErro('Conexão com a API de Gabaritos', err);
        setCarregando(false);
      });
  };

  useEffect(() => {
    carregarGabaritos();
  }, []);

  const termo = termoBusca.toLowerCase();

  const gabaritosFiltrados = gabaritos.filter((gab) => {
    return (gab.referencia && gab.referencia.toLowerCase().includes(termo)) ||
           (gab.nome && gab.nome.toLowerCase().includes(termo)) ||
           (gab.conjunto && gab.conjunto.toLowerCase().includes(termo)) ||
           (gab.refMaquina && gab.refMaquina.toLowerCase().includes(termo)) ||
           (gab.descMaquina && gab.descMaquina.toLowerCase().includes(termo)) ||
           (gab.status && gab.status.toLowerCase().includes(termo));
  });

  const todasAlteracoes = gabaritos.flatMap(gab =>
    (gab.listaAlteracoes || []).map(alt => ({
      gabaritoOriginal: gab,
      ...alt
    }))
  ).filter(alt => {
    return (alt.gabaritoOriginal.referencia && alt.gabaritoOriginal.referencia.toLowerCase().includes(termo)) ||
           (alt.gabaritoOriginal.nome && alt.gabaritoOriginal.nome.toLowerCase().includes(termo)) ||
           (alt.gabaritoOriginal.conjunto && alt.gabaritoOriginal.conjunto.toLowerCase().includes(termo)) ||
           (alt.gabaritoOriginal.refMaquina && alt.gabaritoOriginal.refMaquina.toLowerCase().includes(termo)) ||
           (alt.gabaritoOriginal.descMaquina && alt.gabaritoOriginal.descMaquina.toLowerCase().includes(termo)) ||
           (alt.motivo && alt.motivo.toLowerCase().includes(termo)) ||
           (alt.status && alt.status.toLowerCase().includes(termo)) ||
           (alt.revisao && alt.revisao.toLowerCase().includes(termo));
  });
  
  const gabaritosFiltradosModal = gabaritos.filter(g => 
    `${g.referencia} ${g.nome}`.toLowerCase().includes(buscaGabaritoModal.toLowerCase())
  );

  const getStatusColorHex = (status: string | undefined) => {
    switch(status) {
      case 'Concluído': return '#10b981';
      case 'Liberado': return '#10b981';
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

  const handleVoltar = (e?: React.MouseEvent) => {
    if (e) { e.preventDefault(); e.stopPropagation(); }

    if (modalAcao === 'detalhes' || modalAcao === 'editar' || modalAcao === 'historico_alteracoes' || modalAcao === 'excluir_gabarito') {
      setModalAcao('painel'); 
    } else if (modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao') {
      setModalAcao('painel_alteracao'); 
    } else if (modalAcao === 'status') {
       if (formData.isContextoAlteracao) setModalAcao('painel_alteracao');
       else setModalAcao('painel');
    } else {
      setModalAcao(null);
    }
  };

  const isSubModal = modalAcao === 'detalhes' || modalAcao === 'editar' || modalAcao === 'historico_alteracoes' || modalAcao === 'status' || modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito';

  const abrirModalAcao = (acao: 'painel' | 'editar' | 'historico_alteracoes' | 'status' | 'detalhes' | 'novo' | 'painel_alteracao' | 'editar_alteracao' | 'excluir_alteracao' | 'nova_alteracao_global' | 'excluir_gabarito' | 'relatorios', item?: GabaritoItem | null, e?: React.MouseEvent) => {
    try {
      if (e) e.stopPropagation();
      
      if (item) setItemSelecionado(item);
      
      setModalAcao(acao);
      setShowStatusDropdown(false);
      setShowDatePicker(false);
      setDropdownTamanhoAberto(false);
      setDropdownAberto(false);
      
      if (acao === 'novo') {
        setFormData({ tipoCadastro: 'novo', nome: '', referencia: '', conjunto: '', refConjunto: '', refMaquina: '', descMaquina: '', tamanho: 'M', qtd: 1, horasExecucao: '', custoTransformacao: '' });
      } else if (acao === 'nova_alteracao_global') {
        setFormData({ gabarito_id: '', motivo: '' });
        setBuscaGabaritoModal(''); 
      } else if (acao === 'relatorios') {
        setFiltroRel({ fonteDados: 'gabaritos', gabaritoId: '', status: '', dataInicio: '', dataFim: '' });
        setTituloRelatorio('Relatório AGROSS'); 
        setBuscaGabaritoModal('');
        // Reseta os filtros para TODOS true ao abrir
        setColunasBase({ referencia: true, nome: true, conjunto: true, refConjunto: true, refMaquina: true, descMaquina: true, tamanho: true, qtd: true, horas: true, custo: true, valor: true, status: true, data: true });
        setColunasAlt({ gabarito: true, nome: true, revisao: true, motivo: true, status: true, data: true });
      } else if (acao === 'editar' && item) {
        setFormData({ nome: item.nome, referencia: item.referencia, conjunto: item.conjunto, refConjunto: item.refConjunto, refMaquina: item.refMaquina, descMaquina: item.descMaquina, tamanho: item.tamanho, qtd: item.qtd, horasExecucao: item.horasExecucao, custoTransformacao: item.custoTransformacao });
      } else if (acao === 'editar_alteracao' && alteracaoSelecionada) {
        setFormData({ motivo: alteracaoSelecionada.motivo });
      } else if (acao === 'status') {
        const isContextoAlteracao = (abaAtiva === 'alteracoes' || modalAcao === 'painel_alteracao');
        let statusAlvo = 'Projeto';
        
        if (isContextoAlteracao && alteracaoSelecionada) {
           statusAlvo = alteracaoSelecionada.status || 'Projeto';
        } else if (item && item.listaAlteracoes && item.listaAlteracoes.length > 0) {
           statusAlvo = item.listaAlteracoes[0].status || 'Projeto';
        } else if (item) {
           statusAlvo = item.status || 'Projeto';
        }
        
        const todayStr = new Date().toISOString().split('T')[0];
        setFormData({ status: getProximoStatus(statusAlvo), data: todayStr, isContextoAlteracao });
        setCalendarView(new Date());
      }
    } catch (error) {
      rastrearErro(`Abertura do Modal de Ação: ${acao}`, error);
    }
  };

  const parseDecimalSeguro = (valor: string | number) => {
    if (!valor) return 0;
    if (typeof valor === 'number') return valor;
    return Number(valor.replace(/\./g, '').replace(',', '.')) || 0;
  };

  const processarDadosRelatorio = () => {
    let dadosProcessados: any[] = [];
    
    if (filtroRel.fonteDados === 'gabaritos') {
      dadosProcessados = [...gabaritos];
    } else {
      dadosProcessados = gabaritos.flatMap(gab => (gab.listaAlteracoes || []).map(alt => ({ gabaritoOriginal: gab, ...alt })));
    }

    if (filtroRel.gabaritoId) {
      dadosProcessados = dadosProcessados.filter(item => 
        filtroRel.fonteDados === 'gabaritos' ? item.id === filtroRel.gabaritoId : item.gabaritoOriginal.id === filtroRel.gabaritoId
      );
    }
    if (filtroRel.status) {
      dadosProcessados = dadosProcessados.filter(item => item.status === filtroRel.status);
    }
    if (filtroRel.dataInicio) {
      dadosProcessados = dadosProcessados.filter(item => item.data && item.data >= filtroRel.dataInicio);
    }
    if (filtroRel.dataFim) {
      dadosProcessados = dadosProcessados.filter(item => item.data && item.data <= filtroRel.dataFim);
    }

    return dadosProcessados;
  };

  const exportarCSV = () => {
    try {
      const dados = processarDadosRelatorio();
      if (dados.length === 0) { alert('Nenhum dado encontrado com os filtros selecionados.'); return; }

      let csvContent = "";
      
      if (filtroRel.fonteDados === 'gabaritos') {
        const headers = [];
        if (colunasBase.referencia) headers.push("Referencia");
        if (colunasBase.nome) headers.push("Dispositivo");
        if (colunasBase.conjunto) headers.push("Aplicacao");
        if (colunasBase.refConjunto) headers.push("Ref Aplicacao");
        if (colunasBase.refMaquina) headers.push("Ref Maquina");
        if (colunasBase.descMaquina) headers.push("Modelo Maquina");
        if (colunasBase.tamanho) headers.push("Tamanho");
        if (colunasBase.qtd) headers.push("Qtd");
        if (colunasBase.horas) headers.push("Horas Exec");
        if (colunasBase.custo) headers.push("Custo MP/Transf");
        if (colunasBase.valor) headers.push("Valor Total");
        if (colunasBase.status) headers.push("Status");
        if (colunasBase.data) headers.push("Data Registro");
        
        csvContent += headers.join(";") + "\n";

        dados.forEach(g => {
          const row = [];
          if (colunasBase.referencia) row.push(g.referencia);
          if (colunasBase.nome) row.push(`"${g.nome}"`);
          if (colunasBase.conjunto) row.push(`"${g.conjunto}"`);
          if (colunasBase.refConjunto) row.push(g.refConjunto);
          if (colunasBase.refMaquina) row.push(`"${g.refMaquina || ''}"`);
          if (colunasBase.descMaquina) row.push(`"${g.descMaquina || ''}"`);
          if (colunasBase.tamanho) row.push(g.tamanho);
          if (colunasBase.qtd) row.push(g.qtd);
          if (colunasBase.horas) row.push(g.horasExecucao);
          if (colunasBase.custo) row.push(g.custoTransformacao);
          if (colunasBase.valor) row.push(g.valorTotal);
          if (colunasBase.status) row.push(g.status);
          if (colunasBase.data) row.push(g.data);
          csvContent += row.join(";") + "\n";
        });
      } else {
        const headers = [];
        if (colunasAlt.gabarito) headers.push("Gabarito Base");
        if (colunasAlt.nome) headers.push("Nome Gabarito");
        if (colunasAlt.revisao) headers.push("Revisao");
        if (colunasAlt.motivo) headers.push("Motivo/Descricao");
        if (colunasAlt.status) headers.push("Status");
        if (colunasAlt.data) headers.push("Data");

        csvContent += headers.join(";") + "\n";

        dados.forEach(alt => {
          const row = [];
          if (colunasAlt.gabarito) row.push(alt.gabaritoOriginal.referencia);
          if (colunasAlt.nome) row.push(`"${alt.gabaritoOriginal.nome}"`);
          if (colunasAlt.revisao) row.push(alt.revisao);
          if (colunasAlt.motivo) row.push(`"${(alt.motivo || '').replace(/"/g, '""').replace(/\n/g, ' ')}"`);
          if (colunasAlt.status) row.push(alt.status);
          if (colunasAlt.data) row.push(alt.data);
          csvContent += row.join(";") + "\n";
        });
      }

      const blob = new Blob(["\uFEFF" + csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = `${tituloRelatorio || 'Relatorio'}.csv`;
      link.click();
    } catch (error) {
      rastrearErro('Exportação de Relatório (CSV)', error);
    }
  };

  const exportarPDF = () => {
    try {
      const dados = processarDadosRelatorio();
      if (dados.length === 0) { alert('Nenhum dado encontrado com os filtros selecionados.'); return; }

      const titulo = tituloRelatorio.trim() !== '' ? tituloRelatorio : (filtroRel.fonteDados === 'gabaritos' ? 'Inventário de Gabaritos' : 'Histórico de Alterações');
      
      let cabecalhoHtml = '<tr>';
      let linhasHtml = '';

      if (filtroRel.fonteDados === 'gabaritos') {
        if (colunasBase.referencia) cabecalhoHtml += '<th>Referência</th>';
        if (colunasBase.nome) cabecalhoHtml += '<th>Dispositivo</th>';
        if (colunasBase.conjunto) cabecalhoHtml += '<th>Aplicação</th>';
        if (colunasBase.refConjunto) cabecalhoHtml += '<th>Ref Aplicação</th>';
        if (colunasBase.refMaquina) cabecalhoHtml += '<th>Ref. Máquina</th>';
        if (colunasBase.descMaquina) cabecalhoHtml += '<th>Máquina/Modelo</th>';
        if (colunasBase.tamanho) cabecalhoHtml += '<th style="text-align:center;">Tam.</th>';
        if (colunasBase.qtd) cabecalhoHtml += '<th style="text-align:center;">Qtd</th>';
        if (colunasBase.horas) cabecalhoHtml += '<th style="text-align:center;">Horas</th>';
        if (colunasBase.custo) cabecalhoHtml += '<th>Custo MP</th>';
        if (colunasBase.valor) cabecalhoHtml += '<th>Valor Total</th>';
        if (colunasBase.status) cabecalhoHtml += '<th style="text-align:center;">Status</th>';
        if (colunasBase.data) cabecalhoHtml += '<th style="text-align:center;">Data</th>';
        
        linhasHtml = dados.map(g => {
          let row = '<tr>';
          if (colunasBase.referencia) row += `<td><strong>${g.referencia}</strong></td>`;
          if (colunasBase.nome) row += `<td>${g.nome}</td>`;
          if (colunasBase.conjunto) row += `<td>${g.conjunto}</td>`;
          if (colunasBase.refConjunto) row += `<td>${g.refConjunto || '-'}</td>`;
          if (colunasBase.refMaquina) row += `<td>${g.refMaquina || '-'}</td>`;
          if (colunasBase.descMaquina) row += `<td>${g.descMaquina || '-'}</td>`;
          if (colunasBase.tamanho) row += `<td style="text-align:center;">${g.tamanho}</td>`;
          if (colunasBase.qtd) row += `<td style="text-align:center;">${g.qtd}</td>`;
          if (colunasBase.horas) row += `<td style="text-align:center;">${g.horasExecucao}h</td>`;
          if (colunasBase.custo) row += `<td>R$ ${Number(g.custoTransformacao).toFixed(2)}</td>`;
          if (colunasBase.valor) row += `<td>R$ ${Number(g.valorTotal).toFixed(2)}</td>`;
          if (colunasBase.status) row += `<td style="text-align:center;"><span class="badge-status">${g.status}</span></td>`;
          if (colunasBase.data) row += `<td style="text-align:center;">${g.data}</td>`;
          row += '</tr>';
          return row;
        }).join('');

      } else {
        if (colunasAlt.gabarito) cabecalhoHtml += '<th>Gabarito Base</th>';
        if (colunasAlt.nome) cabecalhoHtml += '<th>Nome Gabarito</th>';
        if (colunasAlt.revisao) cabecalhoHtml += '<th style="text-align:center;">Revisão</th>';
        if (colunasAlt.data) cabecalhoHtml += '<th style="text-align:center;">Data</th>';
        if (colunasAlt.status) cabecalhoHtml += '<th style="text-align:center;">Status</th>';
        if (colunasAlt.motivo) cabecalhoHtml += '<th>Motivo / Descrição</th>';

        linhasHtml = dados.map(alt => {
          let row = '<tr>';
          if (colunasAlt.gabarito) row += `<td><strong>${alt.gabaritoOriginal.referencia}</strong></td>`;
          if (colunasAlt.nome) row += `<td>${alt.gabaritoOriginal.nome}</td>`;
          if (colunasAlt.revisao) row += `<td style="text-align:center;">${alt.revisao}</td>`;
          if (colunasAlt.data) row += `<td style="text-align:center;">${alt.data}</td>`;
          if (colunasAlt.status) row += `<td style="text-align:center;"><span class="badge-status">${alt.status}</span></td>`;
          if (colunasAlt.motivo) row += `<td style="max-width:350px;">${alt.motivo}</td>`;
          row += '</tr>';
          return row;
        }).join('');
      }
      cabecalhoHtml += '</tr>';

      const htmlPrint = `
        <html>
        <head>
            <title>${titulo}</title>
            <style>
                @page { size: landscape; margin: 10mm; }
                body { font-family: 'Segoe UI', Arial, sans-serif; color: #1e293b; padding: 20px; font-size: 11px; }
                .header { border-bottom: 3px solid #3b82f6; padding-bottom: 15px; margin-bottom: 25px; }
                h1 { color: #0f172a; margin: 0 0 5px 0; font-size: 26px; text-transform: uppercase; letter-spacing: 1px; }
                .meta { color: #64748b; font-size: 12px; margin: 0; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
                th, td { border-bottom: 1px solid #e2e8f0; padding: 10px 8px; text-align: left; vertical-align: middle; }
                th { background-color: #f1f5f9; color: #334155; font-weight: bold; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 2px solid #cbd5e1; }
                tr:nth-child(even) { background-color: #f8fafc; }
                .badge-status { background-color: #e2e8f0; color: #334155; padding: 4px 8px; border-radius: 12px; font-weight: bold; font-size: 9px; text-transform: uppercase; }
                .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #94a3b8; border-top: 1px solid #e2e8f0; padding-top: 15px; }
            </style>
        </head>
        <body>
            <div class="header">
                <h1>${titulo}</h1>
                <p class="meta">
                  <strong>Emitido em:</strong> ${new Date().toLocaleDateString('pt-BR')} às ${new Date().toLocaleTimeString('pt-BR')} <br/>
                  <strong>Filtros aplicados:</strong> Status: ${filtroRel.status || 'Todos'} | Período: ${filtroRel.dataInicio ? formatarDataVisual(filtroRel.dataInicio) : 'Início'} até ${filtroRel.dataFim ? formatarDataVisual(filtroRel.dataFim) : 'Hoje'} | Dispositivo: ${filtroRel.gabaritoId ? buscaGabaritoModal : 'Todos'}
                </p>
            </div>
            <table><thead>${cabecalhoHtml}</thead><tbody>${linhasHtml}</tbody></table>
            <div class="footer">Relatório adaptativo gerado pelo Sistema de Engenharia.</div>
        </body>
        </html>
      `;

      const iframe = document.createElement('iframe');
      iframe.style.position = 'absolute';
      iframe.style.width = '0px';
      iframe.style.height = '0px';
      iframe.style.border = 'none';
      document.body.appendChild(iframe);

      const doc = iframe.contentWindow?.document;
      if (doc) {
        doc.open();
        doc.write(htmlPrint);
        doc.close();

        iframe.onload = () => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          setTimeout(() => {
            document.body.removeChild(iframe);
          }, 3000);
        };
      }
    } catch (error) {
      rastrearErro('Exportação de Relatório (PDF)', error);
    }
  };

  const handleSalvarAcao = async () => {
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
        ref_maquina: formData.refMaquina || '',
        desc_maquina: formData.descMaquina || '',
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
      } else if (modalAcao === 'nova_alteracao_global') {
        if (!formData.gabarito_id) {
          alert("Por favor, selecione um gabarito.");
          return;
        }
        url += `/${formData.gabarito_id}/alteracao`;
        method = 'PUT';
        body = { motivo: formData.motivo };
      } else if (itemSelecionado) {
        
        if (modalAcao === 'status') {
          url += `/${itemSelecionado.id}`;
          method = 'PUT';
          url += formData.isContextoAlteracao ? '/status-alteracao' : '/status';
          body.status_atual = formData.status;
          body.data_criacao = formData.data;
          body.novoStatus = formData.status;
          body.dataMudanca = formData.data;
          
          if (formData.isContextoAlteracao && alteracaoSelecionada) {
             body.revisao = alteracaoSelecionada.revisao;
          }
        } 
        else if (modalAcao === 'editar') {
          url += `/${itemSelecionado.id}`;
          method = 'PUT';
        }
        else if (modalAcao === 'editar_alteracao' && alteracaoSelecionada) {
          url += `/${itemSelecionado.id}/alteracao-edit`;
          method = 'PUT';
          body = { revisao: alteracaoSelecionada.revisao, motivo: formData.motivo };
        }
        else if (modalAcao === 'excluir_alteracao' && alteracaoSelecionada) {
          url += `/${itemSelecionado.id}/alteracao-del?revisao=${encodeURIComponent(alteracaoSelecionada.revisao)}`;
          method = 'DELETE';
          body = null; 
        }
        else if (modalAcao === 'excluir_gabarito') {
          url += `/${itemSelecionado.id}`;
          method = 'DELETE';
          body = null; 
        }
      }

      const fetchOptions: any = { method: method, headers: { 'Content-Type': 'application/json' } };
      if (body) fetchOptions.body = JSON.stringify(body);

      const response = await fetch(url, fetchOptions);
      
      if (!response.ok) {
        throw new Error(`Erro HTTP ${response.status}: Falha de comunicação com o backend.`);
      }
      
      carregarGabaritos();
      
      if (modalAcao === 'status' && formData.isContextoAlteracao && alteracaoSelecionada) {
          setAlteracaoSelecionada({...alteracaoSelecionada, status: formData.status});
          
          if(itemSelecionado) {
              const dataBr = formData.data.split('-').reverse().join('/');
              itemSelecionado.historico = [...(itemSelecionado.historico || []), { status: formData.status, data: dataBr }];
          }

          setModalAcao('painel_alteracao'); 
      } else if (modalAcao === 'status' && !formData.isContextoAlteracao && itemSelecionado) {
          const dataBr = formData.data.split('-').reverse().join('/');
          setItemSelecionado({
              ...itemSelecionado,
              status: formData.status,
              historico: [...(itemSelecionado.historico || []), { status: formData.status, data: dataBr }]
          });
          setModalAcao('painel'); 
      } else if (modalAcao === 'editar_alteracao' && alteracaoSelecionada) {
          setAlteracaoSelecionada({...alteracaoSelecionada, motivo: formData.motivo});
          setModalAcao('painel_alteracao'); 
      } else if (modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito') {
          setModalAcao(null); 
      } else {
          setModalAcao(null);
      }
      
    } catch (error) {
      rastrearErro(`Gravação no Banco (Modal: ${modalAcao})`, error);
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

  // =========================================================================
  // CALENDÁRIO PREMIUM E INTERATIVO
  // =========================================================================
  const renderInteractiveCalendar = (isRelatorio = false) => {
    const year = calendarView.getFullYear();
    const month = calendarView.getMonth();
    const daysCount = new Date(year, month + 1, 0).getDate();
    const firstDay = new Date(year, month, 1).getDay();
    const days = [];

    for (let i = 0; i < firstDay; i++) {
      days.push(<div key={`empty-${i}`}></div>);
    }

    for (let d = 1; d <= daysCount; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isSelected = isRelatorio ? filtroRel.dataInicio === dateStr : formData.data === dateStr;

      days.push(
        <div key={`day-${d}`} className="d-flex justify-content-center align-items-center" style={{ height: '36px' }}>
          <button
            className={`btn btn-sm rounded-circle fw-bold transition-all ${isSelected ? 'bg-primary text-white shadow-sm' : 'bg-transparent text-secondary hover-bg-light'}`}
            onClick={(e) => {
              e.preventDefault(); e.stopPropagation();
              if (isRelatorio) setFiltroRel({...filtroRel, dataInicio: dateStr});
              else setFormData({...formData, data: dateStr});
              setShowDatePicker(false);
            }}
            style={{ width: '32px', height: '32px', padding: 0, border: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          >
            {d}
          </button>
        </div>
      );
    }

    return (
      <div className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-3" style={{ width: '300px', animation: 'slideDownControl 0.2s ease-out' }}>
        <div className="d-flex justify-content-between align-items-center mb-3">
          <button className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" style={{ width: '32px', height: '32px', background: 'transparent' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(year, month - 1, 1)); }}><i className="bi bi-chevron-left small"></i></button>
          <span className="fw-bold fs-6 text-dark text-capitalize">{meses[month]} {year}</span>
          <button className="btn btn-light rounded-circle d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" style={{ width: '32px', height: '32px', background: 'transparent' }} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setCalendarView(new Date(year, month + 1, 1)); }}><i className="bi bi-chevron-right small"></i></button>
        </div>
        <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px', marginBottom: '8px' }}>
          {diasSemana.map((d, i) => <div key={`dw-${i}`} className="text-center text-dark fw-bold" style={{ fontSize: '0.8rem' }}>{d}</div>)}
        </div>
        <div className="d-grid" style={{ gridTemplateColumns: 'repeat(7, 1fr)', gap: '4px' }}>
          {days}
        </div>
        {isRelatorio && (
          <div className="mt-3 pt-3 border-top border-light text-center">
            <button className="btn btn-sm bg-transparent fw-medium text-muted hover-text-dark border-0" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFiltroRel({...filtroRel, dataInicio: ''}); setShowDatePicker(false); }}>Limpar Data</button>
          </div>
        )}
      </div>
    );
  };

  let minHeightModal = 'auto';
  if (modalAcao === 'novo' || modalAcao === 'editar') minHeightModal = '550px';
  if (modalAcao === 'painel_alteracao' || modalAcao === 'painel') minHeightModal = '500px';

  // Lógica de Overflow para modais curtos e longos
  const isShortModal = modalAcao === 'status' || modalAcao === 'nova_alteracao_global' || modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito';

  // Lógica para alternar todos os dados nas colunas
  const handleToggleAllColumns = (e: React.ChangeEvent<HTMLInputElement>) => {
    const isChecked = e.target.checked;
    if (filtroRel.fonteDados === 'gabaritos') {
      setColunasBase({
        referencia: isChecked, nome: isChecked, conjunto: isChecked, refConjunto: isChecked,
        refMaquina: isChecked, descMaquina: isChecked, tamanho: isChecked, qtd: isChecked,
        horas: isChecked, custo: isChecked, valor: isChecked, status: isChecked, data: isChecked
      });
    } else {
      setColunasAlt({
        gabarito: isChecked, nome: isChecked, revisao: isChecked, motivo: isChecked, status: isChecked, data: isChecked
      });
    }
  };

  const isAllColumnsSelected = filtroRel.fonteDados === 'gabaritos' 
    ? Object.values(colunasBase).every(Boolean) 
    : Object.values(colunasAlt).every(Boolean);

  if (carregando) {
    return <div className="p-5 text-center fw-bold text-muted">Carregando inventário...</div>;
  }

  const stepsAlt = ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
  const currentStatusAlt = alteracaoSelecionada?.status || 'Projeto';
  let currentIndexAlt = stepsAlt.indexOf(currentStatusAlt);
  if (currentIndexAlt === -1) currentIndexAlt = 0;
  if (currentStatusAlt === 'Liberado') currentIndexAlt = 3;

  return (
    <>
      <style>{`
        body { overflow: hidden; }

        .hover-row:hover { background-color: #f8fafc !important; }
        
        .card-gabarito { 
          transition: transform 0.2s ease, box-shadow 0.2s ease; 
          border-left-width: 6px !important;
          border-left-style: solid !important;
          border-left-color: var(--status-color, #cbd5e1) !important;
        }
        .card-gabarito:hover { 
          transform: translateY(-2px); 
          box-shadow: 0 4px 12px rgba(0,0,0,0.05) !important; 
        }
        
        .btn-action-circle {
          width: 32px; height: 32px;
          border-radius: 50%;
          display: flex; align-items: center; justify-content: center;
          background-color: #f8fafc; border: 1px solid #e2e8f0;
          color: #64748b; transition: all 0.2s;
        }
        .card-gabarito:hover .btn-action-circle { background-color: #e2e8f0; color: #334155; }
        
        .detail-card {
          background-color: #f8fafc;
          border: 1px solid #f1f5f9;
          transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
          cursor: default;
        }
        .detail-card:hover {
          background-color: #ffffff;
          border-color: #e2e8f0;
          box-shadow: 0 4px 8px rgba(0,0,0,0.05);
          transform: translateY(-2px);
        }
        
        .action-tile {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
          padding: 1.25rem 0.5rem; 
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 0.5rem;
          cursor: pointer;
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          text-align: center;
          height: 100%;
          color: #475569;
        }
        .action-tile:hover {
          transform: translateY(-3px);
          box-shadow: 0 8px 16px -4px rgba(0,0,0,0.1);
          border-color: #cbd5e1;
          color: #1e293b;
        }
        .action-tile i { font-size: 1.8rem; transition: transform 0.2s; color: #94a3b8; }
        .action-tile:hover i { transform: scale(1.15); }
        
        .action-tile.edit i { color: #3b82f6; }
        .action-tile.finance i { color: #06b6d4; }
        .action-tile.history i { color: #f59e0b; }
        .action-tile.update i { color: #10b981; }

        .pulse-active {
          animation: pulse-ring 2s infinite;
        }
        @keyframes pulse-ring {
          0% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0.6); }
          70% { box-shadow: 0 0 0 8px rgba(59, 130, 246, 0); }
          100% { box-shadow: 0 0 0 0 rgba(59, 130, 246, 0); }
        }

        .btn-outline-action { border: 1px solid #e2e8f0; color: #64748b; background: white; transition: all 0.2s; padding: 0.3rem 0.6rem;}
        .btn-outline-action:hover { background: #f1f5f9; color: #334155; }
        .btn-outline-action.danger:hover { background: #fef2f2; color: #ef4444; border-color: #fca5a5; }

        .btn-custom-orange {
          background-color: #f59e0b !important;
          color: #ffffff !important;
          border: none;
        }
        .btn-custom-orange:hover {
          background-color: #d97706 !important;
          color: #ffffff !important;
        }

        .form-check-input:checked {
            background-color: #3b82f6;
            border-color: #3b82f6;
        }
            
        .form-control:focus, .form-select:focus, .custom-select-box.focus-active {
            border-color: #3b82f6 !important;
            box-shadow: 0 0 0 0.25rem rgba(59, 130, 246, 0.15) !important;
            outline: none;
        }
        .custom-select-box { transition: all 0.2s ease; }

        .icon-transition { transition: transform 0.3s cubic-bezier(0.4, 0, 0.2, 1); }
        .icon-transition.open { transform: rotate(180deg); }

        .dropdown-item-pill {
            margin: 2px 6px;
            padding: 8px 12px;
            border-radius: 6px;
            cursor: pointer;
            transition: all 0.2s ease;
            font-size: 0.9rem;
            font-weight: 500;
            color: #334155;
        }
        .dropdown-item-pill:hover:not(.selected) {
            background-color: #f1f5f9;
            color: #0f172a;
        }
        .dropdown-item-pill.selected {
            background-color: #0d6efd;
            color: #ffffff;
        }

        @keyframes slideDownControl { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; transform: translateY(0); } }
        
        .hover-bg-light:hover { background-color: #f1f5f9 !important; }
        .hover-text-dark:hover { color: #1e293b !important; }

        .custom-scrollbar::-webkit-scrollbar { width: 8px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 4px; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background: #94a3b8; }
      `}</style>
      
      <div className="container-fluid p-4 d-flex flex-column overflow-hidden" style={{ height: '100vh', backgroundColor: '#f8fafc' }}>
        
        <div className="d-flex justify-content-between align-items-center mb-4 flex-shrink-0">
          <div>
            <h4 className="fw-bold text-dark mb-1">
              <i className={`bi ${abaAtiva === 'base' ? 'bi-tools text-primary' : 'bi-clock-history text-warning'} me-2`}></i>
              {abaAtiva === 'base' ? 'Inventário de Gabaritos' : 'Histórico de Alterações'}
            </h4>
            <p className="text-muted mb-0 small">
              {abaAtiva === 'base' ? 'Gerenciamento e controle de dispositivos de produção' : 'Acompanhamento de todas as melhorias e manutenções solicitadas'}
            </p>
          </div>
          <div className="d-flex gap-3">
            <button className="btn btn-light border bg-white fw-bold shadow-sm text-secondary d-flex align-items-center px-4 transition-all hover-row" style={{ borderRadius: '10px' }} onClick={() => abrirModalAcao('relatorios')}>
              <i className="bi bi-printer me-2"></i> Emitir Relatório
            </button>
            <button className="btn btn-custom-orange fw-bold shadow-sm d-flex align-items-center px-4 transition-all" style={{ borderRadius: '10px' }} onClick={() => abrirModalAcao('nova_alteracao_global')}>
              <i className="bi bi-tools me-2"></i> Nova Alteração
            </button>
            <button className="btn btn-primary fw-bold shadow-sm d-flex align-items-center px-4 transition-all" style={{ borderRadius: '10px' }} onClick={() => abrirModalAcao('novo')}>
              <i className="bi bi-plus-lg me-2"></i> Novo Gabarito
            </button>
          </div>
        </div>

        <div className="bg-white p-3 rounded-4 shadow-sm border mb-4 flex-shrink-0">
          <div className="position-relative mb-3">
            <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '16px', transform: 'translateY(-50%)' }}></i>
            <input 
              type="text" 
              className="form-control form-control-lg border-secondary border-opacity-25 bg-light shadow-none rounded-3" 
              placeholder="Pesquisar por referência, dispositivo, aplicação, máquina ou status..." 
              style={{ paddingLeft: '45px', fontSize: '0.95rem' }} 
              value={termoBusca} 
              onChange={(e) => setTermoBusca(e.target.value)} 
            />
          </div>
          <div className="d-flex align-items-center border-top pt-3 mt-1">
            <div className="d-flex bg-light rounded-pill border p-1 position-relative" style={{ width: '400px' }}>
              <div 
                className="position-absolute bg-primary rounded-pill shadow-sm" 
                style={{ top: '4px', bottom: '4px', width: 'calc(50% - 4px)', left: abaAtiva === 'base' ? '4px' : '50%', transition: 'left 0.3s cubic-bezier(0.25, 1, 0.5, 1)', zIndex: 1 }}
              ></div>
              <button className={`btn btn-sm rounded-pill border-0 position-relative w-50 ${abaAtiva === 'base' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, transition: 'color 0.3s' }} onClick={() => setAbaAtiva('base')}>Projetos</button>
              <button className={`btn btn-sm rounded-pill border-0 position-relative w-50 ${abaAtiva === 'alteracoes' ? 'text-white fw-bold' : 'text-muted fw-medium'}`} style={{ zIndex: 2, transition: 'color 0.3s' }} onClick={() => setAbaAtiva('alteracoes')}>Alterações / Melhorias</button>
            </div>
            <div className="ms-auto text-muted small fw-bold">
              {abaAtiva === 'base' ? gabaritosFiltrados.length : todasAlteracoes.length} registro(s) encontrado(s)
            </div>
          </div>
        </div>

        <div className="d-flex flex-column flex-grow-1 overflow-hidden">
          
          {abaAtiva === 'base' ? (
            <div className="d-flex text-muted fw-bold text-uppercase px-4 mb-2 small flex-shrink-0" style={{ letterSpacing: '0.5px' }}>
              <div style={{ width: '20%' }}>Referência</div>
              <div style={{ width: '35%' }}>Dispositivo</div>
              <div style={{ width: '20%' }}>Aplicação</div>
              <div style={{ width: '15%', textAlign: 'center' }}>Status Atual</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Ações</div>
            </div>
          ) : (
            <div className="d-flex text-muted fw-bold text-uppercase px-4 mb-2 small flex-shrink-0" style={{ letterSpacing: '0.5px' }}>
              <div style={{ width: '25%' }}>Gabarito (Ref)</div>
              <div style={{ width: '15%' }}>Revisão</div>
              <div style={{ width: '35%' }}>Descrição da Alteração</div>
              <div style={{ width: '15%', textAlign: 'center' }}>Etapa Alteração</div>
              <div style={{ width: '10%', textAlign: 'center' }}>Ações</div>
            </div>
          )}

          <div className="d-flex flex-column gap-3 flex-grow-1 overflow-auto custom-scrollbar pe-2 pb-4">
            {abaAtiva === 'base' ? (
              gabaritosFiltrados.length === 0 ? (
                <div className="text-center py-5 mt-4">
                  <i className="bi bi-inbox text-muted" style={{ fontSize: '3rem', opacity: 0.5 }}></i>
                  <h6 className="fw-bold text-muted mt-3">Nenhum registro encontrado nesta categoria.</h6>
                </div>
              ) : (
                gabaritosFiltrados.map((item) => {
                  const hexColor = getStatusColorHex(item.status);
                  return (
                    <div 
                      key={item.id} 
                      className="bg-white py-3 pe-3 ps-4 shadow-sm rounded-4 border border-secondary border-opacity-10 card-gabarito hover-row flex-shrink-0" 
                      style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                      onClick={(e) => abrirModalAcao('painel', item, e)}
                    >
                      <div className="d-flex align-items-center">
                        <div style={{ width: '20%' }} className="fw-bold text-dark fs-6">{item.referencia}</div>
                        <div style={{ width: '35%' }} className="pe-3"><div className="text-secondary fw-medium">{item.nome}</div></div>
                        <div style={{ width: '20%' }} className="d-flex flex-column justify-content-center pe-2">
                          <span className="text-dark fw-medium" style={{ fontSize: '0.9rem' }}>{item.conjunto}</span>
                          <span className="text-muted" style={{ fontSize: '0.75rem' }}>Ref: {item.refConjunto}</span>
                        </div>
                        <div style={{ width: '15%', textAlign: 'center' }}>
                          <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: hexColor, color: '#fff' }}>{item.status}</span>
                        </div>
                        <div style={{ width: '10%' }} className="d-flex justify-content-center">
                          <div className="btn-action-circle"><i className="bi bi-three-dots"></i></div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            ) : (
              todasAlteracoes.length === 0 ? (
                <div className="text-center py-5 mt-4">
                  <i className="bi bi-inbox text-muted" style={{ fontSize: '3rem', opacity: 0.5 }}></i>
                  <h6 className="fw-bold text-muted mt-3">Nenhuma alteração registrada.</h6>
                </div>
              ) : (
                todasAlteracoes.map((altItem, index) => {
                  const hexColor = getStatusColorHex(altItem.status || 'Projeto');
                  return (
                    <div 
                      key={`${altItem.gabaritoOriginal.id}-${altItem.revisao}-${index}`} 
                      className="bg-white py-3 pe-3 ps-4 shadow-sm rounded-4 border border-secondary border-opacity-10 card-gabarito hover-row flex-shrink-0" 
                      style={{ '--status-color': hexColor, cursor: 'pointer' } as React.CSSProperties}
                      onClick={(e) => {
                        e.stopPropagation();
                        setItemSelecionado(altItem.gabaritoOriginal);
                        setAlteracaoSelecionada({ revisao: altItem.revisao, motivo: altItem.motivo, data: altItem.data, status: altItem.status });
                        setModalAcao('painel_alteracao');
                        setShowStatusDropdown(false);
                        setShowDatePicker(false);
                      }}
                    >
                      <div className="d-flex align-items-center">
                        <div style={{ width: '25%' }} className="pe-2">
                          <div className="fw-bold text-dark fs-6">{altItem.gabaritoOriginal.referencia}</div>
                          <div className="text-muted" style={{ fontSize: '0.75rem' }} title={altItem.gabaritoOriginal.nome}>
                            {altItem.gabaritoOriginal.nome.length > 35 ? altItem.gabaritoOriginal.nome.substring(0, 35) + '...' : altItem.gabaritoOriginal.nome}
                          </div>
                        </div>
                        <div style={{ width: '15%' }}>
                          <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                            {altItem.revisao}
                          </span>
                        </div>
                        <div style={{ width: '35%' }} className="pe-3">
                          <div className="text-secondary fw-medium" style={{ fontSize: '0.9rem', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {altItem.motivo || "Nenhum motivo registrado."}
                          </div>
                        </div>
                        <div style={{ width: '15%', textAlign: 'center' }}>
                          <span className="badge rounded-pill px-3 py-2 shadow-sm" style={{ backgroundColor: hexColor, color: '#fff' }}>{altItem.status || 'Projeto'}</span>
                        </div>
                        <div style={{ width: '10%' }} className="d-flex justify-content-center">
                          <div className="btn-action-circle"><i className="bi bi-three-dots"></i></div>
                        </div>
                      </div>
                    </div>
                  );
                })
              )
            )}
          </div>
        </div>

        {modalAcao && (
          <div 
            style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', backgroundColor: 'rgba(0,0,0,0.5)', zIndex: 1050, display: 'flex', alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(4px)' }} 
            onClick={() => setModalAcao(null)}
          >
            <div 
              className="card border-0 shadow-lg d-flex flex-column" 
              style={{
                width: '100%',
                maxWidth: (modalAcao === 'status' || modalAcao === 'nova_alteracao_global') ? '800px' : (modalAcao === 'detalhes' || modalAcao === 'novo' || modalAcao === 'editar' || modalAcao === 'painel' || modalAcao === 'painel_alteracao' || modalAcao === 'historico_alteracoes' || modalAcao === 'relatorios') ? '1100px' : '500px',
                borderRadius: '16px',
                animation: 'slideDownControl 0.2s ease-out',
                maxHeight: '95vh'
              }} 
              onClick={(e) => e.stopPropagation()}
            >
              <div className="card-header bg-white py-3 px-4 px-md-5 border-bottom d-flex justify-content-between align-items-center flex-shrink-0" style={{ borderTopLeftRadius: '16px', borderTopRightRadius: '16px' }}>
                <div className="d-flex align-items-center">
                  {isSubModal && (
                    <button className="btn btn-light rounded-circle me-3 d-flex align-items-center justify-content-center text-secondary border-0 hover-bg-light" onClick={handleVoltar} style={{ width: '36px', height: '36px' }} title="Voltar para tela anterior">
                      <i className="bi bi-arrow-left fs-5"></i>
                    </button>
                  )}
                  <div>
                    <h5 className="fw-bold text-dark mb-0 d-flex align-items-center" style={{ fontSize: '1.25rem' }}>
                      {modalAcao === 'novo' && <><i className="bi bi-node-plus-fill me-2 text-primary"></i> Cadastrar Novo Gabarito</>}
                      {modalAcao === 'nova_alteracao_global' && <><i className="bi bi-tools me-2 text-warning"></i> Registrar Nova Alteração Geral</>}
                      {modalAcao === 'editar' && <><i className="bi bi-pencil-square me-2 text-primary"></i> Editar Cadastro</>}
                      {modalAcao === 'historico_alteracoes' && <><i className="bi bi-clock-history me-2 text-warning"></i> Histórico de Alterações e Melhorias</>}
                      {modalAcao === 'status' && <><i className="bi bi-check2-circle me-2 text-success"></i> Atualizar Etapa {formData.isContextoAlteracao ? 'da Alteração' : 'do Projeto'}</>}
                      {modalAcao === 'detalhes' && <><i className="bi bi-bar-chart-steps me-2 text-info"></i> Detalhamento e Relatório de Custos</>}
                      {modalAcao === 'painel' && <><i className="bi bi-gear-wide-connected me-2 text-primary"></i> Gestão do Gabarito</>}
                      {modalAcao === 'painel_alteracao' && <><i className="bi bi-tools me-2 text-warning"></i> Gestão da Alteração</>}
                      {modalAcao === 'editar_alteracao' && <><i className="bi bi-pencil-square me-2 text-primary"></i> Editar Solicitação</>}
                      {modalAcao === 'excluir_alteracao' && <><i className="bi bi-trash-fill me-2 text-danger"></i> Excluir Solicitação</>}
                      {modalAcao === 'excluir_gabarito' && <><i className="bi bi-trash-fill me-2 text-danger"></i> Excluir Gabarito Base</>}
                      {modalAcao === 'relatorios' && <><i className="bi bi-file-earmark-bar-graph me-2 text-primary"></i> Construtor de Relatórios Customizados</>}
                    </h5>
                    {(modalAcao === 'editar_alteracao' || modalAcao === 'excluir_alteracao') && <div className="text-muted mt-1">{itemSelecionado?.referencia} - {alteracaoSelecionada?.revisao}</div>}
                    {modalAcao !== 'novo' && modalAcao !== 'relatorios' && modalAcao !== 'nova_alteracao_global' && modalAcao !== 'editar_alteracao' && modalAcao !== 'excluir_alteracao' && modalAcao !== 'excluir_gabarito' && <div className="text-muted mt-1">{itemSelecionado?.referencia} - {itemSelecionado?.nome}</div>}
                    {modalAcao === 'novo' && <div className="text-muted mt-1">Preencha os dados base e as especificações de manufatura.</div>}
                    {modalAcao === 'nova_alteracao_global' && <div className="text-muted mt-1">Vincule uma alteração a um gabarito existente.</div>}
                    {modalAcao === 'relatorios' && <div className="text-muted mt-1">Monte seu relatório dinamicamente escolhendo filtros e colunas.</div>}
                  </div>
                </div>
                <button className="btn-close" onClick={() => setModalAcao(null)} style={{ cursor: 'pointer' }}></button>
              </div>

              <div 
                className="card-body p-3 p-md-4 bg-light custom-scrollbar" 
                style={{ 
                  position: 'relative', 
                  zIndex: 20, 
                  overflowY: isShortModal ? 'visible' : 'auto', 
                  minHeight: minHeightModal
                }}
              >
                
                {/* 1. MODAL: RELATÓRIOS CONSTRUTOR ADAPTATIVO */}
                {modalAcao === 'relatorios' && (
                  <div className="row g-3 align-items-stretch justify-content-center">
                    
                    <div className="col-md-4 d-flex flex-column gap-3">
                      <div>
                        <h6 className="fw-bold text-secondary mb-2 text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.80rem' }}>
                          <i className="bi bi-funnel-fill me-2 text-primary"></i>1. Origem e Título
                        </h6>
                        <div className="bg-white p-3 rounded-4 shadow-sm border border-secondary border-opacity-25 d-flex flex-column gap-3">
                          
                          <div>
                            <label className="text-muted small fw-bold mb-1">Título do Documento</label>
                            <input 
                              type="text" 
                              className="form-control shadow-none border-secondary border-opacity-25 rounded-3" 
                              placeholder="Ex: Relatório de Custos Q3" 
                              value={tituloRelatorio} 
                              onChange={e => setTituloRelatorio(e.target.value)} 
                            />
                          </div>

                          <div className="mt-2">
                            <label className="text-muted small fw-bold mb-2">Base de Dados</label>
                            <div 
                              className={`p-2 rounded-3 border cursor-pointer transition-all mb-2 ${filtroRel.fonteDados === 'gabaritos' ? 'border-primary bg-primary bg-opacity-10' : 'border-secondary border-opacity-25 hover-bg-light'}`}
                              style={{cursor: 'pointer'}}
                              onClick={() => setFiltroRel({...filtroRel, fonteDados: 'gabaritos'})}
                            >
                              <div className={`fw-bold small ${filtroRel.fonteDados === 'gabaritos' ? 'text-primary' : 'text-dark'}`}><i className="bi bi-box me-2"></i>Inventário Geral</div>
                            </div>

                            <div 
                              className={`p-2 rounded-3 border cursor-pointer transition-all ${filtroRel.fonteDados === 'alteracoes' ? 'border-primary bg-primary bg-opacity-10' : 'border-secondary border-opacity-25 hover-bg-light'}`}
                              style={{cursor: 'pointer'}}
                              onClick={() => setFiltroRel({...filtroRel, fonteDados: 'alteracoes'})}
                            >
                              <div className={`fw-bold small ${filtroRel.fonteDados === 'alteracoes' ? 'text-primary' : 'text-dark'}`}><i className="bi bi-tools me-2"></i>Histórico Manutenções</div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="col-md-8 d-flex flex-column gap-3">
                      <div>
                        <h6 className="fw-bold text-secondary mb-2 text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.80rem' }}>
                          <i className="bi bi-sliders me-2 text-warning"></i>2. Filtros e Colunas Exibidas
                        </h6>
                        <div className="bg-white p-3 p-md-4 rounded-4 shadow-sm border border-secondary border-opacity-25">
                          
                          {/* GRID DE FILTROS COM DROPDOWNS CUSTOMIZADOS */}
                          <div className="row g-3 mb-3 pb-3 border-bottom border-secondary border-opacity-25">
                            
                            <div className="col-12">
                              <label className="text-muted small fw-bold mb-2">Filtro de Status</label>
                              <div className="d-flex flex-wrap gap-2">
                                {['Todos', 'Projeto', 'Fabricação', 'Tryout', 'Concluído', 'Liberado'].map((opt) => {
                                  const val = opt === 'Todos' ? '' : opt;
                                  const isSelected = filtroRel.status === val;
                                  return (
                                    <button 
                                      key={opt} 
                                      className={`btn btn-sm rounded-pill fw-bold px-3 transition-all ${isSelected ? 'btn-primary shadow-sm text-white' : 'btn-light border text-secondary hover-bg-light'}`}
                                      onClick={(e) => {
                                          e.preventDefault();
                                          setFiltroRel({...filtroRel, status: val});
                                      }}
                                    >
                                      {opt}
                                    </button>
                                  )
                                })}
                              </div>
                            </div>

                            <div className="col-md-6 position-relative">
                              <label className="text-muted small fw-bold mb-1">Data Mínima</label>
                              <SmartPopover isOpen={showDatePicker} onClose={() => setShowDatePicker(false)} placement="bottom" matchWidth={false} trigger={
                                <div className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 d-flex justify-content-between align-items-center bg-white custom-select-box ${showDatePicker ? 'focus-active' : ''}`} tabIndex={0} onClick={() => { setShowDatePicker(!showDatePicker); setDropdownAberto(false); }} style={{ cursor: 'pointer', height: '38px' }}>
                                  <span className={filtroRel.dataInicio === '' ? 'text-muted' : 'text-dark fw-medium'}>{filtroRel.dataInicio ? formatarDataVisual(filtroRel.dataInicio) : 'dd/mm/aaaa'}</span>
                                  <i className="bi bi-calendar3 text-muted small"></i>
                                </div>
                              }>
                                {renderInteractiveCalendar(true)}
                              </SmartPopover>
                            </div>

                            <div className="col-md-6 position-relative">
                              <label className="text-muted small fw-bold mb-1">Apenas do Item</label>
                              <SmartPopover isOpen={dropdownAberto} onClose={() => setDropdownAberto(false)} matchWidth={true} trigger={
                                <div className="position-relative w-100">
                                  <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '12px', transform: 'translateY(-50%)' }}></i>
                                  <input type="text" className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 ${dropdownAberto ? 'focus-active' : ''}`} style={{ paddingLeft: '35px', height: '38px' }} placeholder="Buscar..." tabIndex={0} value={buscaGabaritoModal} onChange={e => { setBuscaGabaritoModal(e.target.value); setDropdownAberto(true); setShowDatePicker(false); setFiltroRel({...filtroRel, gabaritoId: ''}); }} onFocus={() => { setDropdownAberto(true); setShowDatePicker(false); }} />
                                </div>
                              }>
                                <div className="bg-white border border-secondary border-opacity-25 rounded-3 shadow-lg custom-scrollbar py-1" style={{ maxHeight: '200px', overflowY: 'auto' }}>
                                  {gabaritosFiltradosModal.map(g => {
                                    const isSelected = filtroRel.gabaritoId === g.id;
                                    return (
                                    <div key={g.id} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={() => { setFiltroRel({...filtroRel, gabaritoId: g.id}); setBuscaGabaritoModal(`${g.referencia}`); setDropdownAberto(false); }}>
                                      {g.referencia}
                                    </div>
                                  )})}
                                  {gabaritosFiltradosModal.length === 0 && <div className="p-3 text-muted small text-center">Nenhum encontrado.</div>}
                                </div>
                              </SmartPopover>
                            </div>
                          </div>

                          {/* SELEÇÃO DE COLUNAS */}
                          <div className="d-flex justify-content-between align-items-center mb-3">
                            <label className="text-muted small fw-bold mb-0">
                                <i className="bi bi-layout-three-columns me-2 text-info"></i>Selecione os dados que deseja imprimir nas colunas:
                            </label>
                            <div className="form-check form-switch m-0 d-flex align-items-center gap-2">
                                <input 
                                    className="form-check-input shadow-none m-0" 
                                    type="checkbox" 
                                    id="selectAllToggle"
                                    checked={isAllColumnsSelected}
                                    onChange={handleToggleAllColumns}
                                    style={{ cursor: 'pointer' }}
                                />
                                <label className="form-check-label text-muted small fw-bold mb-0" htmlFor="selectAllToggle" style={{cursor: 'pointer'}}>
                                    Selecionar Todos
                                </label>
                            </div>
                          </div>

                          <div className="row g-2">
                            {filtroRel.fonteDados === 'gabaritos' ? (
                              <>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.referencia} onChange={(e) => setColunasBase({...colunasBase, referencia: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Referência</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.nome} onChange={(e) => setColunasBase({...colunasBase, nome: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Dispositivo</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.conjunto} onChange={(e) => setColunasBase({...colunasBase, conjunto: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Aplicação</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.refConjunto} onChange={(e) => setColunasBase({...colunasBase, refConjunto: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Ref. Aplicação</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.refMaquina} onChange={(e) => setColunasBase({...colunasBase, refMaquina: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Ref. Máquina</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.descMaquina} onChange={(e) => setColunasBase({...colunasBase, descMaquina: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Modelo Máquina</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.tamanho} onChange={(e) => setColunasBase({...colunasBase, tamanho: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Tamanho</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.qtd} onChange={(e) => setColunasBase({...colunasBase, qtd: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Quantidades</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.horas} onChange={(e) => setColunasBase({...colunasBase, horas: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Horas de Exec.</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.custo} onChange={(e) => setColunasBase({...colunasBase, custo: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Custo Mat. Prima</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.valor} onChange={(e) => setColunasBase({...colunasBase, valor: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Valor Final</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.status} onChange={(e) => setColunasBase({...colunasBase, status: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Status</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasBase.data} onChange={(e) => setColunasBase({...colunasBase, data: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Data Alteração</label></div></div>
                              </>
                            ) : (
                              <>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.gabarito} onChange={(e) => setColunasAlt({...colunasAlt, gabarito: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Gabarito Base</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.nome} onChange={(e) => setColunasAlt({...colunasAlt, nome: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Nome Dispositivo</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.revisao} onChange={(e) => setColunasAlt({...colunasAlt, revisao: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Revisão</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.status} onChange={(e) => setColunasAlt({...colunasAlt, status: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Status</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.data} onChange={(e) => setColunasAlt({...colunasAlt, data: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Data Manutenção</label></div></div>
                                <div className="col-4"><div className="form-check form-switch"><input className="form-check-input shadow-none" type="checkbox" checked={colunasAlt.motivo} onChange={(e) => setColunasAlt({...colunasAlt, motivo: e.target.checked})} /><label className="form-check-label text-muted small fw-medium">Motivo/Descrição</label></div></div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. MODAL: STATUS E DATAS (Atualizar Etapa) */}
                {modalAcao === 'status' && (
                  <div className="row g-4 justify-content-center">
                    <div className="col-md-6">
                      <SmartPopover isOpen={showStatusDropdown} onClose={() => setShowStatusDropdown(false)} matchWidth={true} trigger={
                        <div className={`bg-white border border-secondary border-opacity-25 rounded-4 d-flex align-items-center p-3 transition-all shadow-sm custom-select-box ${showStatusDropdown ? 'focus-active' : ''}`} tabIndex={0} onClick={() => { setShowDatePicker(false); setShowStatusDropdown(!showStatusDropdown); }} style={{ cursor: 'pointer' }}>
                          <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}><i className="bi bi-tag-fill fs-5"></i></div>
                          <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                            <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>
                              {formData.isContextoAlteracao ? 'Nova Etapa da Alteração' : 'Etapa do Projeto'}
                            </span>
                            <span className="fw-bold text-dark fs-5" style={{ marginTop: '-2px' }}>{formData.status}</span>
                          </div>
                          <div className="me-2 text-muted"><i className={`bi bi-chevron-down fs-5 icon-transition ${showStatusDropdown ? 'open' : ''}`}></i></div>
                        </div>
                      }>
                        <div className="bg-white border border-secondary border-opacity-25 rounded-4 shadow-lg p-2 custom-scrollbar" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                          {statusList.map(s => {
                            const isSelected = formData.status === s;
                            return (
                            <div key={s} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setFormData({...formData, status: s}); setShowStatusDropdown(false); }}>
                              {s}
                            </div>
                          )})}
                        </div>
                      </SmartPopover>
                    </div>
                    <div className="col-md-6">
                      <SmartPopover isOpen={showDatePicker} onClose={() => setShowDatePicker(false)} matchWidth={false} trigger={
                        <div className={`bg-white border border-secondary border-opacity-25 rounded-4 shadow-sm d-flex align-items-center p-3 custom-select-box ${showDatePicker ? 'focus-active' : ''}`} tabIndex={0} onClick={() => { setShowStatusDropdown(false); setShowDatePicker(!showDatePicker); }} style={{ cursor: 'pointer' }}>
                          <div className="bg-primary text-white rounded-3 d-flex align-items-center justify-content-center ms-1 me-3 shadow-sm" style={{ width: '48px', height: '48px' }}><i className="bi bi-calendar3 fs-5"></i></div>
                          <div className="flex-grow-1 d-flex flex-column justify-content-center mt-1">
                            <span className="text-muted fw-bold text-uppercase" style={{ fontSize: '0.75rem', letterSpacing: '0.5px' }}>Data Efetiva</span>
                            <span className="fw-bold text-dark fs-5" style={{ marginTop: '-2px' }}>{formatarDataVisual(formData.data)}</span>
                          </div>
                          <div className="me-2 text-muted"><i className={`bi bi-chevron-down fs-5 icon-transition ${showDatePicker ? 'open' : ''}`}></i></div>
                        </div>
                      }>
                        {renderInteractiveCalendar(false)}
                      </SmartPopover>
                    </div>
                  </div>
                )}

                {/* 3. MODAL: NOVO OU EDITAR */}
                {(modalAcao === 'editar' || modalAcao === 'novo') && (
                  <>
                    {modalAcao === 'novo' && (
                      <div className="d-flex justify-content-center mb-4 pb-3 border-bottom border-light">
                        <div className="d-flex bg-white rounded-pill border p-1 position-relative shadow-sm" style={{ width: '380px' }}>
                          <div className="position-absolute bg-primary rounded-pill shadow-sm" style={{ top: '4px', bottom: '4px', width: 'calc(50% - 4px)', left: formData.tipoCadastro === 'novo' ? '4px' : '50%', transition: 'left 0.3s cubic-bezier(0.25, 1, 0.5, 1)', zIndex: 1 }}></div>
                          <button className={`btn rounded-pill w-50 position-relative fw-bold transition-all border-0 ${formData.tipoCadastro === 'novo' ? 'text-white' : 'text-muted'}`} style={{ zIndex: 2 }} onClick={(e) => { e.preventDefault(); setFormData({...formData, tipoCadastro: 'novo'}); }}><i className="bi bi-asterisk me-2"></i>Projeto Novo</button>
                          <button className={`btn rounded-pill w-50 position-relative fw-bold transition-all border-0 ${formData.tipoCadastro === 'existente' ? 'text-white' : 'text-muted'}`} style={{ zIndex: 2 }} onClick={(e) => { e.preventDefault(); setFormData({...formData, tipoCadastro: 'existente'}); }}><i className="bi bi-box-arrow-in-down me-2"></i>Existente</button>
                        </div>
                      </div>
                    )}
                    <div className="row g-4 align-items-stretch">
                      <div className="col-md-6">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase"><i className="bi bi-info-square me-2 text-primary"></i>Dados Base</h6>
                        <div className="bg-white p-3 p-md-4 rounded-4 border border-secondary border-opacity-25 shadow-sm h-100 d-flex flex-column gap-3">
                          <div className="row g-2">
                            <div className="col-7">
                              <label className="text-muted fw-bold mb-1" style={{fontSize:'0.75rem'}}>Dispositivo / Nome</label>
                              <input type="text" className="form-control shadow-none border-secondary border-opacity-25" tabIndex={0} value={formData.nome || ''} onChange={e => setFormData({...formData, nome: e.target.value})} />
                            </div>
                            <div className="col-5">
                              <label className="text-muted fw-bold mb-1" style={{fontSize:'0.75rem'}}>Ref. Gabarito</label>
                              <input type="text" className="form-control shadow-none border-secondary border-opacity-25" tabIndex={0} value={formData.referencia || ''} onChange={e => setFormData({...formData, referencia: e.target.value})} />
                            </div>
                            <div className="col-7">
                              <label className="text-muted fw-bold mb-1" style={{fontSize:'0.75rem'}}>Conjunto Aplicado</label>
                              <input type="text" className="form-control shadow-none border-secondary border-opacity-25" tabIndex={0} value={formData.conjunto || ''} onChange={e => setFormData({...formData, conjunto: e.target.value})} />
                            </div>
                            <div className="col-5">
                              <label className="text-muted fw-bold mb-1" style={{fontSize:'0.75rem'}}>Ref. Conjunto</label>
                              <input type="text" className="form-control shadow-none border-secondary border-opacity-25" tabIndex={0} value={formData.refConjunto || ''} onChange={e => setFormData({...formData, refConjunto: e.target.value})} />
                            </div>
                            <div className="col-7">
                              <label className="text-muted fw-bold mb-1" style={{fontSize:'0.75rem'}}>Modelo da Máquina</label>
                              <input type="text" className="form-control shadow-none border-secondary border-opacity-25" tabIndex={0} placeholder="Ex: Plantadeira X..." value={formData.descMaquina || ''} onChange={e => setFormData({...formData, descMaquina: e.target.value})} />
                            </div>
                            <div className="col-5">
                              <label className="text-muted fw-bold mb-1" style={{fontSize:'0.75rem'}}>Ref. Máquina</label>
                              <input type="text" className="form-control shadow-none border-secondary border-opacity-25" tabIndex={0} value={formData.refMaquina || ''} onChange={e => setFormData({...formData, refMaquina: e.target.value})} />
                            </div>
                          </div>
                        </div>
                      </div>
                      <div className="col-md-6">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase"><i className="bi bi-calculator me-2 text-warning"></i>Especificações e Custos</h6>
                        <div className="bg-white p-3 p-md-4 rounded-4 border border-secondary border-opacity-25 shadow-sm h-100 d-flex flex-column gap-3">
                          <div className="row g-3">
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1">Tamanho</label>
                              <SmartPopover isOpen={dropdownTamanhoAberto} onClose={() => setDropdownTamanhoAberto(false)} matchWidth={true} trigger={
                                <div className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 d-flex justify-content-between align-items-center bg-white custom-select-box ${dropdownTamanhoAberto ? 'focus-active' : ''}`} style={{ cursor: 'pointer', height: '38px' }} tabIndex={0} onClick={() => setDropdownTamanhoAberto(!dropdownTamanhoAberto)}>
                                  <span className="text-dark fw-medium" style={{ fontSize: '0.9rem' }}>
                                    {formData.tamanho === 'PP' ? 'Muito Pequeno (PP)' : formData.tamanho === 'P' ? 'Pequeno (P)' : formData.tamanho === 'M' ? 'Médio (M)' : formData.tamanho === 'G1' ? 'Grande (G1)' : formData.tamanho === 'G2' ? 'Extra Grande (G2)' : 'Médio (M)'}
                                  </span>
                                  <i className={`bi bi-chevron-down text-muted small icon-transition ${dropdownTamanhoAberto ? 'open' : ''}`}></i>
                                </div>
                              }>
                                <div className="bg-white border border-secondary border-opacity-25 rounded-3 shadow-lg py-1">
                                  <div className="d-flex flex-column">
                                    {[ { val: 'PP', label: 'Muito Pequeno (PP)' }, { val: 'P', label: 'Pequeno (P)' }, { val: 'M', label: 'Médio (M)' }, { val: 'G1', label: 'Grande (G1)' }, { val: 'G2', label: 'Extra Grande (G2)' } ].map((opt) => {
                                      const isSelected = (formData.tamanho || 'M') === opt.val;
                                      return (
                                        <div key={opt.val} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={() => { setFormData({...formData, tamanho: opt.val}); setDropdownTamanhoAberto(false); }}>
                                          {opt.label}
                                        </div>
                                      )
                                    })}
                                  </div>
                                </div>
                              </SmartPopover>
                            </div>
                            <div className="col-6"><label className="text-muted fw-bold mb-1">Unidades (QTD)</label><input type="number" className="form-control shadow-none border-secondary border-opacity-25" style={{ height: '38px' }} tabIndex={0} min="1" value={formData.qtd || 1} onChange={e => setFormData({...formData, qtd: Number(e.target.value)})} /></div>
                          </div>
                          <div className="row g-3">
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1">Horas Execução</label>
                              <div className="input-group"><input type="text" className="form-control shadow-none border-secondary border-opacity-25" style={{ height: '38px' }} tabIndex={0} placeholder="Ex: 10,5" value={formData.horasExecucao} onChange={e => setFormData({...formData, horasExecucao: e.target.value})} /><span className="input-group-text bg-light text-muted fw-bold border-secondary border-opacity-25">h</span></div>
                            </div>
                            <div className="col-6">
                              <label className="text-muted fw-bold mb-1">MP + Transf.</label>
                              <div className="input-group"><span className="input-group-text bg-light text-muted fw-bold border-secondary border-opacity-25">R$</span><input type="text" className="form-control shadow-none border-secondary border-opacity-25" style={{ height: '38px' }} tabIndex={0} placeholder="Ex: 1500,00" value={formData.custoTransformacao} onChange={e => setFormData({...formData, custoTransformacao: e.target.value})} /></div>
                            </div>
                          </div>
                          <div className="mt-auto pt-4 border-top border-light">
                            <div className="d-flex justify-content-between align-items-center mb-2">
                              <span className="text-muted fw-bold">Custo de Execução:</span><span className="text-secondary fw-bold">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.custoExec)}</span>
                            </div>
                            <div className="d-flex justify-content-between align-items-center bg-light p-3 rounded-3 border border-success border-opacity-50">
                              <span className="text-dark fw-bold text-uppercase" style={{ fontSize: '0.9rem' }}>Valor Lançado:</span><span className="text-success fw-bold fs-5">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(formValoresMatematicos.total)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </>
                )}

                {/* 4. MODAL: NOVA ALTERAÇÃO GLOBAL */}
                {modalAcao === 'nova_alteracao_global' && (
                  <div className="row g-4 justify-content-center">
                    <div className="col-md-10">
                      <div className="alert alert-warning border-warning small mb-4 py-3 shadow-sm">
                        <i className="bi bi-info-circle-fill me-2"></i>
                        Selecione o gabarito base que receberá a manutenção. O sistema criará um novo registro independente na tabela e retornará a etapa de trabalho para <strong>Projeto</strong>.
                      </div>
                      
                      <div className="mb-4">
                        <label className="text-muted small fw-bold mb-2">Selecione o Gabarito</label>
                        <SmartPopover isOpen={dropdownAberto} onClose={() => setDropdownAberto(false)} matchWidth={true} trigger={
                          <div className="position-relative w-100">
                            <i className="bi bi-search position-absolute text-muted" style={{ top: '50%', left: '16px', transform: 'translateY(-50%)' }}></i>
                            <input type="text" className={`form-control shadow-none border-secondary border-opacity-25 rounded-3 ${dropdownAberto ? 'focus-active' : ''}`} style={{ paddingLeft: '45px', height: '48px' }} placeholder="Escreva para buscar referência ou nome..." tabIndex={0} value={buscaGabaritoModal} onChange={e => { setBuscaGabaritoModal(e.target.value); setDropdownAberto(true); setShowStatusDropdown(false); setShowDatePicker(false); setFiltroRel({...filtroRel, gabaritoId: ''}); }} onFocus={() => setDropdownAberto(true)} />
                          </div>
                        }>
                          <div className="bg-white border border-secondary border-opacity-25 rounded-3 shadow-lg custom-scrollbar py-1" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                            <div className="d-flex flex-column">
                              {gabaritosFiltradosModal.map(g => {
                                const isSelected = formData.gabarito_id === g.id;
                                return (
                                <div key={g.id} className={`dropdown-item-pill ${isSelected ? 'selected' : ''}`} onClick={() => { setFormData({...formData, gabarito_id: g.id}); setBuscaGabaritoModal(`${g.referencia} - ${g.nome}`); setDropdownAberto(false); }}>
                                  <div>{g.referencia}</div>
                                  <div className={isSelected ? 'text-white-50' : 'text-muted'} style={{fontSize: '0.75rem'}}>{g.nome}</div>
                                </div>
                              )})}
                              {gabaritosFiltradosModal.length === 0 && <div className="p-3 text-muted small text-center">Nenhum dispositivo encontrado.</div>}
                            </div>
                          </div>
                        </SmartPopover>
                      </div>

                      <div>
                        <label className="text-muted small fw-bold mb-2">Descreva os detalhes e o motivo da manutenção/melhoria</label>
                        <textarea 
                          className="form-control shadow-sm border border-secondary border-opacity-25 rounded-3 p-3 custom-scrollbar" 
                          rows={6} 
                          placeholder="Ex: Reforço da solda no pino base..." 
                          tabIndex={0}
                          value={formData.motivo || ''} 
                          onChange={e => setFormData({...formData, motivo: e.target.value})}
                        ></textarea>
                      </div>
                    </div>
                  </div>
                )}

                {/* 5. MODAL: DETALHES DE CUSTOS */}
                {modalAcao === 'detalhes' && itemSelecionado && (
                  <div className="row g-4 align-items-stretch">
                    <div className="col-md-6">
                      <div className="bg-white p-4 rounded-4 border shadow-sm h-100 d-flex flex-column">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-box-seam me-2 text-primary"></i>Especificações Físicas</h6>
                        <div className="d-flex justify-content-between mb-3 pb-2 border-bottom"><span className="text-muted fw-bold">Tamanho do Gabarito:</span><span className="badge bg-dark rounded-pill px-3 py-2 fs-6">{itemSelecionado.tamanho}</span></div>
                        <div className="d-flex justify-content-between mt-auto"><span className="text-muted fw-bold">Dispositivos Produzidos (QTD):</span><span className="text-dark fw-bold fs-5">{itemSelecionado.qtd} un</span></div>
                      </div>
                    </div>
                    <div className="col-md-6">
                      <div className="bg-white p-4 rounded-4 border shadow-sm h-100 d-flex flex-column">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-stopwatch me-2 text-warning"></i>Tempo de Execução</h6>
                        <div className="d-flex justify-content-between mb-3 pb-2 border-bottom"><span className="text-muted fw-bold">Horas Investidas:</span><span className="text-dark fw-bold fs-5">{itemSelecionado.horasExecucao} h</span></div>
                        <div className="d-flex justify-content-between mt-auto"><span className="text-muted fw-bold">Média Custo/Hora:</span><span className="text-dark fw-bold fs-5">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format((itemSelecionado.custoExecucao || 0) / (itemSelecionado.horasExecucao || 1))}</span></div>
                      </div>
                    </div>
                    <div className="col-12">
                      <div className="bg-white p-4 rounded-4 border shadow-sm border-start border-4 border-info">
                        <h6 className="fw-bold text-secondary mb-3 small text-uppercase" style={{ letterSpacing: '0.5px' }}><i className="bi bi-cash-coin me-2 text-success"></i>Composição do Valor Total do Imobilizado</h6>
                        <div className="d-flex justify-content-between align-items-center mb-3"><span className="text-muted fw-bold">MP + Custo de Transformação:</span><span className="text-dark fw-bold fs-5">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoTransformacao || 0)}</span></div>
                        <div className="d-flex justify-content-between align-items-center mb-3"><span className="text-muted fw-bold">Média de Projeto e Execução <span className="opacity-50">(60 * 1.4 * H)</span>:</span><span className="text-dark fw-bold fs-5">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.custoExecucao || 0)}</span></div>
                        <div className="d-flex justify-content-between align-items-center mt-3 pt-3 border-top border-2"><span className="text-dark fw-bold text-uppercase fs-5">Valor Total Lançado:</span><span className="text-primary fw-bold fs-3">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.valorTotal || 0)}</span></div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 6. MODAL: PAINEL BASE */}
                {modalAcao === 'painel' && itemSelecionado && (
                  <div className="row g-4 align-items-stretch justify-content-center">
                    
                    {/* ESQUERDA: INFORMAÇÕES MODULARES */}
                    <div className="col-md-5">
                      <h6 className="fw-bold text-secondary mb-3 text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.85rem' }}>
                        <i className="bi bi-info-circle-fill me-2 text-primary"></i>Detalhes do Dispositivo
                      </h6>
                      <div className="bg-white p-3 rounded-4 shadow-sm border h-100 d-flex flex-column gap-2">
                        
                        <div className="d-flex gap-2 flex-grow-1">
                          <div className="detail-card rounded-3 p-2 px-3 flex-grow-1 d-flex flex-column justify-content-center">
                            <span className="text-muted fw-bold d-block mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Referência</span>
                            <span className="text-dark fw-bold fs-5">{itemSelecionado.referencia}</span>
                          </div>
                          <div className="detail-card rounded-3 p-2 px-3 flex-grow-1 d-flex flex-column justify-content-center">
                            <span className="text-muted fw-bold d-block mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Data Registro</span>
                            <span className="text-dark fw-bold fs-6"><i className="bi bi-calendar-event me-1 text-primary"></i>{itemSelecionado.data}</span>
                          </div>
                        </div>

                        <div className="detail-card rounded-3 p-2 px-3 flex-grow-1 d-flex flex-column justify-content-center">
                          <span className="text-muted fw-bold d-block mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Aplicação / Conjunto</span>
                          <div className="text-dark fw-bold lh-sm mb-1 fs-6">{itemSelecionado.conjunto}</div>
                          <span className="text-muted fw-medium" style={{fontSize: '0.8rem'}}><i className="bi bi-upc-scan me-1"></i> Ref: {itemSelecionado.refConjunto}</span>
                        </div>

                        <div className="detail-card rounded-3 p-2 px-3 flex-grow-1 d-flex flex-column justify-content-center">
                          <span className="text-muted fw-bold d-block mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Máquina / Modelo</span>
                          <div className="text-dark fw-bold lh-sm mb-1 fs-6">{itemSelecionado.descMaquina || '-'}</div>
                          <span className="text-muted fw-medium" style={{fontSize: '0.8rem'}}><i className="bi bi-upc-scan me-1"></i> Ref: {itemSelecionado.refMaquina || '-'}</span>
                        </div>

                        <div className="d-flex gap-2 flex-grow-1">
                          <div className="detail-card rounded-3 p-2 px-3 w-50 d-flex flex-column justify-content-center">
                            <span className="text-muted fw-bold d-block mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Tamanho Base</span>
                            <span className="badge bg-dark rounded-pill px-3 py-1 shadow-sm fs-6 align-self-start">{itemSelecionado.tamanho}</span>
                          </div>
                          <div className="detail-card rounded-3 p-2 px-3 w-50 d-flex flex-column justify-content-center">
                            <span className="text-muted fw-bold d-block mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Unid. Produzidas</span>
                            <span className="text-dark fw-bold fs-5">{itemSelecionado.qtd} <span className="fs-6 text-muted fw-normal">un</span></span>
                          </div>
                        </div>

                        <div className="detail-card rounded-3 p-3 flex-grow-1 border border-success border-opacity-25 d-flex flex-column justify-content-center align-items-center text-center" style={{ backgroundColor: '#f0fdf4' }}>
                          <span className="text-success fw-bold text-uppercase mb-1" style={{ letterSpacing: '0.5px', fontSize: '0.75rem' }}>Valor Imobilizado</span>
                          <span className="text-success fw-bold fs-4 lh-1">{new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(itemSelecionado.valorTotal || 0)}</span>
                        </div>

                      </div>
                    </div>

                    {/* DIREITA: STEPPER E TILES DE AÇÃO */}
                    <div className="col-md-7">
                      <h6 className="fw-bold text-secondary mb-3 text-uppercase mt-2 mt-md-0" style={{ letterSpacing: '0.5px', fontSize: '0.85rem' }}>
                        <i className="bi bi-arrow-repeat me-2 text-warning"></i>Progresso e Ações
                      </h6>
                      <div className="bg-white p-4 rounded-4 shadow-sm border h-100 d-flex flex-column gap-3">
                        
                        <div className="flex-grow-1 d-flex flex-column justify-content-center">
                          <span className="text-muted fw-bold d-block mb-4 text-center text-uppercase" style={{fontSize: '0.85rem'}}>Histórico de Status do Projeto Base</span>
                          
                          <div className="position-relative d-flex justify-content-between align-items-start w-100 px-3 mt-3 mb-4">
                            <div className="position-absolute" style={{ top: '18px', left: '12%', right: '12%', height: '4px', backgroundColor: '#e2e8f0', zIndex: 0, borderRadius: '2px' }}></div>
                            
                            {(() => {
                              const stepsBase = ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
                              const currentStatusBase = itemSelecionado.status || 'Projeto';
                              let currentIndexBase = stepsBase.indexOf(currentStatusBase);
                              if (currentIndexBase === -1) currentIndexBase = 0;
                              if (currentStatusBase === 'Liberado') currentIndexBase = 3;

                              return (
                                <>
                                  <div className="position-absolute" style={{ top: '18px', left: '12%', width: `${(currentIndexBase / (stepsBase.length - 1)) * 76}%`, height: '4px', backgroundColor: currentIndexBase === 3 ? '#10b981' : '#3b82f6', zIndex: 0, transition: 'width 0.5s ease', borderRadius: '2px' }}></div>
                                  
                                  {stepsBase.map((step, index) => {
                                    const isFinishedAll = currentIndexBase === 3;
                                    const isPassed = index <= currentIndexBase;
                                    const isCurrent = index === currentIndexBase && !isFinishedAll;
                                    
                                    const pulseClass = isCurrent ? 'pulse-active' : '';
                                    let iconColor = isPassed ? 'bg-success border-success text-white' : (isCurrent ? `bg-primary border-primary text-white ${pulseClass}` : 'bg-white border-light text-muted');
                                    let stepTextColor = isPassed ? 'text-success' : (isCurrent ? 'text-primary' : 'text-muted');

                                    let dataDoStep = null;
                                    if (index === 0) {
                                      dataDoStep = itemSelecionado.data;
                                    } else if (isPassed && itemSelecionado.historico) {
                                      const ocorrencias = itemSelecionado.historico.filter(h => h.status === step);
                                      if (ocorrencias.length > 0) {
                                          dataDoStep = ocorrencias[ocorrencias.length - 1].data;
                                      }
                                    }

                                    return (
                                      <div key={step} className="d-flex flex-column align-items-center position-relative" style={{ zIndex: 1, width: '25%' }}>
                                        <div 
                                          className={`rounded-circle d-flex align-items-center justify-content-center border border-4 shadow-sm ${iconColor}`} 
                                          style={{ width: '40px', height: '40px', transition: 'all 0.3s ease' }}
                                        >
                                          {isPassed && !isCurrent ? <i className="bi bi-check-lg fw-bold fs-5"></i> : <span style={{fontSize: '1rem', fontWeight: '900'}}>{index + 1}</span>}
                                        </div>
                                        <span className={`mt-2 fw-bold ${stepTextColor}`} style={{ fontSize: '0.9rem' }}>{step}</span>
                                        
                                        {dataDoStep ? (
                                          <span className={`${index === 3 && isPassed ? 'text-success' : 'text-muted'} fw-bold mt-1 text-nowrap`} style={{ fontSize: '0.75rem' }}>
                                            <i className={`bi ${index === 3 && isPassed ? 'bi-calendar-check' : 'bi-calendar-event'} me-1`}></i>{dataDoStep}
                                          </span>
                                        ) : (
                                          isPassed && index > 0 ? (
                                              <span className="text-muted fw-bold mt-1 text-nowrap opacity-50" style={{ fontSize: '0.75rem' }}>--/--/----</span>
                                          ) : null
                                        )}
                                      </div>
                                    );
                                  })}
                                </>
                              );
                            })()}
                          </div>
                        </div>
                        
                        <div className="border-top pt-3 d-flex flex-column flex-grow-1">
                          <div className="row g-2 flex-grow-1">
                            <div className="col-6 d-flex">
                               <div className="action-tile edit fw-bold w-100" onClick={(e) => abrirModalAcao('editar', itemSelecionado, e)}>
                                  <i className="bi bi-pencil-square text-primary"></i>
                                  <span style={{fontSize: '0.95rem'}}>Editar Dados</span>
                               </div>
                            </div>
                            <div className="col-6 d-flex">
                               <div className="action-tile finance fw-bold w-100" onClick={(e) => abrirModalAcao('detalhes', itemSelecionado, e)}>
                                  <i className="bi bi-currency-dollar text-info"></i>
                                  <span style={{fontSize: '0.95rem'}}>Ver Custos</span>
                               </div>
                            </div>
                            <div className="col-6 d-flex">
                               <div className="action-tile history fw-bold w-100" onClick={(e) => abrirModalAcao('historico_alteracoes', itemSelecionado, e)}>
                                  <i className="bi bi-tools text-warning"></i>
                                  <span style={{fontSize: '0.95rem'}}>Alterações</span>
                               </div>
                            </div>
                            <div className="col-6 d-flex">
                               <div className="action-tile update fw-bold w-100" onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}>
                                  <i className="bi bi-check2-circle text-success"></i>
                                  <span style={{fontSize: '0.95rem'}}>Atualizar Etapa</span>
                               </div>
                            </div>
                          </div>
                        </div>
                        
                      </div>
                    </div>
                  </div>
                )}

                {/* 7. MODAL: PAINEL DE ALTERAÇÃO EXCLUSIVO */}
                {modalAcao === 'painel_alteracao' && itemSelecionado && alteracaoSelecionada && (
                  <div className="row g-4 align-items-stretch justify-content-center">
                    
                    <div className="col-md-5">
                      <h6 className="fw-bold text-secondary mb-3 text-uppercase" style={{ letterSpacing: '0.5px', fontSize: '0.85rem' }}>
                        <i className="bi bi-card-list me-2 text-primary"></i>Ficha da Solicitação
                      </h6>

                      <div className="bg-white p-3 rounded-4 shadow-sm border h-100 d-flex flex-column gap-2">
                        <div className="detail-card rounded-3 p-2 px-3 flex-grow-1 d-flex flex-column justify-content-center">
                          <span className="text-muted fw-bold d-block small mb-1 text-uppercase" style={{fontSize: '0.75rem'}}>Gabarito Base:</span>
                          <span className="text-dark fw-bold fs-5">{itemSelecionado.referencia}</span>
                        </div>
                        <div className="detail-card rounded-3 p-2 px-3 flex-grow-1 d-flex flex-column justify-content-center">
                          <span className="text-muted fw-bold small text-uppercase mb-2" style={{fontSize: '0.75rem'}}>Revisão:</span>
                          <span className="badge rounded-pill px-3 py-1 shadow-sm fs-6 align-self-start" style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a' }}>
                            {alteracaoSelecionada.revisao}
                          </span>
                        </div>
                        <div className="detail-card rounded-3 p-3 d-flex flex-column mb-0" style={{ flexGrow: 3 }}>
                          <span className="text-muted fw-bold d-block mb-2 small text-uppercase" style={{fontSize: '0.75rem'}}>Descrição da Alteração:</span>
                          <div className="text-dark fw-medium bg-white p-3 rounded-3 border flex-grow-1 overflow-auto shadow-sm custom-scrollbar" style={{ fontSize: '0.9rem' }}>
                            {alteracaoSelecionada.motivo}
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="col-md-7">
                      <h6 className="fw-bold text-secondary mb-3 text-uppercase mt-2 mt-md-0" style={{ letterSpacing: '0.5px', fontSize: '0.85rem' }}>
                        <i className="bi bi-arrow-repeat me-2 text-warning"></i>Progresso e Atualização
                      </h6>
                      <div className="bg-white p-4 rounded-4 shadow-sm border h-100 d-flex flex-column justify-content-between">
                        
                        <div className="flex-grow-1 d-flex flex-column justify-content-center">
                          <span className="text-muted fw-bold d-block mb-4 text-center text-uppercase" style={{fontSize: '0.85rem'}}>Histórico de Status da Alteração</span>
                          
                          <div className="position-relative d-flex justify-content-between align-items-start w-100 px-3 mt-3 mb-4">
                            <div className="position-absolute" style={{ top: '18px', left: '12%', right: '12%', height: '4px', backgroundColor: '#e2e8f0', zIndex: 0, borderRadius: '2px' }}></div>
                            
                            <div className="position-absolute" style={{ top: '18px', left: '12%', width: `${(currentIndexAlt / (stepsAlt.length - 1)) * 76}%`, height: '4px', backgroundColor: currentIndexAlt === 3 ? '#10b981' : '#3b82f6', zIndex: 0, transition: 'width 0.5s ease', borderRadius: '2px' }}></div>
                            
                            {stepsAlt.map((step, index) => {
                              const isFinishedAll = currentIndexAlt === 3;
                              const isPassed = index <= currentIndexAlt;
                              const isCurrent = index === currentIndexAlt && !isFinishedAll;
                              
                              const pulseClass = isCurrent ? 'pulse-active' : '';
                              let iconColor = isPassed ? 'bg-success border-success text-white' : (isCurrent ? `bg-primary border-primary text-white ${pulseClass}` : 'bg-white border-light text-muted');
                              let stepTextColor = isPassed ? 'text-success' : (isCurrent ? 'text-primary' : 'text-muted');

                              let dataDoStep = null;
                              if (index === 0) {
                                dataDoStep = alteracaoSelecionada.data;
                              } else if (isPassed && itemSelecionado.historico) {
                                const parseBrDate = (str: string) => {
                                    if(!str) return new Date(0);
                                    const parts = str.split('/');
                                    if(parts.length !== 3) return new Date(0);
                                    return new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`);
                                };
                                const dataInicioRev = parseBrDate(alteracaoSelecionada.data);
                                const ocorrencias = itemSelecionado.historico.filter(h => h.status === step);
                                const validas = ocorrencias.filter(h => parseBrDate(h.data) >= dataInicioRev);
                                if (validas.length > 0) {
                                    dataDoStep = validas[validas.length - 1].data;
                                }
                              }

                              return (
                                <div key={step} className="d-flex flex-column align-items-center position-relative" style={{ zIndex: 1, width: '25%' }}>
                                  <div 
                                    className={`rounded-circle d-flex align-items-center justify-content-center border border-4 shadow-sm ${iconColor}`} 
                                    style={{ width: '40px', height: '40px', transition: 'all 0.3s ease' }}
                                  >
                                    {isPassed && !isCurrent ? <i className="bi bi-check-lg fw-bold fs-5"></i> : <span style={{fontSize: '1rem', fontWeight: '900'}}>{index + 1}</span>}
                                  </div>
                                  <span className={`mt-2 fw-bold ${stepTextColor}`} style={{ fontSize: '0.9rem' }}>{step}</span>
                                  
                                  {dataDoStep ? (
                                    <span className={`${index === 3 && isPassed ? 'text-success' : 'text-muted'} fw-bold mt-1 text-nowrap`} style={{ fontSize: '0.75rem' }}>
                                      <i className={`bi ${index === 3 && isPassed ? 'bi-calendar-check' : 'bi-calendar-event'} me-1`}></i>{dataDoStep}
                                    </span>
                                  ) : (
                                    isPassed && index > 0 ? (
                                        <span className="text-muted fw-bold mt-1 text-nowrap opacity-50" style={{ fontSize: '0.75rem' }}>--/--/----</span>
                                    ) : null
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                        
                        <div className="border-top pt-3 d-flex flex-column flex-grow-1">
                          <div className="row g-3 flex-grow-1">
                             <div className="col-6 d-flex">
                               <div className="action-tile update fw-bold w-100" onClick={(e) => abrirModalAcao('status', itemSelecionado, e)}>
                                  <i className="bi bi-check2-circle text-success"></i>
                                  <span style={{fontSize: '0.95rem'}}>Atualizar Etapa</span>
                               </div>
                            </div>
                            <div className="col-6 d-flex">
                               <div className="action-tile finance fw-bold w-100" onClick={(e) => abrirModalAcao('detalhes', itemSelecionado, e)}>
                                  <i className="bi bi-currency-dollar text-info"></i>
                                  <span style={{fontSize: '0.95rem'}}>Ver Custos Base</span>
                               </div>
                            </div>
                          </div>
                        </div>
                        
                      </div>
                    </div>
                  </div>
                )}
                
                {/* 8. MODAL: HISTORICO LINHA DO TEMPO */}
                {modalAcao === 'historico_alteracoes' && itemSelecionado && (
                  <div className="row g-4">
                    <div className="col-12">
                      <div className="mb-4">
                        <h6 className="fw-bold text-secondary mb-0 text-uppercase" style={{ letterSpacing: '0.5px' }}>Linha do Tempo de Manutenções</h6>
                      </div>
                      <div className="bg-white p-4 p-md-5 rounded-4 shadow-sm border border-secondary border-opacity-25">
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
                                      <span className="badge rounded-pill px-3 py-2 fs-6" style={{ backgroundColor: isUltima ? '#fef3c7' : '#f1f5f9', color: isUltima ? '#b45309' : '#64748b', border: `1px solid ${isUltima ? '#fde68a' : '#e2e8f0'}` }}>{alt.revisao}</span>
                                      <span className="text-muted fw-bold"><i className="bi bi-calendar-event me-1"></i> {alt.data}</span>
                                    </div>
                                    {isUltima ? (
                                      <div className="d-flex align-items-center gap-2">
                                        <span className="text-muted fw-bold me-1">Etapa Atual:</span>
                                        <span className="badge rounded-pill px-3 py-2 shadow-sm fs-6" style={{ backgroundColor: getStatusColorHex(alt.status || 'Projeto'), color: '#fff' }}>{alt.status || 'Projeto'}</span>
                                      </div>
                                    ) : (
                                      <span className="badge rounded-pill px-3 py-2 bg-success text-white shadow-sm"><i className="bi bi-check-all me-1"></i> Concluído</span>
                                    )}
                                  </div>
                                  <div className="bg-light p-3 px-4 rounded-3 border border-secondary border-opacity-25">
                                    <p className="text-dark mb-0 fw-medium">{alt.motivo}</p>
                                  </div>
                                </div>
                              )
                            })}
                          </div>
                        ) : (
                          <div className="text-center py-5">
                            <i className="bi bi-inbox text-muted mb-3" style={{ fontSize: '3.5rem', opacity: 0.5 }}></i>
                            <h5 className="fw-bold text-muted">Nenhuma alteração registrada para este gabarito.</h5>
                            <p className="text-muted">A peça ainda se encontra no seu projeto original base (Rev 00).</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 9. MODAL: EDITAR ALTERAÇÃO */}
                {modalAcao === 'editar_alteracao' && (
                  <div className="row g-3 justify-content-center">
                    <div className="col-md-10">
                      <label className="text-muted small fw-bold mb-2">Edite a descrição da manutenção solicitada</label>
                      <textarea className="form-control shadow-sm border border-secondary border-opacity-25 rounded-3 p-3 custom-scrollbar" rows={6} tabIndex={0} value={formData.motivo || ''} onChange={e => setFormData({...formData, motivo: e.target.value})}></textarea>
                    </div>
                  </div>
                )}

                {/* 10. MODAL: CONFIRMAR EXCLUSÃO ALTERAÇÃO */}
                {modalAcao === 'excluir_alteracao' && (
                  <div className="text-center py-5">
                     <div className="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center mx-auto mb-3" style={{ width: '80px', height: '80px' }}>
                        <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '3rem' }}></i>
                     </div>
                     <h4 className="fw-bold text-dark">Atenção!</h4>
                     <p className="text-muted mb-1 fs-5">Você está prestes a apagar a solicitação <strong>{alteracaoSelecionada?.revisao}</strong>.</p>
                     <p className="text-muted fs-6">Esta ação não pode ser desfeita. Deseja continuar?</p>
                  </div>
                )}

                {/* 11. MODAL: CONFIRMAR EXCLUSÃO GABARITO BASE */}
                {modalAcao === 'excluir_gabarito' && (
                  <div className="text-center py-5">
                     <div className="rounded-circle bg-danger bg-opacity-10 d-flex align-items-center justify-content-center mx-auto mb-3" style={{ width: '80px', height: '80px' }}>
                        <i className="bi bi-exclamation-triangle text-danger" style={{ fontSize: '3rem' }}></i>
                     </div>
                     <h4 className="fw-bold text-dark">Atenção Extrema!</h4>
                     <p className="text-muted mb-1 fs-5">Você está prestes a apagar completamente o gabarito <strong>{itemSelecionado?.referencia}</strong>.</p>
                     <p className="text-muted fs-6 px-3">Isso apagará também todo o histórico e alterações atreladas. Esta ação não pode ser desfeita. Deseja continuar?</p>
                  </div>
                )}
                
              </div>

              <div className="card-footer bg-white py-3 px-4 px-md-5 border-top flex-shrink-0 d-flex justify-content-between align-items-center" style={{ borderBottomLeftRadius: '16px', borderBottomRightRadius: '16px', zIndex: 11 }}>
                <div className="d-flex gap-3">
                  {modalAcao === 'painel' && (
                    <button className="btn btn-outline-danger fw-bold px-4 shadow-sm transition-all" onClick={(e) => abrirModalAcao('excluir_gabarito', itemSelecionado, e)}>
                      <i className="bi bi-trash me-2"></i>Excluir Gabarito
                    </button>
                  )}
                  {modalAcao === 'painel_alteracao' && (
                    <>
                      <button className="btn btn-outline-secondary fw-bold px-4 shadow-sm transition-all" onClick={(e) => abrirModalAcao('editar_alteracao', null, e)}>
                        <i className="bi bi-pencil me-2"></i>Editar
                      </button>
                      <button className="btn btn-outline-danger fw-bold px-4 shadow-sm transition-all" onClick={(e) => abrirModalAcao('excluir_alteracao', null, e)}>
                        <i className="bi bi-trash me-2"></i>Excluir
                      </button>
                    </>
                  )}
                </div>
                
                <div className="d-flex gap-3">
                  {modalAcao === 'painel' || modalAcao === 'painel_alteracao' ? (
                    <button className="btn btn-primary fw-bold px-5 shadow-sm transition-all" onClick={() => setModalAcao(null)}>Fechar Janela</button>
                  ) : modalAcao === 'detalhes' || modalAcao === 'historico_alteracoes' ? (
                    <button className="btn btn-primary fw-bold px-5 shadow-sm transition-all" onClick={handleVoltar}>Voltar</button>
                  ) : modalAcao === 'relatorios' ? (
                    <>
                      <button className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light" onClick={() => setModalAcao(null)}>Cancelar</button>
                      <button className="btn btn-success fw-bold px-4 shadow-sm transition-all" onClick={exportarCSV}>
                        <i className="bi bi-filetype-csv me-2"></i> Gerar CSV
                      </button>
                      <button className="btn btn-primary fw-bold px-4 shadow-sm transition-all" onClick={exportarPDF}>
                        <i className="bi bi-filetype-pdf me-2"></i> Gerar PDF
                      </button>
                    </>
                  ) : (
                    <>
                      <button className="btn bg-white border border-secondary border-opacity-25 text-dark fw-bold px-4 shadow-sm transition-all hover-bg-light" onClick={handleVoltar}>Cancelar</button>
                      <button 
                         className={`btn fw-bold px-5 shadow-sm transition-all ${modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' ? 'btn-danger' : 'btn-primary'}`} 
                         onClick={handleSalvarAcao}
                      >
                        {modalAcao === 'novo' ? 'Salvar Cadastro' : modalAcao === 'excluir_alteracao' || modalAcao === 'excluir_gabarito' ? 'Sim, Excluir' : 'Confirmar Ação'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
};