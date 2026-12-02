import "server-only";
import { AwsClient } from "aws4fetch";
import { eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { lerBase64, mimeSeguro, nomeSeguro } from "@/lib/imagem";
import { lerListaS3, type Existente } from "@/lib/faxina";

/**
 * Imagens das questões. Com as chaves R2_* no .env, ficam no Cloudflare R2 (bucket/img/<nome>);
 * sem elas, ficam na tabela stored_images do Postgres (como era antes; bom para desenvolver sem R2).
 * O endereço público é sempre `api/img/<nome>`: quem já guardou esse endereço no banco não precisa mudar nada.
 */
const env = () => ({ conta: process.env.R2_ACCOUNT_ID, chave: process.env.R2_ACCESS_KEY_ID, segredo: process.env.R2_SECRET_ACCESS_KEY, bucket: process.env.R2_BUCKET });
export function r2Configurado() { const e = env(); return !!(e.conta && e.chave && e.segredo && e.bucket); }

let cliente: AwsClient | null = null;
const r2 = () => (cliente ??= new AwsClient({ accessKeyId: env().chave!, secretAccessKey: env().segredo!, service: "s3", region: "auto" }));
const baseR2 = () => `https://${env().conta}.r2.cloudflarestorage.com/${env().bucket}`;
const urlR2 = (nome: string) => `${baseR2()}/img/${nome}`;

/** Guarda a imagem e devolve o endereço `api/img/<nome>`. Mesmo nome = mesma imagem (sobrescreve no R2, ignora no Postgres). */
export async function guardarImagem(nome: string, buf: Uint8Array, mime: string): Promise<string> {
  if (r2Configurado() && nomeSeguro(nome)) {
    const r = await r2().fetch(urlR2(nome), { method: "PUT", headers: { "content-type": mime, "cache-control": "public, max-age=31536000, immutable" }, body: new Uint8Array(buf) });
    if (!r.ok) throw new Error(`O R2 recusou a imagem ${nome} (erro ${r.status}). Confira as chaves R2_* no .env.local.`);
  } else {
    await db.insert(s.storedImages).values({ name: nome, data: Buffer.from(buf).toString("base64"), mime }).onConflictDoNothing();
  }
  return `api/img/${nome}`;
}

/** Lê a imagem: primeiro no R2 (se configurado), depois no Postgres (imagens antigas). null = não existe. */
export async function lerImagem(nome: string): Promise<{ corpo: Uint8Array; mime: string } | null> {
  if (r2Configurado() && nomeSeguro(nome)) {
    try {
      const r = await r2().fetch(urlR2(nome));
      if (r.ok) return { corpo: new Uint8Array(await r.arrayBuffer()), mime: mimeSeguro(r.headers.get("content-type"), nome) };
    } catch { /* R2 fora do ar: tenta o Postgres */ }
  }
  const [img] = await db.select().from(s.storedImages).where(eq(s.storedImages.name, nome));
  if (!img) return null;
  const { mime, base64 } = lerBase64(img.data, img.mime);
  return { corpo: new Uint8Array(Buffer.from(base64, "base64")), mime: mimeSeguro(mime, nome) };
}

// ---------- manutenção (faxina): listar e apagar ----------

/** Todas as imagens que estão no R2 (pasta img/): nome, tamanho e data. Lança erro se o R2 recusar. Sem R2 configurado: lista vazia. */
export async function listarImagensR2(): Promise<Existente[]> {
  if (!r2Configurado()) return [];
  const out: Existente[] = [];
  let token: string | null = null;
  do {
    const q = new URLSearchParams({ "list-type": "2", prefix: "img/", "max-keys": "1000" });
    if (token) q.set("continuation-token", token);
    const r = await r2().fetch(`${baseR2()}?${q}`);
    if (!r.ok) throw new Error(`O R2 recusou a listagem (erro ${r.status}). Confira se o token tem a permissão “Object Read & Write”.`);
    const { itens, proximo } = lerListaS3(await r.text());
    for (const i of itens) if (i.chave.startsWith("img/") && nomeSeguro(i.chave.slice(4))) out.push({ nome: i.chave.slice(4), tamanho: i.tamanho, data: i.data });
    token = proximo;
  } while (token);
  return out;
}

export async function apagarImagemR2(nome: string): Promise<void> {
  if (!r2Configurado() || !nomeSeguro(nome)) throw new Error("Nome de imagem inválido.");
  const r = await r2().fetch(urlR2(nome), { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`O R2 recusou apagar ${nome} (erro ${r.status}). O token precisa de “Object Read & Write”.`);
}

/** As imagens que ainda estão na tabela stored_images do Postgres (nome, tamanho do texto base64 e data). */
export async function listarImagensPostgres(): Promise<Existente[]> {
  const rows = await db.select({ nome: s.storedImages.name, data: s.storedImages.createdAt, tamanho: sql<number>`length(${s.storedImages.data})` }).from(s.storedImages);
  return rows.map((r) => ({ nome: r.nome, tamanho: Number(r.tamanho) || 0, data: r.data ?? null }));
}

export async function apagarImagensPostgres(nomes: string[]): Promise<void> {
  for (let i = 0; i < nomes.length; i += 200) await db.delete(s.storedImages).where(inArray(s.storedImages.name, nomes.slice(i, i + 200)));
}
