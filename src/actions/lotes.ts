"use server";
import fs from "node:fs/promises";
import path from "node:path";
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db, schema as s } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { sincronizarProvas } from "@/lib/provas";
import { guardarImagem } from "@/lib/storage";
import { alertasDe, LINGUA_NOME, respostaValida, TIPO_ITEM, TIPOS, type Draft } from "@/lib/lotes";
import { arquivosManuaisDoItem, novoIdDeQuestao, posicaoParaInserir } from "@/lib/recorte";
import { emParalelo, gabaritoLimpo, idsDoForm, listarCurto, separarPorGabarito } from "@/lib/massa";
import { acharPdf, caixasValidas, lerTextoDaArea, MAX_CAIXAS, type TextoDaArea } from "@/lib/pdftexto";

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

type UserId = Awaited<ReturnType<typeof requireAdmin>>["userId"];
type ResumoCriar = { batchId: number; novos: number; atualizados: number; preservadas: number };

/**
 * Cria (ou atualiza) um lote a partir de SAIDA/<prova>/prova.json. Nada vira público aqui.
 * Reenviar NÃO sobrescreve o que você já mexeu (editado/aprovado/rejeitado). As gravações rodam 8 por vez (era uma por vez).
 */
async function criarLoteDe(nome: string, userId: UserId): Promise<ResumoCriar | { error: string }> {
  let dir: string;
  try { dir = pastaSegura(nome); } catch { return { error: "Pasta inválida." }; }
  let prova: { meta: any; contextos: any[]; questoes: Draft[] };
  try { prova = JSON.parse(await fs.readFile(path.join(dir, "prova.json"), "utf-8")); }
  catch { return { error: `Não achei ${nome}/prova.json. Rode o extrator antes (python processar_pasta.py ...).` }; }
  let rel: Record<string, unknown> = {};
  try { rel = JSON.parse(await fs.readFile(path.join(dir, "relatorio.json"), "utf-8")); } catch { /* opcional */ }
  const meta = prova.meta;
  const q0 = prova.questoes[0];
  if (!q0) return { error: "Esse lote não tem nenhuma questão." };
  const examLabel = (q0 as unknown as { prova: string }).prova;
  const gabStatus = (rel as { gabarito?: { status?: string | null } | null }).gabarito?.status ?? null;
  const [batch] = await db.insert(s.importBatches).values({
    label: meta.id_prova, examLabel, stage: q0.etapa, year: meta.ano, subprogram: meta.subprograma ? String(meta.subprograma) : null,
    sourceDir: nome, gabaritoStatus: gabStatus, report: rel, createdBy: userId,
  }).onConflictDoUpdate({ target: s.importBatches.label, set: { sourceDir: nome, report: rel, gabaritoStatus: gabStatus } }).returning();

  await emParalelo(prova.contextos ?? [], 8, async (c) => {
    await db.insert(s.importContexts).values({ batchId: batch.id, contextId: c.id, data: { text: c.text, images: c.images ?? [], crop_image: c.crop_image ?? null } })
      .onConflictDoUpdate({ target: [s.importContexts.batchId, s.importContexts.contextId], set: { data: { text: c.text, images: c.images ?? [], crop_image: c.crop_image ?? null } } });
  });
  // reenviar o lote: o que você já mexeu (editado/aprovado/rejeitado) NÃO é sobrescrito
  const existentes = await db.select({ q: s.importItems.questionId, status: s.importItems.status, edited: s.importItems.edited }).from(s.importItems).where(eq(s.importItems.batchId, batch.id));
  const protegidos = new Set(existentes.filter((e) => e.edited || e.status !== "pendente").map((e) => e.q));
  const jaExistiam = new Set(existentes.map((e) => e.q));
  const aInserir = prova.questoes.map((q, i) => ({ q, i })).filter(({ q }) => !protegidos.has(q.id));
  await emParalelo(aInserir, 8, async ({ q, i }) => {
    await db.insert(s.importItems).values({ batchId: batch.id, questionId: q.id, position: i, data: q, original: q })
      .onConflictDoUpdate({ target: [s.importItems.batchId, s.importItems.questionId], set: { data: q, original: q, position: i, updatedAt: new Date() } });
  });
  const atualizados = aInserir.filter(({ q }) => jaExistiam.has(q.id)).length;
  return { batchId: batch.id, novos: aInserir.length - atualizados, atualizados, preservadas: protegidos.size };
}

