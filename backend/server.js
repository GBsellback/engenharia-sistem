require('dotenv').config(); // Carrega o arquivo .env
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const db = require('./config/db');

const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();

const CUSTO_HORA_PADRAO = 60 * 1.4;
const arredondar2 = (valor) => Math.round((Number(valor) || 0) * 100) / 100;

const normalizarCategoriaHoras = (categoria) => {
  if (categoria === 'Projeto' || categoria === 'Cadastro' || categoria === 'Montagem') return categoria;
  if (['Execucao', 'Execução', 'Montagem/Solda', 'Montagem/Execução', 'Solda'].includes(categoria)) return 'Montagem';
  return null;
};

const atualizarHorasDiretas = async (entidadeTipo, entidadeId, payload = {}, executor = db) => {
  const isGabarito = entidadeTipo === 'gabarito';
  const isProjetoInfra = entidadeTipo === 'projeto_infra';
  if (!isGabarito && !isProjetoInfra) {
    throw new Error(`Tipo de entidade inválido para apontamento de horas: ${entidadeTipo}`);
  }

  const tabela = isGabarito ? 'gabaritos' : 'projetos_melhoria';
  const colunaMaterial = isGabarito ? 'mp_custo_transformacao' : 'custo_material';

  const [rows] = await executor.query(
    `SELECT id, \`${colunaMaterial}\` AS custo_base_mat, horas_projeto, horas_cadastro, horas_montagem
       FROM \`${tabela}\`
      WHERE id = ?
      FOR UPDATE`,
    [entidadeId]
  );

  if (!rows || rows.length === 0) {
    return null;
  }

  const atual = rows[0];
  let horasProjeto = arredondar2(atual.horas_projeto);
  let horasCadastro = arredondar2(atual.horas_cadastro);
  let horasMontagem = arredondar2(atual.horas_montagem);

  const temCamposDiretos =
    payload.horas_projeto !== undefined ||
    payload.horas_cadastro !== undefined ||
    payload.horas_montagem !== undefined;

  if (temCamposDiretos) {
    if (payload.horas_projeto !== undefined) {
      const v = Number(payload.horas_projeto);
      if (!Number.isFinite(v) || v < 0) throw new Error('Valor inválido para horas_projeto.');
      horasProjeto = arredondar2(v);
    }
    if (payload.horas_cadastro !== undefined) {
      const v = Number(payload.horas_cadastro);
      if (!Number.isFinite(v) || v < 0) throw new Error('Valor inválido para horas_cadastro.');
      horasCadastro = arredondar2(v);
    }
    if (payload.horas_montagem !== undefined) {
      const v = Number(payload.horas_montagem);
      if (!Number.isFinite(v) || v < 0) throw new Error('Valor inválido para horas_montagem.');
      horasMontagem = arredondar2(v);
    }
  } else {
    const categoriaNormalizada = normalizarCategoriaHoras(payload.categoria);
    const valorHoras = Number(payload.horas);
    const modo = payload.modo === 'definir' ? 'definir' : 'somar';

    if (!categoriaNormalizada || !Number.isFinite(valorHoras)) {
      throw new Error('Categoria e quantidade de horas válidas são obrigatórias.');
    }
    if (modo === 'definir' && valorHoras < 0) {
      throw new Error('O total de horas não pode ser negativo.');
    }
    if (modo === 'somar' && valorHoras === 0) {
      throw new Error('Informe uma quantidade de horas diferente de zero.');
    }

    if (categoriaNormalizada === 'Projeto') {
      horasProjeto = modo === 'definir' ? arredondar2(valorHoras) : Math.max(0, arredondar2(horasProjeto + valorHoras));
    } else if (categoriaNormalizada === 'Cadastro') {
      horasCadastro = modo === 'definir' ? arredondar2(valorHoras) : Math.max(0, arredondar2(horasCadastro + valorHoras));
    } else {
      horasMontagem = modo === 'definir' ? arredondar2(valorHoras) : Math.max(0, arredondar2(horasMontagem + valorHoras));
    }
  }

  const horasTotal = arredondar2(horasProjeto + horasCadastro + horasMontagem);
  const custoMaoObra = arredondar2(horasTotal * CUSTO_HORA_PADRAO);
  const custoMat = arredondar2(atual.custo_base_mat);
  const valorFinal = arredondar2(custoMat + custoMaoObra);

  if (isGabarito) {
    await executor.query(
      `UPDATE gabaritos
          SET horas_projeto = ?,
              horas_cadastro = ?,
              horas_montagem = ?,
              horas_total = ?,
              media_projeto_execucao = ?,
              valor_total = ?
        WHERE id = ?`,
      [horasProjeto, horasCadastro, horasMontagem, horasTotal, custoMaoObra, valorFinal, entidadeId]
    );
  } else {
    await executor.query(
      `UPDATE projetos_melhoria
          SET horas_projeto = ?,
              horas_cadastro = ?,
              horas_montagem = ?,
              horas_total = ?,
              custo_mao_obra = ?,
              valor_imobilizado = ?
        WHERE id = ?`,
      [horasProjeto, horasCadastro, horasMontagem, horasTotal, custoMaoObra, valorFinal, entidadeId]
    );
  }

  return {
    horas_projeto: horasProjeto,
    horas_cadastro: horasCadastro,
    horas_montagem: horasMontagem,
    horas_total: horasTotal,
    custo_mao_obra: custoMaoObra,
    media_projeto_execucao: custoMaoObra,
    valor_total: valorFinal,
    valor_imobilizado: valorFinal,
  };
};

app.use(cors());
app.use(express.json());


// =========================================================
// CONFIGURAÇÃO DO SISTEMA DE UPLOAD (MULTER)
// =========================================================
// Garante que a pasta de uploads exista
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir);
}

// Configura o armazenamento do Multer
const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadDir);
  },
  filename: function (req, file, cb) {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9.-]/g, "_");
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, uniqueSuffix + '-' + safeName);
  }
});

const upload = multer({ storage: storage });

// Torna a pasta "uploads" pública para o React ler as URLs
app.use('/uploads', express.static(uploadDir));

// A Rota que o React chama
app.post('/api/upload', upload.single('file'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Nenhum arquivo recebido.' });
  }
  const fileUrl = `http://localhost:3000/uploads/${req.file.filename}`;
  res.status(200).json({ url: fileUrl });
});

// Função auxiliar para deletar arquivo físico com base na URL ou nome
const deleteUploadedFile = (fileUrl) => {
  if (!fileUrl || typeof fileUrl !== 'string') return;
  try {
    const cleanUrl = fileUrl.split('?')[0];
    const filename = path.basename(cleanUrl);
    if (!filename) return;
    const filePath = path.join(uploadDir, filename);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      console.log(`[Upload] Arquivo físico excluído: ${filename}`);
    }
  } catch (err) {
    console.error(`[Upload] Erro ao excluir arquivo físico (${fileUrl}):`, err.message);
  }
};

// 6. ROTA: DELETAR ARQUIVO FÍSICO DO SERVIDOR
app.delete('/api/upload/:filename', (req, res) => {
  const filename = path.basename(req.params.filename);
  const filePath = path.join(uploadDir, filename);

  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
      res.status(200).json({ message: 'Arquivo deletado com sucesso do servidor.' });
    } catch (error) {
      console.error("Erro ao deletar arquivo:", error);
      res.status(500).json({ error: 'Erro ao tentar excluir o arquivo físico.' });
    }
  } else {
    res.status(200).json({ message: 'Arquivo já não existia no servidor.' });
  }
});


// =========================================================
// 🚨 SISTEMA DE DIAGNÓSTICO
// =========================================================
async function testarConexao() {
  try {
    console.log("⏳ Testando conexão com o XAMPP...");
    await db.query('SELECT 1');
    console.log("✅ SUCESSO: Conectado ao banco de dados MySQL perfeitamente!");
  } catch (error) {
    console.error("❌ ERRO FATAL DE CONEXÃO COM O BANCO:");
    console.error(error.message);
  }
}
testarConexao();

// Função auxiliar para datas
const formatarDataISO = (data) => {
  if (!data) return '';
  if (typeof data === 'string') {
    const datePart = /^(\d{4}-\d{2}-\d{2})/.exec(data.trim());
    if (datePart) return datePart[1];
  }
  const d = data instanceof Date ? data : new Date(data);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const formatarDataHoraISO = (data) => {
  if (!data) return '';
  if (typeof data === 'string') {
    const dateTimeParts = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/.exec(data.trim());
    if (dateTimeParts) return `${dateTimeParts[1]}T${dateTimeParts[2]}`;
  }
  const d = data instanceof Date ? data : new Date(data);
  if (Number.isNaN(d.getTime())) return '';
  return `${formatarDataISO(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
};

const formatarData = (data) => {
  const iso = formatarDataISO(data);
  if (!iso) return '';
  const [ano, mes, dia] = iso.split('-');
  return `${dia}/${mes}/${ano}`;
};

// =========================================================
// ROTA 1: ALIMENTA O DASHBOARD
// =========================================================
app.get('/api/dashboard', async (req, res) => {
  try {
    const [gabaritos] = await db.query('SELECT * FROM gabaritos');
    const gabaritosComHistorico = async (lista) => {
      return await Promise.all(lista.map(async (gab) => {
        const [hist] = await db.query('SELECT status, data_mudanca FROM gabarito_historico WHERE gabarito_id = ? ORDER BY data_mudanca ASC', [gab.id]);
        const [alts] = await db.query('SELECT revisao, tipo_classificacao FROM gabarito_alteracoes WHERE gabarito_id = ? ORDER BY id DESC', [gab.id]);
        const lastMelhoria = alts.find(a => a.tipo_classificacao === 'Melhoria' || !a.tipo_classificacao);
        return {
          id: String(gab.id),
          referencia: gab.referencia,
          nome: gab.nome,
          conjunto: gab.conjunto,
          refConjunto: gab.ref_conjunto,
          modeloMaquina: gab.modelo_maquina || '',
          data: formatarData(gab.data_criacao),
          status: gab.status_atual,
          revisao: lastMelhoria ? lastMelhoria.revisao : 'Rev 00',
          historico: hist.map(h => ({ status: h.status, data: formatarData(h.data_mudanca) }))
        };
      }));
    };

    const todosGabaritos = await gabaritosComHistorico(gabaritos);

    res.json({
      gabaritos: todosGabaritos
    });
  } catch (erro) {
    res.status(500).json({ erro: "Erro interno no servidor" });
  }
});

// =========================================================
// ROTA 2: LISTAR GABARITOS (TELA DE INVENTÁRIO)
// =========================================================
app.get('/api/gabaritos', async (req, res) => {
  try {
    const [gabaritos] = await db.query(`
      SELECT 
        g.*,
        COALESCE((
          SELECT SUM(custo_total_alteracao)
          FROM gabarito_alteracoes 
          WHERE gabarito_id = g.id AND tipo_classificacao = 'Melhoria'
        ), 0) AS custo_alteracoes_total,
        COALESCE((
          SELECT SUM(custo_total_alteracao)
          FROM gabarito_alteracoes 
          WHERE gabarito_id = g.id AND tipo_classificacao = 'Manutenção'
        ), 0) AS custo_manutencoes_total
      FROM gabaritos g
      ORDER BY g.data_criacao DESC
    `);

    const listaCompleta = await Promise.all(gabaritos.map(async (gab) => {
      // Busca o histórico do gabarito base
      const [hist] = await db.query('SELECT status, data_mudanca FROM gabarito_historico WHERE gabarito_id = ? ORDER BY id DESC', [gab.id]);

      const [alts] = await db.query('SELECT * FROM gabarito_alteracoes WHERE gabarito_id = ? ORDER BY id DESC', [gab.id]);

      const custoBase = parseFloat(gab.valor_total) || 0;
      const valor_total_consolidado = custoBase + (parseFloat(gab.custo_alteracoes_total) || 0);

      return {
        id: String(gab.id),
        referencia: gab.referencia || '',
        nome: gab.nome,
        conjunto: gab.conjunto,
        ref_conjunto: gab.ref_conjunto,
        modelo_maquina: gab.modelo_maquina || '',
        codigo_contabil: gab.codigo_contabil,
        data_criacao: formatarData(gab.data_criacao),
        data_conclusao: gab.data_conclusao ? formatarData(gab.data_conclusao) : null,
        status_atual: gab.status_atual,
        tamanho: gab.tamanho,
        qtd: gab.qtd,
        mp_custo_transformacao: gab.mp_custo_transformacao,
        media_projeto_execucao: gab.media_projeto_execucao,
        valor_total: parseFloat(gab.valor_total) || 0, // Base original
        valor_consolidado: valor_total_consolidado, // Base + Alterações
        custo_base_total: parseFloat(gab.valor_total) || 0,
        custo_alteracoes_total: parseFloat(gab.custo_alteracoes_total) || 0,
        custo_manutencoes_total: parseFloat(gab.custo_manutencoes_total) || 0,
        horas_projeto: parseFloat(gab.horas_projeto) || 0,
        horas_cadastro: parseFloat(gab.horas_cadastro) || 0,
        horas_montagem: parseFloat(gab.horas_montagem) || 0,
        horas_total: parseFloat(gab.horas_total) || 0,
        miniatura_disp: gab.miniatura_disp,
        miniatura_conj: gab.miniatura_conj,

        revisao: (() => {
          const lastMelhoria = alts.find(a => a.tipo_classificacao === 'Melhoria' || !a.tipo_classificacao);
          return lastMelhoria ? lastMelhoria.revisao : 'Rev 00';
        })(),
        motivo: alts.length > 0 ? alts[0].motivo : '',

        lista_alteracoes: alts.map(a => ({
          id: a.id,
          revisao: a.revisao,
          motivo: a.motivo,
          data: formatarData(a.data_solicitacao),
          data_conclusao: a.data_conclusao ? formatarData(a.data_conclusao) : null,
          status: a.status || 'Projeto',
          horas: parseFloat(a.horas || 0),
          tipo_classificacao: a.tipo_classificacao || 'Melhoria',
          mp_custo_transformacao: parseFloat(a.mp_custo_transformacao || 0),
          custo_total_alteracao: parseFloat(a.custo_total_alteracao || 0)
        })),

        historico: hist.map(h => ({ status: h.status, data: formatarData(h.data_mudanca) }))
      };
    }));

    res.json(listaCompleta);
  } catch (erro) {
    console.error("Erro ao buscar gabaritos:", erro);
    res.status(500).json({ erro: "Erro ao buscar dados." });
  }
});

// =========================================================
// ROTA 3: CADASTRAR NOVO GABARITO
// =========================================================
app.post('/api/gabaritos', async (req, res) => {
  const {
    referencia, nome, conjunto, ref_conjunto, modelo_maquina,
    codigo_contabil, tamanho, qtd, mp_custo_transformacao,
    status_atual, data_criacao,
    miniatura_disp, miniatura_conj
  } = req.body;

  const referenciaNormalizada = typeof referencia === 'string' && referencia.trim() ? referencia.trim() : null;
  const modeloMaquinaNorm = typeof modelo_maquina === 'string' && modelo_maquina.trim() ? modelo_maquina.trim() : null;
  const mp = parseFloat(mp_custo_transformacao) || 0;
  const media_projeto_execucao = 0;
  const valor_total = mp + media_projeto_execucao;

  const dataValida = data_criacao || new Date().toISOString().split('T')[0];
  const statusValido = status_atual || 'Projeto';
  const dataConclusaoValida = (statusValido === 'Concluído' || statusValido === 'Liberado') ? dataValida : null;

  try {
    const [result] = await db.query(
      `INSERT INTO gabaritos (
        referencia, nome, conjunto, ref_conjunto, modelo_maquina, codigo_contabil,
        data_criacao, data_conclusao, status_atual, tamanho, qtd,
        mp_custo_transformacao, horas_projeto, horas_cadastro, horas_montagem, horas_total,
        media_projeto_execucao, valor_total,
        miniatura_disp, miniatura_conj
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [referenciaNormalizada, nome, conjunto || '', ref_conjunto || '', modeloMaquinaNorm, codigo_contabil || null, dataValida, dataConclusaoValida, statusValido, tamanho || 'M', Number(qtd) || 1, mp, 0, 0, 0, 0, media_projeto_execucao, valor_total, miniatura_disp || null, miniatura_conj || null]
    );

    await db.query(
      'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
      [result.insertId, statusValido, dataValida]
    );

    res.status(201).json({ sucesso: true, id: result.insertId });
  } catch (erro) {
    console.error("Erro ao cadastrar gabarito:", erro);
    if (erro.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ erro: "Já existe um gabarito com esta Referência." });
    }
    res.status(500).json({ erro: "Erro ao salvar no banco." });
  }
});

