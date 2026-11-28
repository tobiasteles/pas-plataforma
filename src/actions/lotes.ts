"use server";
import fs from "node:fs/promises";
import path from "node:path";
import { and, eq, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { sincronizarProvas } from "@/lib/provas";
import { alertasDe, LINGUA_NOME, respostaValida, TIPO_ITEM, type Draft } from "@/lib/lotes";

export type Estado = { ok?: string; error?: string } | undefined;

const slug = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const chunks = <T,>(a: T[], n = 100) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
const importDir = () => path.resolve(process.env.IMPORT_DIR ?? path.join(process.cwd(), "extrator", "SAIDA"));

/** Lê uma pasta da saída do extrator (nunca sai de IMPORT_DIR). */
function pastaSegura(nome: string) {
  const base = importDir();
  const p = path.resolve(base, nome);
  if (!p.startsWith(base + path.sep) || nome.includes("..")) throw new Error("Pasta inválida.");
  return p;
}

/** Cria (ou atualiza) um lote a partir de SAIDA/<prova>/prova.json. Nada vira público aqui. */
export async function criarLote(fd: FormData) {
  const sess = await requireAdmin();
  const nome = String(fd.get("pasta") ?? "");
  const dir = pastaSegura(nome);
  let prova: { meta: any; contextos: any[]; questoes: Draft[] };
  try { prova = JSON.parse(await fs.readFile(path.join(dir, "prova.json"), "utf-8")); }
  catch { redirect(`/admin/lotes?erro=${encodeURIComponent(`Não achei ${nome}/prova.json. Rode o extrator antes (python processar_pasta.py ...).`)}`); }
  let rel: Record<string, unknown> = {};
  try { rel = JSON.parse(await fs.readFile(path.join(dir, "relatorio.json"), "utf-8")); } catch { /* opcional */ }
  const meta = prova.meta;
  const q0 = prova.questoes[0];
  if (!q0) redirect(`/admin/lotes?erro=${encodeURIComponent("Esse lote não tem nenhuma questão.")}`);
  const examLabel = (q0 as unknown as { prova: string }).prova;
  const gabStatus = (rel as { gabarito?: { status?: string | null } | null }).gabarito?.status ?? null;
  const [batch] = await db.insert(s.importBatches).values({
    label: meta.id_prova, examLabel, stage: q0.etapa, year: meta.ano, subprogram: meta.subprograma ? String(meta.subprograma) : null,
    sourceDir: nome, gabaritoStatus: gabStatus, report: rel, createdBy: sess.userId,
  }).onConflictDoUpdate({ target: s.importBatches.label, set: { sourceDir: nome, report: rel, gabaritoStatus: gabStatus } }).returning();

  for (const c of prova.contextos ?? []) {
    await db.insert(s.importContexts).values({ batchId: batch.id, contextId: c.id, data: { text: c.text, images: c.images ?? [], crop_image: c.crop_image ?? null } })
      .onConflictDoUpdate({ target: [s.importContexts.batchId, s.importContexts.contextId], set: { data: { text: c.text, images: c.images ?? [], crop_image: c.crop_image ?? null } } });
  }
  // reenviar o lote: o que você já mexeu (editado/aprovado/rejeitado) NÃO é sobrescrito
  const existentes = await db.select({ q: s.importItems.questionId, status: s.importItems.status, edited: s.importItems.edited }).from(s.importItems).where(eq(s.importItems.batchId, batch.id));
  const protegidos = new Set(existentes.filter((e) => e.edited || e.status !== "pendente").map((e) => e.q));
  let novos = 0, atualizados = 0;
  for (const [i, q] of prova.questoes.entries()) {
    if (protegidos.has(q.id)) continue;
    const ja = existentes.some((e) => e.q === q.id);
    await db.insert(s.importItems).values({ batchId: batch.id, questionId: q.id, position: i, data: q, original: q })
      .onConflictDoUpdate({ target: [s.importItems.batchId, s.importItems.questionId], set: { data: q, original: q, position: i, updatedAt: new Date() } });
    ja ? atualizados++ : novos++;
  }
  revalidatePath("/admin/lotes");
  redirect(`/admin/lotes/${batch.id}?msg=${encodeURIComponent(`Lote criado: ${novos} novas, ${atualizados} atualizadas, ${protegidos.size} preservadas (você já tinha mexido).`)}`);
}

type Patch = { enunciado?: string; tipo?: Draft["tipo"]; opcoes?: Draft["opcoes"]; gabarito?: string | null; disciplina_principal?: string | null; disciplinas?: string[]; imagens?: string[]; };

/** Edita uma questão do rascunho. Marca como "editada" (reenviar o lote não desfaz). */
export async function salvarItem(itemId: number, patch: Patch): Promise<Estado> {
  await requireAdmin();
  const [it] = await db.select().from(s.importItems).where(eq(s.importItems.id, itemId));
  if (!it) return { error: "Questão não encontrada." };
  const d = { ...(it.data as Draft) };
  if (patch.tipo) { d.tipo = patch.tipo; d.tipo_origem = "manual"; }
  if (patch.enunciado !== undefined) d.enunciado = patch.enunciado.trim();
  if (patch.opcoes) {
    if (patch.opcoes.some((o) => !o.texto.trim())) return { error: "Há alternativa vazia." };
    d.opcoes = patch.opcoes.map((o) => ({ letra: o.letra, texto: o.texto.trim() }));
  }
  if (patch.imagens) d.imagens = patch.imagens;
  if (patch.gabarito !== undefined) {
    const g = patch.gabarito ? patch.gabarito.trim().toUpperCase() : null;
    const erro = respostaValida(d.tipo, g);
    if (erro) return { error: erro };
    d.gabarito = g;
    if (g) { d.gabarito_obs = null; if (!d.status_gabarito || d.status_gabarito === "anulado") d.status_gabarito = "definitivo"; }
  }
  if (patch.disciplina_principal !== undefined || patch.disciplinas) {
    const prin = patch.disciplina_principal ?? d.disciplina_principal ?? null;
    const sec = (patch.disciplinas ?? d.disciplinas ?? []).filter((n) => n && n !== prin).slice(0, 2);
    d.disciplina_principal = prin; d.disciplinas = prin ? [prin, ...sec] : sec;
    d.origem_disciplina = "manual"; d.precisa_revisar_disciplina = false; d.confianca = 1; d.motivo = "corrigida à mão";
  }
  if (d.tipo === "multipla_escolha" && d.opcoes.length === 4 && d.motivos_revisao?.length)
    d.motivos_revisao = d.motivos_revisao.filter((m) => !/alternativas n[ãa]o encontradas|alternativa vazia/.test(m));
  d.revisar = false; // você olhou e salvou: sai do filtro "só com alerta" (os alertas automáticos de gabarito/disciplina continuam valendo)
  await db.update(s.importItems).set({ data: d, edited: true, updatedAt: new Date() }).where(eq(s.importItems.id, itemId));
  revalidatePath(`/admin/lotes/${it.batchId}`);
  return { ok: "Salvo." };
}

export async function desfazerItem(itemId: number): Promise<Estado> {
  await requireAdmin();
  const [it] = await db.select().from(s.importItems).where(eq(s.importItems.id, itemId));
  if (!it) return { error: "Questão não encontrada." };
  await db.update(s.importItems).set({ data: it.original, edited: false, status: "pendente", updatedAt: new Date() }).where(eq(s.importItems.id, itemId));
  revalidatePath(`/admin/lotes/${it.batchId}`);
  return { ok: "Voltou ao que o extrator tinha lido." };
}

export async function definirStatus(batchId: number, ids: number[], status: "pendente" | "aprovada" | "rejeitada"): Promise<Estado> {
  await requireAdmin();
  if (!ids.length) return { error: "Nenhuma questão selecionada." };
  await db.update(s.importItems).set({ status, updatedAt: new Date() })
    .where(and(eq(s.importItems.batchId, batchId), inArray(s.importItems.id, ids), sql`${s.importItems.status} <> 'importada'`));
  revalidatePath(`/admin/lotes/${batchId}`);
  return { ok: `${ids.length} questão(ões) marcada(s) como ${status}.` };
}

export async function aprovarSemAlerta(batchId: number): Promise<Estado> {
  await requireAdmin();
  const rows = await db.select().from(s.importItems).where(and(eq(s.importItems.batchId, batchId), eq(s.importItems.status, "pendente")));
  const ok = rows.filter((r) => alertasDe(r.data as Draft).length === 0).map((r) => r.id);
  if (!ok.length) return { error: "Nenhuma questão pendente está sem alerta." };
  return definirStatus(batchId, ok, "aprovada");
}

/** Muda a disciplina principal de várias questões de uma vez (fica como "manual"). */
export async function definirDisciplinaLote(batchId: number, ids: number[], disciplina: string): Promise<Estado> {
  await requireAdmin();
  if (!ids.length || !disciplina) return { error: "Escolha questões e uma disciplina." };
  const rows = await db.select().from(s.importItems).where(and(eq(s.importItems.batchId, batchId), inArray(s.importItems.id, ids)));
  for (const r of rows) {
    const d = { ...(r.data as Draft) };
    d.disciplina_principal = disciplina; d.disciplinas = [disciplina, ...(d.disciplinas ?? []).filter((n) => n !== disciplina).slice(0, 1)];
    d.origem_disciplina = "manual"; d.precisa_revisar_disciplina = false; d.confianca = 1; d.motivo = "corrigida à mão (em lote)";
    await db.update(s.importItems).set({ data: d, edited: true, updatedAt: new Date() }).where(eq(s.importItems.id, r.id));
  }
  revalidatePath(`/admin/lotes/${batchId}`);
  return { ok: `${rows.length} questão(ões) agora em ${disciplina}.` };
}

export async function aprovarGabarito(batchId: number, valor: boolean): Promise<Estado> {
  await requireAdmin();
  await db.update(s.importBatches).set({ gabaritoAprovado: valor }).where(eq(s.importBatches.id, batchId));
  revalidatePath(`/admin/lotes/${batchId}`);
  return { ok: valor ? "Gabarito aprovado: será gravado ao importar." : "Gabarito não será gravado ao importar." };
}

export async function descartarLote(fd: FormData) {
  await requireAdmin();
  const id = Number(fd.get("id"));
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, id));
  if (b?.status === "importado") redirect(`/admin/lotes/${id}?msg=${encodeURIComponent("Lote já importado: não dá para descartar (as questões já estão no site).")}`);
  await db.delete(s.importBatches).where(eq(s.importBatches.id, id));
  revalidatePath("/admin/lotes");
  redirect("/admin/lotes");
}

