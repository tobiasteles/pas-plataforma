/**
 * Move as imagens que já estão no Postgres (tabela stored_images) para o Cloudflare R2.
 *
 *   npm run imagens:migrar              copia para o R2 (não apaga nada do Postgres)
 *   npm run imagens:migrar -- --apagar  copia, confere e só então apaga a linha do Postgres
 *
 * Pode parar (Ctrl+C) e rodar de novo: o que já está no R2 é pulado. Lê as chaves de .env.local.
 */
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";
import { AwsClient } from "aws4fetch";
import { lerBase64, mimeSeguro, nomeSeguro } from "../src/lib/imagem";

dotenv.config({ path: ".env.local" });
dotenv.config(); // .env, se existir

const { DATABASE_URL, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
if (!DATABASE_URL || !R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
  console.error("Faltam variáveis no .env.local: DATABASE_URL, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET.");
  process.exit(1);
}
// (o projeto roda scripts em CJS: sem await solto no topo do arquivo, por isso tudo fica dentro de main)
const main = async () => {
  const apagar = process.argv.includes("--apagar");
  const sql = neon(DATABASE_URL);
  const r2 = new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" });
  const url = (nome: string) => `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}/img/${nome}`;

  const nomes = (await sql`SELECT name FROM stored_images ORDER BY name`) as { name: string }[];
  console.log(`${nomes.length} imagens no Postgres.${apagar ? " Modo --apagar: o que for conferido no R2 sai do Postgres." : " (não vou apagar nada do Postgres)"}`);
  let copiadas = 0, puladas = 0, apagadas = 0, falhas = 0;

  for (const [i, { name }] of nomes.entries()) {
    try {
      if (!nomeSeguro(name)) { console.warn(`  ignorada (nome fora do padrão): ${name}`); falhas++; continue; }
      const jaTem = (await r2.fetch(url(name), { method: "HEAD" })).ok;
      if (jaTem) puladas++;
      else {
        const [row] = (await sql`SELECT data, mime FROM stored_images WHERE name = ${name}`) as { data: string; mime: string }[];
        const { mime, base64 } = lerBase64(row.data, row.mime);
        const buf = new Uint8Array(Buffer.from(base64, "base64"));
        const r = await r2.fetch(url(name), { method: "PUT", headers: { "content-type": mimeSeguro(mime, name), "cache-control": "public, max-age=31536000, immutable" }, body: buf });
        if (!r.ok) throw new Error(`R2 respondeu ${r.status}`);
        copiadas++;
      }
      if (apagar) {
        // só apaga depois de conferir que o objeto está mesmo no R2
        if (!(await r2.fetch(url(name), { method: "HEAD" })).ok) throw new Error("não achei no R2 depois de enviar; não apaguei");
        await sql`DELETE FROM stored_images WHERE name = ${name}`;
        apagadas++;
      }
    } catch (e) { falhas++; console.error(`  falhou ${name}: ${(e as Error).message}`); }
    if ((i + 1) % 25 === 0 || i + 1 === nomes.length) console.log(`  ${i + 1}/${nomes.length}`);
  }
  console.log(`Pronto: ${copiadas} copiadas, ${puladas} já estavam no R2, ${apagadas} apagadas do Postgres, ${falhas} com problema.`);
  return falhas ? 1 : 0;
};

main().then((codigo) => process.exit(codigo), (e) => { console.error(e); process.exit(1); });
