-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Tempo de geração: 27/11/2026 às 19:05
-- Versão do servidor: 10.4.32-MariaDB
-- Versão do PHP: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Banco de dados: `engenharia`
--
CREATE DATABASE IF NOT EXISTS `engenharia` DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `engenharia`;

-- --------------------------------------------------------

--
-- Estrutura para tabela `controle_compras`
--

DROP TABLE IF EXISTS `controle_compras`;
CREATE TABLE `controle_compras` (
  `id` int(11) NOT NULL,
  `data_solicitacao` date NOT NULL,
  `oc_enviada` varchar(50) DEFAULT NULL,
  `descricao` text NOT NULL,
  `setor_destino` varchar(100) DEFAULT NULL,
  `data_envio_aprovacao` date DEFAULT NULL,
  `data_aprovacao` date DEFAULT NULL,
  `data_oc_recebida` date DEFAULT NULL,
  `status` varchar(50) DEFAULT 'Pendente',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `oc_recebida` varchar(50) DEFAULT NULL,
  `data_conclusao` date DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `gabaritos`
--

DROP TABLE IF EXISTS `gabaritos`;
CREATE TABLE `gabaritos` (
  `id` int(11) NOT NULL,
  `referencia` varchar(100) NOT NULL,
  `nome` varchar(255) NOT NULL,
  `conjunto` varchar(255) NOT NULL,
  `ref_conjunto` varchar(100) DEFAULT NULL,
  `ref_maquina` varchar(100) DEFAULT NULL,
  `desc_maquina` varchar(255) DEFAULT NULL,
  `data_criacao` date NOT NULL,
  `status_atual` varchar(50) NOT NULL DEFAULT 'Projeto',
  `tamanho` varchar(20) DEFAULT 'M',
  `qtd` int(11) DEFAULT 1,
  `mp_custo_transformacao` decimal(10,2) DEFAULT 0.00,
  `horas` decimal(10,2) DEFAULT 0.00,
  `media_projeto_execucao` decimal(10,2) DEFAULT 0.00,
  `valor_total` decimal(10,2) DEFAULT 0.00,
  `miniatura_disp` varchar(500) DEFAULT NULL,
  `miniatura_conj` varchar(500) DEFAULT NULL,
  `custo_total_gabarito` decimal(10,2) DEFAULT 0.00,
  `horas_projeto` decimal(10,2) DEFAULT 0.00,
  `horas_cadastro` decimal(10,2) DEFAULT 0.00,
  `horas_execucao` decimal(10,2) DEFAULT 0.00,
  `hora_inicio_projeto` datetime DEFAULT NULL,
  `hora_fim_projeto` datetime DEFAULT NULL,
  `hora_inicio_cadastro` datetime DEFAULT NULL,
  `hora_fim_cadastro` datetime DEFAULT NULL,
  `data_conclusao` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `gabarito_alteracoes`
--

DROP TABLE IF EXISTS `gabarito_alteracoes`;
CREATE TABLE `gabarito_alteracoes` (
  `id` int(11) NOT NULL,
  `gabarito_id` int(11) NOT NULL,
  `revisao` varchar(20) NOT NULL,
  `motivo` text NOT NULL,
  `data_solicitacao` date NOT NULL,
  `status` varchar(50) DEFAULT 'Projeto',
  `horas` decimal(10,2) DEFAULT 0.00,
  `mp_custo_transformacao` decimal(10,2) DEFAULT 0.00,
  `custo_total_alteracao` decimal(10,2) DEFAULT 0.00,
  `tipo_classificacao` enum('Manutenção','Melhoria') DEFAULT 'Melhoria',
  `data_conclusao` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `gabarito_apontamentos_horas`
--

DROP TABLE IF EXISTS `gabarito_apontamentos_horas`;
CREATE TABLE `gabarito_apontamentos_horas` (
  `id` int(11) NOT NULL,
  `gabarito_id` int(11) DEFAULT NULL,
  `categoria` varchar(50) DEFAULT NULL,
  `data_apontamento` date DEFAULT NULL,
  `horas` decimal(10,2) DEFAULT NULL,
  `observacao` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `hora_inicio` time DEFAULT NULL,
  `hora_fim` time DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `gabarito_historico`
--

DROP TABLE IF EXISTS `gabarito_historico`;
CREATE TABLE `gabarito_historico` (
  `id` int(11) NOT NULL,
  `gabarito_id` int(11) NOT NULL,
  `status` varchar(50) NOT NULL,
  `data_mudanca` date NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `kanban_rotina_logs`
--

DROP TABLE IF EXISTS `kanban_rotina_logs`;
CREATE TABLE `kanban_rotina_logs` (
  `id` int(11) NOT NULL,
  `tarefa_id` varchar(100) NOT NULL,
  `usuario_id` varchar(100) DEFAULT NULL,
  `usuario_nome` varchar(255) DEFAULT NULL,
  `data_prevista` date NOT NULL,
  `data_execucao` datetime NOT NULL DEFAULT current_timestamp(),
  `no_prazo` tinyint(1) NOT NULL DEFAULT 1,
  `observacao` text DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `kanban_tasks`
--

DROP TABLE IF EXISTS `kanban_tasks`;
CREATE TABLE `kanban_tasks` (
  `id` varchar(50) NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `columnId` varchar(50) DEFAULT 'backlog',
  `priority` varchar(50) DEFAULT 'Média',
  `tag` varchar(50) DEFAULT 'Processo',
  `area` varchar(100) DEFAULT NULL,
  `assignees` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`assignees`)),
  `startDate` date DEFAULT NULL,
  `dueDate` date DEFAULT NULL,
  `subtasks` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`subtasks`)),
  `comments` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`comments`)),
  `attachments` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`attachments`)),
  `originId` varchar(100) DEFAULT NULL,
  `approved` tinyint(1) DEFAULT 0,
  `parentId` varchar(50) DEFAULT NULL,
  `is_rotina` tinyint(1) NOT NULL DEFAULT 0,
  `frequencia` varchar(32) DEFAULT NULL,
  `proxima_execucao` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `melhorias_processo`
