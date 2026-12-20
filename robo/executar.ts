/**
 * Robô de testes — roda tudo e gera o relatório.
 *   npm run robo                      (pergunta antes de começar)
 *   npm run robo -- --sim             (sem perguntar)
 * Opções: --so-codigo · --so-dados · --so-rotas · --so-navegador (roda só uma camada) · --sem-codigo · --sem-dados · --sem-navegador · --manter (não apaga as contas de teste)
 *         --url-externa (permite testar um endereço que não seja localhost)
 * O site precisa estar rodando (npm run dev em outro terminal).
 */
import { spawnSync } from "node:child_process";
import readline from "node:readline";
import { BASE, RUN, ehLocal, hostBanco, temFlag } from "./config";
import { limparTudo } from "./banco";
import { registrar } from "./resultados";
import { gerarRelatorio } from "./relatorio";
import { rodarCodigo } from "./codigo";
import { rodarRotas } from "./rotas";
import { rodarQualidade } from "./qualidade";

const perguntar = (q: string) => new Promise<string>((res) => { const rl = readline.createInterface({ input: process.stdin, output: process.stdout }); rl.question(q, (a) => { rl.close(); res(a.trim()); }); });

async function main() {
  const inicio = Date.now();
  console.log(`\n=== Robô de testes (rodada ${RUN}) ===`);
  if (!process.env.DATABASE_URL) { console.error("Falta DATABASE_URL no .env.local. O robô precisa do banco para criar as contas de teste."); process.exit(2); }
  if (!ehLocal(BASE) && !temFlag("--url-externa")) { console.error(`O endereço ${BASE} não é local. Por segurança o robô só testa localhost. Para testar de propósito um site publicado, use --url-externa.`); process.exit(2); }
  console.log(`Site testado ....: ${BASE}`);
  console.log(`Banco de dados ..: ${hostBanco()}${ehLocal(BASE) ? "   (o mesmo que o site usa)" : ""}`);
  console.log("O que ele faz no banco: cria 5 contas de teste (e-mails robo.…@example.com), lista, prova e respostas dessas contas, e APAGA tudo no fim.");
  console.log("O que ele NUNCA faz: não mexe em contas e dados de verdade, não roda a Manutenção do admin, não apaga questões nem provas.");
  if (!temFlag("--sim") && (await perguntar("\nDigite SIM para começar: ")).toUpperCase() !== "SIM") { console.log("Cancelado."); process.exit(0); }

  try { const r = await fetch(BASE, { signal: AbortSignal.timeout(20_000), redirect: "manual" }); if (r.status >= 500) throw new Error(`respondeu ${r.status}`); }
  catch (e) { console.error(`\nNão consegui abrir ${BASE} (${e instanceof Error ? e.message : e}).\nAbra OUTRO terminal na pasta do site, rode "npm run dev", espere aparecer "Ready" e rode o robô de novo.`); process.exit(2); }

  await limparTudo().catch(() => undefined); // sobras de uma rodada anterior que foi interrompida
  try {
    const soUma = ["--so-codigo", "--so-dados", "--so-rotas", "--so-navegador"].some(temFlag);
    const roda = (camada: string, sem: string) => (soUma ? temFlag(`--so-${camada}`) : !temFlag(sem));
    if (roda("codigo", "--sem-codigo")) await rodarCodigo();
    if (roda("rotas", "--sem-rotas")) await rodarRotas();
    if (roda("dados", "--sem-dados")) await rodarQualidade();
    if (roda("navegador", "--sem-navegador")) {
      console.log("\nNavegador — aquecendo o site (o modo dev compila cada página na primeira visita)…");
      for (const c of ["/", "/entrar", "/cadastrar", "/questoes", "/questao/x", "/listas", "/simulados", "/desempenho", "/professor", "/provas", "/obras", "/bem-vindo", "/admin"])
        await fetch(BASE + c, { redirect: "manual", signal: AbortSignal.timeout(90_000) }).then((r) => r.arrayBuffer()).catch(() => undefined);
      console.log("Navegador — abrindo o Chrome e fazendo os fluxos…");
      spawnSync("npx playwright test -c robo/navegador/playwright.config.ts", { shell: true, stdio: "inherit", env: { ...process.env, ROBO_RUN: RUN } });
    }
  } catch (e) {
    registrar({ codigo: "X0", camada: "rotas", titulo: "O robô parou por um erro inesperado", estado: "falhou", detalhe: e instanceof Error ? `${e.message}\n${e.stack?.split("\n").slice(1, 4).join("\n")}` : String(e) });
  } finally {
    if (temFlag("--manter")) registrar({ codigo: "L0", camada: "limpeza", titulo: "Contas de teste mantidas (--manter)", estado: "aviso", detalhe: `procure e-mails robo.${RUN}.…@example.com` });
    else {
      try { const l = await limparTudo(); registrar({ codigo: "L0", camada: "limpeza", titulo: "Contas de teste apagadas e nada sobrou", estado: l.sobraram ? "falhou" : "ok", detalhe: l.sobraram ? `${l.sobraram} conta(s) de teste continuam no banco. Apague no SQL Editor do Neon: delete from users where email like 'robo.%@example.com' and name like 'ROBO %';` : `${l.apagadas} conta(s) apagadas` }); }
      catch (e) { registrar({ codigo: "L0", camada: "limpeza", titulo: "Limpeza das contas de teste", estado: "falhou", detalhe: `${e instanceof Error ? e.message : String(e)}. Apague no SQL Editor do Neon: delete from users where email like 'robo.%@example.com' and name like 'ROBO %';` }); }
    }
  }
  const { arquivo, criticos } = gerarRelatorio(Date.now() - inicio);
  console.log(`\nRelatório: ${arquivo}`);
  process.exit(criticos ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(2); });