// =========================================================
// ROTA 4: INDICADORES
// =========================================================
app.get('/api/indicadores', async (req, res) => {
  const { mes, ano, periodo } = req.query;
  const periodoGraficos = parseInt(periodo) || 6;

  try {
    let qGabaritos = "SELECT * FROM gabaritos";
    let qAlteracoes = "SELECT * FROM gabarito_alteracoes";
    let qMelhoriasProcesso = "SELECT * FROM melhorias_processo";
    let params = [];

    // Se "all" for passado, não aplica o WHERE para puxar todo o histórico
    if (mes !== 'all' && ano !== 'all') {
      const mesFormatado = String(mes).padStart(2, '0');
      const dataRef = `${ano}-${mesFormatado}`;
      qGabaritos += " WHERE DATE_FORMAT(data_criacao, '%Y-%m') = ?";
      qAlteracoes += " WHERE DATE_FORMAT(data_solicitacao, '%Y-%m') = ?";
      qMelhoriasProcesso += " WHERE DATE_FORMAT(data_registro, '%Y-%m') = ?";
      params = [dataRef];
    }

    const [gabaritosFiltrados] = await db.query(qGabaritos, params);
    const [alteracoesFiltradas] = await db.query(qAlteracoes, params);
    const [melhoriasProcessoFiltradas] = await db.query(qMelhoriasProcesso, params);

    // 5 KPIs solicitados
    const concluidos = gabaritosFiltrados.filter(g => g.status_atual === 'Concluído' || g.status_atual === 'Liberado').length;
    const novosProjetos = gabaritosFiltrados.length;
    const execucao = gabaritosFiltrados.filter(g => g.status_atual === 'Fabricação' || g.status_atual === 'Tryout').length;
    const totalMelhorias = alteracoesFiltradas.filter(a => a.tipo_classificacao === 'Melhoria' || !a.tipo_classificacao).length;
    const totalManutencoes = alteracoesFiltradas.filter(a => a.tipo_classificacao === 'Manutenção').length;

    // KPIs de Melhorias de Processo
    const mpRegistradas = melhoriasProcessoFiltradas.length;
    const mpEmAndamento = melhoriasProcessoFiltradas.filter(m => m.status === 'Em Estudo' || m.status === 'Em Andamento').length;
    const mpImplementadas = melhoriasProcessoFiltradas.filter(m => m.status === 'Implementado').length;
    const mpImpactoFinanceiro = melhoriasProcessoFiltradas.filter(m => m.status === 'Implementado').reduce((acc, m) => {
      let ganho = parseFloat(m.ganho_estimado) || 0;
      if (m.periodicidade_ganho === 'Mensal') ganho *= 12;
      let custo = parseFloat(m.custo_implementacao) || 0;
      return acc + (ganho - custo);
    }, 0);

    // Gráfico 1: Status Global (Rosca)
    const statusChart = {
      projeto: gabaritosFiltrados.filter(g => g.status_atual === 'Projeto').length,
      fabricacao: gabaritosFiltrados.filter(g => g.status_atual === 'Fabricação').length,
      tryout: gabaritosFiltrados.filter(g => g.status_atual === 'Tryout').length,
      concluido: concluidos,
    };

    // Gráfico 2: Evolução de Custos (Barras)
    const evolucaoCustos = [];
    const nomesMeses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    // Se for 'all', usa o mês/ano corrente como referência para buscar os últimos meses
    const hoje = new Date();
    const anoAtual = ano !== 'all' && ano ? parseInt(ano) : hoje.getFullYear();
    const mesAtual = mes !== 'all' && mes ? parseInt(mes) : (hoje.getMonth() + 1);

    let dataAtualEvolucao = new Date(anoAtual, mesAtual - 1, 1);

    for (let i = periodoGraficos - 1; i >= 0; i--) {
      const d = new Date(dataAtualEvolucao.getFullYear(), dataAtualEvolucao.getMonth() - i, 1);
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const yStr = d.getFullYear();
      const mesRefLoop = `${yStr}-${mStr}`;

      const [altsDesteMes] = await db.query(
        "SELECT custo_total_alteracao, tipo_classificacao FROM gabarito_alteracoes WHERE DATE_FORMAT(data_solicitacao, '%Y-%m') = ?",
        [mesRefLoop]
      );

      const cMelh = altsDesteMes.filter(a => a.tipo_classificacao === 'Melhoria' || !a.tipo_classificacao).reduce((acc, a) => acc + (parseFloat(a.custo_total_alteracao) || 0), 0);
      const manMes = altsDesteMes.filter(a => a.tipo_classificacao === 'Manutenção').reduce((acc, a) => acc + (parseFloat(a.custo_total_alteracao) || 0), 0);

      evolucaoCustos.push({
        mes: nomesMeses[d.getMonth()],
        Melhorias: cMelh,
        Manutenção: manMes
      });
    }

    res.json({
      kpis: {
        concluidos,
        novosProjetos,
        execucao,
        totalMelhorias,
        totalManutencoes,
        mpRegistradas,
        mpEmAndamento,
        mpImplementadas,
        mpImpactoFinanceiro
      },
      graficos: {
        status: statusChart,
        evolucaoCustos
      }
    });
  } catch (erro) {
    console.error(erro);
    res.status(500).json({ erro: "Erro ao calcular indicadores." });
  }
});

// =========================================================
// ROTA 4.1: INDICADORES ESPECÍFICOS DE MELHORIAS (ASSÍNCRONO)
// =========================================================
app.get('/api/indicadores/melhorias', async (req, res) => {
  const { mes, ano, periodo } = req.query;
  const periodoGraficos = parseInt(periodo) || 6;

  try {
    let whereClause = "";
    let params = [];

    if (mes !== 'all' && ano !== 'all') {
      const mesFormatado = String(mes).padStart(2, '0');
      whereClause = " WHERE DATE_FORMAT(data_registro, '%Y-%m') = ?";
      params = [`${ano}-${mesFormatado}`];
    }

    // 1. Por Tipo de Impacto
    const [impactoPorTipo] = await db.query(`
      SELECT tipo_impacto, COUNT(*) as qtd, 
             SUM((ganho_estimado * CASE WHEN periodicidade_ganho = 'Mensal' THEN 12 ELSE 1 END) - custo_implementacao) as impacto_total 
      FROM melhorias_processo 
      ${whereClause} 
      GROUP BY tipo_impacto
    `, params);

    // 2. Top 5 Melhorias
    const [top5Melhorias] = await db.query(`
      SELECT id as codigo_melhoria, titulo, setor_recebedor as setor_responsavel, 
             ((ganho_estimado * CASE WHEN periodicidade_ganho = 'Mensal' THEN 12 ELSE 1 END) - custo_implementacao) as valor_impacto_anual 
      FROM melhorias_processo 
      ${whereClause} 
      ORDER BY valor_impacto_anual DESC 
      LIMIT 5
    `, params);

    // 3. Evolução Financeira Mensal (Últimos X meses)
    const evolucaoMensalMelhorias = [];
    const nomesMeses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

    const hoje = new Date();
    const anoAtual = ano !== 'all' && ano ? parseInt(ano) : hoje.getFullYear();
    const mesAtual = mes !== 'all' && mes ? parseInt(mes) : (hoje.getMonth() + 1);

    let dataAtualEvolucao = new Date(anoAtual, mesAtual - 1, 1);

    for (let i = periodoGraficos - 1; i >= 0; i--) {
      const d = new Date(dataAtualEvolucao.getFullYear(), dataAtualEvolucao.getMonth() - i, 1);
      const mStr = String(d.getMonth() + 1).padStart(2, '0');
      const yStr = d.getFullYear();
      const mesRefLoop = `${yStr}-${mStr}`;

      const [resEvolucao] = await db.query(`
        SELECT SUM((ganho_estimado * CASE WHEN periodicidade_ganho = 'Mensal' THEN 12 ELSE 1 END) - custo_implementacao) as total 
        FROM melhorias_processo 
        WHERE DATE_FORMAT(data_registro, '%Y-%m') = ? AND status = 'Implementado'
      `, [mesRefLoop]);

      evolucaoMensalMelhorias.push({
        mes: nomesMeses[d.getMonth()],
        Impacto: parseFloat(resEvolucao[0]?.total) || 0
      });
    }

    res.json({
      impactoPorTipo,
      evolucaoMensalMelhorias,
      top5Melhorias
    });
  } catch (erro) {
    console.error("Erro ao buscar analítico de melhorias:", erro);
    res.status(500).json({ erro: "Erro ao calcular indicadores de melhorias." });
  }
});

// =========================================================
// ROTA 4.2: INDICADORES DE PROJETOS DE INFRAESTRUTURA
// =========================================================
app.get('/api/indicadores/infraestrutura', async (req, res) => {
  const { mes, ano } = req.query;
  const requestedPeriod = Number(req.query.periodo);
  const period = [3, 6, 12].includes(requestedPeriod) ? requestedPeriod : 6;
  const params = [];
  let whereClause = '';
  let referenceYear = new Date().getFullYear();
  let referenceMonth = new Date().getMonth() + 1;

  if (mes !== 'all' && ano !== 'all') {
    referenceYear = Number(ano);
    referenceMonth = Number(mes);
    if (!Number.isInteger(referenceYear) || !Number.isInteger(referenceMonth) || referenceMonth < 1 || referenceMonth > 12) {
      return res.status(400).json({ erro: 'Período inválido.' });
    }

    const startDate = `${referenceYear}-${String(referenceMonth).padStart(2, '0')}-01`;
    const nextMonth = new Date(Date.UTC(referenceYear, referenceMonth, 1));
    const endDate = `${nextMonth.getUTCFullYear()}-${String(nextMonth.getUTCMonth() + 1).padStart(2, '0')}-01`;
    whereClause = 'WHERE p.data_criacao >= ? AND p.data_criacao < ?';
    params.push(startDate, endDate);
  }

  try {
    const [rows] = await db.query(`
      SELECT
        COUNT(*) AS totalProjetos,
        COALESCE(SUM(CASE
          WHEN p.status_atual IN ('Projeto', 'Fabricação', 'Fabricação/Execução') THEN 1
          ELSE 0
        END), 0) AS emExecucao,
        COALESCE(SUM(CASE WHEN p.status_atual = 'Concluído' THEN 1 ELSE 0 END), 0) AS concluidos,
        COALESCE(SUM(
          COALESCE(p.custo_material, 0) + COALESCE(p.horas_total, 0) * 84
        ), 0) AS valorImobilizado
      FROM projetos_melhoria p
      ${whereClause}
    `, params);

    const [statusRows] = await db.query(`
      SELECT p.status_atual AS status, COUNT(*) AS quantidade
      FROM projetos_melhoria p
      ${whereClause}
      GROUP BY p.status_atual
    `, params);

    const periodStart = new Date(Date.UTC(referenceYear, referenceMonth - period, 1));
    const periodStartDate = `${periodStart.getUTCFullYear()}-${String(periodStart.getUTCMonth() + 1).padStart(2, '0')}-01`;
    const periodEndDate = `${new Date(Date.UTC(referenceYear, referenceMonth, 1)).getUTCFullYear()}-${String(new Date(Date.UTC(referenceYear, referenceMonth, 1)).getUTCMonth() + 1).padStart(2, '0')}-01`;
    const [monthlyRows] = await db.query(`
      SELECT
        DATE_FORMAT(p.data_criacao, '%Y-%m') AS mesReferencia,
        COALESCE(SUM(
          COALESCE(p.custo_material, 0) + COALESCE(p.horas_total, 0) * 84
        ), 0) AS valor
      FROM projetos_melhoria p
      WHERE p.data_criacao >= ? AND p.data_criacao < ?
      GROUP BY DATE_FORMAT(p.data_criacao, '%Y-%m')
      ORDER BY mesReferencia
    `, [periodStartDate, periodEndDate]);

    const [topProjects] = await db.query(`
      SELECT
        p.id,
        p.referencia,
        p.titulo,
        p.status_atual AS status,
        COALESCE(p.custo_material, 0) + COALESCE(p.horas_total, 0) * 84 AS valorImobilizado
      FROM projetos_melhoria p
      ${whereClause}
      ORDER BY valorImobilizado DESC, p.data_criacao DESC
      LIMIT 5
    `, params);

    const metrics = rows[0] || {};
    const nomesMeses = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
    const monthlyValues = new Map(monthlyRows.map(row => [row.mesReferencia, Number(row.valor) || 0]));
    const evolucaoMensal = [];
    for (let offset = period - 1; offset >= 0; offset -= 1) {
      const date = new Date(Date.UTC(referenceYear, referenceMonth - 1 - offset, 1));
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
      evolucaoMensal.push({
        mes: nomesMeses[date.getUTCMonth()],
        valor: monthlyValues.get(key) || 0
      });
    }

    res.json({
      totalProjetos: Number(metrics.totalProjetos) || 0,
      emExecucao: Number(metrics.emExecucao) || 0,
      concluidos: Number(metrics.concluidos) || 0,
      valorImobilizado: Number(metrics.valorImobilizado) || 0,
      distribuicaoStatus: statusRows.map(row => ({
        status: row.status || 'Não informado',
        quantidade: Number(row.quantidade) || 0
      })),
      evolucaoMensal,
      principaisProjetos: topProjects.map(project => ({
        id: Number(project.id),
        referencia: project.referencia,
        titulo: project.titulo,
        status: project.status,
        valorImobilizado: Number(project.valorImobilizado) || 0
      }))
    });
  } catch (error) {
    console.error('Erro ao calcular indicadores de infraestrutura:', error);
    res.status(500).json({ erro: 'Erro ao calcular indicadores de infraestrutura.' });
  }
});

