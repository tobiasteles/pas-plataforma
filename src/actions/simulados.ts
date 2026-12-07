"use server";
import { and, eq, isNull } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { computeScore, gradeOne, normalize, type ItemType } from "@/lib/scoring";
import { searchQuestions } from "@/lib/queries";
import { limparRascunho } from "@/lib/simulado";

/** Cria um simulado: uma PROVA INTEIRA (examId) ou um sorteio por filtros. Limite de tempo opcional. Vai para a prova. */
export async function criarSimulado(fd: FormData) {
  const { userId } = await requireUser();
  const limite = Number(fd.get("limitMin") ?? 0);
  const timeLimitMin = Number.isInteger(limite) && limite >= 5 && limite <= 600 ? limite : null;
  const examId = Number(fd.get("examId") ?? 0) || undefined;
  let items: { id: string }[];
  let tituloPadrao = `Simulado ${new Date().toLocaleDateString("pt-BR")}`;
  if (examId) {
    const [ex] = await db.select().from(s.exams).where(eq(s.exams.id, examId));
    if (!ex) redirect("/simulados?erro=sem-questoes");
    tituloPadrao = ex.name;
    items = (await searchQuestions({ examId, order: "antigas", pageSize: 300 })).items; // a prova toda, na ordem em que foi aplicada
  } else {
    const count = Math.min(120, Math.max(5, Number(fd.get("count") ?? 20)));
    const stage = (String(fd.get("stage") ?? "") || undefined) as "PAS1" | "PAS2" | "PAS3" | undefined;
    const subject = String(fd.get("subject") ?? "") || undefined;
    const itemType = fd.getAll("itemType").map(String).filter((t) => "ABCD".includes(t)) as ItemType[];
    const listId = Number(fd.get("listId") ?? 0) || undefined;
    items = (await searchQuestions({ stage, subject, itemType: itemType.length ? itemType : undefined, listId, random: true, pageSize: count })).items;
  }
  if (!items.length) redirect("/simulados?erro=sem-questoes");
  const title = String(fd.get("title") ?? "").trim() || tituloPadrao;
  const [sim] = await db.insert(s.simulados).values({ userId, title, timeLimitMin }).returning();
  await db.insert(s.simuladoItems).values(items.map((q, i) => ({ simuladoId: sim.id, questionId: q.id, position: i })));
  redirect(`/simulados/${sim.id}`);
}

/** Guarda as respostas enquanto o aluno faz a prova (para não perder nada se fechar ou recarregar). Nunca guarda o gabarito. */
export async function salvarRascunho(simuladoId: number, dados: unknown): Promise<{ ok: true; salvoEm: string } | { ok: false; erro: string }> {
  const { userId } = await requireUser();
  const [sim] = await db.select().from(s.simulados).where(and(eq(s.simulados.id, Number(simuladoId)), eq(s.simulados.userId, userId)));
  if (!sim || sim.finishedAt) return { ok: false, erro: "Simulado indisponível." };
  const ids = (await db.select({ q: s.simuladoItems.questionId }).from(s.simuladoItems).where(eq(s.simuladoItems.simuladoId, sim.id))).map((x) => x.q);
  const limpo = limparRascunho(dados, new Set(ids));
  if (JSON.stringify(limpo).length > 600_000) return { ok: false, erro: "Rascunho grande demais." };
  await db.update(s.simulados).set({ draft: limpo }).where(and(eq(s.simulados.id, sim.id), isNull(s.simulados.finishedAt)));
  return { ok: true, salvoEm: limpo.salvoEm };
}

export type SimuladoSubmission = {
  simuladoId: number;
  answers: { questionId: string; answer: string | null; status: "certeza" | "duvida" | "branco"; timeSpentSec: number }[];
};

/** Corrige no servidor (o gabarito nunca vai ao navegador durante a prova). Só uma finalização vale: duas abas enviando juntas não duplicam. */
async function corrigir(simuladoId: number, userId: string, answers: SimuladoSubmission["answers"]) {
  const [sim] = await db.select().from(s.simulados).where(and(eq(s.simulados.id, simuladoId), eq(s.simulados.userId, userId)));
  if (!sim || sim.finishedAt) throw new Error("Simulado indisponível");
  const items = await db.select({ q: s.questions }).from(s.simuladoItems).innerJoin(s.questions, eq(s.questions.id, s.simuladoItems.questionId)).where(eq(s.simuladoItems.simuladoId, sim.id));
  const byId = new Map(items.map((i) => [i.q.id, i.q]));
  const graded = [];
  const rows: (typeof s.userAnswers.$inferInsert)[] = [];
  for (const q of byId.values()) {
    const a = answers.find((x) => x.questionId === q.id);
    const answer = q.itemType === "D" ? a?.answer?.trim() || null : normalize(q.itemType, a?.answer ?? null);
    const status: "certeza" | "duvida" | "branco" = answer ? (a?.status === "duvida" ? "duvida" : "certeza") : "branco";
    const g = gradeOne({ itemType: q.itemType, answer, correct: q.correctAnswer });
    graded.push({ itemType: q.itemType as ItemType, answer, correct: q.correctAnswer, status });
    const seg = Number(a?.timeSpentSec);
    rows.push({ userId, questionId: q.id, simuladoId: sim.id, answer, status, isCorrect: g.isCorrect, scoreDelta: g.delta, timeSpentSec: Number.isFinite(seg) ? Math.min(86_400, Math.max(0, Math.round(seg))) : 0 });
  }
  const result = computeScore(graded);
  // "reserva" o fim do simulado de uma vez só: se outra aba chegou primeiro, esta não passa
  const reservado = await db.update(s.simulados).set({ finishedAt: new Date(), result, draft: null }).where(and(eq(s.simulados.id, sim.id), isNull(s.simulados.finishedAt))).returning({ id: s.simulados.id });
  if (!reservado.length) throw new Error("Simulado indisponível");
  await db.insert(s.userAnswers).values(rows);
}

export async function finalizarSimulado(sub: SimuladoSubmission) {
  const { userId } = await requireUser();
  await corrigir(sub.simuladoId, userId, sub.answers);
  redirect(`/simulados/${sub.simuladoId}`);
}

/** O tempo acabou (ou o aluno só voltou depois): corrige com o que estava guardado no rascunho. */
export async function finalizarPeloRascunho(fd: FormData) {
  const { userId } = await requireUser();
  const id = Number(fd.get("simuladoId"));
  const [sim] = await db.select().from(s.simulados).where(and(eq(s.simulados.id, id), eq(s.simulados.userId, userId)));
  if (!sim) redirect("/simulados");
  if (!sim.finishedAt) {
    const d = sim.draft;
    const ids = (await db.select({ q: s.simuladoItems.questionId }).from(s.simuladoItems).where(eq(s.simuladoItems.simuladoId, sim.id))).map((x) => x.q);
    await corrigir(sim.id, userId, ids.map((q) => ({ questionId: q, answer: d?.respostas[q]?.answer ?? null, status: d?.respostas[q]?.status ?? "branco", timeSpentSec: d?.tempos[q] ?? 0 })));
  }
  redirect(`/simulados/${id}`);
}
