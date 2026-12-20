/** Configuração e travas de segurança do robô de testes. */
import fs from "node:fs";
import path from "node:path";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });
dotenv.config();

export const RAIZ = process.cwd();
export const BASE = (process.env.ROBO_URL ?? "http://127.0.0.1:3000").replace(/\/+$/, "");
/** Identifica esta rodada (aaammddhhmmss). Os dados de teste levam esse número no nome. */
export const RUN = process.env.ROBO_RUN ?? new Date().toISOString().replace(/\D/g, "").slice(2, 14);
export const DOMINIO = "example.com"; // domínio reservado: nunca é um e-mail de verdade
export const PREFIXO = "robo.";
export const SENHA = "Robo-Teste-12345";
export const email = (rotulo: string) => `${PREFIXO}${RUN}.${rotulo}@${DOMINIO}`;
export const nomeDe = (rotulo: string) => `ROBO ${rotulo} ${RUN}`;
export const PASTA_RELATORIO = path.join(RAIZ, "robo", "relatorio");
export const ARQ_RESULTADOS = path.join(PASTA_RELATORIO, `resultados-${RUN}.jsonl`);
fs.mkdirSync(PASTA_RELATORIO, { recursive: true });

export const hostBanco = () => { try { return new URL(process.env.DATABASE_URL ?? "").host; } catch { return "(DATABASE_URL ausente)"; } };
export const ehLocal = (url: string) => { try { return /^(localhost|127\.|\[?::1\]?$)/.test(new URL(url).hostname); } catch { return false; } };
export const temFlag = (f: string) => process.argv.includes(f);
