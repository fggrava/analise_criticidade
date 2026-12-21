CREATE TABLE IF NOT EXISTS avaliacoes (
 avaliacao_id text PRIMARY KEY, data_registro timestamptz NOT NULL DEFAULT now(),
 data_referencia date NOT NULL, tag text NOT NULL, equipamento text NOT NULL,
 area text NOT NULL, responsavel text NOT NULL, producao smallint NOT NULL,
 ssma smallint NOT NULL, qualidade smallint NOT NULL, complexidade smallint NOT NULL,
 confiabilidade smallint NOT NULL, impacto smallint NOT NULL, faixa text NOT NULL,
 risco smallint NOT NULL, criticidade text NOT NULL, prioridade text NOT NULL, origem text NOT NULL
);
