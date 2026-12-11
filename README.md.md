# Engenharia Sistem

> Plataforma web full-stack desenvolvida para centralizar, padronizar e automatizar a rotina completa da **Engenharia de Processos** — desde a abertura de solicitações no chão de fábrica até a triagem, execução no Kanban, gestão de gabaritos, controle de compras/OPs, melhorias contínuas e fechamento contábil mensal, com experiência otimizada para **Desktop** e **Mobile**.

---

## Sumário

* [Visão Geral](#visão-geral)
* [Fluxo Operacional (Ponta a Ponta)](#fluxo-operacional-ponta-a-ponta)
* [Detalhamento dos Módulos](#detalhamento-dos-módulos)
  * [1. Portal de Solicitações Público (`/solicitar`)](#1-portal-de-solicitações-público-solicitar)
  * [2. Triagem de Solicitações (`/solicitacoes`)](#2-triagem-de-solicitações-solicitacoes)
  * [3. Kanban Operacional & Rotinas (`/kanban`)](#3-kanban-operacional--rotinas-kanban)
  * [4. Inventário de Gabaritos (`/gabaritos`)](#4-inventário-de-gabaritos-gabaritos)
  * [5. Controle de Compras e OPs (`/compras`)](#5-controle-de-compras-e-ops-compras)
  * [6. Melhorias de Processo (`/melhorias`) e Projetos (`/projetos`)](#6-melhorias-de-processo-melhorias-e-projetos-projetos)
  * [7. Indicadores & Fechamento Contábil (`/indicadores`)](#7-indicadores--fechamento-contábil-indicadores)
* [Catálogos Dinâmicos & Integridade de Dados](#catálogos-dinâmicos--integridade-de-dados)
* [Arquitetura do Banco de Dados](#arquitetura-do-banco-de-dados)
* [Mapa Resumido da API](#mapa-resumido-da-api)
* [Experiência Mobile-First & Interface](#experiência-mobile-first--interface)
* [Estrutura de Pastas](#estrutura-de-pastas)
* [Tecnologias Utilizadas](#tecnologias-utilizadas)
* [Pré-requisitos e Instalação](#pré-requisitos-e-instalação)
* [Configuração de Variáveis de Ambiente (`.env`)](#configuração-de-variáveis-de-ambiente-env)
* [Scripts Disponíveis](#scripts-disponíveis)
* [Autor](#autor)

---

## Visão Geral

O **Engenharia Sistem** elimina planilhas isoladas, pedidos informais por mensagem e retrabalho de identificação no chão de fábrica. O sistema separa claramente a **camada pública de entrada** (para líderes e coordenadores de setor sem necessidade de login) da **camada interna de gestão** (restrita à equipe de Engenharia de Processos).

A arquitetura é composta por:

* **Frontend (SPA em React + TypeScript):** Interface responsiva com design system próprio em CSS padrão (`index.css`, `mobile.css` e folhas dedicadas), componentes reutilizáveis (`AirbnbCalendar`, `SlidingTabs`, `FormCustomSelect`, `StatusBadge`, modais adaptativos, bottom sheets arrastáveis e action sheets).
* **Backend (API REST em Node.js):** Centraliza regras de negócio, autenticação, validação estrita de catálogos, persistência relacional em MariaDB/MySQL, upload local de arquivos (`backend/uploads`) e disparo automatizado de e-mails via **SMTP**.

---

## Fluxo Operacional (Ponta a Ponta)

```text
[Chão de Fábrica / Setor]
        │  Abre chamado em /solicitar (ou /solicitar?setor=SLD)
        ▼
[Portal de Solicitações] ──► Gera protocolo único (REQ-AAAA-XXXX)
        │                     + Dispara e-mail para Engenharia e Solicitante
        ▼
[Triagem Interna (/solicitacoes)]
        ├──► Enviar para o Kanban ──────────► Cria card em /kanban
        ├──► Abrir Novo Gabarito / Reforma ─► Pré-preenche cadastro em /gabaritos
        ├──► Registrar Ciência ─────────────► Encerra informativos com parecer
        ├──► Devolver / Pedir Detalhes ─────► Notifica líder para complemento
        └──► Marcar como Concluída ─────────► Atualiza linha do tempo pública
        │
        ▼
[Execução, Compras & Melhorias] (/kanban, /gabaritos, /compras, /melhorias, /projetos)
        │
        ▼
[Indicadores & Fechamento Contábil] (/indicadores) ──► Apuração mensal de custos e KPIs
```

---

## Detalhamento dos Módulos

### 1. Portal de Solicitações Público (`/solicitar`)

Projetado para uso rápido em terminais da fábrica e celulares, sem exigir login. Possui duas abas principais com largura alinhada (`1280px` no desktop) e adaptação total para mobile:

#### Aba `Nova Solicitação`
Organizada em layout **50% / 50% no desktop** (alinhando topo e base das duas colunas) e **1 coluna com rodapé fixo no mobile**:

1. **Etapa 1 — Tipo de Demanda (Formulário Contextual):**
   * 4 categorias técnicas em grid `2×2` (`Novo Gabarito`, `Reforma / Alteração de Gabarito`, `Análise / Avaliação de Processo`, `Ajuste de Roteiro de Peças`) + faixa horizontal `Observação / Informativo`.
   * Os rótulos, placeholders, pílulas rápidas de preenchimento e obrigatoriedade de campos se adaptam automaticamente ao tipo escolhido (em `Observação / Informativo`, a prioridade é ocultada e enviada como `Baixa`).
2. **Etapa 2 — Identificação do Setor (Pré-definida e Segura):**
   * **Sem digitação livre de nomes:** Apenas setores e coordenadores/líderes ativos cadastrados no banco podem abrir chamados (validado no frontend e no backend).
   * **Sincronização Bidirecional (N:N):** Escolher o **Setor** filtra os líderes daquele setor (selecionando automaticamente se houver apenas 1); escolher o **Coordenador / Líder** primeiro filtra ou preenche o(s) setor(es) que ele coordena.
   * **E-mail Oficial Protegido:** Preenchido automaticamente pelo cadastro do líder/setor em modo somente leitura (`readOnly`), evitando erros de digitação no retorno.
   * **Link Direto / QR Code por Setor:** Acessar `/solicitar?setor=SLD` já abre o formulário com o setor pré-selecionado.
   * **Memória Local:** Salva `{ setor_id, lider_id }` em `localStorage` e valida contra a API na próxima visita.
3. **Etapa 3 — Dados Técnicos, Máquina e Anexos:**
   * **Vínculo de Máquina:** Permite escolher entre **Implemento (Linha)**, **Máquina de Produção** ou **Demanda Geral**, com comboboxes bidirecionais (`Modelo` ↔ `Referência/TAG`) alimentados por `catalogo_maquinas` e busca tolerante a acentos e espaços.
   * **Prioridade Sugerida:** Seleção em 1 clique por 4 pílulas semânticas (`Baixa`, `Média`, `Alta`, `Urgente`).
   * **Anexos Inteligentes:** Suporte a arrastar e soltar, seleção de arquivos, captura direta pela câmera no mobile, **colagem direta de prints com `Ctrl+V`** e pré-visualização em miniatura antes do envio.

#### Aba `Acompanhar Protocolo`
* Consulta pública pelo número do protocolo (`REQ-AAAA-XXXX`), protegendo dados sensíveis (não expõe e-mails internos nem logs de SMTP).
* **Histórico Recente:** Lista os últimos protocolos abertos naquele dispositivo (`localStorage`) para consulta em 1 clique.
* **Linha do Tempo (Stepper) Conectada:** Adapta as etapas ao fluxo real do chamado (`Recebida` → `Em Análise` → `Encaminhada` → `Concluída`, fluxo `Ciência Registrada` ou `Devolvida`), exibindo datas e horários.
* **Retorno da Engenharia em Destaque:** Mostra o parecer técnico, avatar/nome de quem atendeu, destino do chamado (`Kanban`, `Gabaritos`, `Informativo`), grade técnica da máquina/peça e botões de **Atualizar** e **Copiar Link**.

---

### 2. Triagem de Solicitações (`/solicitacoes`)

Painel interno da equipe de Engenharia para gerenciar a fila de entrada:

* **Filtros e Busca:** Filtragem por status (`Pendente`, `Em Análise`, `Encaminhada`, `Ciência`, `Devolvida`, `Concluída`), setor, tipo de demanda e busca por protocolo, título, máquina ou referência.
* **Modal de Triagem:** Exibe todos os metadados (setor, coordenador/líder, modelo e referência da máquina, referência da peça, anexos e status do e-mail inicial).
* **Resiliência de E-mail (SMTP):** Caso o servidor de e-mail falhe no momento do envio, a solicitação é salva com segurança no banco, exibe o log técnico (`email_erro`) no modal e disponibiliza o botão **`Reenviar E-mails Iniciais`**.
* **Ações de Conversão:**
  * **Enviar para o Kanban:** Cria automaticamente um card em `kanban_tasks` já preenchido com setor, coordenador/líder, máquina e referência.
  * **Abrir Novo Gabarito / Alteração:** Redireciona para `/gabaritos` repassando `modelo_maquina`, `referencia_maquina`, `codigo_contabil` e `referencia_peca` pré-preenchidos.
  * **Registrar Ciência / Devolver / Concluir:** Atualiza o status, grava o parecer técnico (`observacao_engenharia`) e dispara notificação por e-mail ao solicitante (opcional).
* **Gestão de Catálogos:** Acesso direto no cabeçalho aos modais **`Setores & Lideranças`** (com botão para copiar o link `?setor=CODIGO` de cada setor) e **`Catálogo de Máquinas`**.

---

### 3. Kanban Operacional & Rotinas (`/kanban`)

* Quadro visual para organização das demandas diárias da engenharia por colunas de status (`backlog`, execução, revisão, concluído), prioridades, tags e responsáveis.
* Suporte a subtarefas, comentários, anexos e vínculo com solicitações de origem (`originId`).
* **Rotinas Periódicas:** Permite marcar tarefas recorrentes (`is_rotina`, `frequencia`, `proxima_execucao`) e registra cada execução na tabela `kanban_rotina_logs` com indicador de pontualidade (`no_prazo`).

---

### 4. Inventário de Gabaritos (`/gabaritos`)

* Controle completo dos dispositivos de solda, montagem e usinagem: referência única, nome, conjunto, referência do conjunto, tamanho, quantidade e miniaturas fotográficas (dispositivo e conjunto).
* **Seleção Múltipla Bidirecional (Modelo ↔ Código Contábil):** Permite vincular um ou vários modelos de máquina e códigos contábeis ao mesmo gabarito (`varchar(500)`), alimentados pela tabela `catalogo_modelos_contabeis` (gerenciável por modal próprio na tela).
* **Apontamento de Horas e Custos:** Controle de `horas_projeto`, `horas_cadastro`, `horas_montagem`, `horas_total`, custo de matéria-prima/transformação (`mp_custo_transformacao`) e valor total (`valor_total`).
* **Revisões e Histórico:** Registro de alterações e manutenções (`gabarito_alteracoes`, classificadas como `Manutenção` ou `Melhoria`) e linha do tempo de mudanças de status (`gabarito_historico`).
* **Atalhos Rápidos na Tabela:** Mudanças rápidas de status mantêm o usuário na listagem sem abrir o modal de gestão automaticamente.

---

### 5. Controle de Compras e OPs (`/compras`)

* Centraliza **Solicitações de Compra** (`controle_compras`: data da solicitação, OC gerada, setor destino, datas de envio/aprovação/recebimento) e **Ordens de Produção** (`ops_solicitadas`: lote, referência, descrição e status).
* **Alteração Rápida de Status:**
  * Dentro do modal, barra de pílulas **`ALTERAR STATUS RÁPIDO:`** (`Pendente`, `Aprovada`, `Comprada`, `Cancelada`) com autopreenchimento inteligente das datas de aprovação e recebimento da OC.
  * Na listagem, clique direto no badge de status abre um popover (desktop) ou Action Sheet (mobile) para atualizar em 1 clique sem abrir o modal de edição.

---

### 6. Melhorias de Processo (`/melhorias`) e Projetos (`/projetos`)

* **Melhorias de Processo (`melhorias_processo`):** Registra otimizações por setor recebedor, tipo de impacto (`Redução de Custo`, `Aumento de Produtividade`, `Segurança / Ergonomia`, `Qualidade`), status, custo de implementação, custo adicional e ganho estimado (mensal ou anual). Pode ser vinculada a um gabarito ou a múltiplos projetos (`melhorias_projetos`).
* **Projetos de Infraestrutura (`projetos_melhoria`):** Gestão de projetos de maior porte com controle de referência, miniatura, status, horas (projeto, cadastro, montagem), custo de material, mão de obra e valor imobilizado.

---

### 7. Indicadores & Fechamento Contábil (`/indicadores`)

* Painel analítico consolidando métricas de entregas, status de demandas, cumprimento de rotinas e ganhos de melhorias.
* **Fechamento Contábil Mensal:** Apura automaticamente os gabaritos e alterações concluídos dentro do mês de referência (`data_conclusao`), consolidando horas e valores por código contábil para envio ao setor financeiro/contabilidade.

---

## Catálogos Dinâmicos & Integridade de Dados

| Catálogo | Tabelas no Banco | Onde é usado | Regra Principal |
| :--- | :--- | :--- | :--- |
| **Setores & Lideranças** | `catalogo_setores`, `catalogo_lideres`, `catalogo_lider_setores` | `/solicitar` e `/solicitacoes` | Relacionamento **N:N** (1 coordenador pode coordenar vários setores sem duplicar cadastro). Soft-delete (`ativo = 0`) preserva histórico. |
| **Catálogo de Máquinas** | `catalogo_maquinas` | `/solicitar` e `/solicitacoes` | Armazena implementos de linha (ex.: *Vollverini*, *Linha V*, *Linha W*) e máquinas de produção com referências/TAGs únicas e vínculo opcional ao código contábil. |
| **Modelos & Códigos Contábeis** | `catalogo_modelos_contabeis` | `/gabaritos` e `/indicadores` | Exclusivo para o vínculo contábil de gabaritos e fechamento mensal, mantendo separação clara entre contabilidade e referências de chão de fábrica. |

---

## Arquitetura do Banco de Dados

O banco relacional (`engenharia`, MariaDB/MySQL com `utf8mb4_unicode_ci`) é composto pelas seguintes tabelas:

| Grupo | Tabelas | Finalidade |
| :--- | :--- | :--- |
| **Acesso** | `users` | Usuários internos da Engenharia de Processos, iniciais, cargo e hash de senha. |
| **Portal & Triagem** | `solicitacoes_entrada` | Chamados da fábrica, protocolo, dados da máquina, anexos (JSON), status, parecer técnico e log SMTP. |
| **Catálogos** | `catalogo_setores`, `catalogo_lideres`, `catalogo_lider_setores`, `catalogo_maquinas`, `catalogo_modelos_contabeis` | Dados mestres dinâmicos que garantem padronização e integridade referencial. |
| **Kanban** | `kanban_tasks`, `kanban_rotina_logs` | Cards operacionais, subtarefas/comentários/anexos (JSON) e log de execução de rotinas. |
| **Gabaritos** | `gabaritos`, `gabarito_alteracoes`, `gabarito_historico` | Inventário de dispositivos, revisões de manutenção/melhoria e histórico de status. |
| **Compras & OPs** | `controle_compras`, `ops_solicitadas` | Ciclo de compras/OCs e controle de lotes de OPs solicitadas. |
| **Melhorias & Projetos** | `melhorias_processo`, `projetos_melhoria`, `melhorias_projetos` | Melhorias contínuas, projetos de infraestrutura e relacionamento N:N entre ambos. |

---

## Mapa Resumido da API

### Rotas Públicas (sem autenticação — Portal `/solicitar`)
* `GET /api/public/setores-lideres` — Retorna setores ativos e lideranças ativas com seus vínculos N:N.
* `GET /api/public/maquinas` — Retorna máquinas/implementos ativos do `catalogo_maquinas`.
* `POST /api/public/solicitacoes` — Valida vínculo `(setor_id, lider_id)`, grava solicitação + anexos, gera protocolo e dispara e-mails SMTP.
* `GET /api/public/solicitacoes/consultar` — Consulta status, linha do tempo e retorno da engenharia por protocolo.

### Rotas Autenticadas (Equipe de Engenharia)
* **Triagem:** `GET /api/solicitacoes`, ações de triagem/atualização, reenvio de e-mail e `POST /api/solicitacoes/:id/converter-kanban`.
* **Catálogos:** CRUD completo (com soft-delete) em `/api/setores`, `/api/lideres`, `/api/maquinas` e `/api/catalogo-modelos`.
* **Módulos Internos:** Endpoints REST para `/api/kanban`, `/api/gabaritos` (incluindo alterações e histórico), `/api/compras`, `/api/ops`, `/api/melhorias`, `/api/projetos` e `/api/indicadores`.

---

## Experiência Mobile-First & Interface

* **Navegação Adaptativa:** Sidebar desktop convertida em drawer deslizante no mobile com cabeçalho fixo e bloqueio de rolagem de fundo.
* **Controles Touch:** Modais convertidos em **Bottom Sheets** arrastáveis e menus de status/ações convertidos em **Action Sheets** ancorados na base da tela.
* **Ergonomia:** Inputs com `font-size: 16px` no mobile (evitando zoom automático em iOS/Android), alvos de toque `>= 42px`, tabelas convertidas em cards verticais e zero scroll horizontal (`overflow-x: clip`).
* **Tema:** Suporte estruturado a variáveis CSS (`var(--...)`) para personalização visual consistente e persistência de preferências no `localStorage`.

---

## Estrutura de Pastas

```text
engenharia-sistem/
├── backend/
│   ├── config/
│   │   └── db.js                      # Pool de conexão com o MariaDB/MySQL
│   ├── services/                      # Serviços auxiliares (ex.: emailService.js para SMTP)
│   ├── uploads/                       # Armazenamento local de imagens e anexos
│   ├── schema-projetos-melhoria.sql   # Script SQL complementar do módulo de projetos
│   ├── server.js                      # Servidor Express/HTTP, rotas da API e regras de negócio
│   ├── .env                           # Variáveis de ambiente locais (não versionado)
│   └── package.json                   # Dependências do backend
├── public/
│   └── favicon.svg                    # Ícone da aplicação
├── src/
│   ├── components/                    # Sidebar, modais, calendário, selects, tabs, badges
│   ├── pages/                         # PortalSolicitacoes, Solicitacoes, Kanban, Gabaritos,
│   │                                  # Compras, MelhoriasProcesso, ProjetosMelhoria, Indicadores
│   ├── utils/                         # Utilitários (ex.: currency.ts)
│   ├── App.tsx                        # Roteamento principal (rotas públicas e privadas)
│   ├── main.tsx                       # Ponto de entrada do React
│   ├── index.css                      # Design system e estilos globais
│   └── mobile.css                     # Camada global de responsividade mobile-first
├── engenharia.sql                     # Dump completo da estrutura do banco de dados
├── index.html                         # Template HTML raiz (viewport mobile-ready)
├── vite.config.ts                     # Configuração do Vite
└── package.json                       # Dependências e scripts do frontend
```

---

## Tecnologias Utilizadas

### Frontend
* **React** & **TypeScript** — Interface reativa com tipagem estática.
* **Vite** — Servidor de desenvolvimento com HMR e build otimizado.
* **CSS Customizado** — Design system próprio responsivo sem dependência de frameworks pesados.
* **Oxlint** — Análise estática e padronização de código (`.oxlintrc.json`).

### Backend & Banco de Dados
* **Node.js** — Runtime da API REST.
* **MariaDB / MySQL** — Banco de dados relacional com chaves estrangeiras, índices e suporte a JSON.
* **Nodemailer (SMTP)** — Envio de e-mails transacionais em HTML com anexos.

---

## Pré-requisitos e Instalação

### Pré-requisitos
* [Node.js](https://nodejs.org/) v18 ou superior (`npm` incluso)
* Servidor **MariaDB** ou **MySQL** (ex.: XAMPP, WAMP ou instalação nativa)

### 1. Clonar o repositório
```bash
git clone https://github.com/gbsellback/engenharia-sistem.git
cd engenharia-sistem
```

### 2. Configurar o Banco de Dados
1. Crie o banco de dados `engenharia` (`utf8mb4_unicode_ci`) no MariaDB/MySQL.
2. Importe o arquivo `engenharia.sql` (via phpMyAdmin ou CLI).
3. Ajuste as credenciais de acesso em `backend/config/db.js` conforme o seu ambiente.

### 3. Iniciar o Backend
```bash
cd backend
npm install
node server.js
```

### 4. Iniciar o Frontend
Em um segundo terminal, na raiz do projeto:
```bash
npm install
npm run dev
```
> Para acessar pelo celular na mesma rede local, execute `npm run dev -- --host` e acesse pelo IP da máquina.

---

## Configuração de Variáveis de Ambiente (`.env`)

Crie o arquivo `backend/.env` para habilitar o envio de e-mails do **Portal de Solicitações**:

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

> **Notas importantes sobre SMTP:**
> * **Porta vs. Segurança:** Porta `587` utiliza `SMTP_SECURE=false` (STARTTLS); porta `465` utiliza `SMTP_SECURE=true` (SSL).
> * **Microsoft 365 / Exchange Online:** Tenants com *Basic Authentication* desabilitada (`535 5.7.139`) exigem liberação de SMTP AUTH pela TI ou integração via Microsoft Graph API (OAuth2). Para testes rápidos, contas Gmail com **Senha de App** funcionam imediatamente.
> * **Tolerância a Falhas:** Mesmo com o SMTP indisponível, o chamado é gravado normalmente no banco e pode ter o e-mail reenviado posteriormente pela tela `/solicitacoes`.
> * **Rede Local:** Em produção, altere `APP_PUBLIC_URL` para o IP ou domínio interno do servidor para que os links nos e-mails funcionem nos computadores da fábrica.

---

## Scripts Disponíveis

Executados na raiz do projeto (**Frontend**):

| Comando | Descrição |
| :--- | :--- |
| `npm run dev` | Inicia o servidor de desenvolvimento com hot-reload (Vite) |
| `npm run build` | Compila o TypeScript e gera o bundle otimizado para produção |
| `npm run preview` | Sobe um servidor local para validar o build de produção |

---

## Autor

Desenvolvido por [**Gabriel Ramires Berle**](https://github.com/gbsellback).