"use server";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { requireProfessor } from "@/lib/auth";
import { proximaPosicao } from "@/lib/listas";
import { dataValida, ehTipo, mover, opcoesDoForm, texto } from "@/lib/avaliacao";

const TIPOS = ["lista", "prova"];

/** A avaliação precisa ser do professor logado (e ser lista/prova, não uma lista de estudo). */
async function minha(id: number, userId: string) {
  const [l] = await db.select().from(s.lists).where(and(eq(s.lists.id, id), eq(s.lists.userId, userId), inArray(s.lists.kind, TIPOS)));
  return l ?? null;
}

export async function criarAvaliacao(fd: FormData) {
  const { userId } = await requireProfessor();
  const name = texto(fd.get("name"), 120);
  if (!name) return;
  const kind = ehTipo(fd.get("kind")) ? String(fd.get("kind")) : "lista";
  const [l] = await db.insert(s.lists).values({
    userId, name, kind, className: texto(fd.get("className"), 60), subjectName: texto(fd.get("subjectName"), 60), applyDate: dataValida(fd.get("applyDate")),
  }).returning();
  redirect(`/professor/${l.id}`);
}

export async function salvarConfig(id: number, fd: FormData) {
  const { userId } = await requireProfessor();
  if (!(await minha(id, userId))) return;
  const name = texto(fd.get("name"), 120);
  if (!name) return;
  await db.update(s.lists).set({
    name, kind: ehTipo(fd.get("kind")) ? String(fd.get("kind")) : "lista", institution: texto(fd.get("institution"), 120),
    className: texto(fd.get("className"), 60), subjectName: texto(fd.get("subjectName"), 60), applyDate: dataValida(fd.get("applyDate")),
    instructions: texto(fd.get("instructions"), 2000), options: opcoesDoForm(fd),
  }).where(eq(s.lists.id, id));
  revalidatePath(`/professor/${id}`);
  revalidatePath("/professor");
}

export async function adicionarQuestao(id: number, questionId: string) {
  const { userId } = await requireProfessor();
  if (!(await minha(id, userId))) return;
  const [q] = await db.select({ id: s.questions.id }).from(s.questions).where(eq(s.questions.id, questionId));
  if (!q) return;
  await db.insert(s.listItems).values({ listId: id, questionId, position: await proximaPosicao(id) }).onConflictDoNothing();
  revalidatePath(`/professor/${id}`);
}

export async function removerQuestao(id: number, questionId: string) {
  const { userId } = await requireProfessor();
  if (!(await minha(id, userId))) return;
  await db.delete(s.listItems).where(and(eq(s.listItems.listId, id), eq(s.listItems.questionId, questionId)));
  revalidatePath(`/professor/${id}`);
}

/** Sobe ou desce uma questão e grava as posições 0..n-1 (também conserta listas antigas que estavam todas com 0). */
export async function moverQuestao(id: number, questionId: string, direcao: "cima" | "baixo") {
  const { userId } = await requireProfessor();
  if (!(await minha(id, userId))) return;
  const atual = (await db.select({ q: s.listItems.questionId }).from(s.listItems).where(eq(s.listItems.listId, id))
    .orderBy(asc(s.listItems.position), asc(s.listItems.addedAt))).map((r) => r.q);
  const nova = mover(atual, questionId, direcao);
  await Promise.all(nova.map((q, i) => db.update(s.listItems).set({ position: i }).where(and(eq(s.listItems.listId, id), eq(s.listItems.questionId, q), sql`${s.listItems.position} <> ${i}`))));
  revalidatePath(`/professor/${id}`);
}

export async function excluirAvaliacao(id: number) {
  const { userId } = await requireProfessor();
  if (await minha(id, userId)) await db.delete(s.lists).where(eq(s.lists.id, id));
  redirect("/professor");
}