const MIME: Record<string, string> = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };
async function copiarImagem(sourceDir: string, rel: string, nome: string) {
  const base = pastaSegura(sourceDir);
  const arq = path.resolve(base, rel);
  if (!arq.startsWith(base + path.sep)) throw new Error("Imagem fora da pasta do lote.");
  const buf = await fs.readFile(arq);
  const mime = MIME[path.extname(arq).toLowerCase()] ?? "application/octet-stream";
  await db.insert(s.storedImages).values({ name: nome, data: `data:${mime};base64,${buf.toString("base64")}` }).onConflictDoNothing();
  return `api/img/${nome}`;
}

/**
 * Importa SÓ as aprovadas. Não duplica: se a questão já existe no site, ela é pulada
 * (a menos que você marque "atualizar as que já existem").
 */
export async function importarAprovadas(fd: FormData) {
  const sess = await requireAdmin();
  const batchId = Number(fd.get("id"));
  const atualizar = fd.get("atualizar") === "on";
  const todosRecortes = fd.get("recortes") === "on";
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, batchId));
  if (!b) redirect("/admin/lotes");
  const itens = await db.select().from(s.importItems).where(and(eq(s.importItems.batchId, batchId), eq(s.importItems.status, "aprovada")));
  if (!itens.length) redirect(`/admin/lotes/${batchId}?erro=${encodeURIComponent("Não há questões aprovadas para importar.")}`);
  const ctxRows = await db.select().from(s.importContexts).where(eq(s.importContexts.batchId, batchId));
  const ctxMap = new Map(ctxRows.map((c) => [c.contextId, c.data as { text: string; images: string[] }]));

  const ids = itens.map((i) => i.questionId);
  const jaExistem = new Set<string>();
  for (const part of chunks(ids, 500)) (await db.select({ id: s.questions.id }).from(s.questions).where(inArray(s.questions.id, part))).forEach((r) => jaExistem.add(r.id));
  const alvo = itens.filter((i) => atualizar || !jaExistem.has(i.questionId));
  const puladas = itens.length - alvo.length;

  // textos-base usados (com figuras copiadas para stored_images)
  const usados = new Set(alvo.map((i) => (i.data as Draft).contexto_id).filter(Boolean) as string[]);
  for (const cid of usados) {
    const c = ctxMap.get(cid); if (!c) continue;
    const imgs: string[] = [];
    for (const rel of c.images ?? []) imgs.push(await copiarImagem(b.sourceDir, rel, `${b.label}__${path.basename(rel)}`));
    await db.insert(s.contexts).values({ id: cid, text: c.text, images: imgs })
      .onConflictDoUpdate({ target: s.contexts.id, set: { text: c.text, images: imgs } });
  }
  const nomes = [...new Set(alvo.flatMap((i) => (i.data as Draft).disciplinas ?? []))];
  for (const n of nomes) await db.insert(s.subjects).values({ name: n, slug: slug(n) }).onConflictDoNothing();
  const subj = new Map((await db.select().from(s.subjects)).map((x) => [x.slug, x.id]));

  for (const it of alvo) {
    const d = it.data as Draft;
    const imgs: string[] = [];
    for (const rel of d.imagens ?? []) imgs.push(await copiarImagem(b.sourceDir, rel, `${b.label}__${path.basename(rel)}`));
    let crop: string | null = null;
    const precisaCrop = todosRecortes || d.crop_manual || d.revisar || (d.motivos_revisao ?? []).some((m) => /cid|recorte|cita figura/.test(m)) || /\(cid:\d+\)/.test(d.enunciado);
    if (d.crop_image && precisaCrop) crop = (await copiarImagem(b.sourceDir, d.crop_image, `${b.label}__${path.basename(d.crop_image)}`)).replace("api/img/", "");
    const gab = b.gabaritoAprovado ? d.gabarito ?? null : null;
    const vals = {
      id: d.id, text: d.enunciado, year: d.ano, stage: d.etapa, subprogram: d.subprograma ? String(d.subprograma) : null,
      examLabel: d.prova, number: d.numero, language: d.lingua ? LINGUA_NOME[d.lingua] : null, itemType: TIPO_ITEM[d.tipo],
      options: d.opcoes?.length ? d.opcoes.map((o) => ({ letter: o.letra, text: o.texto })) : null,
      images: imgs, contextId: d.contexto_id ?? null, correctAnswer: gab,
      needsReview: false, source: it.edited ? "manual" : d.origem_extracao ?? "regra", confidence: d.confianca ?? null,
      gabaritoStatus: gab || d.status_gabarito === "anulado" ? d.status_gabarito ?? null : null, cropImage: crop,
      batchId, reviewedAt: new Date(), reviewedBy: sess.userId,
    };
    const { id: _id, ...resto } = vals;
    await db.insert(s.questions).values(vals).onConflictDoUpdate({ target: s.questions.id, set: resto });
    await db.delete(s.questionSubjects).where(eq(s.questionSubjects.questionId, d.id));
    const sids = (d.disciplinas ?? []).map((n) => subj.get(slug(n))).filter((x): x is number => !!x);
    if (sids.length) await db.insert(s.questionSubjects).values(sids.map((sid) => ({ questionId: d.id, subjectId: sid }))).onConflictDoNothing();
  }
  await db.update(s.importItems).set({ status: "importada", updatedAt: new Date() }).where(inArray(s.importItems.id, alvo.map((i) => i.id)));
  const [{ pend }] = await db.select({ pend: sql<number>`count(*)::int` }).from(s.importItems).where(and(eq(s.importItems.batchId, batchId), inArray(s.importItems.status, ["pendente", "aprovada"])));
  await db.update(s.importBatches).set({ importedAt: new Date(), status: pend === 0 ? "importado" : "rascunho" }).where(eq(s.importBatches.id, batchId));
  await sincronizarProvas();
  revalidatePath("/", "layout");
  redirect(`/admin/lotes/${batchId}?msg=${encodeURIComponent(`${alvo.length} questões importadas${puladas ? `, ${puladas} já existiam e foram preservadas` : ""}.`)}`);
}