// =========================================================
// ROTA 5: ATUALIZAR STATUS DO GABARITO (PEÇA BASE)
// =========================================================
app.put('/api/gabaritos/:id/status', async (req, res) => {
  const { id } = req.params;

  const statusParaSalvar = req.body.status_atual || req.body.novoStatus;
  let dataParaSalvar = req.body.data_criacao || req.body.dataMudanca;

  if (!statusParaSalvar) {
    return res.status(400).json({ erro: "O status é obrigatório e não foi recebido." });
  }

  if (!dataParaSalvar) {
    dataParaSalvar = new Date().toISOString().split('T')[0];
  }

  try {
    const dataConcGab = (statusParaSalvar === 'Concluído' || statusParaSalvar === 'Liberado') ? dataParaSalvar : null;
    await db.query('UPDATE gabaritos SET status_atual = ?, data_conclusao = ? WHERE id = ?', [statusParaSalvar, dataConcGab, id]);

    await db.query(
      'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
      [id, statusParaSalvar, dataParaSalvar]
    );

    res.json({ sucesso: true });
  } catch (erro) {
    console.error("Erro ao atualizar status:", erro);
    res.status(500).json({ erro: "Erro interno ao atualizar o banco de dados." });
  }
});

// =========================================================
// ROTA 6: EDITAR GABARITO
// =========================================================
app.put('/api/gabaritos/:id', async (req, res) => {
  const { id } = req.params;
  const {
    referencia, nome, conjunto, ref_conjunto, modelo_maquina,
    codigo_contabil, tamanho, qtd, mp_custo_transformacao,
    miniatura_disp, miniatura_conj
  } = req.body;

  try {
    const [oldRows] = await db.query('SELECT miniatura_disp, miniatura_conj FROM gabaritos WHERE id = ?', [id]);
    if (oldRows.length > 0) {
      const oldDisp = oldRows[0].miniatura_disp;
      const oldConj = oldRows[0].miniatura_conj;
      const newDisp = miniatura_disp || null;
      const newConj = miniatura_conj || null;

      if (oldDisp && oldDisp !== newDisp) {
        deleteUploadedFile(oldDisp);
      }
      if (oldConj && oldConj !== newConj) {
        deleteUploadedFile(oldConj);
      }
    }

    await db.query(
      `UPDATE gabaritos SET 
        referencia = CASE WHEN ? = 1 THEN NULLIF(TRIM(?), '') ELSE referencia END,
        nome = COALESCE(?, nome), 
        conjunto = COALESCE(?, conjunto), 
        ref_conjunto = COALESCE(?, ref_conjunto), 
        modelo_maquina = CASE WHEN ? = 1 THEN NULLIF(TRIM(?), '') ELSE modelo_maquina END,
        codigo_contabil = CASE WHEN ? = 1 THEN ? ELSE codigo_contabil END,
        tamanho = COALESCE(?, tamanho), 
        qtd = COALESCE(?, qtd), 
        mp_custo_transformacao = COALESCE(?, mp_custo_transformacao), 
        miniatura_disp = COALESCE(?, miniatura_disp), 
        miniatura_conj = COALESCE(?, miniatura_conj)
       WHERE id = ?`,
      [
        referencia !== undefined ? 1 : 0,
        referencia !== undefined ? referencia : null,
        nome !== undefined ? nome : null,
        conjunto !== undefined ? conjunto : null,
        ref_conjunto !== undefined ? ref_conjunto : null,
        modelo_maquina !== undefined ? 1 : 0,
        modelo_maquina !== undefined ? modelo_maquina : null,
        codigo_contabil !== undefined ? 1 : 0,
        codigo_contabil !== undefined ? codigo_contabil : null,
        tamanho !== undefined ? tamanho : null,
        qtd !== undefined ? qtd : null,
        mp_custo_transformacao !== undefined ? (parseFloat(mp_custo_transformacao) || 0) : null,
        miniatura_disp !== undefined ? (miniatura_disp || null) : null,
        miniatura_conj !== undefined ? (miniatura_conj || null) : null,
        id
      ]
    );
    await db.query(
      `UPDATE gabaritos SET
        horas_total = COALESCE(horas_projeto, 0) + COALESCE(horas_cadastro, 0) + COALESCE(horas_montagem, 0),
        media_projeto_execucao = (COALESCE(horas_projeto, 0) + COALESCE(horas_cadastro, 0) + COALESCE(horas_montagem, 0)) * 60 * 1.4,
        valor_total = COALESCE(mp_custo_transformacao, 0) + ((COALESCE(horas_projeto, 0) + COALESCE(horas_cadastro, 0) + COALESCE(horas_montagem, 0)) * 60 * 1.4)
       WHERE id = ?`,
      [id]
    );

    res.json({ sucesso: true });
  } catch (erro) {
    console.error("Erro ao atualizar gabarito:", erro);
    res.status(500).json({ erro: "Erro ao atualizar dados no banco." });
  }
});

// =========================================================
// ROTA 6.0: EXCLUIR MINIATURA ESPECÍFICA DO GABARITO (DO BANCO E DO DISCO)
// =========================================================
app.delete('/api/gabaritos/:id/imagem/:tipo', async (req, res) => {
  const { id, tipo } = req.params;
  const col = tipo === 'disp' ? 'miniatura_disp' : tipo === 'conj' ? 'miniatura_conj' : null;
  if (!col) return res.status(400).json({ erro: 'Tipo de miniatura inválido. Use disp ou conj.' });

  try {
    const [rows] = await db.query(`SELECT ${col} FROM gabaritos WHERE id = ?`, [id]);
    if (rows.length > 0 && rows[0][col]) {
      deleteUploadedFile(rows[0][col]);
    }
    await db.query(`UPDATE gabaritos SET ${col} = NULL WHERE id = ?`, [id]);
    res.json({ sucesso: true, mensagem: `Miniatura do ${tipo === 'disp' ? 'dispositivo' : 'conjunto'} excluída do banco e do servidor.` });
  } catch (erro) {
    console.error(`Erro ao excluir miniatura ${tipo} do gabarito:`, erro);
    res.status(500).json({ erro: 'Erro ao excluir miniatura do gabarito.' });
  }
});

// =========================================================
// ROTA 6.0B: ATUALIZAR/ALTERAR MINIATURA ESPECÍFICA DO GABARITO (TROCA ANTIGA PELA NOVA)
// =========================================================
app.put('/api/gabaritos/:id/imagem/:tipo', async (req, res) => {
  const { id, tipo } = req.params;
  const { url } = req.body;
  const col = tipo === 'disp' ? 'miniatura_disp' : tipo === 'conj' ? 'miniatura_conj' : null;
  if (!col) return res.status(400).json({ erro: 'Tipo de miniatura inválido. Use disp ou conj.' });

  try {
    const [rows] = await db.query(`SELECT ${col} FROM gabaritos WHERE id = ?`, [id]);
    if (rows.length > 0 && rows[0][col]) {
      const oldUrl = rows[0][col];
      const newUrl = url || null;
      if (oldUrl && oldUrl !== newUrl) {
        deleteUploadedFile(oldUrl);
      }
    }
    await db.query(`UPDATE gabaritos SET ${col} = ? WHERE id = ?`, [url || null, id]);
    res.json({ sucesso: true, url: url || null, mensagem: `Miniatura do ${tipo === 'disp' ? 'dispositivo' : 'conjunto'} atualizada no banco e no servidor.` });
  } catch (erro) {
    console.error(`Erro ao atualizar miniatura ${tipo} do gabarito:`, erro);
    res.status(500).json({ erro: 'Erro ao atualizar miniatura do gabarito.' });
  }
});

// =========================================================
// ROTA 6.1: APONTAR / AJUSTAR HORAS DIRETAMENTE EM GABARITOS
// =========================================================
const atualizarHorasGabaritoHandler = async (req, res) => {
  const { id } = req.params;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const resultado = await atualizarHorasDiretas('gabarito', id, req.body || {}, connection);
    if (!resultado) {
      await connection.rollback();
      return res.status(404).json({ erro: 'Gabarito não encontrado.' });
    }
    await connection.commit();
    res.json({ sucesso: true, ...resultado });
  } catch (erro) {
    await connection.rollback();
    console.error('Erro ao atualizar horas do gabarito:', erro);
    const status = /inválid|obrigatóri|negativo|diferente de zero/i.test(erro.message || '') ? 400 : 500;
    res.status(status).json({ erro: erro.message || 'Erro ao salvar horas do gabarito.' });
  } finally {
    connection.release();
  }
};

app.put('/api/gabaritos/:id/horas', atualizarHorasGabaritoHandler);
app.post('/api/gabaritos/:id/horas', atualizarHorasGabaritoHandler);
app.post('/api/gabaritos/:id/apontamentos', atualizarHorasGabaritoHandler);
app.put('/api/gabaritos/:id/apontamentos', atualizarHorasGabaritoHandler);

app.get('/api/gabaritos/:id/horas', async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query(
      `SELECT id, horas_projeto, horas_cadastro, horas_montagem, horas_total,
              mp_custo_transformacao, media_projeto_execucao, valor_total
         FROM gabaritos
        WHERE id = ?`,
      [id]
    );
    if (!rows.length) {
      return res.status(404).json({ erro: 'Gabarito não encontrado.' });
    }
    res.json(rows[0]);
  } catch (erro) {
    console.error('Erro ao buscar horas do gabarito:', erro);
    res.status(500).json({ erro: 'Erro ao buscar horas do gabarito.' });
  }
});

// =========================================================
// ROTA 7: CRIAR SOLICITAÇÃO DE ALTERAÇÃO (INDEPENDENTE)
// =========================================================
app.put('/api/gabaritos/:id/alteracao', async (req, res) => {
  const { id } = req.params;
  const {
    motivo,
    horas,
    horas_projeto,
    horas_cadastro,
    horas_montagem,
    mp_custo_transformacao,
    tipo_classificacao,
  } = req.body;
  const dataMudanca = new Date().toISOString().split('T')[0];

  const somaCategorias =
    (parseFloat(horas_projeto) || 0) +
    (parseFloat(horas_cadastro) || 0) +
    (parseFloat(horas_montagem) || 0);

  const totalHoras = Math.max(
    0,
    arredondar2(
      horas !== undefined && horas !== null && horas !== ''
        ? (parseFloat(horas) || 0)
        : somaCategorias
    )
  );
  const mp = Math.max(0, arredondar2(parseFloat(mp_custo_transformacao) || 0));
  const custo_total_alteracao = arredondar2(mp + (CUSTO_HORA_PADRAO * totalHoras));
  let connection;

  try {
    connection = await db.getConnection();
    await connection.beginTransaction();
    const isManutencao = tipo_classificacao === 'Manutenção';
    let stringRevisao;
    if (isManutencao) {
      const [qtdMnt] = await connection.query('SELECT COUNT(*) as total FROM gabarito_alteracoes WHERE gabarito_id = ? AND tipo_classificacao = ?', [id, 'Manutenção']);
      stringRevisao = `Mnt ${String(qtdMnt[0].total + 1).padStart(2, '0')}`;
    } else {
      const [qtdRev] = await connection.query('SELECT COUNT(*) as total FROM gabarito_alteracoes WHERE gabarito_id = ? AND (tipo_classificacao = ? OR tipo_classificacao IS NULL)', [id, 'Melhoria']);
      stringRevisao = `Rev ${String(qtdRev[0].total + 1).padStart(2, '0')}`;
    }

    const [result] = await connection.query(
      'INSERT INTO gabarito_alteracoes (gabarito_id, revisao, motivo, data_solicitacao, status, horas, mp_custo_transformacao, custo_total_alteracao, tipo_classificacao) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, stringRevisao, motivo || '', dataMudanca, isManutencao ? 'Iniciado' : 'Projeto', totalHoras, mp, custo_total_alteracao, tipo_classificacao || 'Melhoria']
    );

    await connection.commit();
    res.json({ sucesso: true, id: result.insertId, revisao: stringRevisao, horas: totalHoras, custo_total_alteracao });
  } catch (erro) {
    if (connection) {
      try {
        await connection.rollback();
      } catch (rollbackErro) {
        console.error('Erro ao desfazer solicitação de alteração:', rollbackErro);
      }
    }
    console.error('Erro ao solicitar alteração:', erro);
    res.status(500).json({ erro: "Erro ao solicitar alteração." });
  } finally {
    if (connection) connection.release();
  }
});