/**
 * Uma prova: cria/atualiza o lote e abre a tela dele. O nome da pasta chega "amarrado" ao botão (criarLote.bind(null, nome)):
 * um botão com ação (formAction) não pode ter name/value, o React os sobrescreve.
 */
export async function criarLote(nome: string, _fd?: FormData) {
  const sess = await requireAdmin();
  const r = await criarLoteDe(String(nome ?? ""), sess.userId);
  revalidatePath("/admin/lotes");
  if ("error" in r) redirect(`/admin/lotes?erro=${encodeURIComponent(r.error)}`);
  redirect(`/admin/lotes/${r.batchId}?msg=${encodeURIComponent(`Lote criado: ${r.novos} novas, ${r.atualizados} atualizadas, ${r.preservadas} preservadas (você já tinha mexido).`)}`);
}

/** Várias provas de uma vez (as marcadas na lista). Uma que falha não impede as outras. */
export async function criarLotes(fd: FormData) {
  const sess = await requireAdmin();
  const nomes = [...new Set(fd.getAll("pastas").map(String).filter(Boolean))].slice(0, 100);
  if (!nomes.length) redirect(`/admin/lotes?erro=${encodeURIComponent("Marque pelo menos uma prova.")}`);
  let lotes = 0, novos = 0, atualizados = 0, preservadas = 0;
  const falhas: string[] = [];
  for (const nome of nomes) {
    try {
      const r = await criarLoteDe(nome, sess.userId);
      if ("error" in r) falhas.push(`${nome}: ${r.error}`);
      else { lotes++; novos += r.novos; atualizados += r.atualizados; preservadas += r.preservadas; }
    } catch (e) { falhas.push(`${nome}: ${(e as Error).message}`); }
  }
  revalidatePath("/admin/lotes");
  const q = new URLSearchParams();
  if (lotes) q.set("msg", `${lotes} lote(s) criados/atualizados: ${novos} questões novas, ${atualizados} atualizadas, ${preservadas} preservadas (você já tinha mexido).`);
  if (falhas.length) q.set("erro", `${falhas.length} não deu(ram) certo: ${listarCurto(falhas)}`);
  redirect(`/admin/lotes?${q}`);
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

/**
 * Cria uma questão que o extrator NÃO achou (depois da última, ou um buraco no meio). Nasce vazia: só número, tipo e
 * gabarito (lido do gabarito.json da prova). O recorte vem do editor de recorte; o texto, da edição na lista do lote.
 * Fica "editada": reenviar o lote não apaga. Entra com alerta, então "aprovar sem alerta" nunca a aprova sozinha.
 */
export async function criarItemManual(batchId: number, baseItemId: number, numero: number, tipo: Draft["tipo"]): Promise<{ error: string } | { itemId: number }> {
  await requireAdmin();
  if (!Number.isInteger(numero) || numero < 1 || numero > 999) return { error: "Número do item inválido (use de 1 a 999)." };
  if (!TIPOS.some((t) => t.v === tipo)) return { error: "Tipo inválido." };
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, batchId));
  if (!b) return { error: "Lote não encontrado." };
  const rows = await db.select().from(s.importItems).where(eq(s.importItems.batchId, batchId)).orderBy(asc(s.importItems.position));
  const base = rows.find((r) => r.id === baseItemId);
  if (!base) return { error: "A questão de referência não está neste lote." };
  const bd = base.data as Draft;
  const lingua = bd.lingua ?? null;
  const id = novoIdDeQuestao(bd.id, numero);
  if (rows.some((r) => r.questionId === id)) return { error: `O item ${numero} já existe neste lote (${id}).` };

  let gab: { resposta?: string | null; situacao?: string } | undefined, gabStatus: string | null = null;
  try {
    const g = JSON.parse(await fs.readFile(path.join(pastaSegura(b.sourceDir), "gabarito.json"), "utf-8"));
    gab = g.itens?.[`${lingua ?? ""}${numero}`]; gabStatus = g.status ?? null;
  } catch { /* sem gabarito.json: segue sem gabarito */ }
  const tipoFinal = gab?.situacao === "discursiva" ? "discursiva" : tipo;
  const resposta = gab?.resposta && !respostaValida(tipoFinal, gab.resposta) ? gab.resposta : null;
  const anulado = gab?.situacao === "anulado";

  const d: Draft = {
    id, prova: bd.prova, etapa: bd.etapa, ano: bd.ano, subprograma: bd.subprograma ?? null, numero, parte: bd.parte ?? null, lingua,
    tipo: tipoFinal, tipo_origem: "manual", enunciado: "", opcoes: [], contexto_id: null, imagens: [], crop_image: null,
    gabarito: resposta, status_gabarito: anulado ? "anulado" : resposta ? gabStatus : null, gabarito_obs: anulado ? "item anulado" : null,
    disciplinas: [], disciplina_principal: null, origem_extracao: "manual",
    revisar: true, motivos_revisao: ["adicionada à mão (o extrator não achou): marque o recorte, escreva o texto e confira o gabarito"],
  };
  const pos = posicaoParaInserir(rows.map((r) => ({ position: r.position, numero: (r.data as Draft).numero, lingua: (r.data as Draft).lingua ?? null })), numero, lingua);
  await db.update(s.importItems).set({ position: sql`${s.importItems.position} + 1` }).where(and(eq(s.importItems.batchId, batchId), gte(s.importItems.position, pos)));
  const [novo] = await db.insert(s.importItems).values({ batchId, questionId: id, position: pos, edited: true, data: d, original: d }).returning({ id: s.importItems.id });
  revalidatePath(`/admin/lotes/${batchId}`);
  return { itemId: novo.id };
}

