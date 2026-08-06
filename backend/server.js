const express = require('express');
const cors = require('cors');
const db = require('./config/db');

const app = express();
app.use(cors());
app.use(express.json());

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
const formatarData = (data) => {
  if (!data) return '';
  const d = new Date(data);
  const dia = String(d.getUTCDate()).padStart(2, '0');
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  const ano = d.getUTCFullYear();
  return `${dia}/${mes}/${ano}`;
};

// =========================================================
// ROTA 1: ALIMENTA O DASHBOARD (Nova Lógica de Pendências)
// =========================================================
app.get('/api/dashboard', async (req, res) => {
  try {
    const [gabaritos] = await db.query('SELECT * FROM gabaritos');
    const gabaritosComHistorico = async (lista) => {
      return await Promise.all(lista.map(async (gab) => {
        // CORREÇÃO: Adicionado ORDER BY data_mudanca ASC para pegar a ordem cronológica exata
        const [hist] = await db.query('SELECT status, data_mudanca FROM gabarito_historico WHERE gabarito_id = ? ORDER BY data_mudanca ASC', [gab.id]);
        return {
          id: String(gab.id),
          referencia: gab.referencia,
          nome: gab.nome,
          conjunto: gab.conjunto,
          refConjunto: gab.ref_conjunto,
          data: formatarData(gab.data_criacao),
          status: gab.status_atual,
          revisao: gab.revisao, 
          historico: hist.map(h => ({ status: h.status, data: formatarData(h.data_mudanca) }))
        };
      }));
    };

    const todosGabaritos = await gabaritosComHistorico(gabaritos);
    
    const [its] = await db.query('SELECT * FROM its');
    const itsComHistorico = async (lista) => {
      return await Promise.all(lista.map(async (it) => {
        const [revs] = await db.query('SELECT revisao, motivo, data FROM it_revisoes WHERE it_id = ?', [it.id]);
        return {
          id: String(it.id), codigo: it.codigo, titulo: it.titulo,
          aplicacao: it.aplicacao, revisao: it.revisao_atual,
          data: formatarData(it.data), autor: it.autor,
          historico: revs.map(r => ({ revisao: r.revisao, motivo: r.motivo, data: formatarData(r.data) }))
        };
      }));
    };

    const todasITs = await itsComHistorico(its);

    // CORREÇÃO: Envia os dados crus. O React agora cuida do filtro de pendências e concluídos.
    res.json({
      gabaritos: todosGabaritos,
      its: todasITs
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
    const [gabaritos] = await db.query('SELECT * FROM gabaritos ORDER BY data_criacao DESC');
    
    const listaCompleta = await Promise.all(gabaritos.map(async (gab) => {
      const [hist] = await db.query('SELECT status, data_mudanca FROM gabarito_historico WHERE gabarito_id = ? ORDER BY data_mudanca DESC', [gab.id]);
      return {
        id: String(gab.id),
        referencia: gab.referencia,
        nome: gab.nome,
        conjunto: gab.conjunto,
        refConjunto: gab.ref_conjunto,
        data: formatarData(gab.data_criacao),
        status: gab.status_atual,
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
  const { referencia, nome, conjunto, refConjunto, status } = req.body;
  const dataHoje = new Date().toISOString().split('T')[0]; 

  try {
    const [result] = await db.query(
      'INSERT INTO gabaritos (referencia, nome, conjunto, ref_conjunto, data_criacao, status_atual) VALUES (?, ?, ?, ?, ?, ?)',
      [referencia, nome, conjunto, refConjunto, dataHoje, status]
    );
    const novoId = result.insertId;

    await db.query(
      'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
      [novoId, status, dataHoje]
    );

    res.status(201).json({ sucesso: true, id: novoId });
  } catch (erro) {
    console.error("Erro ao cadastrar gabarito:", erro);
    res.status(500).json({ erro: "Erro ao salvar no banco." });
  }
});

// =========================================================
// ROTA 4: INDICADORES (KPIs FILTRADOS)
// =========================================================
app.get('/api/indicadores', async (req, res) => {
  const { mes, tipo } = req.query; 
  
  try {
    let kpis = {};
    let lista = [];

    if (tipo === 'gabaritos') {
      const [gabaritosMes] = await db.query(
        "SELECT * FROM gabaritos WHERE DATE_FORMAT(data_criacao, '%Y-%m') = ?", 
        [mes]
      );
      
      const liberados = gabaritosMes.filter(g => g.status_atual === 'Liberado' || g.status_atual === 'Concluído').length;
      const emTryout = gabaritosMes.filter(g => g.status_atual === 'Tryout').length;
      const emAndamento = gabaritosMes.filter(g => g.status_atual === 'Projeto' || g.status_atual === 'Fabricação').length;

      kpis = {
        total: gabaritosMes.length,
        concluidos: liberados,
        tryout: emTryout,
        andamento: emAndamento,
        taxaSucesso: gabaritosMes.length > 0 ? Math.round((liberados / gabaritosMes.length) * 100) : 0
      };

      lista = gabaritosMes.map(g => ({
        referencia: g.referencia, nome: g.nome, status: g.status_atual, data: formatarData(g.data_criacao)
      }));
    } 
    else if (tipo === 'its') {
      const [itsMes] = await db.query(
        "SELECT * FROM its WHERE DATE_FORMAT(data, '%Y-%m') = ?", 
        [mes]
      );

      kpis = {
        total: itsMes.length,
        novas: itsMes.filter(it => it.revisao_atual === 'Rev 00').length,
        revisadas: itsMes.filter(it => it.revisao_atual !== 'Rev 00').length,
        taxaSucesso: 100 
      };

      lista = itsMes.map(it => ({
        referencia: it.codigo, nome: it.titulo, status: it.revisao_atual, data: formatarData(it.data)
      }));
    }

    res.json({ kpis, lista });
  } catch (erro) {
    console.error("Erro ao buscar indicadores:", erro);
    res.status(500).json({ erro: "Erro ao calcular indicadores." });
  }
});

// =========================================================
// ROTA 5: ATUALIZAR STATUS DO GABARITO (COM DATA RETROATIVA)
// =========================================================
app.put('/api/gabaritos/:id/status', async (req, res) => {
  const { id } = req.params;
  const { novoStatus, dataMudanca } = req.body;

  try {
    await db.query('UPDATE gabaritos SET status_atual = ? WHERE id = ?', [novoStatus, id]);
    
    await db.query(
      'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
      [id, novoStatus, dataMudanca]
    );

    res.json({ sucesso: true });
  } catch (erro) {
    console.error("Erro ao atualizar status:", erro);
    res.status(500).json({ erro: "Erro interno ao atualizar." });
  }
});

// =========================================================
// LIGANDO O SERVIDOR 
// =========================================================
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor backend rodando na porta ${PORT}`);
});