require('dotenv').config(); // Carrega o arquivo .env
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcrypt');
const db = require('./config/db');

const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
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

// 6. NOVA ROTA: DELETAR ARQUIVO FÍSICO DO SERVIDOR
app.delete('/api/upload/:filename', (req, res) => {
    const filename = req.params.filename;
    // Monta o caminho exato de onde o arquivo está salvo no computador/servidor
    const filePath = path.join(uploadDir, filename);

    // Verifica se o arquivo existe fisicamente na pasta
    if (fs.existsSync(filePath)) {
        try {
            fs.unlinkSync(filePath); // Exclui o arquivo definitivamente
            res.status(200).json({ message: 'Arquivo deletado com sucesso do servidor.' });
        } catch (error) {
            console.error("Erro ao deletar arquivo:", error);
            res.status(500).json({ error: 'Erro ao tentar excluir o arquivo físico.' });
        }
    } else {
        // Se não achar o arquivo, não quebra o sistema, apenas avisa
        res.status(404).json({ message: 'Arquivo não encontrado no servidor.' });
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
const formatarData = (data) => {
  if (!data) return '';
  const d = new Date(data);
  const dia = String(d.getUTCDate()).padStart(2, '0');
  const mes = String(d.getUTCMonth() + 1).padStart(2, '0');
  const ano = d.getUTCFullYear();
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
      // Busca o histórico do gabarito base
      const [hist] = await db.query('SELECT status, data_mudanca FROM gabarito_historico WHERE gabarito_id = ? ORDER BY id DESC', [gab.id]);
      
      const [alts] = await db.query('SELECT revisao, motivo, data_solicitacao, status FROM gabarito_alteracoes WHERE gabarito_id = ? ORDER BY id DESC', [gab.id]);
      
      return {
        id: String(gab.id),
        referencia: gab.referencia,
        nome: gab.nome,
        conjunto: gab.conjunto,
        ref_conjunto: gab.ref_conjunto, 
        ref_maquina: gab.ref_maquina, // NOVO CAMPO MÁQUINA
        desc_maquina: gab.desc_maquina, // NOVO CAMPO MÁQUINA
        data_criacao: formatarData(gab.data_criacao), 
        status_atual: gab.status_atual, 
        tamanho: gab.tamanho,           
        qtd: gab.qtd,                   
        horas: gab.horas,               
        mp_custo_transformacao: gab.mp_custo_transformacao, 
        media_projeto_execucao: gab.media_projeto_execucao, 
        valor_total: gab.valor_total,   
        
        revisao: alts.length > 0 ? alts[0].revisao : 'Rev 00',
        motivo: alts.length > 0 ? alts[0].motivo : '',
        
        // Mapeando a array corretamente para o React ler
        lista_alteracoes: alts.map(a => ({
           revisao: a.revisao,
           motivo: a.motivo,
           data: formatarData(a.data_solicitacao),
           status: a.status || 'Projeto' 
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
    referencia, nome, conjunto, ref_conjunto, ref_maquina, desc_maquina,
    tamanho, qtd, horas, mp_custo_transformacao,
    media_projeto_execucao, valor_total, status_atual, data_criacao
  } = req.body;

  try {
    const [result] = await db.query(
      `INSERT INTO gabaritos (
        referencia, nome, conjunto, ref_conjunto, ref_maquina, desc_maquina,
        data_criacao, status_atual, tamanho, qtd, 
        mp_custo_transformacao, horas, media_projeto_execucao, valor_total
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [referencia, nome, conjunto, ref_conjunto, ref_maquina, desc_maquina, data_criacao, status_atual, tamanho, qtd, mp_custo_transformacao, horas, media_projeto_execucao, valor_total]
    );
    
    await db.query(
      'INSERT INTO gabarito_historico (gabarito_id, status, data_mudanca) VALUES (?, ?, ?)',
      [result.insertId, status_atual, data_criacao]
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
    res.status(500).json({ erro: "Erro ao calcular indicadores." });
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
    await db.query('UPDATE gabaritos SET status_atual = ? WHERE id = ?', [statusParaSalvar, id]);
    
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
    referencia, nome, conjunto, ref_conjunto, ref_maquina, desc_maquina,
    tamanho, qtd, horas, mp_custo_transformacao,
    media_projeto_execucao, valor_total 
  } = req.body;

  try {
    await db.query(
      `UPDATE gabaritos SET 
        referencia = ?, nome = ?, conjunto = ?, ref_conjunto = ?, ref_maquina = ?, desc_maquina = ?,
        tamanho = ?, qtd = ?, horas = ?, mp_custo_transformacao = ?, 
        media_projeto_execucao = ?, valor_total = ?
       WHERE id = ?`,
      [referencia, nome, conjunto, ref_conjunto, ref_maquina, desc_maquina, tamanho, qtd, horas, mp_custo_transformacao, media_projeto_execucao, valor_total, id]
    );
    res.json({ sucesso: true });
  } catch (erro) {
    res.status(500).json({ erro: "Erro ao atualizar dados no banco." });
  }
});

// =========================================================
// ROTA 7: CRIAR SOLICITAÇÃO DE ALTERAÇÃO (INDEPENDENTE)
// =========================================================
app.put('/api/gabaritos/:id/alteracao', async (req, res) => {
  const { id } = req.params;
  const { motivo } = req.body;
  const dataMudanca = new Date().toISOString().split('T')[0];

  try {
    const [qtdAlteracoes] = await db.query('SELECT COUNT(*) as total FROM gabarito_alteracoes WHERE gabarito_id = ?', [id]);
    const proximaRev = qtdAlteracoes[0].total + 1;
    const stringRevisao = `Rev ${String(proximaRev).padStart(2, '0')}`; 

    await db.query(
      'INSERT INTO gabarito_alteracoes (gabarito_id, revisao, motivo, data_solicitacao, status) VALUES (?, ?, ?, ?, ?)',
      [id, stringRevisao, motivo, dataMudanca, 'Projeto']
    );

    res.json({ sucesso: true });
  } catch (erro) {
    res.status(500).json({ erro: "Erro ao solicitar alteração." });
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
    if (revisao) {
      await db.query('UPDATE gabarito_alteracoes SET status = ? WHERE gabarito_id = ? AND revisao = ?', [status_atual, id, revisao]);
    } else {
      const [lastAlt] = await db.query('SELECT id FROM gabarito_alteracoes WHERE gabarito_id = ? ORDER BY id DESC LIMIT 1', [id]);
      if (lastAlt.length > 0) {
        await db.query('UPDATE gabarito_alteracoes SET status = ? WHERE id = ?', [status_atual, lastAlt[0].id]);
      }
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
// ROTA 9: EDITAR DESCRIÇÃO DA ALTERAÇÃO
// =========================================================
app.put('/api/gabaritos/:id/alteracao-edit', async (req, res) => {
  const { id } = req.params;
  const { revisao, motivo } = req.body;

  try {
    await db.query(
      'UPDATE gabarito_alteracoes SET motivo = ? WHERE gabarito_id = ? AND revisao = ?', 
      [motivo, id, revisao]
    );
    res.json({ sucesso: true });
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

// 1. Listar todas as tarefas do Kanban
app.get('/api/kanban', async (req, res) => {
  try {
    const [tasks] = await db.query('SELECT * FROM kanban_tasks');
    // Como os arrays foram salvos como JSON, precisamos garantir o parse
    const formattedTasks = tasks.map(t => ({
      ...t,
      approved: t.approved === 1,
      assignees: typeof t.assignees === 'string' ? JSON.parse(t.assignees) : (t.assignees || []),
      subtasks: typeof t.subtasks === 'string' ? JSON.parse(t.subtasks) : (t.subtasks || []),
      comments: typeof t.comments === 'string' ? JSON.parse(t.comments) : (t.comments || []),
      attachments: typeof t.attachments === 'string' ? JSON.parse(t.attachments) : (t.attachments || []),
      // Ajuste de fuso horário da data
      startDate: t.startDate ? new Date(t.startDate).toISOString().split('T')[0] : '',
      dueDate: t.dueDate ? new Date(t.dueDate).toISOString().split('T')[0] : ''
    }));
    res.json(formattedTasks);
  } catch (error) {
    console.error("Erro ao buscar Kanban:", error);
    res.status(500).json({ erro: "Erro ao buscar tarefas." });
  }
});

// 2. Criar ou Importar uma nova tarefa
app.post('/api/kanban', async (req, res) => {
  const { id, title, description, columnId, priority, tag, area, assignees, startDate, dueDate, subtasks, comments, attachments, originId, approved } = req.body;
  try {
    await db.query(
      `INSERT INTO kanban_tasks (id, title, description, columnId, priority, tag, area, assignees, startDate, dueDate, subtasks, comments, attachments, originId, approved) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, title, description, columnId, priority, tag, area, JSON.stringify(assignees), startDate, dueDate, JSON.stringify(subtasks), JSON.stringify(comments), JSON.stringify(attachments), originId, approved]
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
  const { title, description, columnId, priority, tag, area, assignees, startDate, dueDate, subtasks, comments, attachments, approved } = req.body;
  try {
    await db.query(
      `UPDATE kanban_tasks SET 
        title = ?, description = ?, columnId = ?, priority = ?, tag = ?, area = ?, 
        assignees = ?, startDate = ?, dueDate = ?, subtasks = ?, comments = ?, attachments = ?, approved = ?
       WHERE id = ?`,
      [title, description, columnId, priority, tag, area, JSON.stringify(assignees), startDate, dueDate, JSON.stringify(subtasks), JSON.stringify(comments), JSON.stringify(attachments), approved, id]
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
    await db.query('DELETE FROM kanban_tasks WHERE id = ?', [req.params.id]);
    res.json({ sucesso: true });
  } catch (error) {
    console.error("Erro ao deletar tarefa:", error);
    res.status(500).json({ erro: "Erro ao deletar tarefa." });
  }
});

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
      avatarUrl: userData.avatarUrl
    });

  } catch (error) {
    console.error("❌ Erro crítico no login:", error);
    res.status(500).json({ error: "Erro interno no servidor." });
  }
});

// ROTA PARA LISTAR TODOS OS USUÁRIOS (UTILIZADA NO KANBAN)
app.get('/api/users', async (req, res) => {
  try {
    const [users] = await db.query('SELECT id, name, initials, avatarUrl FROM users');
    res.json(users);
  } catch (error) {
    console.error("Erro ao buscar usuários:", error);
    res.status(500).json({ error: "Erro ao buscar usuários do sistema." });
  }
});

// =========================================================
// LIGANDO O SERVIDOR 
// =========================================================
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`🚀 Servidor backend rodando na porta ${PORT}`);
});