/**
 * Apaga DE VEZ uma questão que você criou à mão (as do extrator não: essas só se rejeitam ou se desfaz o recorte).
 * Também apaga do disco os recortes dela em manuais/, menos os que outra questão do lote ainda usa.
 * Devolve para onde ir depois (a questão vizinha) ou null.
 */
export async function apagarItemManual(itemId: number): Promise<{ error: string } | { irPara: number | null }> {
  await requireAdmin();
  const [it] = await db.select().from(s.importItems).where(eq(s.importItems.id, itemId));
  if (!it) return { error: "Questão não encontrada." };
  const d = it.data as Draft;
  if (d.origem_extracao !== "manual") return { error: "Só dá para apagar questões criadas à mão. As do extrator podem ser excluídas (R) ou ter o recorte desfeito." };
  if (it.status === "importada") return { error: "Esta questão já foi importada para o site." };
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, it.batchId));
  const todas = await db.select().from(s.importItems).where(eq(s.importItems.batchId, it.batchId)).orderBy(asc(s.importItems.position));
  const i = todas.findIndex((r) => r.id === itemId);
  const irPara = todas[i - 1]?.id ?? todas[i + 1]?.id ?? null;

  // arquivos que só esta questão usa (outra questão ou texto-base pode ter reaproveitado uma figura)
  const usadosPorOutros = new Set(todas.filter((r) => r.id !== itemId).flatMap((r) => arquivosManuaisDoItem(r.data as Draft)));
  for (const c of await db.select().from(s.importContexts).where(eq(s.importContexts.batchId, it.batchId))) (c.data as { images?: string[] }).images?.forEach((x) => usadosPorOutros.add(x));
  if (b) {
    const base = pastaSegura(b.sourceDir);
    for (const rel of arquivosManuaisDoItem(d).filter((x) => !usadosPorOutros.has(x))) {
      const arq = path.resolve(base, rel);
      if (arq.startsWith(base + path.sep)) await fs.rm(arq, { force: true }).catch(() => undefined);
    }
  }
  await db.delete(s.importItems).where(eq(s.importItems.id, itemId));
  revalidatePath(`/admin/lotes/${it.batchId}`);
  return { irPara };
}