// =========================================================
// ROTA 8: ATUALIZAR ETAPA APENAS DA ALTERAÇÃO
// =========================================================
app.put('/api/gabaritos/:id/status-alteracao', async (req, res) => {
  const { id } = req.params;

  const status_atual = req.body.status_atual || req.body.novoStatus;
  const revisao = req.body.revisao;
  const dataMudanca = req.body.data_criacao || req.body.dataMudanca || new Date().toISOString().split('T')[0];

  if (!status_atual) {
    return res.status(400).json({ erro: "Status obrigatório." });
  }

  try {
    let altType = 'Melhoria';
    let altIdToUpdate = null;

    if (revisao) {
      const [rows] = await db.query('SELECT id, tipo_classificacao FROM gabarito_alteracoes WHERE gabarito_id = ? AND revisao = ?', [id, revisao]);
      if (rows.length > 0) {
        altType = rows[0].tipo_classificacao;
        altIdToUpdate = rows[0].id;
      }
    } else {
      const [rows] = await db.query('SELECT id, tipo_classificacao FROM gabarito_alteracoes WHERE gabarito_id = ? ORDER BY id DESC LIMIT 1', [id]);
      if (rows.length > 0) {
        altType = rows[0].tipo_classificacao;
        altIdToUpdate = rows[0].id;
      }
    }

    if (altIdToUpdate) {
      const allowedMelhoria = ['Projeto', 'Fabricação', 'Tryout', 'Concluído'];
      const allowedManutencao = ['Iniciado', 'Em Execução', 'Concluído'];

      if (altType === 'Manutenção' && !allowedManutencao.includes(status_atual)) {
        return res.status(400).json({ erro: "Status inválido para Manutenção." });
      }
      if (altType === 'Melhoria' && !allowedMelhoria.includes(status_atual)) {
        return res.status(400).json({ erro: "Status inválido para Melhoria." });
      }

      const dataConcAlt = status_atual === 'Concluído' ? dataMudanca : null;
      await db.query('UPDATE gabarito_alteracoes SET status = ?, data_conclusao = ? WHERE id = ?', [status_atual, dataConcAlt, altIdToUpdate]);
    }

    await db.query(
      'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
      [id, status_atual, dataMudanca]
    );

    res.json({ sucesso: true });
  } catch (erro) {
    console.error("Erro ao atualizar status da alteração:", erro);
    res.status(500).json({ erro: "Erro ao atualizar dados no banco." });
  }
});

// =========================================================
// ROTA 9: EDITAR DESCRIÇÃO E HORAS DA ALTERAÇÃO
// =========================================================
app.put('/api/gabaritos/:id/alteracao-edit', async (req, res) => {
  const { id } = req.params;
  const { revisao, motivo, horas, mp_custo_transformacao, tipo_classificacao, modo } = req.body;

  try {
    const [rows] = await db.query(
      'SELECT id, motivo, horas, mp_custo_transformacao, tipo_classificacao FROM gabarito_alteracoes WHERE gabarito_id = ? AND revisao = ? LIMIT 1',
      [id, revisao]
    );
    if (!rows.length) {
      return res.status(404).json({ erro: 'Alteração não encontrada.' });
    }
    const atual = rows[0];
    const horasInformadas = parseFloat(horas) || 0;
    const h = modo === 'somar'
      ? Math.max(0, arredondar2((parseFloat(atual.horas) || 0) + horasInformadas))
      : Math.max(0, arredondar2(horas !== undefined ? horasInformadas : (parseFloat(atual.horas) || 0)));
    const mp = mp_custo_transformacao !== undefined
      ? Math.max(0, arredondar2(parseFloat(mp_custo_transformacao) || 0))
      : arredondar2(parseFloat(atual.mp_custo_transformacao) || 0);
    const custo_total_alteracao = arredondar2(mp + (CUSTO_HORA_PADRAO * h));
    const motivoFinal = motivo !== undefined ? motivo : atual.motivo;
    const tipoFinal = tipo_classificacao || atual.tipo_classificacao || 'Melhoria';

    await db.query(
      'UPDATE gabarito_alteracoes SET motivo = ?, horas = ?, mp_custo_transformacao = ?, custo_total_alteracao = ?, tipo_classificacao = ? WHERE id = ?',
      [motivoFinal, h, mp, custo_total_alteracao, tipoFinal, atual.id]
    );

    res.json({ sucesso: true, horas: h, mp_custo_transformacao: mp, custo_total_alteracao });
  } catch (erro) {
    console.error("Erro ao editar alteração:", erro);
    res.status(500).json({ erro: "Erro ao atualizar dados no banco." });
  }
});

// =========================================================
// ROTA 10: EXCLUIR ALTERAÇÃO
// =========================================================
app.delete('/api/gabaritos/:id/alteracao-del', async (req, res) => {
  const { id } = req.params;
  const { revisao } = req.query;

  try {
    await db.query(
      'DELETE FROM gabarito_alteracoes WHERE gabarito_id = ? AND revisao = ?',
      [id, revisao]
    );
    res.json({ sucesso: true });
  } catch (erro) {
    console.error("Erro ao excluir alteração:", erro);
    res.status(500).json({ erro: "Erro ao excluir dados no banco." });
  }
});

// =========================================================
// ROTA 11: EXCLUIR GABARITO (PROJETO BASE)
// =========================================================
app.delete('/api/gabaritos/:id', async (req, res) => {
  const { id } = req.params;

  try {
    const [rows] = await db.query('SELECT miniatura_disp, miniatura_conj FROM gabaritos WHERE id = ?', [id]);
    if (rows.length > 0) {
      deleteUploadedFile(rows[0].miniatura_disp);
      deleteUploadedFile(rows[0].miniatura_conj);
    }
    await db.query('DELETE FROM gabaritos WHERE id = ?', [id]);
    res.json({ sucesso: true });
  } catch (erro) {
    console.error("Erro ao excluir gabarito:", erro);
    res.status(500).json({ erro: "Erro ao excluir dados no banco." });
  }
});

// =========================================================
// ROTAS DO KANBAN OPERACIONAL
// =========================================================

// Função auxiliar para calcular a próxima data de execução de uma rotina
const calcularProximaExecucaoRotina = (dataBaseStr, frequencia) => {
  const hoje = new Date();
  const hojeStr = `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}-${String(hoje.getDate()).padStart(2, '0')}`;
  const refStr = (dataBaseStr && dataBaseStr >= hojeStr) ? dataBaseStr : hojeStr;
  const [y, m, d] = refStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const freq = String(frequencia || 'semanal').toLowerCase();

  if (freq === 'diaria' || freq === 'diária') {
    dt.setDate(dt.getDate() + 1);
  } else if (freq === 'quinzenal') {
    dt.setDate(dt.getDate() + 15);
  } else if (freq === 'mensal') {
    dt.setMonth(dt.getMonth() + 1);
  } else {
    // semanal (default)
    dt.setDate(dt.getDate() + 7);
  }

  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
};

// 1. Listar todas as tarefas do Kanban
app.get('/api/kanban', async (req, res) => {
  try {
    const [tasks] = await db.query('SELECT * FROM kanban_tasks');
    const formattedTasks = tasks.map(t => {
      const isRotina = Boolean(t.is_rotina) || t.columnId === 'rotinas';
      const dueStr = formatarDataISO(t.dueDate);
      const proxStr = t.proxima_execucao
        ? formatarDataISO(t.proxima_execucao)
        : (isRotina ? dueStr : '');
      return {
        ...t,
        approved: t.approved === 1,
        is_rotina: isRotina,
        frequencia: t.frequencia || (isRotina ? 'semanal' : null),
        proxima_execucao: proxStr || null,
        assignees: typeof t.assignees === 'string' ? JSON.parse(t.assignees) : (t.assignees || []),
        subtasks: typeof t.subtasks === 'string' ? JSON.parse(t.subtasks) : (t.subtasks || []),
        comments: typeof t.comments === 'string' ? JSON.parse(t.comments) : (t.comments || []),
        attachments: typeof t.attachments === 'string' ? JSON.parse(t.attachments) : (t.attachments || []),
        startDate: formatarDataISO(t.startDate),
        dueDate: proxStr && isRotina ? proxStr : dueStr
      };
    });
    res.json(formattedTasks);
  } catch (error) {
    console.error("Erro ao buscar Kanban:", error);
    res.status(500).json({ erro: "Erro ao buscar tarefas." });
  }
});

