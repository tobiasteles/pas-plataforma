import fs from "node:fs/promises";
import path from "node:path";
import { carregarAvaliacao, textoMarca } from "@/lib/carregar-avaliacao";
import { nomeArquivo } from "@/lib/documento";
import { montarDocx } from "@/lib/exportar-docx";
import { lerImagem } from "@/lib/storage";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Baixa a avaliação em Word (.docx). Só o dono da avaliação (professor/admin) acessa. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await carregarAvaliacao(Number(id));
  if (!doc) return new Response("Avaliação não encontrada.", { status: 404 });
  const marcaPng = await fs.readFile(path.join(process.cwd(), "public", "marca-dagua.png")).then((b) => new Uint8Array(b)).catch(() => null);
  const buf = await montarDocx(doc, {
    marca: textoMarca(), marcaPng,
    carregarImagem: async (nome) => { try { return (await lerImagem(nome))?.corpo ?? null; } catch { return null; } },
  });
  return new Response(new Uint8Array(buf), {
    headers: {
      "content-type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "content-disposition": `attachment; filename="${nomeArquivo(doc.meta.name, "docx")}"`,
      "cache-control": "no-store",
    },
  });
}
