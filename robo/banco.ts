/** Dados de teste no banco: pessoas por papel, login por cookie, avaliações/listas e limpeza. Só mexe no que tem o prefixo "robo.". */
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { and, asc, eq, like, sql } from "drizzle-orm";
import { db, schema as s } from "../src/db";
import { email, nomeDe, PREFIXO, DOMINIO, SENHA, RUN } from "./config";

/** Repete a consulta se a conexão com o banco tiver caído (acontece depois de minutos parada, enquanto o navegador trabalha). */
export async function tentar<T>(fn: () => Promise<T>, vezes = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try { return await fn(); }
    catch (e) { if (i >= vezes || !/fetch failed|ECONNRESET|socket|terminated|timeout/i.test(String(e instanceof Error ? e.message : e))) throw e; await new Promise((ok) => setTimeout(ok, 1000 * i)); }
  }
}
export type Papel = "student" | "professor" | "admin";
export type Pessoa = { id: string; email: string; nome: string; papel: Papel; cookie: string };

/** Assina o mesmo cookie de sessão que o site cria no login (precisa do mesmo AUTH_SECRET do .env.local). */
export async function cookieDe(userId: string, role: Papel, name: string) {
  const key = new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-inseguro");
  const token = await new SignJWT({ userId, role, name }).setProtectedHeader({ alg: "HS256" }).setExpirationTime("3h").sign(key);
  return { name: "session", value: token };
}
export const criarPessoa = (...a: Parameters<typeof _criarPessoa>) => tentar(() => _criarPessoa(...a));
async function _criarPessoa(papel: Papel, rotulo: string): Promise<Pessoa> {
  const [u] = await db.insert(s.users).values({ name: nomeDe(rotulo), email: email(rotulo), passwordHash: await bcrypt.hash(SENHA, 4), role: papel }).returning();
  const c = await cookieDe(u.id, papel, u.name);
  return { id: u.id, email: u.email, nome: u.name, papel, cookie: `${c.name}=${c.value}` };
}
export const pessoaExistente = (...a: Parameters<typeof _pessoaExistente>) => tentar(() => _pessoaExistente(...a));
async function _pessoaExistente(rotulo: string, papel: Papel): Promise<Pessoa> {
  const [u] = await db.select().from(s.users).where(eq(s.users.email, email(rotulo)));
  const c = await cookieDe(u.id, papel, u.name);
  return { id: u.id, email: u.email, nome: u.name, papel, cookie: `${c.name}=${c.value}` };
}

/** Até 2 questões de cada tipo (A–D), para ter variedade; vazio se o banco não tem questões. */
export const questoesDeExemplo = (...a: Parameters<typeof _questoesDeExemplo>) => tentar(() => _questoesDeExemplo(...a));
async function _questoesDeExemplo(max = 8): Promise<{ id: string; itemType: "A" | "B" | "C" | "D"; stage: "PAS1" | "PAS2" | "PAS3" }[]> {
  const rows = await db.select({ id: s.questions.id, itemType: s.questions.itemType, stage: s.questions.stage }).from(s.questions).orderBy(sql`random()`).limit(400);
  const cont: Record<string, number> = {};
  const out = rows.filter((r) => (cont[r.itemType] = (cont[r.itemType] ?? 0) + 1) <= 2);
  return out.slice(0, max);
}
export const criarListaDe = (...a: Parameters<typeof _criarListaDe>) => tentar(() => _criarListaDe(...a));
async function _criarListaDe(userId: string, name: string, kind: "estudo" | "lista" | "prova", questionIds: string[], extra: Partial<typeof s.lists.$inferInsert> = {}) {
  const [l] = await db.insert(s.lists).values({ userId, name, kind, ...extra }).returning();
  if (questionIds.length) await db.insert(s.listItems).values(questionIds.map((questionId, i) => ({ listId: l.id, questionId, position: i })));
  return l;
}
const _ordemDaLista = async (listId: number) =>
  (await db.select({ q: s.listItems.questionId }).from(s.listItems).where(eq(s.listItems.listId, listId)).orderBy(asc(s.listItems.position), asc(s.listItems.addedAt))).map((r) => r.q);
const _respostasDe = async (userId: string, questionId?: string) =>
  (await db.select({ n: sql<number>`count(*)::int` }).from(s.userAnswers).where(questionId ? and(eq(s.userAnswers.userId, userId), eq(s.userAnswers.questionId, questionId)) : eq(s.userAnswers.userId, userId)))[0].n;

/** Ids de exemplo para páginas com endereço próprio (prova, obra, questão...). Qualquer um pode vir null se o banco não tem. */
export const idsDeExemplo = (...a: Parameters<typeof _idsDeExemplo>) => tentar(() => _idsDeExemplo(...a));
async function _idsDeExemplo() {
  const [q] = await db.select({ id: s.questions.id }).from(s.questions).limit(1);
  const [w] = await db.select({ id: s.works.id }).from(s.works).limit(1);
  const [e] = await db.select({ id: s.exams.id }).from(s.exams).limit(1);
  return { questao: q?.id ?? null, obra: w?.id ?? null, prova: e?.id ?? null };
}

/** Apaga só as contas de teste (e, em cascata, listas, respostas e simulados delas). Devolve o que sobrou. */
export const limparTudo = (...a: Parameters<typeof _limparTudo>) => tentar(() => _limparTudo(...a));
async function _limparTudo(): Promise<{ apagadas: number; sobraram: number }> {
  const alvo = and(like(s.users.email, `${PREFIXO}%@${DOMINIO}`), like(s.users.name, "ROBO %"));
  const apagadas = (await db.delete(s.users).where(alvo).returning({ id: s.users.id })).length;
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(s.users).where(alvo);
  return { apagadas, sobraram: r.n };
}
export { RUN };

/** Pessoa de teste desta rodada: reaproveita se a camada de rotas já criou, senão cria. */
export const garantirPessoa = (...a: Parameters<typeof _garantirPessoa>) => tentar(() => _garantirPessoa(...a));
async function _garantirPessoa(papel: Papel, rotulo: string): Promise<Pessoa> {
  const [u] = await db.select({ id: s.users.id }).from(s.users).where(eq(s.users.email, email(rotulo)));
  return u ? pessoaExistente(rotulo, papel) : criarPessoa(papel, rotulo);
}
const _listaDoBanco = async (id: number) => (await db.select().from(s.lists).where(eq(s.lists.id, id)))[0] ?? null;
const _usuariosComEmail = async (e: string) => (await db.select({ n: sql<number>`count(*)::int` }).from(s.users).where(eq(s.users.email, e)))[0].n;

export const ordemDaLista = (...a: Parameters<typeof _ordemDaLista>) => tentar(() => _ordemDaLista(...a));

export const respostasDe = (...a: Parameters<typeof _respostasDe>) => tentar(() => _respostasDe(...a));

export const listaDoBanco = (...a: Parameters<typeof _listaDoBanco>) => tentar(() => _listaDoBanco(...a));

export const usuariosComEmail = (...a: Parameters<typeof _usuariosComEmail>) => tentar(() => _usuariosComEmail(...a));