// 2. Criar ou Importar uma nova tarefa
app.post('/api/kanban', async (req, res) => {
  const {
    id, title, description, columnId, priority, tag, area, assignees,
    startDate, dueDate, subtasks, checklists, comments, attachments,
    originId, approved, parentId, is_rotina, frequencia, proxima_execucao
  } = req.body;
  try {
    const isRotinaBool = Boolean(is_rotina) || columnId === 'rotinas';
    const finalColId = isRotinaBool ? 'rotinas' : (columnId || 'backlog');
    const finalTag = tag || (isRotinaBool ? 'Rotina' : 'Processo');
    const finalFreq = isRotinaBool ? (frequencia || 'semanal') : null;
    const finalProx = isRotinaBool ? (proxima_execucao || dueDate || new Date().toISOString().split('T')[0]) : null;
    const finalDue = isRotinaBool ? finalProx : (dueDate || null);
    const checklistData = checklists !== undefined ? checklists : (subtasks !== undefined ? subtasks : []);

    await db.query(
      `INSERT INTO kanban_tasks (
        id, title, description, columnId, priority, tag, area, assignees,
        startDate, dueDate, subtasks, comments, attachments, originId,
        approved, parentId, is_rotina, frequencia, proxima_execucao
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        title,
        description || '',
        finalColId,
        priority || 'Média',
        finalTag,
        area || '',
        JSON.stringify(assignees || []),
        startDate || null,
        finalDue,
        JSON.stringify(checklistData),
        JSON.stringify(comments || []),
        JSON.stringify(attachments || []),
        originId || null,
        approved ? 1 : 0,
        parentId || null,
        isRotinaBool ? 1 : 0,
        finalFreq,
        finalProx
      ]
    );
    res.json({ sucesso: true });
  } catch (error) {
    console.error("Erro ao criar tarefa:", error);
    res.status(500).json({ erro: "Erro ao salvar tarefa." });
  }
});

// 3. Atualizar uma tarefa existente (Drag & Drop, Edição no Modal, etc)
app.put('/api/kanban/:id', async (req, res) => {
  const { id } = req.params;
  const {
    title, description, columnId, priority, tag, area, assignees,
    startDate, dueDate, subtasks, checklists, comments, attachments,
    approved, parentId, is_rotina, frequencia, proxima_execucao
  } = req.body;
  try {
    const [oldRows] = await db.query('SELECT attachments FROM kanban_tasks WHERE id = ?', [id]);
    if (oldRows.length > 0 && oldRows[0].attachments) {
      try {
        const oldAtts = typeof oldRows[0].attachments === 'string' ? JSON.parse(oldRows[0].attachments) : oldRows[0].attachments;
        const newAtts = Array.isArray(attachments) ? attachments : [];
        const newUrls = new Set(newAtts.map(a => a?.url).filter(Boolean));
        if (Array.isArray(oldAtts)) {
          for (const oldAtt of oldAtts) {
            if (oldAtt?.url && !newUrls.has(oldAtt.url)) {
              deleteUploadedFile(oldAtt.url);
            }
          }
        }
      } catch (e) {
        console.error('Erro ao verificar anexos removidos do kanban:', e);
      }
    }

    const isRotinaBool = Boolean(is_rotina) || columnId === 'rotinas';
    const finalColId = isRotinaBool ? 'rotinas' : columnId;
    const finalFreq = isRotinaBool ? (frequencia || 'semanal') : null;
    const finalProx = isRotinaBool ? (proxima_execucao || dueDate || null) : null;
    const finalDue = isRotinaBool && finalProx ? finalProx : (dueDate || null);
    const checklistData = checklists !== undefined ? checklists : (subtasks !== undefined ? subtasks : []);

    await db.query(
      `UPDATE kanban_tasks SET 
        title = ?, description = ?, columnId = ?, priority = ?, tag = ?, area = ?, 
        assignees = ?, startDate = ?, dueDate = ?, subtasks = ?, comments = ?, attachments = ?,
        approved = ?, parentId = COALESCE(?, parentId),
        is_rotina = ?, frequencia = ?, proxima_execucao = ?
       WHERE id = ?`,
      [
        title,
        description,
        finalColId,
        priority,
        tag,
        area,
        JSON.stringify(assignees || []),
        startDate || null,
        finalDue,
        JSON.stringify(checklistData),
        JSON.stringify(comments || []),
        JSON.stringify(attachments || []),
        approved ? 1 : 0,
        parentId !== undefined ? parentId : null,
        isRotinaBool ? 1 : 0,
        finalFreq,
        finalProx,
        id
      ]
    );
    res.json({ sucesso: true });
  } catch (error) {
    console.error("Erro ao atualizar tarefa:", error);
    res.status(500).json({ erro: "Erro ao atualizar tarefa." });
  }
});

// 4. Excluir uma tarefa
app.delete('/api/kanban/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT attachments FROM kanban_tasks WHERE id = ? OR parentId = ?', [req.params.id, req.params.id]);
    if (rows.length > 0) {
      for (const row of rows) {
        if (row.attachments) {
          try {
            const atts = typeof row.attachments === 'string' ? JSON.parse(row.attachments) : row.attachments;
            if (Array.isArray(atts)) {
              for (const att of atts) {
                if (att?.url) deleteUploadedFile(att.url);
              }
            }
          } catch (e) {
            console.error('Erro ao deletar anexos físicos da tarefa:', e);
          }
        }
      }
    }
    await db.query('DELETE FROM kanban_rotina_logs WHERE tarefa_id = ?', [req.params.id]);
    await db.query('DELETE FROM kanban_tasks WHERE id = ? OR parentId = ?', [req.params.id, req.params.id]);
    res.json({ sucesso: true });
  } catch (error) {
    console.error("Erro ao deletar tarefa:", error);
    res.status(500).json({ erro: "Erro ao deletar tarefa." });
  }
});

// 4.1 Editar ou Excluir comentário do Kanban (exclusivo para o próprio autor)
const resolverTarefaDoComentario = async (commentId, taskIdHint) => {
  if (taskIdHint) {
    const [rows] = await db.query('SELECT id, comments FROM kanban_tasks WHERE id = ? LIMIT 1', [taskIdHint]);
    if (rows.length > 0) {
      const parsed = typeof rows[0].comments === 'string' ? JSON.parse(rows[0].comments || '[]') : (rows[0].comments || []);
      const idx = Array.isArray(parsed) ? parsed.findIndex(c => String(c?.id) === String(commentId)) : -1;
      if (idx !== -1) {
        return { taskId: rows[0].id, comments: parsed, index: idx };
      }
    }
  }

  const [allTasks] = await db.query('SELECT id, comments FROM kanban_tasks');
  for (const row of allTasks) {
    const parsed = typeof row.comments === 'string' ? JSON.parse(row.comments || '[]') : (row.comments || []);
    const idx = Array.isArray(parsed) ? parsed.findIndex(c => String(c?.id) === String(commentId)) : -1;
    if (idx !== -1) {
      return { taskId: row.id, comments: parsed, index: idx };
    }
  }
  return null;
};

const validarAutoriaComentario = async (req, targetComment) => {
  if (!targetComment || targetComment.isSystem) {
    return { ok: false, status: 403, error: 'Registros de auditoria não podem ser alterados ou excluídos.' };
  }

  const rawUserId = req.headers['x-user-id'] ?? req.body?.usuario_id ?? req.query?.usuario_id;
  if (rawUserId === undefined || rawUserId === null || String(rawUserId).trim() === '') {
    return { ok: false, status: 401, error: 'Usuário não autenticado.' };
  }

  const [userRows] = await db.query('SELECT id, name, initials FROM users WHERE id = ? LIMIT 1', [rawUserId]);
  if (!userRows || userRows.length === 0) {
    return { ok: false, status: 403, error: 'Acesso negado: usuário não autorizado.' };
  }

  const authUser = userRows[0];
  const hasExplicitOwnerId =
    targetComment.userId !== undefined &&
    targetComment.userId !== null &&
    String(targetComment.userId).trim() !== '';

  let isAuthor = false;
  if (hasExplicitOwnerId) {
    isAuthor = String(targetComment.userId) === String(authUser.id);
  } else {
    const commentAuthorNorm = String(targetComment.user || '').trim().toLowerCase();
    const dbNameNorm = String(authUser.name || '').trim().toLowerCase();
    const dbInitialsNorm = String(authUser.initials || '').trim().toLowerCase();
    isAuthor =
      Boolean(commentAuthorNorm) &&
      (commentAuthorNorm === dbNameNorm || commentAuthorNorm === dbInitialsNorm);
  }

  if (!isAuthor) {
    return {
      ok: false,
      status: 403,
      error: 'Acesso negado: você só pode editar ou excluir comentários enviados por você.',
    };
  }

  return { ok: true, authUser };
};

const editarComentarioHandler = async (req, res) => {
  const { id } = req.params;
  const { text, taskId } = req.body || {};

  if (!text || !String(text).trim()) {
    return res.status(400).json({ error: 'O texto do comentário não pode ficar vazio.' });
  }

  try {
    const found = await resolverTarefaDoComentario(id, taskId);
    if (!found) {
      return res.status(404).json({ error: 'Comentário não encontrado.' });
    }

    const targetComment = found.comments[found.index];
    const perm = await validarAutoriaComentario(req, targetComment);
    if (!perm.ok) {
      return res.status(perm.status).json({ error: perm.error });
    }

    const trimmedText = String(text).trim();
    const wasChanged = trimmedText !== String(targetComment.text || '').trim();
    const updatedComment = {
      ...targetComment,
      userId: String(perm.authUser.id),
      text: trimmedText,
      edited: Boolean(targetComment.edited || wasChanged),
    };

    const updatedComments = [...found.comments];
    updatedComments[found.index] = updatedComment;

    await db.query('UPDATE kanban_tasks SET comments = ? WHERE id = ?', [
      JSON.stringify(updatedComments),
      found.taskId,
    ]);

    return res.json({ sucesso: true, comment: updatedComment, comments: updatedComments });
  } catch (error) {
    console.error('Erro PUT comentário Kanban:', error);
    return res.status(500).json({ error: 'Erro interno ao editar comentário.' });
  }
};

const excluirComentarioHandler = async (req, res) => {
  const { id } = req.params;
  const taskId = req.body?.taskId ?? req.query?.taskId;

  try {
    const found = await resolverTarefaDoComentario(id, taskId);
    if (!found) {
      return res.status(404).json({ error: 'Comentário não encontrado.' });
    }

    const targetComment = found.comments[found.index];
    const perm = await validarAutoriaComentario(req, targetComment);
    if (!perm.ok) {
      return res.status(perm.status).json({ error: perm.error });
    }

    const updatedComments = found.comments.filter(c => String(c?.id) !== String(id));

    await db.query('UPDATE kanban_tasks SET comments = ? WHERE id = ?', [
      JSON.stringify(updatedComments),
      found.taskId,
    ]);

    return res.json({ sucesso: true, comments: updatedComments });
  } catch (error) {
    console.error('Erro DELETE comentário Kanban:', error);
    return res.status(500).json({ error: 'Erro interno ao excluir comentário.' });
  }
};

app.put('/api/kanban/comentarios/:id', editarComentarioHandler);
app.put('/api/comentarios/:id', editarComentarioHandler);
app.put('/comentarios/:id', editarComentarioHandler);

app.delete('/api/kanban/comentarios/:id', excluirComentarioHandler);
app.delete('/api/comentarios/:id', excluirComentarioHandler);
app.delete('/comentarios/:id', excluirComentarioHandler);

// 5. Endpoint de Check-in de Execução de Tarefa de Rotina
const executarCheckinRotinaHandler = async (req, res) => {
  const { id } = req.params;
  const { usuario_id, usuario_nome, usuario_avatar, observacao } = req.body || {};

  try {
    const [rows] = await db.query('SELECT * FROM kanban_tasks WHERE id = ?', [id]);
    if (!rows || rows.length === 0) {
      return res.status(404).json({ erro: "Tarefa de rotina não encontrada." });
    }

    const t = rows[0];
    const now = new Date();
    const hojeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const dataPrevistaStr = t.proxima_execucao
      ? new Date(t.proxima_execucao).toISOString().split('T')[0]
      : (t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : hojeStr);

    const noPrazo = hojeStr <= dataPrevistaStr ? 1 : 0;
    const freq = t.frequencia || 'semanal';
    const novaProximaExecucao = calcularProximaExecucaoRotina(dataPrevistaStr, freq);

    const [logResult] = await db.query(
      `INSERT INTO kanban_rotina_logs (tarefa_id, usuario_id, usuario_nome, data_prevista, data_execucao, no_prazo, observacao)
       VALUES (?, ?, ?, ?, NOW(), ?, ?)`,
      [
        id,
        usuario_id ? String(usuario_id) : null,
        usuario_nome || 'Engenharia',
        dataPrevistaStr,
        noPrazo,
        observacao || null
      ]
    );

    const oldComments = typeof t.comments === 'string' ? JSON.parse(t.comments || '[]') : (t.comments || []);
    const [ny, nm, nd] = novaProximaExecucao.split('-');
    const dStr = String(now.getDate()).padStart(2, '0');
    const mStr = String(now.getMonth() + 1).padStart(2, '0');
    const hStr = String(now.getHours()).padStart(2, '0');
    const minStr = String(now.getMinutes()).padStart(2, '0');

    const novoComentario = {
      id: String(Date.now() + Math.random()),
      user: usuario_nome || 'Engenharia',
      avatar: usuario_avatar || '',
      text: `registrou execução da rotina (${noPrazo ? 'No prazo' : 'Com atraso'}) · Próximo ciclo: ${nd}/${nm}/${ny}`,
      time: `${dStr}/${mStr} às ${hStr}:${minStr}`,
      isSystem: true
    };
    const updatedComments = [...oldComments, novoComentario];

    await db.query(
      `UPDATE kanban_tasks
          SET is_rotina = 1,
              columnId = 'rotinas',
              frequencia = ?,
              proxima_execucao = ?,
              dueDate = ?,
              comments = ?
        WHERE id = ?`,
      [freq, novaProximaExecucao, novaProximaExecucao, JSON.stringify(updatedComments), id]
    );

    const logCriado = {
      id: logResult.insertId,
      tarefa_id: id,
      tarefa_titulo: t.title,
      frequencia: freq,
      usuario_id: usuario_id ? String(usuario_id) : null,
      usuario_nome: usuario_nome || 'Engenharia',
      data_prevista: dataPrevistaStr,
      data_execucao: now.toISOString(),
      no_prazo: Boolean(noPrazo),
      observacao: observacao || null
    };

    const taskAtualizada = {
      ...t,
      approved: t.approved === 1,
      is_rotina: true,
      columnId: 'rotinas',
      frequencia: freq,
      proxima_execucao: novaProximaExecucao,
      dueDate: novaProximaExecucao,
      assignees: typeof t.assignees === 'string' ? JSON.parse(t.assignees) : (t.assignees || []),
      subtasks: typeof t.subtasks === 'string' ? JSON.parse(t.subtasks) : (t.subtasks || []),
      checklists: typeof t.subtasks === 'string' ? JSON.parse(t.subtasks) : (t.subtasks || []),
      comments: updatedComments,
      attachments: typeof t.attachments === 'string' ? JSON.parse(t.attachments) : (t.attachments || []),
      startDate: t.startDate ? new Date(t.startDate).toISOString().split('T')[0] : ''
    };

    res.json({ sucesso: true, task: taskAtualizada, log: logCriado });
  } catch (error) {
    console.error("Erro ao registrar execução de rotina:", error);
    res.status(500).json({ erro: "Erro ao registrar check-in da rotina." });
  }
};

app.post('/api/kanban/rotinas/:id/executar', executarCheckinRotinaHandler);
app.post('/api/rotinas/:id/executar', executarCheckinRotinaHandler);

// 6. Endpoint de Histórico e Métricas de Execução de Rotinas para Indicadores
const buscarMetricasRotinasHandler = async (req, res) => {
  const { mes, ano } = req.query;
  try {
    let whereClause = '';
    const params = [];

    if (mes && mes !== 'all' && ano && ano !== 'all') {
      const mesFormatado = String(mes).padStart(2, '0');
      whereClause = "WHERE DATE_FORMAT(l.data_execucao, '%Y-%m') = ?";
      params.push(`${ano}-${mesFormatado}`);
    } else if (ano && ano !== 'all' && (!mes || mes === 'all')) {
      whereClause = "WHERE YEAR(l.data_execucao) = ?";
      params.push(Number(ano));
    }

    const [logs] = await db.query(
      `SELECT l.*, t.title AS tarefa_titulo, t.frequencia, t.proxima_execucao, t.area, t.priority
         FROM kanban_rotina_logs l
         LEFT JOIN kanban_tasks t ON t.id = l.tarefa_id
         ${whereClause}
        ORDER BY l.data_execucao DESC, l.id DESC`,
      params
    );

    const formattedLogs = logs.map(l => ({
      id: l.id,
      tarefa_id: String(l.tarefa_id),
      tarefa_titulo: l.tarefa_titulo || 'Rotina Excluída',
      frequencia: l.frequencia || 'semanal',
      area: l.area || 'Engenharia',
      priority: l.priority || 'Média',
      usuario_id: l.usuario_id ? String(l.usuario_id) : null,
      usuario_nome: l.usuario_nome || 'Engenharia',
      data_prevista: formatarDataISO(l.data_prevista),
      data_execucao: formatarDataHoraISO(l.data_execucao),
      no_prazo: Boolean(l.no_prazo),
      observacao: l.observacao || null
    }));

    const totalExecucoes = formattedLogs.length;
    const noPrazoCount = formattedLogs.filter(l => l.no_prazo).length;
    const comAtrasoCount = totalExecucoes - noPrazoCount;
    const taxaPontualidade = totalExecucoes > 0 ? Math.round((noPrazoCount / totalExecucoes) * 100) : 100;

    // Top 3 Gargalos (rotinas com maior número de atrasos no período)
    const mapaGargalos = new Map();
    formattedLogs.forEach(l => {
      const cur = mapaGargalos.get(l.tarefa_id) || {
        tarefa_id: l.tarefa_id,
        titulo: l.tarefa_titulo,
        frequencia: l.frequencia,
        total: 0,
        atrasos: 0,
        noPrazo: 0
      };
      cur.total += 1;
      if (l.no_prazo) cur.noPrazo += 1;
      else cur.atrasos += 1;
      mapaGargalos.set(l.tarefa_id, cur);
    });

    const topGargalos = Array.from(mapaGargalos.values())
      .filter(g => g.atrasos > 0)
      .sort((a, b) => b.atrasos - a.atrasos || b.total - a.total)
      .slice(0, 3);

    res.json({
      logs: formattedLogs,
      kpis: {
        totalExecucoes,
        noPrazo: noPrazoCount,
        comAtraso: comAtrasoCount,
        taxaPontualidade,
        topGargalos
      }
    });
  } catch (error) {
    console.error("Erro ao buscar métricas de rotinas:", error);
    res.status(500).json({ erro: "Erro ao buscar métricas de rotinas." });
  }
};

app.get('/api/kanban/rotinas/logs', buscarMetricasRotinasHandler);
app.get('/api/indicadores/rotinas', buscarMetricasRotinasHandler);

// ==========================================
// 1. ROTA DE CADASTRO (O CADEADO)
// ==========================================
app.post('/api/users/register', async (req, res) => {
  const { name, initials, pass, sectorCode } = req.body;

  try {
    // 1. A VALIDAÇÃO DA CHAVE MESTRE
    if (sectorCode !== process.env.SECTOR_INVITE_KEY) {
      return res.status(401).json({ error: "Chave de liberação do setor inválida." });
    }

    // 2. Validações básicas
    if (!name || !initials || !pass) {
      return res.status(400).json({ error: "Preencha todos os campos." });
    }

    // 3. Verifica se a inicial já existe no banco (para evitar duplicatas)
    const [existingUser] = await db.query('SELECT id FROM users WHERE initials = ?', [initials]);
    if (existingUser.length > 0) {
      return res.status(409).json({ error: "Estas iniciais já estão cadastradas." });
    }

    // 4. Criptografa a senha (NUNCA salvar em texto puro)
    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(pass, saltRounds);

    // 5. Gera o Avatar dinâmico e um ID único
    const userId = Date.now().toString();
    const avatarUrl = `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1e293b&color=fff`;

    // 6. Salva no Banco de Dados
    const sql = `INSERT INTO users (id, name, initials, avatarUrl, password_hash) VALUES (?, ?, ?, ?, ?)`;
    await db.query(sql, [userId, name, initials.toUpperCase(), avatarUrl, passwordHash]);

    res.status(201).json({ message: "Usuário criado com sucesso!" });

  } catch (error) {
    console.error("Erro no registro:", error);
    res.status(500).json({ error: "Erro interno no servidor." });
  }
});

// ==========================================
// 2. ROTA DE LOGIN
// ==========================================
app.post('/api/users/login', async (req, res) => {
  const { user, pass } = req.body;

  console.log("🔍 Tentativa de login recebida para o usuário:", user);

  if (!user || !pass || !user.trim() || !pass.trim()) {
    return res.status(400).json({ error: "Informe o usuário e a senha." });
  }

  try {
    const userInput = user.trim();

    // ADICIONADO LIMIT 1 PARA GARANTIR APENAS UM RESULTADO EXATO
    const [rows] = await db.query(
      `SELECT * FROM users WHERE initials = ? OR name = ? LIMIT 1`,
      [userInput.toUpperCase(), userInput]
    );

    if (rows.length === 0) {
      console.log("❌ Usuário não encontrado no banco:", userInput);
      return res.status(401).json({ error: "Usuário não encontrado." });
    }

    const userData = rows[0];
    console.log("👤 Usuário encontrado no banco:", userData.name);

    const isPasswordValid = await bcrypt.compare(pass, userData.password_hash);
    if (!isPasswordValid) {
      console.log("❌ Senha incorreta para o usuário:", userData.name);
      return res.status(401).json({ error: "Senha incorreta." });
    }

    console.log("✅ Login autenticado com sucesso para:", userData.name);
    res.status(200).json({
      id: userData.id,
      name: userData.name,
      initials: userData.initials,
      avatarUrl: userData.avatarUrl,
      role: userData.role || 'Engenharia',
      avatarColor: userData.avatarColor || null
    });

  } catch (error) {
    console.error("❌ Erro crítico no login:", error);
    res.status(500).json({ error: "Erro interno no servidor." });
  }
});

// ROTA PARA LISTAR TODOS OS USUÁRIOS (UTILIZADA NO KANBAN)
app.get('/api/users', async (req, res) => {
  try {
    const [users] = await db.query('SELECT * FROM users');
    const formatted = users.map(u => ({
      id: u.id,
      name: u.name,
      initials: u.initials,
      avatarUrl: u.avatarUrl,
      role: u.role || 'Engenharia',
      avatarColor: u.avatarColor || null
    }));
    res.json(formatted);
  } catch (error) {
    console.error("Erro ao buscar usuários:", error);
    res.status(500).json({ error: "Erro ao buscar usuários do sistema." });
  }
});

// ROTA PARA ATUALIZAR PERFIL DO USUÁRIO (IDENTIDADE, AVATAR E SENHA)
app.put('/api/users/:id', async (req, res) => {
  const { id } = req.params;
  const { name, initials, role, avatarUrl, avatarColor, currentPassword, newPassword } = req.body;

  if (!name || !String(name).trim() || !initials || !String(initials).trim()) {
    return res.status(400).json({ error: "Nome e iniciais são obrigatórios." });
  }

  try {
    const cleanName = String(name).trim();
    const cleanInitials = String(initials).trim().toUpperCase().slice(0, 3);
    const cleanRole = String(role || 'Engenharia').trim() || 'Engenharia';
    const cleanAvatarUrl = avatarUrl !== undefined ? avatarUrl : '';
    const cleanAvatarColor = avatarColor || null;

    const [rows] = await db.query(
      'SELECT * FROM users WHERE id = ? OR UPPER(initials) = ? OR name = ? LIMIT 1',
      [id, String(id).toUpperCase(), String(id)]
    );
    if (rows.length === 0) {
      return res.status(404).json({ error: "Usuário não encontrado no banco de dados." });
    }
    const existingUser = rows[0];
    const targetUserId = existingUser.id;

    // Verifica duplicidade de iniciais com outro usuário
    const [dupRows] = await db.query('SELECT id FROM users WHERE initials = ? AND id != ? LIMIT 1', [cleanInitials, targetUserId]);
    if (dupRows.length > 0) {
      return res.status(409).json({ error: "Estas iniciais já estão em uso por outro colaborador." });
    }

    let nextPasswordHash = existingUser.password_hash;
    if (newPassword && String(newPassword).trim()) {
      if (!currentPassword) {
        return res.status(400).json({ error: "Informe a senha atual para definir uma nova senha." });
      }
      const isCurrentValid = await bcrypt.compare(String(currentPassword), existingUser.password_hash);
      if (!isCurrentValid) {
        return res.status(401).json({ error: "A senha atual informada está incorreta." });
      }
      nextPasswordHash = await bcrypt.hash(String(newPassword), 10);
    }

    // Remove arquivo antigo de avatar se era um upload local e foi substituído
    if (
      existingUser.avatarUrl &&
      existingUser.avatarUrl.includes('/uploads/') &&
      existingUser.avatarUrl !== cleanAvatarUrl
    ) {
      deleteUploadedFile(existingUser.avatarUrl);
    }

    await db.query(
      `UPDATE users
          SET name = ?, initials = ?, avatarUrl = ?, password_hash = ?, role = ?, avatarColor = ?
        WHERE id = ?`,
      [cleanName, cleanInitials, cleanAvatarUrl, nextPasswordHash, cleanRole, cleanAvatarColor, targetUserId]
    );

    // Sincroniza os dados do usuário nos cards do Kanban onde ele é responsável
    try {
      const [tasks] = await db.query('SELECT id, assignees FROM kanban_tasks');
      for (const t of tasks) {
        const list = typeof t.assignees === 'string' ? JSON.parse(t.assignees || '[]') : (t.assignees || []);
        if (
          Array.isArray(list) &&
          list.some(u => String(u.id) === String(targetUserId) || String(u.id) === String(id) || u.initials === existingUser.initials)
        ) {
          const updatedList = list.map(u =>
            String(u.id) === String(targetUserId) || String(u.id) === String(id) || u.initials === existingUser.initials
              ? {
                  ...u,
                  name: cleanName,
                  initials: cleanInitials,
                  avatarUrl: cleanAvatarUrl,
                  role: cleanRole,
                  avatarColor: cleanAvatarColor
                }
              : u
          );
          await db.query('UPDATE kanban_tasks SET assignees = ? WHERE id = ?', [JSON.stringify(updatedList), t.id]);
        }
      }
    } catch (syncErr) {
      console.warn("Aviso ao sincronizar assignees no Kanban:", syncErr.message);
    }

    res.json({
      id: existingUser.id,
      name: cleanName,
      initials: cleanInitials,
      role: cleanRole,
      avatarUrl: cleanAvatarUrl,
      avatarColor: cleanAvatarColor
    });
  } catch (error) {
    console.error("Erro ao atualizar perfil do usuário:", error);
    res.status(500).json({ error: "Erro interno ao salvar alterações de perfil." });
  }
});

// =========================================================
// ROTAS PARA CONTROLE DE COMPRAS
// =========================================================

// CREATE Compra
app.post('/api/compras', async (req, res) => {
  const { data_solicitacao, oc_enviada, descricao, setor_destino, status } = req.body;
  try {
    const [result] = await db.query(
      `INSERT INTO controle_compras (data_solicitacao, oc_enviada, descricao, setor_destino, status) VALUES (?, ?, ?, ?, ?)`,
      [data_solicitacao, oc_enviada, descricao, setor_destino, status || 'Pendente']
    );
    res.status(201).json({ id: result.insertId, message: "Solicitação de compra criada." });
  } catch (error) {
    console.error("Erro POST /api/compras:", error);
    res.status(500).json({ error: "Erro ao criar solicitação de compra." });
  }
});

// READ ALL Compras
app.get('/api/compras', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM controle_compras ORDER BY id DESC');
    const formatted = rows.map(row => ({
      ...row,
      data_solicitacao: formatarDataISO(row.data_solicitacao) || null,
      data_envio_aprovacao: formatarDataISO(row.data_envio_aprovacao) || null,
      data_aprovacao: formatarDataISO(row.data_aprovacao) || null,
      data_oc_recebida: formatarDataISO(row.data_oc_recebida) || null,
      data_conclusao: formatarDataISO(row.data_conclusao) || null,
      created_at: formatarDataHoraISO(row.created_at) || null,
      updated_at: formatarDataHoraISO(row.updated_at) || null,
    }));
    res.json(formatted);
  } catch (error) {
    console.error("Erro GET /api/compras:", error);
    res.status(500).json({ error: "Erro ao buscar solicitações." });
  }
});

// UPDATE Compra
app.put('/api/compras/:id', async (req, res) => {
  const { id } = req.params;
  const { data_solicitacao, oc_enviada, descricao, setor_destino, data_envio_aprovacao, data_aprovacao, data_oc_recebida, status } = req.body;
  try {
    await db.query(
      `UPDATE controle_compras 
       SET data_solicitacao=?, oc_enviada=?, descricao=?, setor_destino=?, data_envio_aprovacao=?, data_aprovacao=?, data_oc_recebida=?, status=?
       WHERE id=?`,
      [data_solicitacao, oc_enviada, descricao, setor_destino, data_envio_aprovacao, data_aprovacao, data_oc_recebida, status, id]
    );
    await db.query(
      `UPDATE controle_compras
          SET data_conclusao = CASE
            WHEN status IN ('Concluída', 'Concluído', 'Entregue', 'Finalizada', 'Finalizado')
              THEN COALESCE(data_conclusao, data_oc_recebida, CURDATE())
            ELSE NULL
          END
        WHERE id = ?`,
      [id]
    );
    res.json({ message: "Solicitação atualizada com sucesso." });
  } catch (error) {
    console.error("Erro PUT /api/compras/:id:", error);
    res.status(500).json({ error: "Erro ao atualizar solicitação." });
  }
});

// DELETE Compra
app.delete('/api/compras/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM controle_compras WHERE id=?', [id]);
    res.json({ message: "Solicitação deletada com sucesso." });
  } catch (error) {
    console.error("Erro DELETE /api/compras/:id:", error);
    res.status(500).json({ error: "Erro ao deletar solicitação." });
  }
});

// =========================================================
// ROTAS PARA CONTROLE DE OPs
// =========================================================

// CREATE OP
app.post('/api/ops', async (req, res) => {
  const { lote, descricao, referencia, data_solicitacao, status } = req.body;
  try {
    const [result] = await db.query(
      `INSERT INTO ops_solicitadas (lote, descricao, referencia, data_solicitacao, status) VALUES (?, ?, ?, ?, ?)`,
      [lote, descricao, referencia, data_solicitacao, status || 'Pendente']
    );
    res.status(201).json({ id: result.insertId, message: "OP criada com sucesso." });
  } catch (error) {
    console.error("Erro POST /api/ops:", error);
    res.status(500).json({ error: "Erro ao criar OP." });
  }
});

// READ ALL OPs
app.get('/api/ops', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM ops_solicitadas ORDER BY id DESC');
    const formatted = rows.map(row => ({
      ...row,
      data_solicitacao: formatarDataISO(row.data_solicitacao) || null,
      data_conclusao: formatarDataISO(row.data_conclusao) || null,
      created_at: formatarDataHoraISO(row.created_at) || null,
      updated_at: formatarDataHoraISO(row.updated_at) || null,
    }));
    res.json(formatted);
  } catch (error) {
    console.error("Erro GET /api/ops:", error);
    res.status(500).json({ error: "Erro ao buscar OPs." });
  }
});

// UPDATE OP
app.put('/api/ops/:id', async (req, res) => {
  const { id } = req.params;
  const { lote, descricao, referencia, data_solicitacao, status } = req.body;
  try {
    await db.query(
      `UPDATE ops_solicitadas SET lote=?, descricao=?, referencia=?, data_solicitacao=?, status=? WHERE id=?`,
      [lote, descricao, referencia, data_solicitacao, status, id]
    );
    await db.query(
      `UPDATE ops_solicitadas
          SET data_conclusao = CASE
            WHEN status IN ('Finalizado', 'Finalizada', 'Concluído', 'Concluída')
              THEN COALESCE(data_conclusao, CURDATE())
            ELSE NULL
          END
        WHERE id = ?`,
      [id]
    );
    res.json({ message: "OP atualizada com sucesso." });
  } catch (error) {
    console.error("Erro PUT /api/ops/:id:", error);
    res.status(500).json({ error: "Erro ao atualizar OP." });
  }
});

// DELETE OP
app.delete('/api/ops/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM ops_solicitadas WHERE id=?', [id]);
    res.json({ message: "OP deletada com sucesso." });
  } catch (error) {
    console.error("Erro DELETE /api/ops/:id:", error);
    res.status(500).json({ error: "Erro ao deletar OP." });
  }
});

// =========================================================
// ROTAS PATCH (EDICAO INLINE)
// =========================================================

const COLUNAS_COMPRAS_PERMITIDAS = new Set([
  'data_solicitacao',
  'oc_enviada',
  'descricao',
  'setor_destino',
  'data_envio_aprovacao',
  'data_aprovacao',
  'data_oc_recebida',
  'status',
  'data_conclusao',
]);

const COLUNAS_OPS_PERMITIDAS = new Set([
  'lote',
  'descricao',
  'referencia',
  'data_solicitacao',
  'status',
  'data_conclusao',
]);

app.patch('/api/compras/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body || {};
  const entries = Object.entries(updates).filter(([k]) => COLUNAS_COMPRAS_PERMITIDAS.has(k));

  if (entries.length === 0) return res.json({ message: "Nada a atualizar." });

  const setClause = entries.map(([k]) => `\`${k}\`=?`).join(', ');
  const values = entries.map(([, v]) => v);
  values.push(id);

  try {
    await db.query(`UPDATE controle_compras SET ${setClause} WHERE id=?`, values);
    if ('status' in updates) {
      await db.query('UPDATE controle_compras SET data_conclusao = CASE WHEN status = ? THEN COALESCE(data_conclusao, data_oc_recebida, CURDATE()) ELSE NULL END WHERE id = ?', ['Concluída', id]);
    }
    res.json({ message: "Atualização inline com sucesso." });
  } catch (error) {
    console.error("Erro PATCH /api/compras/:id:", error);
    res.status(500).json({ error: "Erro ao atualizar solicitação." });
  }
});

app.patch('/api/ops/:id', async (req, res) => {
  const { id } = req.params;
  const updates = req.body || {};
  const entries = Object.entries(updates).filter(([k]) => COLUNAS_OPS_PERMITIDAS.has(k));

  if (entries.length === 0) return res.json({ message: "Nada a atualizar." });

  const setClause = entries.map(([k]) => `\`${k}\`=?`).join(', ');
  const values = entries.map(([, v]) => v);
  values.push(id);

  try {
    await db.query(`UPDATE ops_solicitadas SET ${setClause} WHERE id=?`, values);
    if ('status' in updates) {
      await db.query('UPDATE ops_solicitadas SET data_conclusao = CASE WHEN status = ? THEN COALESCE(data_conclusao, CURDATE()) ELSE NULL END WHERE id = ?', ['Finalizado', id]);
    }
    res.json({ message: "Atualização inline com sucesso." });
  } catch (error) {
    console.error("Erro PATCH /api/ops/:id:", error);
    res.status(500).json({ error: "Erro ao atualizar OP." });
  }
});


// =========================================================
// ROTAS PARA MELHORIAS DE PROCESSO
// =========================================================

// CREATE Melhoria
app.post('/api/melhorias', async (req, res) => {
  const {
    setor_recebedor, titulo, descricao, tipo_ativo_vinculado, gabarito_id,
    projeto_melhoria_id, projetos_ids, novo_projeto, gabarito_referencia, custo_implementacao,
    custo_adicional, ganho_estimado, periodicidade_ganho, tipo_impacto, status, data_registro
  } = req.body;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    let idsProjetos = Array.isArray(projetos_ids) ? projetos_ids.map(Number).filter(pid => pid > 0) : [];
    if (idsProjetos.length === 0 && req.body.tem_projeto_vinculado && projeto_melhoria_id) {
      idsProjetos = [Number(projeto_melhoria_id)];
    }

    let somaProjetos = 0;
    let refsProjetos = '';
    if (idsProjetos.length > 0) {
      const [projRows] = await connection.query(
        'SELECT id, referencia, COALESCE(valor_imobilizado, 0) AS valor FROM projetos_melhoria WHERE id IN (?)',
        [idsProjetos]
      );
      somaProjetos = projRows.reduce((acc, p) => acc + (Number(p.valor) || 0), 0);
      refsProjetos = projRows.map(p => p.referencia).join(', ');
    }

    const hasProjects = idsProjetos.length > 0;
    const finalCustoAdicional = hasProjects ? (Number(custo_adicional) || 0) : 0;
    const finalCusto = hasProjects
      ? (somaProjetos + finalCustoAdicional)
      : (Number(custo_implementacao) || 0);

    const assetType = hasProjects ? 'projeto_melhoria' : (tipo_ativo_vinculado || 'nenhum');
    let linkedGabaritoId = assetType === 'gabarito' && !req.body.novo_gabarito ? (gabarito_id || null) : null;
    let linkedProjectId = hasProjects ? idsProjetos[0] : null;
    const finalRef = hasProjects ? refsProjetos : null;

    const [result] = await connection.query(
      `INSERT INTO melhorias_processo
        (setor_recebedor, titulo, descricao, tem_projeto_vinculado, gabarito_referencia,
         tipo_ativo_vinculado, gabarito_id, projeto_melhoria_id, custo_implementacao,
         custo_adicional, ganho_estimado, periodicidade_ganho, tipo_impacto, status, data_registro)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        setor_recebedor, titulo, descricao, hasProjects ? 1 : 0,
        finalRef, assetType,
        linkedGabaritoId,
        linkedProjectId,
        finalCusto,
        finalCustoAdicional,
        ganho_estimado || 0, periodicidade_ganho || 'Anual',
        tipo_impacto, status || 'Em Estudo', data_registro
      ]
    );

    const melhoriaId = result.insertId;

    if (assetType === 'gabarito' && req.body.novo_gabarito) {
      linkedGabaritoId = await criarGabaritoVinculado(connection, req.body.novo_gabarito, data_registro);
      await connection.query(
        'UPDATE melhorias_processo SET gabarito_id = ?, gabarito_referencia = ? WHERE id = ?',
        [linkedGabaritoId, req.body.novo_gabarito.referencia, melhoriaId]
      );
    }
    if (assetType === 'projeto_melhoria' && novo_projeto) {
      const project = novo_projeto;
      const material = Math.max(0, Number(project.custo_material) || 0);
      const [projectResult] = await connection.query(
        `INSERT INTO projetos_melhoria
          (referencia, titulo, descricao, miniatura_url, status_atual, custo_material,
           data_criacao, valor_imobilizado)
         VALUES (?, ?, ?, ?, 'Projeto', ?, ?, ?)`,
        [
          project.referencia, project.titulo, project.descricao || '', project.miniatura_url || null,
          material, project.data_criacao || data_registro || new Date().toISOString().slice(0, 10), material
        ]
      );
      linkedProjectId = projectResult.insertId;
      idsProjetos.push(linkedProjectId);
      await connection.query('UPDATE melhorias_processo SET projeto_melhoria_id = ?, gabarito_referencia = ?, custo_implementacao = ? WHERE id = ?', [
        linkedProjectId, project.referencia, material + finalCustoAdicional, melhoriaId
      ]);
    }

    // Inserir vínculos em melhorias_projetos
    for (const pId of idsProjetos) {
      await connection.query(
        'INSERT IGNORE INTO melhorias_projetos (melhoria_id, projeto_melhoria_id) VALUES (?, ?)',
        [melhoriaId, pId]
      );
    }

    await connection.commit();
    if ((status || 'Em Estudo') === 'Implementado') {
      await db.query('UPDATE melhorias_processo SET data_conclusao = COALESCE(data_conclusao, ?, CURDATE()) WHERE id = ?', [data_registro || null, melhoriaId]);
    }
    res.status(201).json({ id: melhoriaId, projeto_melhoria_id: linkedProjectId, message: "Melhoria criada com sucesso." });
  } catch (error) {
    await connection.rollback();
    console.error("Erro POST /api/melhorias:", error);
    if (error.code === 'ER_DUP_ENTRY' && String(error.sqlMessage || '').includes('uq_projetos_melhoria_referencia')) {
      return res.status(400).json({ error: "Já existe um projeto de infraestrutura com esta referência." });
    }
    res.status(500).json({ error: "Erro ao criar melhoria." });
  } finally {
    connection.release();
  }
});

// READ ALL Melhorias
app.get('/api/melhorias', async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT m.*, g.referencia AS ativo_gabarito_referencia, g.nome AS ativo_gabarito_titulo,
             p.referencia AS ativo_projeto_referencia, p.titulo AS ativo_projeto_titulo
        FROM melhorias_processo m
        LEFT JOIN gabaritos g ON g.id = m.gabarito_id
        LEFT JOIN projetos_melhoria p ON p.id = m.projeto_melhoria_id
       ORDER BY m.created_at DESC
    `);

    let linksMap = {};
    let todosProjetos = [];
    try {
      const [projAll] = await db.query(`
        SELECT id, referencia, titulo, status_atual, custo_material, custo_mao_obra, valor_imobilizado
          FROM projetos_melhoria
      `);
      todosProjetos = projAll.map(item => ({
        id: item.id,
        referencia: item.referencia,
        titulo: item.titulo,
        status_atual: item.status_atual,
        custo_material: Number(item.custo_material) || 0,
        custo_mao_obra: Number(item.custo_mao_obra) || 0,
        valor_imobilizado: Number(item.valor_imobilizado) || 0,
      }));
    } catch (pErr) {
      console.warn("Aviso ao buscar projetos_melhoria:", pErr.message);
    }

    try {
      const [projetosLinks] = await db.query(`
        SELECT mp.melhoria_id, p.id, p.referencia, p.titulo, p.status_atual,
               p.custo_material, p.custo_mao_obra, p.valor_imobilizado
          FROM melhorias_projetos mp
          JOIN projetos_melhoria p ON p.id = mp.projeto_melhoria_id
         ORDER BY p.referencia
      `);
      projetosLinks.forEach(item => {
        if (!linksMap[item.melhoria_id]) linksMap[item.melhoria_id] = [];
        linksMap[item.melhoria_id].push({
          id: item.id,
          referencia: item.referencia,
          titulo: item.titulo,
          status_atual: item.status_atual,
          custo_material: Number(item.custo_material) || 0,
          custo_mao_obra: Number(item.custo_mao_obra) || 0,
          valor_imobilizado: Number(item.valor_imobilizado) || 0,
        });
      });
    } catch (lkErr) {
      console.warn("Aviso ao buscar melhorias_projetos:", lkErr.message);
    }

    rows.forEach(row => {
      let linked = linksMap[row.id] || [];
      if (linked.length === 0 && todosProjetos.length > 0) {
        if (row.projeto_melhoria_id) {
          const found = todosProjetos.find(p => Number(p.id) === Number(row.projeto_melhoria_id));
          if (found) linked = [found];
        } else if (row.gabarito_referencia) {
          const refs = String(row.gabarito_referencia).split(',').map(r => r.trim().toLowerCase()).filter(Boolean);
          linked = todosProjetos.filter(p =>
            refs.includes(String(p.referencia || '').trim().toLowerCase()) ||
            refs.includes(String(p.titulo || '').trim().toLowerCase())
          );
        }
      }
      row.projetos_vinculados = linked;
      row.projetos_ids = linked.map(p => p.id);
      const somaProjetos = linked.reduce((acc, p) => acc + (Number(p.valor_imobilizado) || 0), 0);
      row.custo_projetos = somaProjetos;
      row.total_projetos_investimento = somaProjetos;

      if (linked.length > 0) {
        row.tem_projeto_vinculado = 1;
        row.tipo_ativo_vinculado = 'projeto_melhoria';
        row.projeto_melhoria_id = linked[0].id;
        row.ativo_projeto_referencia = linked[0].referencia;
        row.ativo_projeto_titulo = linked[0].titulo;
        row.gabarito_referencia = linked.map(p => p.referencia).join(', ');
        row.ativo_vinculado_referencia = row.gabarito_referencia;
        row.ativo_vinculado_titulo = linked.map(p => p.titulo).join(', ');
        const custoAdicional = Number(row.custo_adicional) || 0;
        row.custo_implementacao = somaProjetos + custoAdicional;
      } else {
        if (!row.tipo_ativo_vinculado) row.tipo_ativo_vinculado = row.tem_projeto_vinculado ? 'gabarito' : 'nenhum';
        row.ativo_vinculado_referencia = row.tipo_ativo_vinculado === 'gabarito'
          ? (row.ativo_gabarito_referencia || row.gabarito_referencia)
          : row.ativo_projeto_referencia;
        row.ativo_vinculado_titulo = row.tipo_ativo_vinculado === 'gabarito'
          ? row.ativo_gabarito_titulo
          : row.ativo_projeto_titulo;
        row.custo_implementacao = Number(row.custo_implementacao) || Number(row.custo_adicional) || 0;
      }

      row.data_registro = formatarDataISO(row.data_registro) || null;
      row.data_conclusao = formatarDataISO(row.data_conclusao) || null;
      row.created_at = formatarDataHoraISO(row.created_at) || null;
      row.updated_at = formatarDataHoraISO(row.updated_at) || null;
    });

    res.json(rows);
  } catch (error) {
    console.error("Erro GET /api/melhorias:", error);
    res.status(500).json({ error: "Erro ao buscar melhorias." });
  }
});

