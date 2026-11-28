import "server-only";
import { AwsClient } from "aws4fetch";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { lerBase64, mimeSeguro, nomeSeguro } from "@/lib/imagem";

/**
 * Imagens das questões. Com as chaves R2_* no .env, ficam no Cloudflare R2 (bucket/img/<nome>);
 * sem elas, ficam na tabela stored_images do Postgres (como era antes; bom para desenvolver sem R2).
 * O endereço público é sempre `api/img/<nome>`: quem já guardou esse endereço no banco não precisa mudar nada.
 */
const env = () => ({ conta: process.env.R2_ACCOUNT_ID, chave: process.env.R2_ACCESS_KEY_ID, segredo: process.env.R2_SECRET_ACCESS_KEY, bucket: process.env.R2_BUCKET });
export function r2Configurado() { const e = env(); return !!(e.conta && e.chave && e.segredo && e.bucket); }

let cliente: AwsClient | null = null;
const r2 = () => (cliente ??= new AwsClient({ accessKeyId: env().chave!, secretAccessKey: env().segredo!, service: "s3", region: "auto" }));
const urlR2 = (nome: string) => `https://${env().conta}.r2.cloudflarestorage.com/${env().bucket}/img/${nome}`;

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
