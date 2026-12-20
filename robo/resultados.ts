/** Registro dos resultados (um por linha, num arquivo .jsonl), compartilhado pelas camadas e pelos processos do navegador. */
import fs from "node:fs";
import { ARQ_RESULTADOS } from "./config";

export type Estado = "ok" | "falhou" | "aviso" | "pulado";
export type Resultado = { codigo: string; camada: "codigo" | "dados" | "rotas" | "navegador" | "limpeza"; titulo: string; estado: Estado; detalhe?: string; ms?: number };

/** Itens ★ do TESTES.md que o robô cobre: se falharem, o site não deve ir ao ar. */
export const CRITICOS = new Set(["K1", "K2", "K3", "K4", "V1", "V2", "V6", "V7", "V8", "V10", "C1", "C2", "C5", "C6", "A1", "A5", "A13", "A14", "A15", "P1", "P2", "P3", "P5", "P6", "P7", "P8", "P14", "S1", "S2", "I2", "I3", "L0"]);

export function registrar(r: Resultado) {
  fs.appendFileSync(ARQ_RESULTADOS, JSON.stringify({ ...r, detalhe: r.detalhe?.slice(0, 700) }) + "\n");
  const marca = { ok: "✔", falhou: "✘", aviso: "!", pulado: "-" }[r.estado];
  console.log(`  ${marca} [${r.codigo}] ${r.titulo}${r.estado !== "ok" && r.detalhe ? ` — ${r.detalhe.split("\n")[0].slice(0, 160)}` : ""}`);
}
export function lerResultados(): Resultado[] {
  if (!fs.existsSync(ARQ_RESULTADOS)) return [];
  return fs.readFileSync(ARQ_RESULTADOS, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
}
/** Roda um teste e registra o resultado; erro lançado vira "falhou" (nunca derruba o robô). */
export async function teste(codigo: string, camada: Resultado["camada"], titulo: string, fn: () => Promise<string | void | { aviso: string } | { pulado: string }>) {
  const t = Date.now();
  try {
    const r = await fn();
    if (r && typeof r === "object" && "aviso" in r) registrar({ codigo, camada, titulo, estado: "aviso", detalhe: r.aviso, ms: Date.now() - t });
    else if (r && typeof r === "object" && "pulado" in r) registrar({ codigo, camada, titulo, estado: "pulado", detalhe: r.pulado, ms: Date.now() - t });
    else registrar({ codigo, camada, titulo, estado: "ok", detalhe: typeof r === "string" ? r : undefined, ms: Date.now() - t });
  } catch (e) {
    registrar({ codigo, camada, titulo, estado: "falhou", detalhe: e instanceof Error ? e.message : String(e), ms: Date.now() - t });
  }
}
export function exigir(cond: unknown, msg: string): asserts cond { if (!cond) throw new Error(msg); }