/** Tira o recorte desenhado à mão e volta ao recorte que o extrator tinha (mantém as outras edições). */
export async function voltarRecorteDoExtrator(itemId: number): Promise<Estado> {
  await requireAdmin();
  const [it] = await db.select().from(s.importItems).where(eq(s.importItems.id, itemId));
  if (!it) return { error: "Questão não encontrada." };
  if (it.status === "importada") return { error: "Esta questão já foi importada para o site." };
  const d = { ...(it.data as Draft) }; const orig = it.original as Draft;
  if (!d.crop_manual) return { error: "Esta questão não tem recorte manual." };
  d.crop_image = orig.crop_image ?? null; d.crop_manual = false;
  d.recortes_manuais = (d.recortes_manuais ?? []).filter((r) => r.alvo !== "questao");
  const volta = (orig.motivos_revisao ?? []).filter((m) => /recorte gigante/i.test(m) && !(d.motivos_revisao ?? []).includes(m));
  d.motivos_revisao = [...(d.motivos_revisao ?? []), ...volta];
  if (volta.length) d.revisar = true;
  await db.update(s.importItems).set({ data: d, updatedAt: new Date() }).where(eq(s.importItems.id, itemId));
  revalidatePath(`/admin/lotes/${it.batchId}`);
  return { ok: orig.crop_image ? "Voltou ao recorte do extrator." : "Recorte removido." };
}

/**
 * Lê o texto do PDF dentro das áreas que você marcou no editor de recorte (mesma lógica do extrator). Não grava nada:
 * devolve o texto para você conferir; quem grava é definirTextoItem. Só funciona no seu computador (precisa do Python
 * e do PDF); no site publicado devolve uma mensagem de erro.
 */
export async function extrairTextoDaArea(batchId: number, itemId: number, caixas: { pagina: number; bbox: number[] }[]): Promise<{ error: string } | TextoDaArea> {
  await requireAdmin();
  if (!caixasValidas(caixas)) return { error: `Marque de 1 a ${MAX_CAIXAS} áreas válidas.` };
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, batchId));
  const [it] = await db.select().from(s.importItems).where(and(eq(s.importItems.id, itemId), eq(s.importItems.batchId, batchId)));
  if (!b || !it) return { error: "Questão não encontrada neste lote." };
  const d = it.data as Draft;
  const { caminho, nome } = await acharPdf(pastaSegura(b.sourceDir));
  if (!caminho) return { error: nome ? `Não achei o PDF “${nome}”. Coloque-o em extrator/PASTA_PDFS (ou defina PDF_DIR no .env.local), ou rode de novo o renderizar_paginas.py com o caminho dele.` : "Não sei qual é o PDF desta prova: rode renderizar_paginas.py de novo (ele grava o nome do PDF)." };
  const r = await lerTextoDaArea(caminho, caixas, d.numero, d.tipo === "multipla_escolha");
  return "erro" in r ? { error: r.erro } : r;
}

/** Grava o texto (e, nas de múltipla escolha, as alternativas A-D) na questão do lote. A questão passa a "editada". */
export async function definirTextoItem(itemId: number, enunciado: string, opcoes: { letra: string; texto: string }[] | null): Promise<Estado> {
  await requireAdmin();
  if (typeof enunciado !== "string" || enunciado.length > 20000) return { error: "Texto inválido ou grande demais." };
  const [it] = await db.select().from(s.importItems).where(eq(s.importItems.id, itemId));
  if (!it) return { error: "Questão não encontrada." };
  if (it.status === "importada") return { error: "Esta questão já foi importada para o site." };
  const d = { ...(it.data as Draft) };
  d.enunciado = enunciado.trim();
  if (opcoes && d.tipo === "multipla_escolha") {
    if (!Array.isArray(opcoes) || opcoes.length > 6 || !opcoes.every((o) => /^[A-F]$/.test(o?.letra) && typeof o?.texto === "string" && o.texto.length <= 4000)) return { error: "Alternativas inválidas." };
    d.opcoes = opcoes.map((o) => ({ letra: o.letra, texto: o.texto.trim() }));
  }
  await db.update(s.importItems).set({ data: d, edited: true, updatedAt: new Date() }).where(eq(s.importItems.id, itemId));
  revalidatePath(`/admin/lotes/${it.batchId}`);
  return { ok: opcoes && d.tipo === "multipla_escolha" ? "Texto e alternativas salvos na questão." : "Texto salvo na questão." };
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
  return guardarImagem(nome, buf, mime);
}

