import { lerImagem } from "@/lib/storage";

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  let img;
  try { img = await lerImagem(name); } catch { return new Response("erro ao ler a imagem", { status: 502 }); }
  if (!img) return new Response("não encontrada", { status: 404 });
  return new Response(new Uint8Array(img.corpo), {
    headers: { "content-type": img.mime, "cache-control": "public, max-age=31536000, s-maxage=31536000, immutable" },
  });
}
