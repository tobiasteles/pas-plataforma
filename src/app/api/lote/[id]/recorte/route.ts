import fs from "node:fs/promises";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db, schema as s } from "@/db";
import { getSession } from "@/lib/auth";
import { pastaDoLote } from "@/lib/importdir";
import { ALVOS, type Alvo } from "@/lib/recorte";
import type { Draft } from "@/lib/lotes";

const MAX_BYTES = 6 * 1024 * 1024;
const erro = (msg: string, status = 400) => Response.json({ error: msg }, { status });

/** Descobre o formato pelos primeiros bytes (não confia no nome nem no content-type enviados). */
function formato(b: Buffer): "webp" | "png" | null {
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (b.length > 8 && b[0] === 0x89 && b.toString("ascii", 1, 4) === "PNG") return "png";
  return null;
}

/**
 * Recebe um recorte desenhado à mão no editor e grava em <pasta do lote>/manuais/.
 * Corpo (multipart): item (id do import_items), alvo ("questao" | "figura"), caixas (JSON), arquivo (imagem).
 * Só admin. O que for salvo vira edição da questão (reenviar o lote não desfaz).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sess = await getSession();
  if (!sess || sess.role !== "admin") return erro("proibido", 403);
  const loteId = Number((await params).id);
  let fd: FormData;
  try { fd = await req.formData(); } catch { return erro("Envio inválido."); }

  const itemId = Number(fd.get("item"));
  const alvo = String(fd.get("alvo")) as Alvo;
  const arq = fd.get("arquivo");
  if (!Number.isInteger(itemId) || !ALVOS.includes(alvo)) return erro("Pedido inválido.");
  if (!arq || typeof arq === "string" || arq.size === 0) return erro("Faltou a imagem do recorte."); // (sem instanceof File: Node 18 não tem File global)
  if (arq.size > MAX_BYTES) return erro("Imagem grande demais (máximo 6 MB). Faça um recorte menor.");

  let caixas: { pagina: number; bbox: number[] }[] = [];
  try {
    const c = JSON.parse(String(fd.get("caixas") ?? "[]"));
    if (Array.isArray(c)) caixas = c.filter((x) => Number.isInteger(x?.pagina) && Array.isArray(x?.bbox) && x.bbox.length === 4 && x.bbox.every((n: unknown) => typeof n === "number" && Number.isFinite(n)));
  } catch { /* as caixas são só registro: sem elas o recorte ainda vale */ }

  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, loteId));
  if (!b) return erro("Lote não existe.", 404);
  const [it] = await db.select().from(s.importItems).where(and(eq(s.importItems.id, itemId), eq(s.importItems.batchId, loteId)));
  if (!it) return erro("Questão não encontrada neste lote.", 404);
  if (it.status === "importada") return erro("Essa questão já foi importada para o site; não dá mais para mexer no lote.", 409);

  const buf = Buffer.from(await arq.arrayBuffer());
  const ext = formato(buf);
  if (!ext) return erro("A imagem precisa ser WebP ou PNG.");

  const rel = `manuais/${it.questionId.replace(/[^a-zA-Z0-9_-]/g, "_")}-${alvo}-${Date.now()}.${ext}`;
  try {
    const dir = path.join(pastaDoLote(b.sourceDir), "manuais");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, path.basename(rel)), buf);
  } catch { return erro("Não consegui gravar o arquivo na pasta do lote.", 500); }

  const d = { ...(it.data as Draft) };
  d.recortes_manuais = [...(d.recortes_manuais ?? []), { alvo, arquivo: rel, caixas }];
  // alertas que o recorte resolve saem da lista (os outros ficam)
  const tira = alvo === "questao" ? /recorte gigante/i : /cita figura/i;
  d.motivos_revisao = (d.motivos_revisao ?? []).filter((m) => !tira.test(m));
  if (alvo === "questao") { d.crop_image = rel; d.crop_manual = true; }
  else d.imagens = [...(d.imagens ?? []), rel];
  if (!d.motivos_revisao.length) d.revisar = false;

  await db.update(s.importItems).set({ data: d, edited: true, updatedAt: new Date() }).where(eq(s.importItems.id, itemId));
  revalidatePath(`/admin/lotes/${loteId}`);
  return Response.json({ ok: true, arquivo: rel, alvo });
}
