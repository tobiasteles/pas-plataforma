import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { arquivosManuaisDoItem } from "@/lib/recorte";
import { manuaisOrfaos, orfas, quebradas, referencias, type Existente } from "@/lib/faxina";
import { emParalelo } from "@/lib/massa";
import { pastaDoLote } from "@/lib/importdir";
import { apagarImagemR2, apagarImagensPostgres, listarImagensPostgres, listarImagensR2, r2Configurado } from "@/lib/storage";
import { limparContextos, sincronizarProvas } from "@/lib/provas";

/**
 * Faxina e manutenção. Duas regras que valem para tudo aqui:
 * 1) NUNCA apaga o que ainda é usado: a lista do que está em uso é refeita na hora de apagar (não confia na tela).
 * 2) Na dúvida, não apaga: sem data conhecida ou mais novo que a carência, fica; se algo parecer erro de leitura, para.
 */

type ArquivosDoItem = Parameters<typeof arquivosManuaisDoItem>[0];

async function levantarImagens() {
  const [qs, cs, obras] = await Promise.all([
    db.select({ id: s.questions.id, images: s.questions.images, cropImage: s.questions.cropImage, explanation: s.questions.explanation, text: s.questions.text }).from(s.questions),
    db.select({ id: s.contexts.id, images: s.contexts.images, text: s.contexts.text }).from(s.contexts),
    db.select({ imageUrl: s.works.imageUrl }).from(s.works),
  ]);
  const refs = referencias({
    questoes: qs.map((q) => ({ id: q.id, images: q.images, cropImage: q.cropImage, textos: [q.text, q.explanation] })),
    contextos: cs.map((c) => ({ id: c.id, images: c.images, textos: [c.text] })),
    obras,
  });
  let r2: Existente[] = [], r2Erro: string | null = null;
  try { r2 = await listarImagensR2(); } catch (e) { r2Erro = (e as Error).message; }
  const pg = await listarImagensPostgres();
  return { refs, r2, r2Erro, pg };
}

async function levantarManuais() {
  const lotes = await db.select({ id: s.importBatches.id, label: s.importBatches.label, sourceDir: s.importBatches.sourceDir }).from(s.importBatches);
  const achados: { lote: string; dir: string; arquivos: { nome: string; tamanho: number }[] }[] = [];
  let disponivel = false;
  for (const l of lotes) {
    let dir: string;
    try { dir = path.join(pastaDoLote(l.sourceDir), "manuais"); } catch { continue; }
    let nomes: string[];
    try { nomes = (await fs.readdir(dir, { withFileTypes: true })).filter((d) => d.isFile()).map((d) => d.name); disponivel = true; } catch { continue; }
    if (!nomes.length) continue;
    const itens = await db.select({ data: s.importItems.data }).from(s.importItems).where(eq(s.importItems.batchId, l.id));
    const ctxs = await db.select({ data: s.importContexts.data }).from(s.importContexts).where(eq(s.importContexts.batchId, l.id));
    const usados = new Set<string>([
      ...itens.flatMap((i) => arquivosManuaisDoItem(i.data as ArquivosDoItem)),
      ...ctxs.flatMap((c) => arquivosManuaisDoItem({ crop_image: (c.data as { crop_image?: string | null }).crop_image, imagens: (c.data as { images?: string[] }).images })),
    ]);
    const soltos = manuaisOrfaos(nomes, usados);
    if (!soltos.length) continue;
    const arquivos = await Promise.all(soltos.map(async (nome) => ({ nome, tamanho: (await fs.stat(path.join(dir, nome)).catch(() => null))?.size ?? 0 })));
    achados.push({ lote: l.label, dir, arquivos });
  }
  return { achados, disponivel };
}

async function contextosSemQuestao() {
  return db.select({ id: s.contexts.id }).from(s.contexts).where(sql`${s.contexts.id} not in (select context_id from questions where context_id is not null)`);
}
async function lotesSemItens() {
  return db.select({ id: s.importBatches.id }).from(s.importBatches).where(sql`not exists (select 1 from import_items i where i.batch_id = ${s.importBatches.id})`);
}

