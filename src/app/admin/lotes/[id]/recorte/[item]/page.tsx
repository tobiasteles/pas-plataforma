import fs from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { pastaDoLote } from "@/lib/importdir";
import type { Draft } from "@/lib/lotes";
import type { Bbox, IndicePaginas } from "@/lib/recorte";
import EditorRecorte from "@/components/EditorRecorte";

export const dynamic = "force-dynamic";

export default async function RecortePage({ params }: { params: Promise<{ id: string; item: string }> }) {
  await requireAdmin();
  const { id, item } = await params;
  const loteId = Number(id), itemId = Number(item);
  if (!Number.isInteger(loteId) || !Number.isInteger(itemId)) notFound();
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, loteId));
  if (!b) notFound();
  const [it] = await db.select().from(s.importItems).where(and(eq(s.importItems.id, itemId), eq(s.importItems.batchId, loteId)));
  if (!it) notFound();
  const d = it.data as Draft;

  // índice das páginas (gerado pelo extrator). Sem ele o editor mostra o comando para gerar.
  let indice: IndicePaginas | null = null;
  try { indice = JSON.parse(await fs.readFile(path.join(pastaDoLote(b.sourceDir), "paginas.json"), "utf-8")); } catch { /* sem páginas ainda */ }

  const ordem = await db.select({ id: s.importItems.id }).from(s.importItems).where(eq(s.importItems.batchId, loteId)).orderBy(asc(s.importItems.position));
  const pos = ordem.findIndex((x) => x.id === itemId);
  const anteriorId = pos > 0 ? ordem[pos - 1].id : null;
  const proximoId = pos >= 0 && pos < ordem.length - 1 ? ordem[pos + 1].id : null;

  const sugeridas = (d.proveniencia ?? []).filter((v) => v.bbox?.length === 4).map((v) => ({ pagina: v.pagina, bbox: v.bbox as Bbox }));
  const titulo = `${d.lingua ? d.lingua.toUpperCase() + " " : ""}item ${d.numero}`;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold">Editor de recorte — {titulo}</h1>
        <span className="text-suave">{b.examLabel}</span>
        <Link href={`/admin/lotes/${loteId}`} className="text-sm text-suave underline">voltar ao lote</Link>
      </div>
      <EditorRecorte
        key={itemId}
        loteId={loteId} itemId={itemId} titulo={titulo} enunciado={d.enunciado ?? ""} bloqueada={it.status === "importada"}
        indice={indice} sourceDir={b.sourceDir} sugeridas={sugeridas}
        cropAtual={d.crop_image ?? null} cropManual={!!d.crop_manual} figuras={d.imagens ?? []}
        anteriorId={anteriorId} proximoId={proximoId}
      />
    </div>
  );
}
