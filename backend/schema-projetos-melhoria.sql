CREATE TABLE IF NOT EXISTS projetos_melhoria (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  referencia VARCHAR(100) NOT NULL,
  titulo VARCHAR(255) NOT NULL,
  descricao TEXT,
  miniatura_url VARCHAR(1000),
  status_atual VARCHAR(50) NOT NULL DEFAULT 'Projeto',
  custo_material DECIMAL(15,2) NOT NULL DEFAULT 0,
  horas_projeto DECIMAL(10,2) NOT NULL DEFAULT 0,
  horas_cadastro DECIMAL(10,2) NOT NULL DEFAULT 0,
  horas_montagem DECIMAL(10,2) NOT NULL DEFAULT 0,
  horas_total DECIMAL(10,2) NOT NULL DEFAULT 0,
  custo_mao_obra DECIMAL(15,2) NOT NULL DEFAULT 0,
  valor_imobilizado DECIMAL(15,2) NOT NULL DEFAULT 0,
  data_criacao DATE NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_projetos_melhoria_referencia (referencia),
  INDEX idx_projetos_melhoria_status (status_atual)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS projetos_melhoria_apontamentos_horas (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  projeto_melhoria_id INT NOT NULL,
  categoria ENUM('Projeto','Cadastro','Montagem') NOT NULL,
  data_apontamento DATE NOT NULL,
  hora_inicio TIME,
  hora_fim TIME,
  horas DECIMAL(10,2) NOT NULL,
  observacao TEXT,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_projeto_apontamento_data (projeto_melhoria_id, data_apontamento, id),
  CONSTRAINT fk_apontamento_projeto_melhoria
    FOREIGN KEY (projeto_melhoria_id) REFERENCES projetos_melhoria(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS melhorias_projetos (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  melhoria_id INT NOT NULL,
  projeto_melhoria_id INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_melhoria_projeto (melhoria_id, projeto_melhoria_id),
  INDEX idx_mp_melhoria (melhoria_id),
  INDEX idx_mp_projeto (projeto_melhoria_id),
  CONSTRAINT fk_melhorias_projetos_melhoria
    FOREIGN KEY (melhoria_id) REFERENCES melhorias_processo(id) ON DELETE CASCADE,
  CONSTRAINT fk_melhorias_projetos_projeto
    FOREIGN KEY (projeto_melhoria_id) REFERENCES projetos_melhoria(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE melhorias_processo
  ADD COLUMN tipo_ativo_vinculado VARCHAR(32) NOT NULL DEFAULT 'nenhum',
  ADD COLUMN gabarito_id INT NULL,
  ADD COLUMN projeto_melhoria_id INT NULL,
  ADD CONSTRAINT fk_melhoria_projeto_infraestrutura
    FOREIGN KEY (projeto_melhoria_id) REFERENCES projetos_melhoria(id) ON DELETE SET NULL;

-- Garantir que múltiplos registros de melhoria possam compartilhar o mesmo setor_recebedor
-- (Execute caso a tabela legada possua UNIQUE KEY codigo_melhoria em setor_recebedor):
-- ALTER TABLE melhorias_processo DROP INDEX codigo_melhoria;
