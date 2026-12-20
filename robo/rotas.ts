/**
 * Camada "rotas": pede cada página como visitante, aluno, professor e admin (login por cookie assinado) e confere
 * quem entra e quem é barrado, as exportações, texto malicioso, a API e os links. Não usa navegador.
 */
import { BASE, RUN } from "./config";
import { criarListaDe, criarPessoa, idsDeExemplo, questoesDeExemplo, type Pessoa } from "./banco";
import { exigir, registrar, teste } from "./resultados";
import { lerZip } from "./zip";

type Resp = { status: number; destino: string | null; texto: string; buf: Buffer; tipo: string; disposicao: string; ms: number };
const ERROS_TECNICOS = ["Application error", "Internal Server Error", "Unhandled Runtime Error", "Server Error", "ECONNREFUSED", "NeonDbError", "stack trace"];
const lentas: string[] = [];

/** Para onde a resposta manda: cabeçalho Location (307) ou, quando o redirect vem no meio da página, a tag meta refresh. */
function destinoDe(status: number, loc: string | null, html: string): string | null {
  const bruto = loc ?? (status === 200 ? /http-equiv="refresh"[^>]*content="\d+;\s*url=([^"]+)"/i.exec(html)?.[1] ?? null : null);
  if (!bruto) return null;
  try { const u = new URL(bruto, BASE); return u.pathname + u.search; } catch { return bruto; }
}
async function pedir(caminho: string, quem: Pessoa | null = null, init: RequestInit = {}): Promise<Resp> {
  const t = Date.now();
  let r: Response | undefined, falha = "";
  for (let tentativa = 0; tentativa < 3 && !r; tentativa++) {
    try { r = await fetch(BASE + caminho, { redirect: "manual", signal: AbortSignal.timeout(60_000), ...init, headers: { ...(quem ? { cookie: quem.cookie } : {}), ...(init.headers as Record<string, string> | undefined) } }); }
    catch (e) { falha = `${e instanceof Error ? e.message : e}${(e as { cause?: { code?: string } }).cause?.code ? ` (${(e as { cause: { code: string } }).cause.code})` : ""}`; await new Promise((ok) => setTimeout(ok, 1500)); }
  }
  if (!r) return { status: 0, destino: null, texto: `ERRO DE REDE: ${falha}`, buf: Buffer.alloc(0), tipo: "", disposicao: "", ms: Date.now() - t };
  const buf = Buffer.from(await r.arrayBuffer());
  const tipo = r.headers.get("content-type") ?? "";
  const texto = /text|json|xml/.test(tipo) ? buf.toString("utf8") : "";
  const ms = Date.now() - t;
  if (ms > 5000 && !/docx/.test(tipo)) lentas.push(`${caminho} (${(ms / 1000).toFixed(1)} s)`);
  return { status: r.status, destino: destinoDe(r.status, r.headers.get("location"), texto), texto, buf, tipo, disposicao: r.headers.get("content-disposition") ?? "", ms };
}
const semErroTecnico = (r: Resp, caminho: string) => {
  exigir(r.status !== 0, `${caminho}: ${r.texto}`);
  exigir(r.status < 500, `${caminho} respondeu ${r.status}`);
  const achou = ERROS_TECNICOS.find((e) => r.texto.includes(e));
  exigir(!achou, `${caminho} mostra erro técnico ("${achou}")`);
};
const abre = async (caminho: string, quem: Pessoa | null) => { const r = await pedir(caminho, quem); exigir(r.status === 200, `${caminho} deveria abrir (200), respondeu ${r.status}${r.destino ? ` → ${r.destino}` : ""}`); semErroTecnico(r, caminho); return r; };
const barra = async (caminho: string, quem: Pessoa | null, para: "/entrar" | "/") => {
  const r = await pedir(caminho, quem);
  exigir(r.destino === para, `${caminho} deveria mandar para ${para}, mas respondeu ${r.status}${r.destino ? ` → ${r.destino}` : " (mostrou a página)"}`);
};
/** "Não encontrada" de verdade (404) ou "soft 404": status 200 com a tela "Não achamos essa página". */
const naoEncontrada = (r: Resp) => r.status === 404 || (r.status === 200 && r.texto.includes("Não achamos essa página"));
const soft404 = (rs: Resp[]) => rs.some((r) => r.status === 200)
  ? { aviso: "Bloqueou certo e não vazou nada, mas respondeu 200 (\"soft 404\") em vez de 404, por causa do loading.tsx da raiz. Não é falha de segurança; só afeta quem lê o código HTTP." } : undefined;
