-- Recria a busca por texto (o que o drizzle/0002_busca.sql faz) em um banco NOVO e vazio, usado só pelo robô de testes.
-- No banco do site publicado isso já existe: NÃO rode lá.
create extension if not exists unaccent;
create or replace function public.imm_unaccent(text) returns text language sql immutable parallel safe as $$ select public.unaccent('public.unaccent'::regdictionary, $1) $$;
alter table questions add column if not exists search_tsv tsvector generated always as (to_tsvector('portuguese'::regconfig, public.imm_unaccent(coalesce(text,'') || ' ' || coalesce(options::text,'') || ' ' || coalesce(exam_label,'')))) stored;
alter table contexts  add column if not exists search_tsv tsvector generated always as (to_tsvector('portuguese'::regconfig, public.imm_unaccent(coalesce(text,'')))) stored;
create index if not exists questions_search_idx on questions using gin (search_tsv);
create index if not exists contexts_search_idx on contexts using gin (search_tsv);
