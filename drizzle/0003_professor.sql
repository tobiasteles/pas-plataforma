-- Painel do professor (Fase 2): listas/provas com cabeçalho e opções, e ordem das questões.
-- Cole no Neon > SQL Editor ANTES de subir o código novo. Só adiciona (pode rodar mais de uma vez).
-- Não use `npm run db:push`: ele quer apagar as colunas search_tsv da busca (Etapa 5b).
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "kind" text NOT NULL DEFAULT 'estudo';
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "institution" text;
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "class_name" text;
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "subject_name" text;
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "apply_date" text;
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "instructions" text;
ALTER TABLE "lists" ADD COLUMN IF NOT EXISTS "options" jsonb NOT NULL DEFAULT '{"gabarito":true,"campoAluno":true,"mostrarFonte":true}'::jsonb;
ALTER TABLE "list_items" ADD COLUMN IF NOT EXISTS "position" integer NOT NULL DEFAULT 0;
