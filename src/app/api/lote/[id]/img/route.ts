import fs from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { getSession } from "@/lib/auth";

const MIME: Record<string, string> = { ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

/** Serve imagens/recortes do lote a partir da pasta do extrator. Só admin; nunca sai da pasta do lote. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const sess = await getSession();
  if (!sess || sess.role !== "admin") return new Response("proibido", { status: 403 });
  const { id } = await params;
  const rel = new URL(req.url).searchParams.get("p") ?? "";
  const [b] = await db.select({ dir: s.importBatches.sourceDir }).from(s.importBatches).where(eq(s.importBatches.id, Number(id)));
  if (!b) return new Response("lote não existe", { status: 404 });
  const base = path.resolve(process.env.IMPORT_DIR ?? path.join(process.cwd(), "extrator", "SAIDA"), b.dir);
  const arq = path.resolve(base, rel);
  const ext = path.extname(arq).toLowerCase();
  if (!arq.startsWith(base + path.sep) || !MIME[ext]) return new Response("inválido", { status: 400 });
  try {
    const buf = await fs.readFile(arq);
    return new Response(new Uint8Array(buf), { headers: { "content-type": MIME[ext], "cache-control": "private, max-age=300" } });
  } catch { return new Response("não encontrado", { status: 404 }); }
}