type OpcoesImport = { atualizar: boolean; todosRecortes: boolean };
type ResultadoImport = { importadas: number; puladas: number } | { error: string; semLote?: boolean; vazio?: boolean };

/**
 * Importa SÓ as aprovadas de UM lote. Não duplica: se a questão já existe no site, ela é pulada
 * (a menos que "atualizar as que já existem"). Não mexe em redirect nem em cache: quem chama decide.
 * As imagens são copiadas 8 por vez e as questões gravadas 6 por vez (as operações no banco são as mesmas de antes).
 */
async function importarLote(batchId: number, op: OpcoesImport, userId: UserId): Promise<ResultadoImport> {
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, batchId));
  if (!b) return { error: "Lote não encontrado.", semLote: true };
  const itens = await db.select().from(s.importItems).where(and(eq(s.importItems.batchId, batchId), eq(s.importItems.status, "aprovada")));
  if (!itens.length) return { error: "Não há questões aprovadas para importar.", vazio: true };
  const ctxRows = await db.select().from(s.importContexts).where(eq(s.importContexts.batchId, batchId));
  const ctxMap = new Map(ctxRows.map((c) => [c.contextId, c.data as { text: string; images: string[] }]));

  const ids = itens.map((i) => i.questionId);
  const jaExistem = new Set<string>();
  for (const part of chunks(ids, 500)) (await db.select({ id: s.questions.id }).from(s.questions).where(inArray(s.questions.id, part))).forEach((r) => jaExistem.add(r.id));
  const alvo = itens.filter((i) => op.atualizar || !jaExistem.has(i.questionId));
  const puladas = itens.length - alvo.length;

  // 1) todas as imagens que vão ser usadas (textos-base, figuras e recortes), sem repetir, copiadas 8 por vez
  const nomeImg = (rel: string) => `${b.label}__${path.basename(rel)}`;
  const precisaCrop = (d: Draft) => op.todosRecortes || d.crop_manual || d.revisar || (d.motivos_revisao ?? []).some((m) => /cid|recorte|cita figura/.test(m)) || /\(cid:\d+\)/.test(d.enunciado);
  const usados = new Set(alvo.map((i) => (i.data as Draft).contexto_id).filter(Boolean) as string[]);
  const pedidas = new Map<string, string>();
  const quer = (rel: string) => { if (!pedidas.has(nomeImg(rel))) pedidas.set(nomeImg(rel), rel); };
  for (const cid of usados) ctxMap.get(cid)?.images?.forEach(quer);
  for (const it of alvo) { const d = it.data as Draft; (d.imagens ?? []).forEach(quer); if (d.crop_image && precisaCrop(d)) quer(d.crop_image); }
  const copiadas = new Map<string, string>();
  await emParalelo([...pedidas], 8, async ([nome, rel]) => { copiadas.set(nome, await copiarImagem(b.sourceDir, rel, nome)); });

  // 2) textos-base usados
  for (const cid of usados) {
    const c = ctxMap.get(cid); if (!c) continue;
    const imgs = (c.images ?? []).map((rel) => copiadas.get(nomeImg(rel))!);
    await db.insert(s.contexts).values({ id: cid, text: c.text, images: imgs })
      .onConflictDoUpdate({ target: s.contexts.id, set: { text: c.text, images: imgs } });
  }
  const nomes = [...new Set(alvo.flatMap((i) => (i.data as Draft).disciplinas ?? []))];
  for (const n of nomes) await db.insert(s.subjects).values({ name: n, slug: slug(n) }).onConflictDoNothing();
  const subj = new Map((await db.select().from(s.subjects)).map((x) => [x.slug, x.id]));

  // 3) as questões, 6 por vez
  await emParalelo(alvo, 6, async (it) => {
    const d = it.data as Draft;
    const imgs = (d.imagens ?? []).map((rel) => copiadas.get(nomeImg(rel))!);
    const crop = d.crop_image && precisaCrop(d) ? copiadas.get(nomeImg(d.crop_image))!.replace("api/img/", "") : null;
    const gab = b.gabaritoAprovado ? d.gabarito ?? null : null;
    const vals = {
      id: d.id, text: d.enunciado, year: d.ano, stage: d.etapa, subprogram: d.subprograma ? String(d.subprograma) : null,
      examLabel: d.prova, number: d.numero, language: d.lingua ? LINGUA_NOME[d.lingua] : null, itemType: TIPO_ITEM[d.tipo],
      options: d.opcoes?.length ? d.opcoes.map((o) => ({ letter: o.letra, text: o.texto })) : null,
      images: imgs, contextId: d.contexto_id ?? null, correctAnswer: gab,
      needsReview: false, source: it.edited ? "manual" : d.origem_extracao ?? "regra", confidence: d.confianca ?? null,
      gabaritoStatus: gab || d.status_gabarito === "anulado" ? d.status_gabarito ?? null : null, cropImage: crop,
      batchId, reviewedAt: new Date(), reviewedBy: userId,
    };
    const { id: _id, ...resto } = vals;
    await db.insert(s.questions).values(vals).onConflictDoUpdate({ target: s.questions.id, set: resto });
    await db.delete(s.questionSubjects).where(eq(s.questionSubjects.questionId, d.id));
    const sids = (d.disciplinas ?? []).map((n) => subj.get(slug(n))).filter((x): x is number => !!x);
    if (sids.length) await db.insert(s.questionSubjects).values(sids.map((sid) => ({ questionId: d.id, subjectId: sid }))).onConflictDoNothing();
  });
  if (alvo.length) await db.update(s.importItems).set({ status: "importada", updatedAt: new Date() }).where(inArray(s.importItems.id, alvo.map((i) => i.id)));
  const [{ pend }] = await db.select({ pend: sql<number>`count(*)::int` }).from(s.importItems).where(and(eq(s.importItems.batchId, batchId), inArray(s.importItems.status, ["pendente", "aprovada"])));
  await db.update(s.importBatches).set({ importedAt: new Date(), status: pend === 0 ? "importado" : "rascunho" }).where(eq(s.importBatches.id, batchId));
  return { importadas: alvo.length, puladas };
}