// UPDATE Melhoria
app.put('/api/melhorias/:id', async (req, res) => {
  const { id } = req.params;
  const {
    setor_recebedor, titulo, descricao, tipo_ativo_vinculado, gabarito_id,
    projeto_melhoria_id, projetos_ids, novo_projeto, gabarito_referencia, custo_implementacao,
    custo_adicional, ganho_estimado, periodicidade_ganho, tipo_impacto, status, data_registro
  } = req.body;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();

    let idsProjetos = Array.isArray(projetos_ids) ? projetos_ids.map(Number).filter(pid => pid > 0) : [];
    if (idsProjetos.length === 0 && req.body.tem_projeto_vinculado && projeto_melhoria_id) {
      idsProjetos = [Number(projeto_melhoria_id)];
    }

    let somaProjetos = 0;
    let refsProjetos = '';
    if (idsProjetos.length > 0) {
      const [projRows] = await connection.query(
        'SELECT id, referencia, COALESCE(valor_imobilizado, 0) AS valor FROM projetos_melhoria WHERE id IN (?)',
        [idsProjetos]
      );
      somaProjetos = projRows.reduce((acc, p) => acc + (Number(p.valor) || 0), 0);
      refsProjetos = projRows.map(p => p.referencia).join(', ');
    }

    const hasProjects = idsProjetos.length > 0;
    const finalCustoAdicional = hasProjects ? (Number(custo_adicional) || 0) : 0;
    const finalCusto = hasProjects
      ? (somaProjetos + finalCustoAdicional)
      : (Number(custo_implementacao) || 0);

    const assetType = hasProjects ? 'projeto_melhoria' : (tipo_ativo_vinculado || 'nenhum');
    let linkedGabaritoId = assetType === 'gabarito' && !req.body.novo_gabarito ? (gabarito_id || null) : null;
    let linkedProjectId = hasProjects ? idsProjetos[0] : null;
    const finalRef = hasProjects ? refsProjetos : null;

    if (assetType === 'gabarito' && req.body.novo_gabarito) {
      linkedGabaritoId = await criarGabaritoVinculado(connection, req.body.novo_gabarito, data_registro);
    }
    if (assetType === 'projeto_melhoria' && novo_projeto) {
      const project = novo_projeto;
      const material = Math.max(0, Number(project.custo_material) || 0);
      const [projectResult] = await connection.query(
        `INSERT INTO projetos_melhoria
          (referencia, titulo, descricao, miniatura_url, status_atual, custo_material,
           data_criacao, valor_imobilizado)
         VALUES (?, ?, ?, ?, 'Projeto', ?, ?, ?)`,
        [
          project.referencia, project.titulo, project.descricao || '', project.miniatura_url || null,
          material, project.data_criacao || data_registro || new Date().toISOString().slice(0, 10), material
        ]
      );
      linkedProjectId = projectResult.insertId;
      idsProjetos.push(linkedProjectId);
    }

    await connection.query(
      `UPDATE melhorias_processo 
       SET setor_recebedor=?, titulo=?, descricao=?, tem_projeto_vinculado=?, gabarito_referencia=?,
           tipo_ativo_vinculado=?, gabarito_id=?, projeto_melhoria_id=?, custo_implementacao=?,
           custo_adicional=?, ganho_estimado=?, periodicidade_ganho=?, tipo_impacto=?, status=?, data_registro=?
       WHERE id=?`,
      [
        setor_recebedor, titulo, descricao, hasProjects ? 1 : 0,
        finalRef, assetType,
        linkedGabaritoId,
        linkedProjectId,
        finalCusto,
        finalCustoAdicional,
        ganho_estimado || 0, periodicidade_ganho || 'Anual', tipo_impacto, status, data_registro, id
      ]
    );

    // Sincronizar vínculos na tabela melhorias_projetos
    await connection.query('DELETE FROM melhorias_projetos WHERE melhoria_id = ?', [id]);
    for (const pId of idsProjetos) {
      await connection.query(
        'INSERT IGNORE INTO melhorias_projetos (melhoria_id, projeto_melhoria_id) VALUES (?, ?)',
        [id, pId]
      );
    }

    await connection.commit();
    await db.query('UPDATE melhorias_processo SET data_conclusao = CASE WHEN status = ? THEN COALESCE(data_conclusao, CURDATE()) ELSE NULL END WHERE id = ?', ['Implementado', id]);
    res.json({ message: "Melhoria atualizada com sucesso." });
  } catch (error) {
    await connection.rollback();
    console.error("Erro PUT /api/melhorias/:id:", error);
    if (error.code === 'ER_DUP_ENTRY' && String(error.sqlMessage || '').includes('uq_projetos_melhoria_referencia')) {
      return res.status(400).json({ error: "Já existe um projeto de infraestrutura com esta referência." });
    }
    res.status(500).json({ error: "Erro ao atualizar melhoria." });
  } finally {
    connection.release();
  }
});

