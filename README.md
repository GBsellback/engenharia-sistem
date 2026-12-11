Engenharia Sistem
> Sistema web full-stack desenvolvido para centralizar, padronizar e agilizar a rotina da **Engenharia de Processos**, reunindo gestão de demandas, portal de solicitações da fábrica, gabaritos, compras, melhorias contínuas e indicadores de desempenho em uma única plataforma — totalmente adaptada para **Desktop** e **Mobile**.
Sumário
Visão Geral
Módulos do Sistema
Catálogos Dinâmicos & Regras de Negócio
Experiência Mobile-First
Arquitetura e Estrutura de Pastas
Tecnologias Utilizadas
Pré-requisitos
Como Executar o Projeto
Configuração de Variáveis de Ambiente (.env)
Scripts Disponíveis
Autor
Visão Geral
O Engenharia Sistem foi projetado para substituir planilhas dispersas e controles manuais por um fluxo integrado de ponta a ponta — desde a abertura de um chamado no chão de fábrica até a execução no Kanban, fabricação de gabaritos e fechamento contábil mensal.
A aplicação é dividida em duas camadas principais:
Frontend (SPA): Interface responsiva construída em React + TypeScript com estilização dedicada (`index.css`, `mobile.css`, `PortalSolicitacoes.css`), contendo componentes customizados como calendário (`AirbnbCalendar`), abas animadas (`SlidingTabs`), seletores com busca (`FormCustomSelect`), badges de status (`StatusBadge`), bottom sheets arrastáveis e action sheets para dispositivos móveis.
Backend (API REST): Servidor Node.js (`backend/server.js`) responsável pelas regras de negócio, autenticação, persistência em banco relacional MariaDB/MySQL, gerenciamento de uploads locais (`backend/uploads`) e disparo automático de notificações por e-mail via SMTP.
Módulos do Sistema
Módulo	Rota / Tela	Descrição
Portal de Solicitações (Público)	`/solicitar` (`src/pages/PortalSolicitacoes.tsx`)	Portal sem login para líderes e coordenadores abrirem demandas da fábrica (com 5 categorias, anexos com `Ctrl+V`, link direto por setor `?setor=CODIGO` e aba Acompanhar Protocolo com linha do tempo em tempo real).
Triagem de Solicitações	`/solicitacoes` (`src/pages/Solicitacoes.tsx`)	Central interna da Engenharia para triar pedidos recebidos, responder ao solicitante, reenviar notificações SMTP, registrar ciência ou converter chamados diretamente em cards do Kanban ou novos Gabaritos.
Kanban Operacional	`/kanban` (`src/pages/Kanban.tsx`)	Gestão visual do fluxo de tarefas, rotinas periódicas e demandas da engenharia organizadas por colunas, prioridades e responsáveis.
Inventário de Gabaritos	`/gabaritos` (`src/pages/Gabaritos.tsx`)	Cadastro, controle de revisões/alterações, apontamento de horas, cálculo de custos, vínculo múltiplo de modelos/códigos contábeis, anexos fotográficos e relatórios.
Controle de Compras e OPs	`/compras` (`src/pages/Compras.tsx`)	Gestão de solicitações de compra, ordens de produção (OPs), ciclo de aprovação e alteração rápida de status em 1 clique tanto na listagem quanto no modal.
Melhorias de Processo	`/melhorias` (`src/pages/MelhoriasProcesso.tsx`)	Registro e acompanhamento de otimizações no chão de fábrica com cálculo de custos, ganhos estimados e vínculo com gabaritos ou projetos.
Projetos de Infraestrutura	`/projetos` (`src/pages/ProjetosMelhoria.tsx`)	Gestão estruturada de projetos de melhoria contínua e infraestrutura de maior escopo.
Central de Indicadores & BI	`/indicadores` (`src/pages/Indicadores.tsx`)	Painel analítico com KPIs por área, desempenho de rotinas e Fechamento Contábil Mensal de conclusões.
Catálogos Dinâmicos & Regras de Negócio
Para eliminar erros de digitação e padronizar indicadores, o sistema conta com catálogos gerenciáveis diretamente pela interface:
Setores & Lideranças (`catalogo_setores`, `catalogo_lideres`, `catalogo_lider_setores`): Relacionamento muitos-para-muitos (N:N) que permite que um mesmo coordenador ou líder coordene vários setores sem duplicidade de cadastro. No portal `/solicitar`, a seleção é estritamente vinculada aos cadastros ativos, com sincronização bidirecional (`Setor` ↔ `Coordenador / Líder`) e preenchimento automático do e-mail oficial de retorno.
Catálogo de Máquinas (`catalogo_maquinas`): Cadastro de máquinas reais de produção e implementos de linha (ex.: linhas Vollverini, Linha V e Linha W com referências `D...`, `L...`, `P...`, `SUB...`), com busca bidirecional inteligente (`Modelo` ↔ `Referência`) no portal de solicitações.
Catálogo de Modelos & Códigos Contábeis (`catalogo_modelos_contabeis`): Catálogo dedicado ao módulo de Gabaritos, com seleção múltipla e sincronização bidirecional entre modelos de máquina e códigos contábeis para apuração do fechamento mensal.
Experiência Mobile-First
Todo o sistema foi adaptado para uso fluido no navegador do celular (ideal para consultas e apontamentos direto no chão de fábrica):
Navegação Mobile: Sidebar convertida em drawer deslizante com top header compacto e bloqueio de scroll de fundo.
Modais & Menus Touch: Modais exibidos como Bottom Sheets com suporte a arrastar para fechar (drag-to-dismiss) e menus de contexto convertidos em Action Sheets acessíveis ao polegar.
Listagens & Formulários: Tabelas largas convertidas em cards verticais legíveis no celular, inputs com `font-size: 16px` (prevenindo zoom automático), suporte a captura direta pela câmera nos anexos e rodapé de ação fixo no portal de solicitações.
Arquitetura e Estrutura de Pastas
```text
engenharia-sistem/
├── backend/
│   ├── config/
│   │   └── db.js                      # Configuração de conexão com o banco de dados
│   ├── services/                      # Serviços auxiliares (ex.: disparo de e-mails SMTP)
│   ├── uploads/                       # Armazenamento local de imagens e anexos enviados
│   ├── schema-projetos-melhoria.sql   # Script SQL complementar do módulo de projetos
│   ├── server.js                      # Servidor HTTP, rotas públicas/autenticadas e regras de negócio
│   ├── .env                           # Variáveis de ambiente locais (não versionado)
│   └── package.json                   # Dependências do backend
├── public/
│   └── favicon.svg                    # Ícone da aplicação
├── src/
│   ├── components/                    # Componentes reutilizáveis (Sidebar, modais, calendário, selects, tabs)
│   ├── pages/                         # Telas do sistema (Kanban, Gabaritos, Compras, Solicitações, Portal, Indicadores, etc.)
│   ├── utils/                         # Utilitários (formatação monetária, helpers)
│   ├── App.tsx                        # Estrutura principal e roteamento de telas
│   ├── main.tsx                       # Ponto de entrada do React
│   ├── index.css                      # Estilos globais e design system
│   └── mobile.css                     # Camada global de responsividade mobile-first
├── engenharia.sql                     # Dump/estrutura principal do banco de dados
├── index.html                         # Template HTML raiz (com viewport mobile-ready)
├── vite.config.ts                     # Configuração do Vite
└── package.json                       # Dependências e scripts do frontend
```
Tecnologias Utilizadas
Frontend
React & TypeScript — Construção da interface com tipagem estática.
Vite — Empacotador rápido para desenvolvimento e build de produção.
CSS Customizado — Design system próprio responsivo (`index.css`, `mobile.css` e folhas dedicadas por módulo).
Oxlint — Análise estática e padronização de código (`.oxlintrc.json`).
Backend & Banco de Dados
Node.js — Runtime da API REST.
MariaDB / MySQL — Persistência relacional estruturada (`gabaritos`, `kanban_tasks`, `controle_compras`, `ops_solicitadas`, `melhorias_processo`, `projetos_melhoria`, `solicitacoes_entrada` e catálogos dinâmicos).
Nodemailer (SMTP) — Envio automático de notificações de protocolo e retornos de triagem.
Pré-requisitos
Antes de rodar o projeto localmente, certifique-se de ter instalado:
Node.js (v18 ou superior recomendada)
`npm` (instalado junto com o Node.js)
Servidor de banco de dados SQL (MySQL ou MariaDB via XAMPP/WAMP ou instalação local)
Como Executar o Projeto
1. Clonar o repositório
```bash
git clone https://github.com/gbsellback/engenharia-sistem.git
cd engenharia-sistem
```
2. Configurar o Banco de Dados
Crie um banco de dados no seu servidor SQL chamado `engenharia` (charset `utf8mb4_unicode_ci`).
Importe a estrutura completa executando o arquivo `engenharia.sql` (via phpMyAdmin ou CLI).
Ajuste as credenciais de conexão em `backend/config/db.js` (ou no `.env` do backend) conforme o seu ambiente.
3. Configurar o Backend e iniciar a API
```bash
cd backend
npm install
node server.js
```
> A API ficará disponível na porta configurada em `backend/server.js` (ex.: `http://localhost:3000` ou `http://localhost:3001`).
4. Iniciar o Frontend
Em um segundo terminal, na pasta raiz do projeto:
```bash
npm install
npm run dev
```
> Acesse a aplicação pelo endereço exibido pelo Vite (geralmente `http://localhost:5173`). Para testar pelo celular na mesma rede Wi-Fi, execute `npm run dev -- --host`.
Configuração de Variáveis de Ambiente (.env)
Para habilitar o disparo automático de e-mails do Portal de Solicitações, crie o arquivo `backend/.env` com base no exemplo abaixo:
```env
SMTP_HOST=smtp.seuprovedor.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=seu.email@empresa.com.br
SMTP_PASS="sua_senha_ou_senha_de_app"
SMTP_FROM_NAME="Engenharia de Processos"
SMTP_FROM_EMAIL=seu.email@empresa.com.br
ENGENHARIA_NOTIFICACAO_EMAILS=engenharia1@empresa.com.br,engenharia2@empresa.com.br
APP_PUBLIC_URL=http://localhost:5173
```
> **Nota:** Caso o servidor SMTP esteja indisponível ou bloqueado, as solicitações continuam sendo gravadas normalmente no banco de dados e podem ter o e-mail reenviado posteriormente pela tela `/solicitacoes`.
Scripts Disponíveis
Executados na raiz do projeto (Frontend):
Comando	Descrição
`npm run dev`	Inicia o servidor de desenvolvimento com hot-reload (Vite)
`npm run build`	Compila o TypeScript e gera o bundle otimizado para produção
`npm run preview`	Sobe um servidor local para testar o build de produção
Autor
Desenvolvido por Gabriel Ramires Berle.
