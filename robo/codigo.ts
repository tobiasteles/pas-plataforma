/** Camada "código": tipos (tsc), os testes automáticos que já existem e a checagem de pacotes com vulnerabilidade conhecida. */
import { spawnSync } from "node:child_process";
import { registrar } from "./resultados";

function rodar(cmd: string, timeoutMs: number) {
  const t = Date.now();
  const r = spawnSync(cmd, { shell: true, encoding: "utf8", timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}\n${r.stderr ?? ""}`.trim(), stdout: r.stdout ?? "", ms: Date.now() - t };
}
export async function rodarCodigo() {
  console.log("\nCódigo — tipos, testes automáticos e pacotes");
  const url = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (/seu-dominio|seudominio|exemplo|example\.|meusite|dominio\.com/i.test(url))
    registrar({ codigo: "K6", camada: "codigo", titulo: "NEXT_PUBLIC_SITE_URL parece um endereço de exemplo", estado: "aviso", detalhe: `Está como "${url}". Esse endereço entra na marca d'água do PDF/Word, nos links canônicos e no sitemap. Troque pelo endereço real no .env.local e na Vercel (ou apague a linha se o site ainda não tem domínio).` });
  else registrar({ codigo: "K6", camada: "codigo", titulo: "NEXT_PUBLIC_SITE_URL não é um endereço de exemplo", estado: "ok", detalhe: url || "(não definido)" });
  const itens: [string, string, string, number][] = [
    ["K1", "TypeScript sem erros (tsc)", "npx tsc --noEmit", 240_000],
    ["K2", "Testes da importação pela API (teste:importar)", "npm run -s teste:importar", 60_000],
    ["K3", "Testes do painel do professor (teste:professor)", "npm run -s teste:professor", 60_000],
    ["K4", "Testes da exportação Word/PDF (teste:exportar)", "npm run -s teste:exportar", 120_000],
  ];
  for (const [codigo, titulo, cmd, limite] of itens) {
    const r = rodar(cmd, limite);
    registrar({ codigo, camada: "codigo", titulo, estado: r.ok ? "ok" : "falhou", detalhe: r.ok ? undefined : r.saida.split("\n").slice(-6).join("\n"), ms: r.ms });
  }
  const a = rodar("npm audit --omit=dev --json", 90_000);
  try {
    const rel = JSON.parse(a.stdout);
    const v = rel.metadata?.vulnerabilities ?? {};
    const graves = (v.high ?? 0) + (v.critical ?? 0);
    const quais = Object.values(rel.vulnerabilities ?? {}).filter((x) => { const s = (x as { severity: string }).severity; return s === "high" || s === "critical"; }).map((x) => { const y = x as { name: string; severity: string; fixAvailable?: unknown }; return `${y.name} (${y.severity}${y.fixAvailable && typeof y.fixAvailable === "object" ? `; corrige com ${(y.fixAvailable as { name: string; version: string }).name}@${(y.fixAvailable as { name: string; version: string }).version}` : ""})`; });
    registrar({ codigo: "K5", camada: "codigo", titulo: "Pacotes com vulnerabilidade conhecida (npm audit)", estado: graves ? "aviso" : "ok", detalhe: graves ? `${v.critical ?? 0} crítica(s) e ${v.high ?? 0} alta(s): ${quais.join(", ")} — rode "npm audit" para ver o detalhe` : undefined, ms: a.ms });
  } catch { registrar({ codigo: "K5", camada: "codigo", titulo: "Pacotes com vulnerabilidade conhecida (npm audit)", estado: "pulado", detalhe: "não consegui consultar o npm audit (sem internet?)" }); }
}
