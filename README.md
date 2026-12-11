# Engenharia Sistem

> Sistema web full-stack desenvolvido para centralizar, padronizar e agilizar a rotina da **Engenharia de Processos**, reunindo gestão de demandas, gabaritos, compras, melhorias contínuas e indicadores de desempenho em uma única plataforma.

## Sumário

* [Visão Geral](#visão-geral)
* [Módulos do Sistema](#módulos-do-sistema)
* [Arquitetura e Estrutura de Pastas](#arquitetura-e-estrutura-de-pastas)
* [Tecnologias Utilizadas](#tecnologias-utilizadas)
* [Pré-requisitos](#pré-requisitos)
* [Como Executar o Projeto](#como-executar-o-projeto)
* [Scripts Disponíveis](#scripts-disponíveis)
* [Autor](#autor)

## Visão Geral

O **Engenharia Sistem** foi projetado para substituir planilhas dispersas e controles manuais por um fluxo integrado. A aplicação é dividida em duas camadas principais:

* **Frontend (SPA):** Interface responsiva construída em React + TypeScript, com componentes customizados de calendário (`AirbnbCalendar`), abas animadas (`SlidingTabs`), seletores (`FormCustomSelect`), badges de status (`StatusBadge`) e modais dedicados para compras e ordens de produção.
* **Backend (API REST):** Servidor Node.js (`backend/server.js`) responsável pelas regras de negócio, persistência em banco de dados relacional SQL e gerenciamento de uploads locais (`backend/uploads`).

## Módulos do Sistema

| Módulo | Tela | Descrição |
| ----- | ----- | ----- |
| **Kanban** | `src/pages/Kanban.tsx` | Gestão visual do fluxo de tarefas e demandas da engenharia organizadas por status. |
| **Gabaritos** | `src/pages/Gabaritos.tsx` | Cadastro, consulta, controle e anexo de imagens dos gabaritos utilizados nos processos fabris. |
| **Compras** | `src/pages/Compras.tsx` | Controle de solicitações e acompanhamento de compras ligadas à engenharia, com modais de cadastro e ordens. |
| **Melhorias de Processo** | `src/pages/MelhoriasProcesso.tsx` | Registro e acompanhamento de ajustes e otimizações pontuais no chão de fábrica. |
| **Projetos de Melhoria** | `src/pages/ProjetosMelhoria.tsx` | Gestão estruturada de projetos de melhoria contínua de maior escopo. |
| **Indicadores** | `src/pages/Indicadores.tsx` | Painel analítico para acompanhamento das métricas, metas e resultados da área. |

## Arquitetura e Estrutura de Pastas

```text
engenharia-sistem/
├── backend/
│   ├── config/
│   │   └── db.js                      # Configuração de conexão com o banco de dados
│   ├── uploads/                       # Armazenamento de imagens e anexos enviados
│   ├── schema-projetos-melhoria.sql   # Script SQL do módulo de projetos de melhoria
│   ├── server.js                      # Servidor HTTP, rotas da API e regras de negócio
│   └── package.json                   # Dependências do backend
├── public/
│   └── favicon.svg                    # Ícone da aplicação
├── src/
│   ├── components/                    # Componentes reutilizáveis (Sidebar, modais, calendário, selects, tabs)
│   ├── pages/                         # Telas principais do sistema
│   ├── utils/                         # Utilitários (ex.: formatação monetária em currency.ts)
│   ├── App.tsx                        # Estrutura principal e roteamento de telas
│   ├── main.tsx                       # Ponto de entrada do React
│   └── index.css                      # Estilos globais customizados
├── engenharia.sql                     # Dump/estrutura principal do banco de dados
├── index.html                         # Template HTML raiz
├── vite.config.ts                     # Configuração do Vite
└── package.json                       # Dependências e scripts do frontend
```

## Tecnologias Utilizadas

### Frontend

* **React** & **TypeScript** — Construção da interface com tipagem estática.
* **Vite** — Empacotador rápido para desenvolvimento e build de produção.
* **CSS Customizado** — Estilização dedicada em `src/index.css`.
* **Oxlint** — Análise estática e padronização de código (`.oxlintrc.json`).

### Backend & Banco de Dados

* **Node.js** — Runtime da API REST.
* **SQL (MySQL / MariaDB)** — Persistência relacional estruturada via `engenharia.sql` e `backend/schema-projetos-melhoria.sql`.

## Pré-requisitos

Antes de rodar o projeto localmente, certifique-se de ter instalado:

* [Node.js](https://nodejs.org/) (v18 ou superior recomendada)
* `npm` (instalado junto com o Node.js)
* Servidor de banco de dados SQL (ex.: MySQL ou MariaDB via XAMPP/WAMP ou instalação local)

## Como Executar o Projeto

### 1. Clonar o repositório

```bash
git clone https://github.com/gbsellback/engenharia-sistem.git
cd engenharia-sistem
```

### 2. Configurar o Banco de Dados

1. Crie um banco de dados no seu servidor SQL (ex.: `engenharia`).
2. Importe a estrutura principal executando o arquivo `engenharia.sql`.
3. Importe o complemento executando `backend/schema-projetos-melhoria.sql`.
4. Abra `backend/config/db.js` e ajuste o host, usuário, senha e nome do banco conforme o seu ambiente local.

### 3. Iniciar o Backend

```bash
cd backend
npm install
node server.js
```

> A API ficará disponível na porta configurada em `backend/server.js` (ex.: `http://localhost:3000` ou `http://localhost:3001`).

### 4. Iniciar o Frontend

Em um **segundo terminal**, na pasta raiz do projeto:

```bash
npm install
npm run dev
```

> Acesse a aplicação no navegador pelo endereço exibido pelo Vite (geralmente `http://localhost:5173`).

## Scripts Disponíveis

Executados na raiz do projeto (**Frontend**):

| Comando | Descrição |
| ----- | ----- |
| `npm run dev` | Inicia o servidor de desenvolvimento com hot-reload (Vite) |
| `npm run build` | Compila o TypeScript e gera o bundle otimizado para produção |
| `npm run preview` | Sobe um servidor local para testar o build de produção |

## Autor

Desenvolvido por [**Gabriel Ramires Berle**](https://github.com/gbsellback).