// DELETE Melhoria
app.delete('/api/melhorias/:id', async (req, res) => {
  const { id } = req.params;
  try {
    await db.query('DELETE FROM melhorias_projetos WHERE melhoria_id=?', [id]);
    await db.query('DELETE FROM melhorias_processo WHERE id=?', [id]);
    res.json({ message: "Melhoria deletada com sucesso." });
  } catch (error) {
    console.error("Erro DELETE /api/melhorias/:id:", error);
    res.status(500).json({ error: "Erro ao deletar melhoria." });
  }
});

// PATCH Status
app.patch('/api/melhorias/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  try {
    await db.query(`UPDATE melhorias_processo SET status=?, data_conclusao = CASE WHEN ? = 'Implementado' THEN COALESCE(data_conclusao, CURDATE()) ELSE NULL END WHERE id=?`, [status, status, id]);
    res.json({ message: "Status atualizado com sucesso." });
  } catch (error) {
    console.error("Erro PATCH /api/melhorias/:id/status:", error);
    res.status(500).json({ error: "Erro ao atualizar status." });
  }
});

const recalcularMelhoriasDeProjeto = async (projetoId) => {
  try {
    const [links] = await db.query(
      'SELECT DISTINCT melhoria_id FROM melhorias_projetos WHERE projeto_melhoria_id = ?',
      [projetoId]
    );
    for (const { melhoria_id } of links) {
      const [sumRows] = await db.query(`
        SELECT COALESCE(SUM(p.valor_imobilizado), 0) AS soma_projetos
          FROM melhorias_projetos mp
          JOIN projetos_melhoria p ON p.id = mp.projeto_melhoria_id
         WHERE mp.melhoria_id = ?
      `, [melhoria_id]);
      const soma = Number(sumRows[0]?.soma_projetos) || 0;
      await db.query(`
        UPDATE melhorias_processo
           SET custo_implementacao = ? + COALESCE(custo_adicional, 0)
         WHERE id = ?
      `, [soma, melhoria_id]);
    }
  } catch (err) {
    console.error('Erro ao recalcular custos de melhorias vinculadas:', err);
  }
};

