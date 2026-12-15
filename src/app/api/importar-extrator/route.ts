import fs from "node:fs/promises";
import path from "node:path";
import { revalidatePath } from "next/cache";
import { criarLoteDe } from "@/lib/lote-criar";
import { pastaDoLote } from "@/lib/importdir";
import { caminhoSeguro, chaveConfere, idProvaValido, MAX_ARQUIVO } from "@/lib/importar";

export const runtime = "nodejs";
export const maxDuration = 60;

const resp = (corpo: Record<string, unknown>, status = 200) => Response.json(corpo, { status });

/**
 * Recebe a saída do extrator (python processar_pasta.py ... --enviar URL) e cria o lote para revisão em /admin/lotes.
 * Nada vira público aqui: o lote nasce como rascunho, igual ao fluxo pela pasta SAIDA.
 *
 * multipart/form-data:
 *   id_prova   ex.: pas3-2023
 *   f:<caminho> um arquivo por campo, ex.: "f:imagens/fig_ab12.webp", "f:prova.json" (o NOME do campo leva o caminho)
 *   finalizar  "1" no último pedido: cria/atualiza o lote lendo prova.json (que já deve ter sido enviado)
 * Cabeçalho: x-api-key = IMPORTAR_KEY. Sem IMPORTAR_KEY no servidor o endpoint fica desligado.
 * Grava em IMPORT_DIR (disco do servidor): serve para `npm run dev` ou servidor próprio, não para a Vercel.
 */
export async function POST(req: Request) {
  if (process.env.VERCEL) return resp({ error: "Este endpoint grava em disco e não funciona na Vercel. Use no seu computador (npm run dev) ou em um servidor próprio." }, 501);
  const esperada = process.env.IMPORTAR_KEY?.trim();
  if (!esperada) return resp({ error: "Importação por API desligada: defina IMPORTAR_KEY no .env.local." }, 503);
  if (!chaveConfere(req.headers.get("x-api-key"), esperada)) return resp({ error: "Chave inválida." }, 401);

  let fd: FormData;
  try { fd = await req.formData(); } catch { return resp({ error: "Envie multipart/form-data." }, 400); }
  const id = String(fd.get("id_prova") ?? "");
  if (!idProvaValido(id)) return resp({ error: "id_prova inválido (use letras minúsculas, números e hífen, ex.: pas3-2023)." }, 400);
  let dir: string;
  try { dir = pastaDoLote(id); } catch { return resp({ error: "Pasta inválida." }, 400); }

  let gravados = 0;
  const recusados: string[] = [];
  for (const [campo, valor] of fd.entries()) {
    if (!campo.startsWith("f:") || typeof valor === "string") continue;
    const rel = caminhoSeguro(campo.slice(2));
    if (!rel) { recusados.push(campo.slice(2, 80)); continue; }
    if (valor.size > MAX_ARQUIVO) { recusados.push(`${rel} (maior que ${MAX_ARQUIVO / 1024 / 1024} MB)`); continue; }
    const destino = path.join(dir, ...rel.split("/"));
    await fs.mkdir(path.dirname(destino), { recursive: true });
    await fs.writeFile(destino, Buffer.from(await valor.arrayBuffer()));
    gravados++;
  }
  if (recusados.length) return resp({ error: `${recusados.length} arquivo(s) recusado(s): ${recusados.slice(0, 5).join("; ")}`, gravados }, 400);
  if (fd.get("finalizar") !== "1") return resp({ ok: true, gravados });

  const r = await criarLoteDe(id, null);
  if ("error" in r) return resp({ error: r.error, gravados }, 422);
  revalidatePath("/admin/lotes");
  return resp({ ok: true, gravados, ...r, url: `/admin/lotes/${r.batchId}` });
}