/** Importa as aprovadas de um lote e abre a tela dele. */
export async function importarAprovadas(fd: FormData) {
  const sess = await requireAdmin();
  const batchId = Number(fd.get("id"));
  const r = await importarLote(batchId, { atualizar: fd.get("atualizar") === "on", todosRecortes: fd.get("recortes") === "on" }, sess.userId);
  if ("error" in r) redirect(r.semLote ? "/admin/lotes" : `/admin/lotes/${batchId}?erro=${encodeURIComponent(r.error)}`);
  await sincronizarProvas();
  revalidatePath("/", "layout");
  redirect(`/admin/lotes/${batchId}?msg=${encodeURIComponent(`${r.importadas} questões importadas${r.puladas ? `, ${r.puladas} já existiam e foram preservadas` : ""}.`)}`);
}

// ---------------------------------------------------------------- vários lotes de uma vez
const voltarAosLotes = (msg?: string, erro?: string) => { const q = new URLSearchParams(); if (msg) q.set("msg", msg); if (erro) q.set("erro", erro); redirect(`/admin/lotes?${q}`); };

/** Importa as aprovadas de todos os lotes marcados. Um lote com problema não impede os outros (e dá para repetir: o que já existe é pulado). */
export async function importarVarios(fd: FormData) {
  const sess = await requireAdmin();
  const ids = idsDoForm(fd.getAll("ids"), 60);
  if (!ids.length) voltarAosLotes(undefined, "Marque pelo menos um lote.");
  const op = { atualizar: fd.get("atualizar") === "on", todosRecortes: fd.get("recortes") === "on" };
  let importadas = 0, puladas = 0, lotes = 0, semAprovadas = 0;
  const falhas: string[] = [];
  const dados = await db.select({ id: s.importBatches.id, label: s.importBatches.label, gabaritoAprovado: s.importBatches.gabaritoAprovado }).from(s.importBatches).where(inArray(s.importBatches.id, ids));
  const rotulos = new Map(dados.map((r) => [r.id, r.label]));
  // lote sem gabarito aprovado fica de fora (as questões entrariam SEM resposta correta), a menos que se peça de propósito
  const { importar, pulados } = separarPorGabarito(dados, fd.get("semGabarito") === "on");
  const semGabarito: string[] = [];
  for (const l of pulados) {
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.importItems).where(and(eq(s.importItems.batchId, l.id), eq(s.importItems.status, "aprovada")));
    if (n > 0) semGabarito.push(`${l.label} (${n})`);
  }
  for (const id of importar.map((l) => l.id)) {
    try {
      const r = await importarLote(id, op, sess.userId);
      if ("error" in r) { if (r.vazio) semAprovadas++; else falhas.push(`${rotulos.get(id) ?? id}: ${r.error}`); }
      else { lotes++; importadas += r.importadas; puladas += r.puladas; }
    } catch (e) { falhas.push(`${rotulos.get(id) ?? id}: ${(e as Error).message}`); }
  }
  if (importadas) { await sincronizarProvas(); revalidatePath("/", "layout"); }
  revalidatePath("/admin/lotes");
  voltarAosLotes(
    `${importadas} questões importadas de ${lotes} lote(s)${puladas ? `; ${puladas} já existiam e foram preservadas` : ""}${semAprovadas ? `; ${semAprovadas} lote(s) sem nada aprovado` : ""}.`,
    [
      semGabarito.length ? `${semGabarito.length} lote(s) NÃO foram importados porque o gabarito ainda não está aprovado: ${listarCurto(semGabarito)}. Aprove o gabarito no lote, ou marque “importar mesmo sem gabarito aprovado”.` : "",
      falhas.length ? `${falhas.length} lote(s) com problema (pode repetir a importação, o que já entrou é pulado): ${listarCurto(falhas)}` : "",
    ].filter(Boolean).join(" · ") || undefined,
  );
}

