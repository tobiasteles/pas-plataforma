/**
 * Define o papel de uma conta que já existe:
 *   npx tsx scripts/definir-papel.ts email@exemplo.com professor     (ou student / admin)
 * (no PowerShell use `npx tsx ...` direto: o `--` do npm é engolido). Lê o banco de .env.local.
 */
import dotenv from "dotenv";
import { neon } from "@neondatabase/serverless";

dotenv.config({ path: ".env.local" });
dotenv.config();

const PAPEIS = ["student", "professor", "admin"];
const main = async () => {
  const [email, papel] = [process.argv[2]?.trim().toLowerCase(), process.argv[3]?.trim()];
  if (!email || !PAPEIS.includes(papel)) { console.error(`Uso: npx tsx scripts/definir-papel.ts email@exemplo.com ${PAPEIS.join("|")}`); process.exit(1); }
  if (!process.env.DATABASE_URL) { console.error("Falta DATABASE_URL no .env.local."); process.exit(1); }
  const sql = neon(process.env.DATABASE_URL);
  const r = await sql`update users set role = ${papel}::role where lower(email) = ${email} returning name, email, role`;
  if (!r.length) { console.error(`Não achei nenhuma conta com o e-mail ${email}. A pessoa precisa se cadastrar antes.`); process.exit(1); }
  console.log(`${r[0].name} <${r[0].email}> agora é: ${r[0].role}. (Ela precisa sair e entrar de novo para valer.)`);
};
main().catch((e) => { console.error(e); process.exit(1); });