const links = (html: string) => [...new Set([...html.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]))];

export async function rodarRotas() {
  console.log("\nRotas — criando contas de teste…");
  const aluno = await criarPessoa("student", "aluno");
  const prof = await criarPessoa("professor", "prof");
  const prof2 = await criarPessoa("professor", "prof2");
  const admin = await criarPessoa("admin", "admin");
  const ex = await idsDeExemplo();
  const qs = await questoesDeExemplo(8);
  const ids = qs.map((q) => q.id);
  const nomeProva = `ROBO Prova <b>1º</b> & Cia ${RUN}`;
  const nomeXss = `ROBO <script>alert(1)</script> ${RUN}`;
  const listaProf = ids.length ? await criarListaDe(prof.id, nomeProva, "prova", ids, { institution: "Colégio Robô", className: "2º B", subjectName: "Matemática", applyDate: "2026-12-14", instructions: "Sem calculadora." }) : null;
  if (ids.length) await criarListaDe(aluno.id, nomeXss, "estudo", ids.slice(0, 2));

  const ADMIN_PAGINAS = ["/admin", "/admin/cursos", "/admin/lotes", "/admin/manutencao", "/admin/obras", "/admin/provas", "/admin/questoes", "/admin/questoes/nova"];
  const PROTEGIDAS = ["/listas", "/simulados", "/desempenho", "/cursos", "/bem-vindo"];

  console.log("Rotas — visitante");
  await teste("V1", "rotas", "Página inicial abre sem erro", async () => { const r = await abre("/", null); exigir(/<title/i.test(r.texto), "sem <title>"); });
  await teste("V2", "rotas", "Questões: lista, filtros, busca e páginas", async () => {
    for (const q of ["/questoes", "/questoes?etapa=PAS1", "/questoes?ano=2005", "/questoes?tipo=A&tipo=C", "/questoes?q=energia", "/questoes?pagina=2", "/questoes?pagina=9999"]) await abre(q, null);
  });
  await teste("S2", "rotas", "Busca com texto estranho não dá erro 500", async () => {
    const ruins = ['"', "'", "%", "\\", "-", "--", "a OR b", "<script>", "%00", "é ã ç", "x".repeat(400), "\"frase sem fechar", "(", ")", ":*", "&|!"];
    for (const t of ruins) { const r = await pedir(`/questoes?q=${encodeURIComponent(t)}`, null); semErroTecnico(r, `/questoes?q=${t.slice(0, 20)}`); }
  });
  await teste("V3", "rotas", "Página de uma questão", async () => { if (!ex.questao) return { pulado: "banco sem questões" }; await abre(`/questao/${encodeURIComponent(ex.questao)}`, null); });
  await teste("V4", "rotas", "Provas e obras", async () => {
    const p = await abre("/provas", null);
    const um = links(p.texto).find((l) => /^\/provas\/[^/]+$/.test(l)); if (um) await abre(um, null);
    await abre("/obras", null); if (ex.obra) await abre(`/obras/${ex.obra}`, null);
    return um ? undefined : { aviso: "nenhuma prova listada em /provas para abrir" };
  });
  await teste("V5", "rotas", "Contato, termos e privacidade", async () => { for (const c of ["/contato", "/termos", "/privacidade"]) await abre(c, null); });
  await teste("V6", "rotas", "Páginas privadas mandam o visitante para /entrar", async () => { for (const c of PROTEGIDAS) await barra(c, null, "/entrar"); });
  await teste("V7", "rotas", "/revisao sem login manda para /entrar", async () => barra("/revisao", null, "/entrar"));
  await teste("V8", "rotas", "Admin e professor barram o visitante (inclusive Word e PDF)", async () => {
    const id = listaProf?.id ?? 1;
    for (const c of ["/admin", "/admin/questoes", "/professor", `/professor/${id}`, `/professor/${id}/docx`, `/professor/${id}/imprimir`]) await barra(c, null, "/entrar");
  });
  await teste("V9", "rotas", "Endereço inexistente dá 404 amigável", async () => { const r = await pedir("/robo-nao-existe-xyz", null); exigir(r.status === 404, `esperava 404, veio ${r.status}`); semErroTecnico({ ...r, status: 200 }, "/robo-nao-existe-xyz"); });
  await teste("V10", "rotas", "Menu do visitante: sem Admin nem Professor", async () => {
    const r = await abre("/", null);
    exigir(!/href="\/admin"/.test(r.texto) && !/href="\/professor"/.test(r.texto), "o menu do visitante tem link para /admin ou /professor");
    exigir(/href="\/entrar"/.test(r.texto), "o menu do visitante não tem link Entrar");
  });

  console.log("Rotas — aluno");
  await teste("A0", "rotas", "Aluno abre as páginas dele", async () => { for (const c of [...PROTEGIDAS, "/revisao", "/questoes"]) await abre(c, aluno); });
  await teste("A13", "rotas", "Aluno barrado no /admin (volta para a inicial)", async () => { for (const c of ADMIN_PAGINAS) await barra(c, aluno, "/"); });
  await teste("A14", "rotas", "Aluno barrado no /professor, Word e PDF", async () => {
    const id = listaProf?.id ?? 1;
    for (const c of ["/professor", `/professor/${id}`, `/professor/${id}/docx`, `/professor/${id}/imprimir`]) await barra(c, aluno, "/");
  });
  await teste("A15", "rotas", "Aluno não abre lista de outra pessoa", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const r = await pedir(`/listas/${listaProf.id}`, aluno);
    exigir(naoEncontrada(r), `esperava "não encontrada", veio ${r.status}`);
    exigir(!r.texto.includes("ROBO Prova"), "a página da lista alheia mostrou o nome dela");
    return soft404([r]);
  });
  await teste("A16", "rotas", "Listas do aluno e do professor não se misturam", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const a = await abre("/listas", aluno);
    exigir(!a.texto.includes("ROBO Prova"), "a lista do professor apareceu em /listas do aluno");
    const p = await abre("/professor", prof);
    exigir(!p.texto.includes("ROBO &lt;script&gt;") && !p.texto.includes("alert(1)"), "a lista de estudo do aluno apareceu no painel do professor");
  });
  await teste("V10b", "rotas", "Menu do aluno: sem Admin nem Professor", async () => {
    const r = await abre("/questoes", aluno);
    exigir(!/href="\/admin"/.test(r.texto) && !/href="\/professor"/.test(r.texto), "o menu do aluno mostra Admin ou Professor");
  });

  console.log("Rotas — professor");
  await teste("P1", "rotas", "Professor: painel abre, link no menu, /admin barrado", async () => {
    const r = await abre("/professor", prof);
    exigir(/href="\/professor"/.test(r.texto), "o menu do professor não tem o link Professor");
    await barra("/admin", prof, "/");
  });
  await teste("P14", "rotas", "Outro professor não acessa avaliação alheia (nem Word nem PDF)", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const rs: Resp[] = [];
    for (const c of [`/professor/${listaProf.id}`, `/professor/${listaProf.id}/docx`, `/professor/${listaProf.id}/imprimir`]) {
      const r = await pedir(c, prof2); rs.push(r);
      exigir(naoEncontrada(r), `${c} deveria dar "não encontrada" para outro professor, deu ${r.status}`);
      exigir(!r.texto.includes("ROBO Prova") && !r.buf.includes("ROBO Prova"), `${c} mostrou conteúdo alheio`);
    }
    const lista = await abre("/professor", prof2); exigir(!lista.texto.includes(`Cia ${RUN}`), "a avaliação do professor 1 apareceu na lista do professor 2");
    return soft404(rs);
  });
  await teste("P7a", "rotas", "Word (.docx) baixa e é um arquivo válido com marca d'água", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const r = await pedir(`/professor/${listaProf.id}/docx`, prof);
    exigir(r.status === 200, `respondeu ${r.status}`);
    exigir(/wordprocessingml/.test(r.tipo), `tipo inesperado: ${r.tipo}`);
    exigir(/attachment/.test(r.disposicao) && /\.docx/.test(r.disposicao), `cabeçalho de download estranho: ${r.disposicao}`);
    const zip = lerZip(r.buf);
    exigir(zip.has("word/document.xml"), "o .docx não tem word/document.xml");
    const cab = [...zip.keys()].find((k) => /^word\/header\d*\.xml$/.test(k));
    exigir(cab && zip.get(cab)!.toString().includes('behindDoc="1"'), "sem marca d'água atrás do texto no cabeçalho");
    const corpo = zip.get("word/document.xml")!.toString();
    exigir(corpo.includes("Colégio Robô".toUpperCase()), "instituição ausente no cabeçalho do documento");
    exigir(corpo.includes("&lt;b&gt;"), "o título com <b> deveria aparecer como texto, não como formatação");
    return `${(r.buf.length / 1024).toFixed(0)} KB, ${[...zip.keys()].filter((k) => k.startsWith("word/media/")).length} imagens`;
  });
  await teste("P8a", "rotas", "Página de impressão (PDF) completa e com marca d'água", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const r = await pedir(`/professor/${listaProf.id}/imprimir`, prof);
    exigir(r.status === 200 && /html/.test(r.tipo), `respondeu ${r.status} (${r.tipo})`);
    exigir(r.texto.includes('class="marca"'), "sem marca d'água");
    const n = (r.texto.match(/<section class="q">/g) ?? []).length;
    exigir(n === ids.length, `esperava ${ids.length} questões, achei ${n}`);
    exigir(r.texto.includes("Gabarito"), "sem gabarito no fim");
    exigir(!r.texto.includes("<b>1º</b>") && r.texto.includes("&lt;b&gt;1º&lt;/b&gt;"), "o título com <b> não foi escapado");
  });
  await teste("P12", "rotas", "Todas as figuras da avaliação abrem (nenhuma imagem quebrada)", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const r = await pedir(`/professor/${listaProf.id}/imprimir`, prof);
    const imgs = [...new Set([...r.texto.matchAll(/<img src="(\/api\/img\/[^"]+)"/g)].map((m) => m[1]))].slice(0, 30);
    if (!imgs.length) return { pulado: "as questões sorteadas não têm figuras" };
    const quebradas: string[] = [];
    for (const i of imgs) { const x = await pedir(i, null); if (x.status !== 200 || !/image/.test(x.tipo)) quebradas.push(`${i} (${x.status})`); }
    exigir(!quebradas.length, `${quebradas.length} de ${imgs.length} figuras quebradas: ${quebradas.slice(0, 3).join(", ")}`);
    return `${imgs.length} figuras conferidas`;
  });
  await teste("P10", "rotas", "Avaliação sem questões exporta sem quebrar", async () => {
    const vazia = await criarListaDe(prof.id, `ROBO vazia ${RUN}`, "lista", []);
    const d = await pedir(`/professor/${vazia.id}/docx`, prof); exigir(d.status === 200, `Word respondeu ${d.status}`);
    const i = await pedir(`/professor/${vazia.id}/imprimir`, prof); exigir(i.status === 200 && i.texto.includes("ainda não tem questões"), `PDF respondeu ${i.status}`);
  });

  await teste("S1", "rotas", "Texto malicioso aparece como texto, nunca como código", async () => {
    if (!listaProf) return { pulado: "banco sem questões" };
    const paginas: [string, Pessoa][] = [["/listas", aluno], ["/professor", prof], [`/professor/${listaProf.id}`, prof], [`/professor/${listaProf.id}/imprimir`, prof]];
    for (const [c, quem] of paginas) {
      const r = await abre(c, quem);
      exigir(!r.texto.includes("<script>alert(1)</script>"), `${c}: <script> chegou cru na página`);
      exigir(!r.texto.includes("<b>1º</b>"), `${c}: <b> chegou cru na página`);
    }
  });

  console.log("Rotas — admin");
  await teste("AD1", "rotas", "Admin abre todas as páginas do painel (e os links dele)", async () => {
    for (const c of ADMIN_PAGINAS) await abre(c, admin);
    await abre("/professor", admin);
    const home = await abre("/admin", admin);
    const filhos = links(home.texto).filter((l) => l.startsWith("/admin") && !ADMIN_PAGINAS.includes(l)).slice(0, 20);
    for (const c of filhos) await abre(c, admin);
    return `${ADMIN_PAGINAS.length + filhos.length + 1} páginas`;
  });
  await teste("AD1b", "rotas", "Páginas de detalhe do admin (prova, questão, lote)", async () => {
    const lista = await abre("/admin/questoes", admin);
    const det = links(lista.texto).filter((l) => /^\/admin\/(questoes|provas|lotes)\/[^/]+$/.test(l) && !l.endsWith("/nova")).slice(0, 6);
    for (const c of det) await abre(c, admin);
    return det.length ? `${det.length} páginas` : { aviso: "nenhum link de detalhe encontrado para abrir" };
  });

  console.log("Rotas — API e links");
  await teste("S7", "rotas", "API: figura inexistente e rotas de lote sem permissão", async () => {
    const a = await pedir("/api/img/robo-nao-existe-xyz.webp", null); exigir(a.status === 404, `figura inexistente deveria dar 404, deu ${a.status}`);
    for (const c of ["/api/lote/1/img", "/api/lote/1/recorte"]) for (const quem of [null, aluno]) {
      const r = await pedir(c, quem); exigir(r.status !== 200, `${c} respondeu 200 para ${quem ? "aluno" : "visitante"}`); exigir(r.status < 500, `${c} deu erro ${r.status}`);
    }
  });
  const chave = process.env.IMPORTAR_KEY?.trim();
  const form = (campos: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(campos)) f.set(k, v); return f; };
  await teste("I3", "rotas", chave ? "Importação por API: recusa sem chave" : "Importação por API desligada sem IMPORTAR_KEY", async () => {
    const r = await pedir("/api/importar-extrator", null, { method: "POST", body: form({ id_prova: "pas1-2099" }) });
    exigir(r.status === (chave ? 401 : 503), `esperava ${chave ? 401 : 503}, veio ${r.status}`);
  });
  await teste("I2", "rotas", "Importação por API: chave errada e caminhos perigosos", async () => {
    const r1 = await pedir("/api/importar-extrator", null, { method: "POST", headers: { "x-api-key": "chave-errada" }, body: form({ id_prova: "pas1-2099" }) });
    exigir(r1.status === (chave ? 401 : 503), `chave errada: esperava ${chave ? 401 : 503}, veio ${r1.status}`);
    if (!chave) return { pulado: "sem IMPORTAR_KEY no .env.local, só deu para conferir que o endpoint está desligado" };
    const f = form({ id_prova: "pas1-2099" }); f.set("f:imagens/../../x.webp", new Blob(["x"]), "x.webp"); f.set("f:manuais/y.webp", new Blob(["y"]), "y.webp");
    const r2 = await pedir("/api/importar-extrator", null, { method: "POST", headers: { "x-api-key": chave }, body: f });
    exigir(r2.status === 400, `caminho perigoso deveria dar 400, deu ${r2.status}`);
    const r3 = await pedir("/api/importar-extrator", null, { method: "POST", headers: { "x-api-key": chave }, body: form({ id_prova: "../etc" }) });
    exigir(r3.status === 400, `id_prova perigoso deveria dar 400, deu ${r3.status}`);
  });
  await teste("L1", "rotas", "Rastreador de links: nenhum link quebrado (visitante, aluno, professor, admin)", async () => {
    const quebrados: string[] = [];
    let vistos = 0;
    for (const quem of [null, aluno, prof, admin]) {
      const fila = ["/"]; const feitos = new Set<string>();
      while (fila.length && feitos.size < 40) {
        const c = fila.shift()!; if (feitos.has(c)) continue; feitos.add(c);
        if (/^\/(api|_next|dados|img)\b/.test(c) || /\.(png|jpe?g|webp|svg|ico|pdf|docx)$/.test(c) || /\/(docx|imprimir)$/.test(c)) continue;
        const r = await pedir(c, quem); vistos++;
        const ok = r.status === 200 || (r.status >= 300 && r.status < 400);
        if (!ok || ERROS_TECNICOS.some((e) => r.texto.includes(e))) quebrados.push(`${c} (${r.status}) como ${quem ? quem.nome.split(" ")[1] : "visitante"}`);
        if (r.status === 200) for (const l of links(r.texto)) if (!feitos.has(l)) fila.push(l);
      }
    }
    exigir(!quebrados.length, `${quebrados.length} link(s) com problema: ${[...new Set(quebrados)].slice(0, 6).join("; ")}`);
    return `${vistos} páginas visitadas`;
  });
  if (lentas.length) registrar({ codigo: "R2", camada: "rotas", titulo: "Páginas lentas (mais de 5 s)", estado: "aviso", detalhe: `${[...new Set(lentas)].slice(0, 8).join("; ")} — no modo dev (npm run dev) o site compila cada página na primeira visita; para medir de verdade use npm run build e npm start` });
}