export type Diagnostico = {
  r2Ativo: boolean; r2Erro: string | null;
  figuras: { r2: number; postgres: number; referenciadas: number };
  quebradas: { nome: string; onde: string[] }[] | null; // null = não deu para saber (R2 não respondeu)
  orfasR2: { nome: string; tamanho: number }[]; orfasPg: { nome: string; tamanho: number }[];
  suspeito: boolean;
  contextosOrfaos: number; lotesVazios: number;
  manuais: { lote: string; arquivos: number; bytes: number }[]; manuaisDisponivel: boolean;
  saude: { questoes: number; semGabarito: number; semDisciplina: number; paraRevisar: number };
};

export async function diagnosticar(): Promise<Diagnostico> {
  const { refs, r2, r2Erro, pg } = await levantarImagens();
  const emUso = new Set(refs.keys());
  const agora = new Date();
  const suspeito = refs.size === 0 && r2.length + pg.length > 0;
  const existem = new Set([...r2, ...pg].map((e) => e.nome));
  const man = await levantarManuais();
  const [c] = await db.select({
    q: sql<number>`count(*)::int`,
    semGab: sql<number>`count(*) filter (where correct_answer is null and item_type <> 'D')::int`,
    semDisc: sql<number>`count(*) filter (where not exists (select 1 from question_subjects qs where qs.question_id = questions.id))::int`,
    rev: sql<number>`count(*) filter (where needs_review)::int`,
  }).from(s.questions);
  const leve = (l: Existente[]) => l.map((e) => ({ nome: e.nome, tamanho: e.tamanho }));
  return {
    r2Ativo: r2Configurado(), r2Erro,
    figuras: { r2: r2.length, postgres: pg.length, referenciadas: refs.size },
    quebradas: r2Erro ? null : quebradas(refs, existem),
    orfasR2: suspeito || r2Erro ? [] : leve(orfas(r2, emUso, agora)),
    orfasPg: suspeito ? [] : leve(orfas(pg, emUso, agora)),
    suspeito,
    contextosOrfaos: (await contextosSemQuestao()).length, lotesVazios: (await lotesSemItens()).length,
    manuais: man.achados.map((a) => ({ lote: a.lote, arquivos: a.arquivos.length, bytes: a.arquivos.reduce((t, x) => t + x.tamanho, 0) })), manuaisDisponivel: man.disponivel,
    saude: { questoes: c.q, semGabarito: c.semGab, semDisciplina: c.semDisc, paraRevisar: c.rev },
  };
}

/** Apaga as imagens que ninguém usa (R2 e Postgres), com carência. Refaz a conta agora. */
export async function faxinaImagens() {
  const { refs, r2, r2Erro, pg } = await levantarImagens();
  if (r2Configurado() && r2Erro) throw new Error(`Não consegui listar o R2, então não apaguei nada: ${r2Erro}`);
  if (refs.size === 0 && r2.length + pg.length > 0) throw new Error("Nenhuma questão aparece usando imagens, mas há imagens guardadas: isso parece um erro de leitura. Não apaguei nada.");
  const emUso = new Set(refs.keys());
  const agora = new Date();
  const dR2 = orfas(r2, emUso, agora), dPg = orfas(pg, emUso, agora);
  await emParalelo(dR2, 6, async (o) => { await apagarImagemR2(o.nome); });
  await apagarImagensPostgres(dPg.map((o) => o.nome));
  return { r2: dR2.length, pg: dPg.length, bytes: [...dR2, ...dPg].reduce((t, o) => t + o.tamanho, 0) };
}

/** Apaga, nas pastas manuais/ dos lotes, os recortes que nenhuma questão do lote usa mais. */
export async function faxinaManuais() {
  const { achados } = await levantarManuais();
  let arquivos = 0, bytes = 0;
  for (const a of achados) for (const f of a.arquivos) {
    const alvo = path.resolve(a.dir, f.nome);
    if (!alvo.startsWith(path.resolve(a.dir) + path.sep)) continue;
    await fs.rm(alvo, { force: true });
    arquivos++; bytes += f.tamanho;
  }
  return { arquivos, bytes };
}

export async function faxinaTextosBase() {
  const n = (await contextosSemQuestao()).length;
  if (n) await limparContextos();
  return { n };
}

export async function faxinaLotesVazios() {
  const ids = (await lotesSemItens()).map((l) => l.id);
  if (ids.length) await db.delete(s.importBatches).where(inArray(s.importBatches.id, ids));
  return { n: ids.length };
}

export async function recalcularProvas() {
  await sincronizarProvas();
}
