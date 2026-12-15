import "server-only";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireProfessor } from "@/lib/auth";
import { questionsByIds } from "@/lib/queries";
import { SITE_NOME } from "@/lib/site";
import { montarBlocos, type Documento } from "@/lib/documento";

/** A avaliação do professor logado, na ordem escolhida, já no modelo da exportação. null se não existir ou não for dele. */
export async function carregarAvaliacao(id: number): Promise<Documento | null> {
  const { userId } = await requireProfessor();
  if (!Number.isInteger(id)) return null;
  const [l] = await db.select().from(s.lists).where(and(eq(s.lists.id, id), eq(s.lists.userId, userId), inArray(s.lists.kind, ["lista", "prova"])));
  if (!l) return null;
  const ordem = await db.select({ q: s.listItems.questionId }).from(s.listItems).where(eq(s.listItems.listId, l.id)).orderBy(asc(s.listItems.position), asc(s.listItems.addedAt));
  const qs = await questionsByIds(ordem.map((o) => o.q));
  return {
    meta: { name: l.name, kind: l.kind, institution: l.institution, className: l.className, subjectName: l.subjectName, applyDate: l.applyDate, instructions: l.instructions, options: l.options },
    blocos: montarBlocos(qs, l.options),
  };
}

/** Texto da marca d'água: nome do site (+ endereço, se o site já tiver um fora do localhost). */
export function textoMarca(): string {
  const host = (process.env.NEXT_PUBLIC_SITE_URL ?? "").replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return host && !host.startsWith("localhost") && !host.startsWith("127.") ? `${SITE_NOME} · ${host}` : SITE_NOME;
}
