import { sql, type SQL } from "drizzle-orm";

/**
 * Busca por texto das questões (Etapa 5b). Precisa do SQL drizzle/0002_busca.sql aplicado no Neon.
 * As colunas search_tsv NÃO estão no schema do Drizzle de propósito: assim `select()` não traz o tsvector
 * (grande e inútil para a tela) em toda consulta. Aqui elas são usadas só por nome, dentro de SQL.
 *
 * Aceita: várias palavras (todas precisam aparecer), "frase exata", -excluir, "ou". Ignora acento e maiúscula,
 * entende plural/conjugação (full-text em português) e também acha pedaço de palavra ("eletr").
 */
export const MAX_BUSCA = 200;
export const limparBusca = (q: string | null | undefined) => (q ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_BUSCA);

/** websearch_to_tsquery nunca dá erro de sintaxe, não importa o que a pessoa digite. */
const consulta = (q: string) => sql`websearch_to_tsquery('portuguese', public.imm_unaccent(${q}))`;

/** Escapa % _ \ para o ILIKE tratar o que a pessoa digitou como texto comum. */
export const padraoParcial = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;

/** Condição para o WHERE: casa com o enunciado/alternativas/prova da questão OU com o texto-base dela. */
export function condicaoBusca(q: string): SQL {
  const ts = consulta(q), pad = padraoParcial(q);
  return sql`(
    "questions"."search_tsv" @@ ${ts}
    OR public.imm_unaccent("questions"."text") ILIKE public.imm_unaccent(${pad})
    OR "questions"."context_id" IN (
      SELECT "id" FROM "contexts"
      WHERE "search_tsv" @@ ${ts} OR public.imm_unaccent("text") ILIKE public.imm_unaccent(${pad})
    )
  )`;
}

/** Para ORDER BY ... DESC: quanto mais a questão "é sobre" o que foi buscado, maior. */
export const relevanciaBusca = (q: string) => sql`ts_rank("questions"."search_tsv", ${consulta(q)})`;
