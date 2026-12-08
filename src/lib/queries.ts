import "server-only";
import { and, asc, desc, eq, exists, inArray, sql, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { condicaoBusca, limparBusca, relevanciaBusca } from "@/lib/busca";
import type { Linha } from "@/lib/desempenho";

export type QuestionFilters = {
  stage?: "PAS1" | "PAS2" | "PAS3";
  subject?: string;      // slug da disciplina
  topicId?: number;
  itemType?: ("A" | "B" | "C" | "D")[];
  workId?: number;
  year?: number;
  difficulty?: "facil" | "media" | "dificil";
  q?: string;
  /** Só vale com userId: filtra pelo que o aluno já fez. "erradas" = errou e ainda não acertou depois. */
  situacao?: "nao-resolvidas" | "erradas" | "certas" | "revisar";
  userId?: string;
  /** recentes (padrão sem busca), antigas, relevancia (padrão com busca) */
  order?: "recentes" | "antigas" | "relevancia";
  listId?: number;
  /** só os itens de uma prova (tabela exams) */
  examId?: number;
  /** só estes ids (ex.: as questões vencidas do caderno de erros); lista vazia = nenhuma */
  ids?: string[];
  page?: number;
  pageSize?: number;
  random?: boolean;
};

function where(f: QuestionFilters): SQL | undefined {
  const c: (SQL | undefined)[] = [];
  if (f.stage) c.push(eq(s.questions.stage, f.stage));
  if (f.year) c.push(eq(s.questions.year, f.year));
  if (f.difficulty) c.push(eq(s.questions.difficulty, f.difficulty));
  if (f.examId) c.push(eq(s.questions.examId, f.examId));
  if (f.ids) c.push(f.ids.length ? inArray(s.questions.id, f.ids) : sql`false`);
  if (f.itemType?.length) c.push(inArray(s.questions.itemType, f.itemType));
  const q = limparBusca(f.q);
  if (q) c.push(condicaoBusca(q));
  if (f.subject)
    c.push(exists(db.select({ x: sql`1` }).from(s.questionSubjects).innerJoin(s.subjects, eq(s.subjects.id, s.questionSubjects.subjectId))
      .where(and(eq(s.questionSubjects.questionId, s.questions.id), eq(s.subjects.slug, f.subject)))));
  if (f.topicId)
    c.push(exists(db.select({ x: sql`1` }).from(s.questionTopics)
      .where(and(eq(s.questionTopics.questionId, s.questions.id), eq(s.questionTopics.topicId, f.topicId)))));
  if (f.workId)
    c.push(exists(db.select({ x: sql`1` }).from(s.questionWorks)
      .where(and(eq(s.questionWorks.questionId, s.questions.id), eq(s.questionWorks.workId, f.workId)))));
  if (f.userId && f.situacao === "nao-resolvidas")
    c.push(sql`not exists (select 1 from user_answers ua where ua.user_id = ${f.userId} and ua.question_id = ${s.questions.id})`);
  if (f.userId && f.situacao === "certas")
    c.push(sql`exists (select 1 from user_answers ua where ua.user_id = ${f.userId} and ua.question_id = ${s.questions.id} and ua.is_correct = true)`);
  if (f.userId && f.situacao === "erradas")
    c.push(sql`exists (select 1 from user_answers ua where ua.user_id = ${f.userId} and ua.question_id = ${s.questions.id} and ua.is_correct = false
      and not exists (select 1 from user_answers ub where ub.user_id = ua.user_id and ub.question_id = ua.question_id and ub.is_correct = true and ub.created_at > ua.created_at))`);
  if (f.listId)
    c.push(exists(db.select({ x: sql`1` }).from(s.listItems)
      .where(and(eq(s.listItems.questionId, s.questions.id), eq(s.listItems.listId, f.listId)))));
  return and(...c);
}

/** Questões com contexto, disciplinas e obras, aplicando filtros dinâmicos. */
export async function searchQuestions(f: QuestionFilters) {
  const pageSize = f.pageSize ?? 20;
  const page = Math.max(1, f.page ?? 1);
  const w = where(f);
  const base = db.select({ q: s.questions, ctx: s.contexts }).from(s.questions).leftJoin(s.contexts, eq(s.contexts.id, s.questions.contextId)).where(w);
  const q = limparBusca(f.q);
  const ordem = [desc(s.questions.year), asc(s.questions.examLabel), asc(s.questions.language), asc(s.questions.number)];
  const maisAntigas = [asc(s.questions.year), asc(s.questions.examLabel), asc(s.questions.language), asc(s.questions.number)];
  // com texto de busca, o que mais combina vem primeiro (a menos que peçam outra ordem); empate: ordem normal
  const ordenacao = f.random ? [sql`random()`]
    : f.order === "antigas" ? maisAntigas
    : f.order === "recentes" ? ordem
    : q ? [desc(relevanciaBusca(q)), ...ordem] : ordem;
  const rows = await base.orderBy(...ordenacao)
    .limit(pageSize).offset((page - 1) * pageSize);
  const [{ count }] = await db.select({ count: sql<number>`count(*)::int` }).from(s.questions).leftJoin(s.contexts, eq(s.contexts.id, s.questions.contextId)).where(w);
  return { items: await hydrate(rows), total: count, page, pageSize };
}

export async function questionsByIds(ids: string[]) {
  if (!ids.length) return [];
  const rows = await db.select({ q: s.questions, ctx: s.contexts }).from(s.questions).leftJoin(s.contexts, eq(s.contexts.id, s.questions.contextId)).where(inArray(s.questions.id, ids));
  const h = await hydrate(rows);
  return ids.map((id) => h.find((x) => x.id === id)).filter(Boolean) as typeof h;
}

async function hydrate(rows: { q: typeof s.questions.$inferSelect; ctx: typeof s.contexts.$inferSelect | null }[]) {
  const ids = rows.map((r) => r.q.id);
  if (!ids.length) return [];
  const [subs, wks] = await Promise.all([
    db.select({ qid: s.questionSubjects.questionId, name: s.subjects.name, slug: s.subjects.slug }).from(s.questionSubjects)
      .innerJoin(s.subjects, eq(s.subjects.id, s.questionSubjects.subjectId)).where(inArray(s.questionSubjects.questionId, ids)),
    db.select({ qid: s.questionWorks.questionId, id: s.works.id, title: s.works.title }).from(s.questionWorks)
      .innerJoin(s.works, eq(s.works.id, s.questionWorks.workId)).where(inArray(s.questionWorks.questionId, ids)),
  ]);
  return rows.map(({ q, ctx }) => ({
    ...q,
    contextText: ctx?.text ?? "",
    contextImages: ctx?.images ?? [],
    subjects: subs.filter((x) => x.qid === q.id).map(({ name, slug }) => ({ name, slug })),
    works: wks.filter((x) => x.qid === q.id).map(({ id, title }) => ({ id, title })),
  }));
}
export type QuestionView = Awaited<ReturnType<typeof hydrate>>[number];

/** Remove o gabarito antes de mandar a questão ao navegador (modo prova). */
export function hideKey(q: QuestionView): QuestionView {
  return { ...q, correctAnswer: null, explanation: null };
}

export const listSubjects = () => db.select().from(s.subjects).orderBy(asc(s.subjects.name));
/** Anos que realmente têm questões (o filtro de Ano não precisa mais ser editado a cada prova nova). */
export const listYears = async () => (await db.selectDistinct({ year: s.questions.year }).from(s.questions).orderBy(desc(s.questions.year))).map((r) => r.year);
/** Todas as respostas do aluno, da mais antiga para a mais nova (base do caderno de erros). */
export const respostasDoAluno = (userId: string) =>
  db.select({ questionId: s.userAnswers.questionId, isCorrect: s.userAnswers.isCorrect, status: s.userAnswers.status, createdAt: s.userAnswers.createdAt })
    .from(s.userAnswers).where(eq(s.userAnswers.userId, userId)).orderBy(asc(s.userAnswers.createdAt));

/** Provas que têm questões, com a contagem (para a página /provas e o sitemap). */
export const listProvas = () =>
  db.select({ id: s.exams.id, name: s.exams.name, year: s.exams.year, stage: s.exams.stage, total: sql<number>`count(${s.questions.id})::int` })
    .from(s.exams).innerJoin(s.questions, eq(s.questions.examId, s.exams.id))
    .groupBy(s.exams.id).orderBy(desc(s.exams.year), asc(s.exams.stage), asc(s.exams.name));

/** Quantas questões de cada disciplina tem uma prova. */
export const disciplinasDaProva = (examId: number) =>
  db.select({ nome: s.subjects.name, slug: s.subjects.slug, n: sql<number>`count(*)::int` })
    .from(s.questions).innerJoin(s.questionSubjects, eq(s.questionSubjects.questionId, s.questions.id)).innerJoin(s.subjects, eq(s.subjects.id, s.questionSubjects.subjectId))
    .where(eq(s.questions.examId, examId)).groupBy(s.subjects.id).orderBy(desc(sql`count(*)`), asc(s.subjects.name));

export const listWorks = () => db.select().from(s.works).orderBy(asc(s.works.stage), asc(s.works.type), asc(s.works.title));

export async function userStats(userId: string) {
  const rows = await db.select().from(s.userAnswers).where(eq(s.userAnswers.userId, userId));
  const graded = rows.filter((r) => r.isCorrect !== null);
  return {
    answered: rows.length,
    correct: graded.filter((r) => r.isCorrect).length,
    graded: graded.length,
    timeSec: rows.reduce((t, r) => t + r.timeSpentSec, 0),
  };
}

/** Respostas do aluno com o contexto de cada questão (ano, etapa, tipo, disciplinas, tópicos e obras), para a página de desempenho. */
export async function linhasDeDesempenho(userId: string): Promise<Linha[]> {
  const base = await db.select({ questionId: s.userAnswers.questionId, isCorrect: s.userAnswers.isCorrect, createdAt: s.userAnswers.createdAt, seg: s.userAnswers.timeSpentSec, year: s.questions.year, stage: s.questions.stage, itemType: s.questions.itemType })
    .from(s.userAnswers).innerJoin(s.questions, eq(s.questions.id, s.userAnswers.questionId)).where(eq(s.userAnswers.userId, userId)).orderBy(asc(s.userAnswers.createdAt));
  if (!base.length) return [];
  const [subs, tops, obras] = await Promise.all([
    db.selectDistinct({ questionId: s.userAnswers.questionId, nome: s.subjects.name, slug: s.subjects.slug }).from(s.userAnswers)
      .innerJoin(s.questionSubjects, eq(s.questionSubjects.questionId, s.userAnswers.questionId)).innerJoin(s.subjects, eq(s.subjects.id, s.questionSubjects.subjectId)).where(eq(s.userAnswers.userId, userId)),
    db.selectDistinct({ questionId: s.userAnswers.questionId, id: s.topics.id, nome: s.topics.name }).from(s.userAnswers)
      .innerJoin(s.questionTopics, eq(s.questionTopics.questionId, s.userAnswers.questionId)).innerJoin(s.topics, eq(s.topics.id, s.questionTopics.topicId)).where(eq(s.userAnswers.userId, userId)),
    db.selectDistinct({ questionId: s.userAnswers.questionId, id: s.works.id, titulo: s.works.title }).from(s.userAnswers)
      .innerJoin(s.questionWorks, eq(s.questionWorks.questionId, s.userAnswers.questionId)).innerJoin(s.works, eq(s.works.id, s.questionWorks.workId)).where(eq(s.userAnswers.userId, userId)),
  ]);
  const por = <T extends { questionId: string }>(l: T[]) => { const m = new Map<string, T[]>(); for (const x of l) { const a = m.get(x.questionId); if (a) a.push(x); else m.set(x.questionId, [x]); } return m; };
  const ms = por(subs), mt = por(tops), mo = por(obras);
  return base.map((r) => ({ ...r, disciplinas: (ms.get(r.questionId) ?? []).map(({ nome, slug }) => ({ nome, slug })), topicos: (mt.get(r.questionId) ?? []).map(({ id, nome }) => ({ id, nome })), obras: (mo.get(r.questionId) ?? []).map(({ id, titulo }) => ({ id, titulo })) }));
}
