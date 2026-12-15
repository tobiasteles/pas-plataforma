import { carregarAvaliacao, textoMarca } from "@/lib/carregar-avaliacao";
import { montarHtml } from "@/lib/exportar-html";

export const runtime = "nodejs";

/** Página de impressão (para "Salvar como PDF"). Só o dono da avaliação (professor/admin) acessa. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const doc = await carregarAvaliacao(Number(id));
  if (!doc) return new Response("Avaliação não encontrada.", { status: 404 });
  return new Response(montarHtml(doc, textoMarca(), `/professor/${Number(id)}`), { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex" } });
}
