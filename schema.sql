CREATE TABLE IF NOT EXISTS avaliacoes (
 avaliacao_id text PRIMARY KEY, data_registro timestamptz NOT NULL DEFAULT now(),
 data_referencia date NOT NULL, tag text NOT NULL, equipamento text NOT NULL,
 area text NOT NULL, responsavel text NOT NULL, producao smallint NOT NULL,
 ssma smallint NOT NULL, qualidade smallint NOT NULL, complexidade smallint NOT NULL,
 confiabilidade smallint NOT NULL, impacto smallint NOT NULL, faixa text NOT NULL,
 risco smallint NOT NULL, criticidade text NOT NULL, prioridade text NOT NULL, origem text NOT NULL
);

CREATE TABLE IF NOT EXISTS equipamentos (
 tag text PRIMARY KEY, descricao text NOT NULL, local_instalacao text,
 codigo_abc text, linha text NOT NULL, descricao_local text, centro_custo text,
 status_sistema text, nova_criticidade char(1) CHECK(nova_criticidade IN ('A','B','C')),
 ultima_avaliacao timestamptz
);
CREATE OR REPLACE FUNCTION atualizar_equipamento() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO equipamentos(tag,descricao,linha,nova_criticidade,ultima_avaliacao)
 VALUES(upper(trim(NEW.tag)),NEW.equipamento,NEW.area,NEW.criticidade,NEW.data_registro)
 ON CONFLICT(tag) DO UPDATE SET nova_criticidade=excluded.nova_criticidade,
 ultima_avaliacao=excluded.ultima_avaliacao
 WHERE equipamentos.ultima_avaliacao IS NULL OR equipamentos.ultima_avaliacao<=excluded.ultima_avaliacao;
 RETURN NEW;
END $$;
CREATE OR REPLACE TRIGGER classificar AFTER INSERT ON avaliacoes
 FOR EACH ROW EXECUTE FUNCTION atualizar_equipamento();
INSERT INTO equipamentos(tag,descricao,linha,nova_criticidade,ultima_avaliacao)
 SELECT DISTINCT ON(upper(trim(tag))) upper(trim(tag)),equipamento,area,criticidade,data_registro
 FROM avaliacoes ORDER BY upper(trim(tag)),data_registro DESC
 ON CONFLICT DO NOTHING;

ALTER TABLE avaliacoes ADD COLUMN IF NOT EXISTS revisoes jsonb NOT NULL DEFAULT '[]'::jsonb;
CREATE OR REPLACE TRIGGER classificar AFTER INSERT OR UPDATE ON avaliacoes
 FOR EACH ROW EXECUTE FUNCTION atualizar_equipamento();
CREATE INDEX IF NOT EXISTS idx_avaliacao_tag_data ON avaliacoes(upper(trim(tag)),data_registro DESC,avaliacao_id DESC);
