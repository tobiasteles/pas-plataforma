import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { pastaDoLote } from "@/lib/importdir";
import { emParalelo } from "@/lib/massa";
import type { Draft } from "@/lib/lotes";

/** Núcleo da criação de lotes (fora de "use server" para o endpoint da API poder chamar sem virar action pública). */

export type ResumoCriar = { batchId: number; novos: number; atualizados: number; preservadas: number };

/**
 * Cria (ou atualiza) um lote a partir de SAIDA/<prova>/prova.json. Nada vira público aqui.
 * Reenviar NÃO sobrescreve o que você já mexeu (editado/aprovado/rejeitado). As gravações rodam 8 por vez (era uma por vez).
 */
export async function criarLoteDe(nome: string, userId: string | null): Promise<ResumoCriar | { error: string }> {
  let dir: string;
  try { dir = pastaDoLote(nome); } catch { return { error: "Pasta inválida." }; }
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