--

DROP TABLE IF EXISTS `melhorias_processo`;
CREATE TABLE `melhorias_processo` (
  `id` int(11) NOT NULL,
  `setor_recebedor` varchar(150) NOT NULL,
  `titulo` varchar(150) NOT NULL,
  `descricao` text NOT NULL,
  `tem_projeto_vinculado` tinyint(1) DEFAULT 0,
  `gabarito_referencia` varchar(100) DEFAULT NULL,
  `periodicidade_impacto` enum('Anual','Mensal','Pontual') DEFAULT 'Anual',
  `tipo_impacto` enum('Redução de Custo','Aumento de Produtividade','Segurança / Ergonomia','Qualidade') DEFAULT 'Redução de Custo',
  `status` enum('Em Estudo','Em Andamento','Implementado','Cancelado') DEFAULT 'Em Estudo',
  `data_registro` date NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `custo_implementacao` decimal(15,2) DEFAULT 0.00,
  `ganho_estimado` decimal(15,2) DEFAULT 0.00,
  `periodicidade_ganho` varchar(20) DEFAULT 'Anual',
  `tipo_ativo_vinculado` varchar(32) NOT NULL DEFAULT 'nenhum',
  `gabarito_id` int(11) DEFAULT NULL,
  `projeto_melhoria_id` int(11) DEFAULT NULL,
  `data_conclusao` date DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `custo_adicional` decimal(15,2) NOT NULL DEFAULT 0.00
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `melhorias_projetos`
--

DROP TABLE IF EXISTS `melhorias_projetos`;
CREATE TABLE `melhorias_projetos` (
  `id` int(11) NOT NULL,
  `melhoria_id` int(11) NOT NULL,
  `projeto_melhoria_id` int(11) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `ops_solicitadas`
--

DROP TABLE IF EXISTS `ops_solicitadas`;
CREATE TABLE `ops_solicitadas` (
  `id` int(11) NOT NULL,
  `lote` varchar(50) NOT NULL,
  `descricao` text NOT NULL,
  `referencia` varchar(100) DEFAULT NULL,
  `data_solicitacao` date NOT NULL,
  `status` varchar(50) DEFAULT 'Pendente',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `data_conclusao` date DEFAULT NULL,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `projetos_melhoria`
--

DROP TABLE IF EXISTS `projetos_melhoria`;
CREATE TABLE `projetos_melhoria` (
  `id` int(11) NOT NULL,
  `referencia` varchar(100) NOT NULL,
  `titulo` varchar(255) NOT NULL,
  `descricao` text DEFAULT NULL,
  `foto_path` varchar(255) DEFAULT NULL,
  `custo_materiais` decimal(12,2) DEFAULT 0.00,
  `status` enum('Projeto','Fabricação','Concluído') DEFAULT 'Projeto',
  `melhoria_processo_id` int(11) DEFAULT NULL,
  `data_registro` datetime DEFAULT current_timestamp(),
  `data_atualizacao` datetime DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `data_criacao` date NOT NULL,
  `miniatura_url` varchar(1000) DEFAULT NULL,
  `status_atual` varchar(50) NOT NULL DEFAULT 'Projeto',
  `custo_material` decimal(15,2) NOT NULL DEFAULT 0.00,
  `horas` decimal(10,2) NOT NULL DEFAULT 0.00,
  `horas_projeto` decimal(10,2) NOT NULL DEFAULT 0.00,
  `horas_cadastro` decimal(10,2) NOT NULL DEFAULT 0.00,
  `horas_execucao` decimal(10,2) NOT NULL DEFAULT 0.00,
  `custo_mao_obra` decimal(15,2) NOT NULL DEFAULT 0.00,
  `valor_imobilizado` decimal(15,2) NOT NULL DEFAULT 0.00,
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  `data_conclusao` date DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `projetos_melhoria_apontamentos_horas`
--

DROP TABLE IF EXISTS `projetos_melhoria_apontamentos_horas`;
CREATE TABLE `projetos_melhoria_apontamentos_horas` (
  `id` int(11) NOT NULL,
  `projeto_melhoria_id` int(11) NOT NULL,
  `categoria` varchar(50) NOT NULL,
  `data_apontamento` date NOT NULL,
  `hora_inicio` time DEFAULT NULL,
  `hora_fim` time DEFAULT NULL,
  `horas` decimal(10,2) NOT NULL,
  `observacao` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

-- --------------------------------------------------------

--
-- Estrutura para tabela `users`
--

DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id` varchar(50) NOT NULL,
  `name` varchar(100) NOT NULL,
  `initials` varchar(10) NOT NULL,
  `avatarUrl` varchar(255) DEFAULT NULL,
  `password_hash` varchar(255) NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `role` varchar(100) DEFAULT 'Engenharia',
  `avatarColor` varchar(150) DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--
-- Índices para tabelas despejadas
--

--
-- Índices de tabela `controle_compras`
--
ALTER TABLE `controle_compras`
  ADD PRIMARY KEY (`id`);

--
-- Índices de tabela `gabaritos`
--
ALTER TABLE `gabaritos`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `referencia` (`referencia`);

--
-- Índices de tabela `gabarito_alteracoes`
--
ALTER TABLE `gabarito_alteracoes`
  ADD PRIMARY KEY (`id`),
  ADD KEY `gabarito_id` (`gabarito_id`);

--
-- Índices de tabela `gabarito_apontamentos_horas`
--
ALTER TABLE `gabarito_apontamentos_horas`
  ADD PRIMARY KEY (`id`);

--
-- Índices de tabela `gabarito_historico`
--
ALTER TABLE `gabarito_historico`
  ADD PRIMARY KEY (`id`),
  ADD KEY `gabarito_id` (`gabarito_id`);

--
-- Índices de tabela `kanban_rotina_logs`
--
ALTER TABLE `kanban_rotina_logs`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_rotina_log_tarefa` (`tarefa_id`),
  ADD KEY `idx_rotina_log_data` (`data_execucao`);

--
-- Índices de tabela `kanban_tasks`
--
ALTER TABLE `kanban_tasks`
  ADD PRIMARY KEY (`id`);

--
-- Índices de tabela `melhorias_processo`
--
ALTER TABLE `melhorias_processo`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_melhoria_projeto_infraestrutura` (`projeto_melhoria_id`);

--
-- Índices de tabela `melhorias_projetos`
--
ALTER TABLE `melhorias_projetos`
  ADD PRIMARY KEY (`id`),
  ADD UNIQUE KEY `uq_melhoria_projeto` (`melhoria_id`,`projeto_melhoria_id`),
  ADD KEY `idx_mp_melhoria` (`melhoria_id`),
  ADD KEY `idx_mp_projeto` (`projeto_melhoria_id`);

--
-- Índices de tabela `ops_solicitadas`
--
ALTER TABLE `ops_solicitadas`
  ADD PRIMARY KEY (`id`);

--
-- Índices de tabela `projetos_melhoria`
--
ALTER TABLE `projetos_melhoria`
  ADD PRIMARY KEY (`id`),
  ADD KEY `fk_projeto_melhoria_processo` (`melhoria_processo_id`);

--
-- Índices de tabela `projetos_melhoria_apontamentos_horas`
--
ALTER TABLE `projetos_melhoria_apontamentos_horas`
  ADD PRIMARY KEY (`id`),
  ADD KEY `idx_projeto_apontamento_data` (`projeto_melhoria_id`,`data_apontamento`,`id`);

--
-- Índices de tabela `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`id`);

--
-- AUTO_INCREMENT para tabelas despejadas
--

--
-- AUTO_INCREMENT de tabela `controle_compras`
--
ALTER TABLE `controle_compras`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `gabaritos`
--
ALTER TABLE `gabaritos`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `gabarito_alteracoes`
--
ALTER TABLE `gabarito_alteracoes`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `gabarito_apontamentos_horas`
--
ALTER TABLE `gabarito_apontamentos_horas`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `gabarito_historico`
--
ALTER TABLE `gabarito_historico`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `kanban_rotina_logs`
--
ALTER TABLE `kanban_rotina_logs`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `melhorias_processo`
--
ALTER TABLE `melhorias_processo`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `melhorias_projetos`
--
ALTER TABLE `melhorias_projetos`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `ops_solicitadas`
--
ALTER TABLE `ops_solicitadas`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `projetos_melhoria`
--
ALTER TABLE `projetos_melhoria`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT de tabela `projetos_melhoria_apontamentos_horas`
--
ALTER TABLE `projetos_melhoria_apontamentos_horas`
  MODIFY `id` int(11) NOT NULL AUTO_INCREMENT;

--
-- Restrições para tabelas despejadas
--

--
-- Restrições para tabelas `gabarito_alteracoes`
--
ALTER TABLE `gabarito_alteracoes`
  ADD CONSTRAINT `gabarito_alteracoes_ibfk_1` FOREIGN KEY (`gabarito_id`) REFERENCES `gabaritos` (`id`) ON DELETE CASCADE;

--
-- Restrições para tabelas `gabarito_historico`
--
ALTER TABLE `gabarito_historico`
  ADD CONSTRAINT `gabarito_historico_ibfk_1` FOREIGN KEY (`gabarito_id`) REFERENCES `gabaritos` (`id`) ON DELETE CASCADE;

--
-- Restrições para tabelas `melhorias_processo`
--
ALTER TABLE `melhorias_processo`
  ADD CONSTRAINT `fk_melhoria_projeto_infraestrutura` FOREIGN KEY (`projeto_melhoria_id`) REFERENCES `projetos_melhoria` (`id`) ON DELETE SET NULL;

--
-- Restrições para tabelas `projetos_melhoria`
--
ALTER TABLE `projetos_melhoria`
  ADD CONSTRAINT `fk_projeto_melhoria_processo` FOREIGN KEY (`melhoria_processo_id`) REFERENCES `melhorias_processo` (`id`) ON DELETE SET NULL;

--
-- Restrições para tabelas `projetos_melhoria_apontamentos_horas`
--
ALTER TABLE `projetos_melhoria_apontamentos_horas`
  ADD CONSTRAINT `fk_apontamento_projeto_melhoria` FOREIGN KEY (`projeto_melhoria_id`) REFERENCES `projetos_melhoria` (`id`) ON DELETE CASCADE;
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