const recalcularProjetoMelhoria = async (projetoId) => {
  await db.query(
    `UPDATE projetos_melhoria
        SET horas_total = COALESCE(horas_projeto, 0) + COALESCE(horas_cadastro, 0) + COALESCE(horas_montagem, 0),
            custo_mao_obra = (COALESCE(horas_projeto, 0) + COALESCE(horas_cadastro, 0) + COALESCE(horas_montagem, 0)) * 60 * 1.4,
            valor_imobilizado = COALESCE(custo_material, 0) + ((COALESCE(horas_projeto, 0) + COALESCE(horas_cadastro, 0) + COALESCE(horas_montagem, 0)) * 60 * 1.4)
      WHERE id = ?`,
    [projetoId]
  );
  await recalcularMelhoriasDeProjeto(projetoId);
};

const criarGabaritoVinculado = async (connection, asset, dataRegistro) => {
  const custoMat = Math.max(0, Number(asset.custo_material) || 0);
  const dataValida = dataRegistro || new Date().toISOString().slice(0, 10);
  const [result] = await connection.query(
    `INSERT INTO gabaritos (
      referencia, nome, conjunto, ref_conjunto, modelo_maquina, data_criacao,
      status_atual, tamanho, qtd, mp_custo_transformacao, horas_projeto,
      horas_cadastro, horas_montagem, horas_total, media_projeto_execucao, valor_total,
      miniatura_disp, miniatura_conj
    ) VALUES (?, ?, '', '', NULL, ?, 'Projeto', 'M', 1, ?, 0, 0, 0, 0, 0, ?, ?, NULL)`,
    [
      asset.referencia?.trim() || null,
      asset.titulo,
      dataValida,
      custoMat,
      custoMat,
      asset.miniatura_url || null
    ]
  );
  await connection.query(
    'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
    [result.insertId, 'Projeto', dataValida]
  );
  return result.insertId;
};

app.get('/api/ativos-imobilizados', async (req, res) => {
  try {
    const [gabaritos] = await db.query('SELECT id, referencia, nome AS titulo FROM gabaritos ORDER BY referencia');
    const [projetos] = await db.query('SELECT id, referencia, titulo FROM projetos_melhoria ORDER BY referencia');
    res.json({
      gabaritos: gabaritos.map(item => ({ ...item, id: Number(item.id), tipo: 'gabarito' })),
      projetos_melhoria: projetos.map(item => ({ ...item, id: Number(item.id), tipo: 'projeto_melhoria' }))
    });
  } catch (error) {
    console.error('Erro ao buscar ativos imobilizados:', error);
    res.status(500).json({ error: 'Erro ao buscar ativos imobilizados.' });
  }
});

app.get('/api/projetos-melhoria', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM projetos_melhoria ORDER BY data_criacao DESC, id DESC');
    const formatted = rows.map(row => ({
      ...row,
      data_criacao: formatarDataISO(row.data_criacao) || null,
      data_conclusao: formatarDataISO(row.data_conclusao) || null,
      created_at: formatarDataHoraISO(row.created_at) || null,
      updated_at: formatarDataHoraISO(row.updated_at) || null,
    }));
    res.json(formatted);
  } catch (error) {
    console.error('Erro GET /api/projetos-melhoria:', error);
    res.status(500).json({ error: 'Erro ao buscar projetos de infraestrutura.' });
  }
});

app.post('/api/projetos-melhoria', async (req, res) => {
  const { referencia, titulo, descricao, miniatura_url, custo_material, data_criacao } = req.body;
  if (!referencia?.trim() || !titulo?.trim()) {
    return res.status(400).json({ error: 'Referência e título são obrigatórios.' });
  }

  try {
    const material = Math.max(0, Number(custo_material) || 0);
    const [result] = await db.query(
      `INSERT INTO projetos_melhoria
        (referencia, titulo, descricao, miniatura_url, status_atual, custo_material, data_criacao, valor_imobilizado)
       VALUES (?, ?, ?, ?, 'Projeto', ?, ?, ?)`,
      [referencia.trim(), titulo.trim(), descricao || '', miniatura_url || null, material, data_criacao || new Date().toISOString().slice(0, 10), material]
    );
    res.status(201).json({ id: result.insertId });
  } catch (error) {
    console.error('Erro POST /api/projetos-melhoria:', error);
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Já existe um projeto com esta referência.' });
    res.status(500).json({ error: 'Erro ao criar projeto de infraestrutura.' });
  }
});

// =========================================================
// ROTA: EXCLUIR FOTO ESPECÍFICA DO PROJETO DE MELHORIA
// =========================================================
app.delete('/api/projetos-melhoria/:id/foto', async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query('SELECT miniatura_url FROM projetos_melhoria WHERE id = ?', [id]);
    if (rows.length > 0 && rows[0].miniatura_url) {
      deleteUploadedFile(rows[0].miniatura_url);
    }
    await db.query('UPDATE projetos_melhoria SET miniatura_url = NULL WHERE id = ?', [id]);
    res.json({ success: true, message: 'Foto do projeto excluída do banco e do servidor.' });
  } catch (error) {
    console.error('Erro ao excluir foto do projeto:', error);
    res.status(500).json({ error: 'Erro ao excluir foto do projeto.' });
  }
});

// =========================================================
// ROTA: ATUALIZAR/ALTERAR FOTO ESPECÍFICA DO PROJETO DE MELHORIA (TROCA ANTIGA PELA NOVA)
// =========================================================
app.put('/api/projetos-melhoria/:id/foto', async (req, res) => {
  const { id } = req.params;
  const { url } = req.body;
  try {
    const [rows] = await db.query('SELECT miniatura_url FROM projetos_melhoria WHERE id = ?', [id]);
    if (rows.length > 0 && rows[0].miniatura_url) {
      const oldUrl = rows[0].miniatura_url;
      const newUrl = url || null;
      if (oldUrl && oldUrl !== newUrl) {
        deleteUploadedFile(oldUrl);
      }
    }
    await db.query('UPDATE projetos_melhoria SET miniatura_url = ? WHERE id = ?', [url || null, id]);
    res.json({ success: true, url: url || null, message: 'Foto do projeto atualizada com sucesso no banco e no servidor.' });
  } catch (error) {
    console.error('Erro ao atualizar foto do projeto:', error);
    res.status(500).json({ error: 'Erro ao atualizar foto do projeto.' });
  }
});

app.put('/api/projetos-melhoria/:id', async (req, res) => {
  const { id } = req.params;
  const { referencia, titulo, descricao, miniatura_url, custo_material } = req.body;
  if (!referencia?.trim() || !titulo?.trim()) {
    return res.status(400).json({ error: 'Referência e título são obrigatórios.' });
  }
  try {
    const [oldRows] = await db.query('SELECT miniatura_url FROM projetos_melhoria WHERE id = ?', [id]);
    if (oldRows.length > 0) {
      const oldUrl = oldRows[0].miniatura_url;
      const newUrl = miniatura_url || null;
      if (oldUrl && oldUrl !== newUrl) {
        deleteUploadedFile(oldUrl);
      }
    }

    await db.query(
      `UPDATE projetos_melhoria
          SET referencia = ?, titulo = ?, descricao = ?, miniatura_url = ?, custo_material = ?
        WHERE id = ?`,
      [referencia.trim(), titulo.trim(), descricao || '', miniatura_url || null, Math.max(0, Number(custo_material) || 0), id]
    );
    await recalcularProjetoMelhoria(id);
    res.json({ success: true });
  } catch (error) {
    console.error('Erro PUT /api/projetos-melhoria/:id:', error);
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ error: 'Já existe um projeto com esta referência.' });
    res.status(500).json({ error: 'Erro ao atualizar projeto de infraestrutura.' });
  }
});

app.patch('/api/projetos-melhoria/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status, data } = req.body;
  const statusPermitidos = ['Projeto', 'Fabricação/Execução', 'Concluído'];
  if (!statusPermitidos.includes(status)) return res.status(400).json({ error: 'Status inválido.' });
  try {
    if (data) {
      await db.query('UPDATE projetos_melhoria SET status_atual = ?, data_criacao = ? WHERE id = ?', [status, data, id]);
    } else {
      await db.query('UPDATE projetos_melhoria SET status_atual = ? WHERE id = ?', [status, id]);
    }
    await db.query('UPDATE projetos_melhoria SET data_conclusao = CASE WHEN status_atual = ? THEN COALESCE(?, data_conclusao, CURDATE()) ELSE NULL END WHERE id = ?', ['Concluído', data || null, id]);
    res.json({ success: true, pronto_para_capitalizacao: status === 'Concluído' });
  } catch (error) {
    console.error('Erro PATCH /api/projetos-melhoria/:id/status:', error);
    res.status(500).json({ error: 'Erro ao atualizar o status do projeto.' });
  }
});

app.delete('/api/projetos-melhoria/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT miniatura_url FROM projetos_melhoria WHERE id = ?', [req.params.id]);
    if (rows.length > 0 && rows[0].miniatura_url) {
      deleteUploadedFile(rows[0].miniatura_url);
    }
    const projId = req.params.id;
    const [links] = await db.query('SELECT DISTINCT melhoria_id FROM melhorias_projetos WHERE projeto_melhoria_id = ?', [projId]);
    await db.query('DELETE FROM melhorias_projetos WHERE projeto_melhoria_id = ?', [projId]);
    await db.query('DELETE FROM projetos_melhoria WHERE id = ?', [projId]);
    for (const { melhoria_id } of links) {
      const [sumRows] = await db.query(`
        SELECT COALESCE(SUM(p.valor_imobilizado), 0) AS soma_proj, COUNT(p.id) as qtd
          FROM melhorias_projetos mp
          JOIN projetos_melhoria p ON p.id = mp.projeto_melhoria_id
         WHERE mp.melhoria_id = ?
      `, [melhoria_id]);
      const soma = Number(sumRows[0]?.soma_proj) || 0;
      const qtd = Number(sumRows[0]?.qtd) || 0;
      await db.query(`
        UPDATE melhorias_processo
           SET custo_implementacao = ? + COALESCE(custo_adicional, 0),
               tem_projeto_vinculado = ?
         WHERE id = ?
      `, [soma, qtd > 0 ? 1 : 0, melhoria_id]);
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Erro DELETE /api/projetos-melhoria/:id:', error);
    res.status(500).json({ error: 'Erro ao excluir projeto de infraestrutura.' });
  }
});

// =========================================================
// ROTAS DE APONTAMENTO / AJUSTE DIRETO DE HORAS EM PROJETOS DE INFRAESTRUTURA
// =========================================================
const atualizarHorasProjetoInfraHandler = async (req, res) => {
  const projetoId = req.params.id;
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const resultado = await atualizarHorasDiretas('projeto_infra', projetoId, req.body || {}, connection);
    if (!resultado) {
      await connection.rollback();
      return res.status(404).json({ error: 'Projeto de infraestrutura não encontrado.' });
    }
    await connection.commit();
    await recalcularMelhoriasDeProjeto(projetoId);
    const [updatedRows] = await db.query('SELECT * FROM projetos_melhoria WHERE id = ?', [projetoId]);
    res.json({ success: true, ...resultado, projeto: updatedRows[0] || null });
  } catch (error) {
    await connection.rollback();
    console.error('Erro ao atualizar horas do projeto:', error);
    const status = /inválid|obrigatóri|negativo|diferente de zero/i.test(error.message || '') ? 400 : 500;
    res.status(status).json({ error: error.message || 'Erro ao salvar apontamento de horas.' });
  } finally {
    connection.release();
  }
};

app.put('/api/projetos-melhoria/:id/horas', atualizarHorasProjetoInfraHandler);
app.post('/api/projetos-melhoria/:id/horas', atualizarHorasProjetoInfraHandler);
app.post('/api/projetos-melhoria/:id/apontamentos', atualizarHorasProjetoInfraHandler);
app.put('/api/projetos-melhoria/:id/apontamentos', atualizarHorasProjetoInfraHandler);

app.get('/api/projetos-melhoria/:id/horas', async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT id, horas_projeto, horas_cadastro, horas_montagem, horas_total,
              custo_material, custo_mao_obra, valor_imobilizado
         FROM projetos_melhoria
        WHERE id = ?`,
      [req.params.id]
    );
    if (!rows.length) {
      return res.status(404).json({ error: 'Projeto de infraestrutura não encontrado.' });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error('Erro ao buscar horas do projeto:', error);
    res.status(500).json({ error: 'Erro ao buscar horas do projeto.' });
  }
});

// =========================================================
// LIGANDO O SERVIDOR (ZERO ALTERAÇÕES NO SCHEMA DO BANCO)
// =========================================================
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`🚀 Servidor backend rodando na porta ${PORT}`);
});