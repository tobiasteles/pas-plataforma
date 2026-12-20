/** Junta os resultados das camadas em robo/relatorio/RELATORIO-<rodada>.md (e ULTIMO-RELATORIO.md). */
import fs from "node:fs";
import path from "node:path";
import { BASE, PASTA_RELATORIO, RAIZ, RUN, hostBanco } from "./config";
import { CRITICOS, lerResultados, type Resultado } from "./resultados";

const base = (c: string) => c.replace(/[a-z]$/, "");
const ICONE = { ok: "✅", falhou: "❌", aviso: "⚠️", pulado: "⏭️" } as const;
const esc = (t: string) => t.replace(/\|/g, "\\|").replace(/\n/g, " ");

/** Itens do TESTES.md: código → { critico, texto }. */
function itensDoChecklist(): Map<string, { critico: boolean; texto: string }> {
  const m = new Map<string, { critico: boolean; texto: string }>();
  const arq = path.join(RAIZ, "TESTES.md");
  if (!fs.existsSync(arq)) return m;
  for (const l of fs.readFileSync(arq, "utf8").split("\n")) {
    const x = /\*\*((?:[A-Z]{1,2}\d+)|(?:0\.\d+))( ★)?\*\*\s*(.*)$/.exec(l);
    if (x) m.set(x[1], { critico: !!x[2], texto: x[3].replace(/\*\*|`/g, "").slice(0, 110) });
  }
  return m;
}

export function gerarRelatorio(ms: number): { arquivo: string; criticos: number } {
  const todos = lerResultados();
  const por = (e: Resultado["estado"]) => todos.filter((r) => r.estado === e);
  const falhas = por("falhou"), avisos = por("aviso"), pulados = por("pulado"), oks = por("ok");
  const criticas = falhas.filter((r) => CRITICOS.has(base(r.codigo)) || CRITICOS.has(r.codigo));
  const ordem = (a: Resultado, b: Resultado) => Number(CRITICOS.has(base(b.codigo))) - Number(CRITICOS.has(base(a.codigo))) || a.codigo.localeCompare(b.codigo, "pt", { numeric: true });
  const L: string[] = [];
  const quando = new Date().toLocaleString("pt-BR");

  L.push(`# Relatório do robô de testes`, "", `- **Rodada:** ${RUN} · **Data:** ${quando} · **Duração:** ${(ms / 1000).toFixed(0)} s`, `- **Site testado:** ${BASE} · **Banco:** ${hostBanco()}`, "");
  L.push(criticas.length
    ? `## ❌ NÃO PUBLIQUE ainda: ${criticas.length} falha(s) crítica(s)`
    : falhas.length ? `## ⚠️ Sem falhas críticas, mas há ${falhas.length} falha(s) para corrigir` : avisos.length ? `## ✅ Sem falhas, mas há ${avisos.length} aviso(s) para olhar` : `## ✅ O robô não achou falhas`, "");
  L.push("| Camada | ✅ passou | ❌ falhou | ⚠️ aviso | ⏭️ pulado |", "|---|---|---|---|---|");
  for (const [c, nome] of [["codigo", "Código (tipos e testes)"], ["dados", "Dados (qualidade das questões)"], ["rotas", "Rotas (quem entra e quem é barrado)"], ["navegador", "Navegador (fluxos clicando)"], ["limpeza", "Limpeza"]] as const) {
    const d = todos.filter((r) => r.camada === c);
    if (d.length) L.push(`| ${nome} | ${d.filter((r) => r.estado === "ok").length} | ${d.filter((r) => r.estado === "falhou").length} | ${d.filter((r) => r.estado === "aviso").length} | ${d.filter((r) => r.estado === "pulado").length} |`);
  }
  L.push("");

  const checklist = itensDoChecklist();
  const bloco = (titulo: string, lista: Resultado[], dica?: string) => {
    if (!lista.length) return;
    L.push(`## ${titulo}`, "");
    if (dica) L.push(dica, "");
    for (const r of [...lista].sort(ordem)) {
      const crit = r.estado === "falhou" && CRITICOS.has(base(r.codigo)) ? " ★ crítico" : "";
      L.push(`### ${ICONE[r.estado]} [${r.codigo}] ${r.titulo}${crit}`, "", `- Camada: ${r.camada}${checklist.get(base(r.codigo)) ? ` · No checklist: “${checklist.get(base(r.codigo))!.texto}”` : ""}`);
      if (r.detalhe) L.push("- O que aconteceu:", "  ```", ...r.detalhe.split("\n").map((x) => `  ${x}`), "  ```");
      if (/playwright install/i.test(r.detalhe ?? "")) L.push("- **Como resolver:** rode uma vez `npx playwright install chromium` e repita o robô.");
      L.push("");
    }
  };
  bloco("❌ Falhas", falhas, "Cada falha diz o que o robô esperava e o que viu. Mande este arquivo para eu corrigir.");
  bloco("⚠️ Avisos (não reprovam, mas vale olhar)", avisos);

  L.push("## ✅ O que passou", "", "| Código | O que foi conferido | Detalhe |", "|---|---|---|");
  for (const r of [...oks].sort(ordem)) L.push(`| ${r.codigo} | ${esc(r.titulo)} | ${r.detalhe ? esc(r.detalhe) : ""} |`);
  L.push("");
  if (pulados.length) { L.push("## ⏭️ Pulados (o robô não conseguiu testar)", ""); for (const r of [...pulados].sort(ordem)) L.push(`- **[${r.codigo}]** ${r.titulo} — ${r.detalhe ?? ""}`); L.push(""); }

  if (checklist.size) {
    const cobertos = new Set(todos.filter((r) => r.estado !== "pulado").map((r) => base(r.codigo)));
    const falta = [...checklist].filter(([c]) => !cobertos.has(c));
    L.push("## 👤 Só uma pessoa testa (o robô não cobre)", "", "Itens do `TESTES.md` que continuam com você. Os ★ são os que bloqueiam a publicação.", "");
    for (const [c, i] of falta) L.push(`- [ ] **${c}${i.critico ? " ★" : ""}** ${i.texto}`);
    L.push("");
  }
  const arqs = fs.readdirSync(PASTA_RELATORIO).filter((f) => f.includes(RUN) && !f.endsWith(".jsonl") && !f.endsWith(".md"));
  L.push("## Arquivos desta rodada", "", `Pasta: \`robo/relatorio/\``, ...arqs.map((f) => `- ${f}`), "", "_Para repetir: `npm run robo`. Todas as contas de teste (robo.…@example.com) são apagadas no fim._", "");
  const arquivo = path.join(PASTA_RELATORIO, `RELATORIO-${RUN}.md`);
  fs.writeFileSync(arquivo, L.join("\n"));
  fs.copyFileSync(arquivo, path.join(PASTA_RELATORIO, "ULTIMO-RELATORIO.md"));
  console.log(`\nResultado: ${oks.length} ok · ${falhas.length} falharam (${criticas.length} críticas) · ${avisos.length} avisos · ${pulados.length} pulados`);
  return { arquivo, criticos: criticas.length };
}