/** Aprova, em todos os lotes marcados, as questões pendentes que não têm nenhum alerta. */
export async function aprovarSemAlertaVarios(fd: FormData) {
  await requireAdmin();
  const ids = idsDoForm(fd.getAll("ids"), 60);
  if (!ids.length) voltarAosLotes(undefined, "Marque pelo menos um lote.");
  let total = 0;
  for (const id of ids) {
    const rows = await db.select().from(s.importItems).where(and(eq(s.importItems.batchId, id), eq(s.importItems.status, "pendente")));
    const ok = rows.filter((r) => alertasDe(r.data as Draft).length === 0).map((r) => r.id);
    if (!ok.length) continue;
    await db.update(s.importItems).set({ status: "aprovada", updatedAt: new Date() }).where(and(eq(s.importItems.batchId, id), inArray(s.importItems.id, ok)));
    total += ok.length;
  }
  revalidatePath("/admin/lotes");
  voltarAosLotes(`${total} questões sem alerta aprovadas em ${ids.length} lote(s).`);
}

/** Aprova o gabarito dos lotes marcados, MAS só dos "limpos" (definitivo, sem conflito, sem aviso, ≥95% casado). Os outros: conferir à mão. */
export async function aprovarGabaritoVarios(fd: FormData) {
  await requireAdmin();
  const ids = idsDoForm(fd.getAll("ids"), 60);
  if (!ids.length) voltarAosLotes(undefined, "Marque pelo menos um lote.");
  const lotes = await db.select().from(s.importBatches).where(inArray(s.importBatches.id, ids));
  let aprovados = 0, jaEram = 0;
  const pulados: string[] = [];
  for (const b of lotes) {
    if (b.gabaritoAprovado) { jaEram++; continue; }
    const g = gabaritoLimpo(b.report);
    if (!g.ok) { pulados.push(`${b.label}: ${g.motivo}`); continue; }
    await db.update(s.importBatches).set({ gabaritoAprovado: true }).where(eq(s.importBatches.id, b.id));
    aprovados++;
  }
  revalidatePath("/admin/lotes");
  voltarAosLotes(
    `Gabarito aprovado em ${aprovados} lote(s)${jaEram ? `; ${jaEram} já estavam aprovados` : ""}.`,
    pulados.length ? `${pulados.length} lote(s) ficaram para você conferir (abra o lote e aprove o gabarito lá): ${listarCurto(pulados)}` : undefined,
  );
}
