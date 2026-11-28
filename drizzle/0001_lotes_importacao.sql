-- Etapa 3: lotes de importação (rascunho) + colunas de revisão em questions.
-- Equivale a `npm run db:push`; use só se preferir rodar o SQL na mão (Neon > SQL Editor).
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "source" text;
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "confidence" real;
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "gabarito_status" text;
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "crop_image" text;
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "batch_id" integer;
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "reviewed_at" timestamp;
ALTER TABLE "questions" ADD COLUMN IF NOT EXISTS "reviewed_by" uuid;
DO $$ BEGIN ALTER TABLE "questions" ADD CONSTRAINT "questions_reviewed_by_users_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action; EXCEPTION WHEN duplicate_object THEN null; END $$;

CREATE TABLE IF NOT EXISTS "import_batches" (
	"id" serial PRIMARY KEY NOT NULL,
	"label" text NOT NULL,
	"exam_label" text NOT NULL,
	"stage" "stage" NOT NULL,
	"year" integer NOT NULL,
	"subprogram" text,
	"source_dir" text NOT NULL,
	"status" text DEFAULT 'rascunho' NOT NULL,
	"gabarito_status" text,
	"gabarito_aprovado" boolean DEFAULT false NOT NULL,
	"report" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"imported_at" timestamp,
	CONSTRAINT "import_batches_label_unique" UNIQUE("label")
);

CREATE TABLE IF NOT EXISTS "import_contexts" (
	"batch_id" integer NOT NULL,
	"context_id" text NOT NULL,
	"data" jsonb NOT NULL,
	CONSTRAINT "import_contexts_batch_id_context_id_pk" PRIMARY KEY("batch_id","context_id")
);

CREATE TABLE IF NOT EXISTS "import_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"batch_id" integer NOT NULL,
	"question_id" text NOT NULL,
	"position" integer NOT NULL,
	"status" text DEFAULT 'pendente' NOT NULL,
	"edited" boolean DEFAULT false NOT NULL,
	"data" jsonb NOT NULL,
	"original" jsonb NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);

ALTER TABLE "import_batches" ADD CONSTRAINT "import_batches_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "import_contexts" ADD CONSTRAINT "import_contexts_batch_id_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "import_items" ADD CONSTRAINT "import_items_batch_id_import_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."import_batches"("id") ON DELETE cascade ON UPDATE no action;
CREATE UNIQUE INDEX "import_items_batch_q" ON "import_items" USING btree ("batch_id","question_id");
CREATE INDEX "import_items_batch" ON "import_items" USING btree ("batch_id","position");
