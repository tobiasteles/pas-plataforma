/**
 * Camada "navegador": um Chrome de verdade faz o que uma pessoa faria. Os códigos [C1], [P7]... são os do TESTES.md.
 * Os testes de cada bloco rodam em ordem (um usa o que o anterior criou).
 */
import fs from "node:fs";
import path from "node:path";
import { test as base, expect, type BrowserContext, type Page } from "@playwright/test";
import { garantirPessoa, listaDoBanco, ordemDaLista, questoesDeExemplo, respostasDe, usuariosComEmail, type Pessoa } from "../banco";
import { BASE, DOMINIO, PASTA_RELATORIO, PREFIXO, RUN, SENHA } from "../config";
import { registrar } from "../resultados";
import { lerZip } from "../zip";

/** Junta os erros de JavaScript do navegador em cada teste e os registra como aviso (não reprova o teste). */
const test = base.extend<object>({
  page: async ({ page }, use, info) => {
    const erros: string[] = [];
    page.on("pageerror", (e) => erros.push(e.message));
    page.on("console", (m) => { if (m.type() === "error" && !/favicon|Failed to load resource.*(404|401)/i.test(m.text())) erros.push(m.text()); });
    await use(page);
    const unicos = [...new Set(erros)];
    if (unicos.length) registrar({ codigo: "R1", camada: "navegador", titulo: `Erros de JavaScript no console (${info.title.replace(/^\[[^\]]+\]\s*/, "")})`, estado: "aviso", detalhe: unicos.slice(0, 3).join(" | ") });
  },
});

const entrarComo = async (context: BrowserContext, p: Pessoa) => {
  const [nome, valor] = p.cookie.split(/=(.*)/s);
  await context.addCookies([{ name: nome, value: valor, url: BASE }]);
};
const entrarPelaTela = async (page: Page, e: string, senha = SENHA) => {
  await page.goto("/entrar");
  await page.getByPlaceholder("E-mail").fill(e);
  await page.getByPlaceholder("Senha").fill(senha);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
};
const emailDe = (r: string) => `${PREFIXO}${RUN}.${r}@${DOMINIO}`;
const ETAPA: Record<string, string> = { PAS1: "PAS 1", PAS2: "PAS 2", PAS3: "PAS 3" };

// ───────────────────────── Conta ─────────────────────────
test.describe.serial("Conta", () => {
  const eNovo = emailDe("novo");
  const nomeNovo = `ROBO <i id="xss-robo">x</i> novo ${RUN}`;
  const preencherCadastro = async (page: Page, nome: string, e: string, senha: string) => {
    await page.goto("/cadastrar");
    await page.getByPlaceholder("Nome").fill(nome);
    await page.getByPlaceholder("E-mail").fill(e);
    await page.getByPlaceholder(/Senha/).fill(senha);
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: "Criar conta", exact: true }).click();
  };

  test("[C1] Cadastro com dados válidos cria a conta e entra logado", async ({ page }) => {
    await preencherCadastro(page, nomeNovo, eNovo, SENHA);
    await expect(page).toHaveURL(/\/bem-vindo/);
  });
  test("[C4] Nome com HTML aparece como texto, sem virar formatação", async ({ page }) => {
    await entrarPelaTela(page, eNovo);
    await expect(page).toHaveURL(/\/questoes/);
    for (const c of ["/bem-vindo", "/desempenho", "/listas", "/questoes"]) { await page.goto(c); await expect(page.locator("#xss-robo")).toHaveCount(0); }
  });
  test("[C5] Sair volta ao visitante e o Voltar não mostra páginas privadas", async ({ page }) => {
    await entrarPelaTela(page, eNovo);
    await expect(page).toHaveURL(/\/questoes/);
    await page.getByRole("button", { name: "Sair" }).click();
    await expect(page).toHaveURL(new RegExp(`^${BASE.replace(/[.]/g, "\\.")}/?$`));
    await page.goto("/listas");
    await expect(page).toHaveURL(/\/entrar/);
    await page.goBack();
    await page.goto("/desempenho");
    await expect(page).toHaveURL(/\/entrar/);
  });
  test("[C2] Cadastro com e-mail repetido mostra mensagem clara", async ({ page }) => {
    await preencherCadastro(page, "ROBO repetido", eNovo, SENHA);
    await expect(page.getByText("Este e-mail já está cadastrado.")).toBeVisible();
    await expect(page).toHaveURL(/\/cadastrar/);
  });
  test("[C3] Senha curta e e-mail inválido não criam conta", async ({ page }) => {
    const curto = emailDe("curto");
    await preencherCadastro(page, "ROBO curto", curto, "abc");
    await expect(page).toHaveURL(/\/cadastrar/);
    await page.getByPlaceholder("E-mail").fill("isto-nao-e-email");
    await page.getByPlaceholder(/Senha/).fill(SENHA);
    await page.getByRole("button", { name: "Criar conta", exact: true }).click();
    await expect(page).toHaveURL(/\/cadastrar/);
    expect(await usuariosComEmail(curto)).toBe(0);
  });
  test("[C6] Senha errada dá erro genérico; senha certa entra", async ({ page }) => {
    await entrarPelaTela(page, eNovo, "senha-errada-123");
    await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
    await expect(page).toHaveURL(/\/entrar/);
    await entrarPelaTela(page, eNovo);
    await expect(page).toHaveURL(/\/questoes/);
  });
  test("[C7] E-mail em maiúsculas entra normalmente", async ({ page }) => {
    await entrarPelaTela(page, eNovo.toUpperCase());
    await expect(page).toHaveURL(/\/questoes/);
  });
});

// ───────────────────────── Aluno ─────────────────────────
test.describe.serial("Aluno", () => {
  let aluno: Pessoa;
  test.beforeAll(async () => { aluno = await garantirPessoa("student", "aluno2"); });

  test("[A1] Responder questões de cada tipo (C/E, numérica, múltipla escolha, discursiva) grava a resposta", async ({ page, context }) => {
    const qs = await questoesDeExemplo(8);
    test.skip(!qs.length, "o banco não tem questões");
    await entrarComo(context, aluno);
    const feitas: string[] = [];
    for (const q of qs) {
      await page.goto(`/questao/${encodeURIComponent(q.id)}`);
      if (q.itemType === "A") await page.getByRole("radiogroup", { name: "Sua resposta" }).getByRole("radio", { name: /Certo/ }).click();
      else if (q.itemType === "B") for (const i of [1, 2, 3]) await page.getByLabel(`Dígito ${i} de 3`).fill(String(i));
      else if (q.itemType === "C") await page.getByRole("radiogroup", { name: "Alternativas" }).getByRole("radio").first().click();
      else await page.locator("textarea").first().fill("Resposta escrita pelo robô de testes.");
      await page.getByRole("button", { name: q.itemType === "D" ? "Registrar resposta" : "Responder", exact: true }).click();
      await expect.poll(() => respostasDe(aluno.id, q.id), { timeout: 20_000, message: `a resposta da questão ${q.id} (tipo ${q.itemType}) não foi gravada` }).toBeGreaterThan(0);
      feitas.push(q.itemType);
    }
    console.log(`     tipos respondidos: ${feitas.join(", ")}`);
  });

  test("[A5] Lista de estudo: criar, adicionar questão, remover e excluir", async ({ page, context }) => {
    test.skip(!(await questoesDeExemplo(1)).length, "o banco não tem questões");
    await entrarComo(context, aluno);
    const nome = `ROBO lista ${RUN}`;
    await page.goto("/listas");
    await page.getByPlaceholder(/Nome da lista/).fill(nome);
    await page.getByRole("button", { name: "Criar", exact: true }).click();
    await expect(page.getByText(nome).first()).toBeVisible();
    await page.goto("/questoes");
    await page.getByRole("button", { name: "+ lista" }).first().click();
    await expect(page.getByRole("button", { name: "✓ adicionada" }).first()).toBeVisible();
    await page.goto("/listas");
    await page.getByRole("link", { name: new RegExp(nome) }).first().click();
    await expect(page.getByRole("button", { name: "Remover", exact: true })).toHaveCount(1);
    await page.getByRole("button", { name: "Remover", exact: true }).click();
    await expect(page.getByText(/Lista vazia/)).toBeVisible();
    await page.getByRole("button", { name: "Excluir lista" }).click();
    await expect(page).toHaveURL(/\/listas$/);
    await expect(page.getByText(nome)).toHaveCount(0);
  });

  test("[S1b] Nome de lista malicioso não executa código na tela", async ({ page, context }) => {
    await entrarComo(context, aluno);
    let alerta = false;
    page.on("dialog", (d) => { alerta = true; void d.dismiss(); });
    await page.goto("/listas");
    await page.getByPlaceholder(/Nome da lista/).fill(`<img src=x onerror=alert(1)> ROBO ${RUN}`);
    await page.getByRole("button", { name: "Criar", exact: true }).click();
    await page.goto("/listas");
    await page.waitForTimeout(800);
    expect(alerta, "um alert() disparou: o nome da lista foi tratado como HTML").toBe(false);
    await expect(page.locator('img[src="x"]')).toHaveCount(0);
  });
});

// ───────────────────────── Professor ─────────────────────────
test.describe.serial("Professor", () => {
  let prof: Pessoa;
  let id = 0;
  const titulo = `ROBO Prova <b>UI</b> & Cia ${RUN}`;
  test.beforeAll(async () => { prof = await garantirPessoa("professor", "prof"); });
  const abrir = async (page: Page) => { await page.goto(`/professor/${id}`); await expect(page.getByRole("heading", { level: 1 })).toBeVisible(); };

  test("[P2] Criar uma prova pelo painel", async ({ page, context }) => {
    await entrarComo(context, prof);
    await page.goto("/professor");
    await page.getByLabel("Título").fill(titulo);
    await page.getByLabel("Tipo").selectOption({ label: "Prova" });
    await page.getByLabel("Turma / série").fill("3º A");
    await page.getByLabel("Disciplina").fill("Física");
    await page.getByLabel("Data").fill("2026-12-15");
    await page.getByRole("button", { name: "Criar e escolher questões" }).click();
    await expect(page).toHaveURL(/\/professor\/\d+/);
    id = Number(/professor\/(\d+)/.exec(page.url())![1]);
    await expect(page.locator("h1 b")).toHaveCount(0); // o <b> do título não pode virar negrito
  });

  test("[P3] Salvar o cabeçalho e as opções; tudo continua ao recarregar", async ({ page, context }) => {
    await entrarComo(context, prof);
    await abrir(page);
    await page.getByLabel("Escola / instituição").fill("Colégio Robô UI");
    await page.getByLabel("Instruções").fill("Leia com atenção.");
    await page.getByLabel("Espaço para nome e matrícula").uncheck();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect.poll(async () => (await listaDoBanco(id))?.institution, { timeout: 15_000 }).toBe("Colégio Robô UI");
    await page.reload();
    await expect(page.getByLabel("Escola / instituição")).toHaveValue("Colégio Robô UI");
    await expect(page.getByLabel("Instruções")).toHaveValue("Leia com atenção.");
    await expect(page.getByLabel("Espaço para nome e matrícula")).not.toBeChecked();
    await expect(page.getByLabel("Gabarito no final")).toBeChecked();
    const l = await listaDoBanco(id);
    expect(l?.className).toBe("3º A");
    expect(l?.options).toEqual({ gabarito: true, campoAluno: false, mostrarFonte: true });
  });

  test("[P5] Buscar no banco e adicionar questões", async ({ page, context }) => {
    const qs = await questoesDeExemplo(8);
    test.skip(!qs.length, "o banco não tem questões");
    await entrarComo(context, prof);
    await abrir(page);
    await page.getByLabel("Etapa").selectOption({ label: ETAPA[qs[0].stage] });
    await page.getByRole("button", { name: "Buscar", exact: true }).click();
    await expect(page.getByRole("button", { name: "+ Adicionar" }).first()).toBeVisible();
    const disponiveis = await page.getByRole("button", { name: "+ Adicionar" }).count();
    const alvo = Math.min(3, disponiveis);
    for (let i = 1; i <= alvo; i++) {
      await page.getByRole("button", { name: "+ Adicionar" }).first().click();
      await expect.poll(async () => (await ordemDaLista(id)).length, { timeout: 15_000 }).toBe(i);
      await expect(page.getByRole("heading", { name: `Questões (${i})` })).toBeVisible(); // espera a tela atualizar antes do próximo clique
    }
    await expect(page.getByRole("heading", { name: `Questões (${alvo})` })).toBeVisible();
    await expect(page.getByText("✓ já na avaliação").first()).toBeVisible();
  });

  test("[P6] Reordenar (↑ ↓) e remover; a ordem fica salva", async ({ page, context }) => {
    await entrarComo(context, prof);
    const antes = await ordemDaLista(id);
    test.skip(antes.length < 2, "precisa de pelo menos 2 questões na avaliação");
    await abrir(page);
    await expect(page.getByRole("button", { name: "Subir a questão 1" })).toBeDisabled();
    await page.getByRole("button", { name: "Descer a questão 1" }).click();
    await expect.poll(() => ordemDaLista(id), { timeout: 15_000 }).toEqual([antes[1], antes[0], ...antes.slice(2)]);
    await page.reload(); // espera a tela refletir a nova ordem antes do próximo clique
    await page.getByRole("button", { name: "Subir a questão 2" }).click();
    await expect.poll(() => ordemDaLista(id), { timeout: 15_000 }).toEqual(antes);
    await page.reload();
    await page.getByRole("button", { name: "Remover", exact: true }).first().click();
    await expect.poll(async () => (await ordemDaLista(id)).length, { timeout: 15_000 }).toBe(antes.length - 1);
  });

  test("[P7] Baixar o Word (.docx) pelo botão", async ({ page, context }) => {
    test.skip(!(await ordemDaLista(id)).length, "avaliação sem questões");
    await entrarComo(context, prof);
    await abrir(page);
    const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: "Word (.docx)" }).click()]);
    expect(download.suggestedFilename()).toMatch(/\.docx$/);
    const arq = path.join(PASTA_RELATORIO, `avaliacao-${RUN}.docx`);
    await download.saveAs(arq);
    const zip = lerZip(fs.readFileSync(arq));
    expect(zip.has("word/document.xml")).toBe(true);
    expect(zip.get("word/document.xml")!.toString()).toContain("Colégio Robô UI".toUpperCase());
  });

  test("[P8] Abrir a página de impressão (PDF) e gerar o PDF", async ({ page, context }) => {
    const n = (await ordemDaLista(id)).length;
    test.skip(!n, "avaliação sem questões");
    await entrarComo(context, prof);
    await abrir(page);
    const [novo] = await Promise.all([context.waitForEvent("page"), page.getByRole("link", { name: "PDF (imprimir)" }).click()]);
    await novo.waitForLoadState("load");
    await expect(novo.locator(".marca")).toBeAttached();
    expect(await novo.locator(".marca").evaluate((el) => getComputedStyle(el).position)).toBe("fixed");
    await expect(novo.locator("section.q")).toHaveCount(n);
    const pdf = await novo.pdf({ format: "A4", printBackground: true });
    expect(pdf.subarray(0, 4).toString()).toBe("%PDF");
    const arq = path.join(PASTA_RELATORIO, `avaliacao-${RUN}.pdf`);
    fs.writeFileSync(arq, pdf);
    const paginas = (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) ?? []).length;
    console.log(`     PDF salvo em ${arq} (${paginas} páginas) — abra e confira a marca d'água em todas`);
  });

  test("[P9] Desligar as opções tira gabarito, fonte e campo do aluno dos dois formatos", async ({ page, context }) => {
    test.skip(!(await ordemDaLista(id)).length, "avaliação sem questões");
    await entrarComo(context, prof);
    await abrir(page);
    for (const rotulo of ["Gabarito no final", "Espaço para nome e matrícula", "Mostrar prova e ano de cada questão"]) await page.getByLabel(rotulo).uncheck();
    await page.getByRole("button", { name: "Salvar", exact: true }).click();
    await expect.poll(async () => (await listaDoBanco(id))?.options.gabarito, { timeout: 15_000 }).toBe(false);
    const html = await (await page.request.get(`/professor/${id}/imprimir`)).text();
    expect(html).not.toContain('class="gab"');
    expect(html).not.toContain("Matrícula:");
    expect(html).not.toContain('class="fonte"');
    const docx = lerZip(Buffer.from(await (await page.request.get(`/professor/${id}/docx`)).body()));
    expect(docx.get("word/document.xml")!.toString()).not.toContain("Gabarito");
  });

  test("[P15] Excluir a avaliação pede confirmação e a remove", async ({ page, context }) => {
    await entrarComo(context, prof);
    await abrir(page);
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Excluir", exact: true }).click();
    await expect(page).toHaveURL(/\/professor$/);
    expect(await listaDoBanco(id)).toBeNull();
  });
});

// ───────────────────────── Celular ─────────────────────────
test.describe("Celular", () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test("[M1] Páginas principais sem rolagem lateral e menu abre no celular", async ({ page, context }) => {
    const prof = await garantirPessoa("professor", "prof");
    await entrarComo(context, prof);
    const largas: string[] = [];
    for (const c of ["/", "/questoes", "/provas", "/obras", "/listas", "/simulados", "/desempenho", "/professor"]) {
      await page.goto(c);
      const [sw, iw] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
      if (sw > iw + 1) largas.push(`${c} (${sw}px > ${iw}px)`);
    }
    expect(largas, `rolagem lateral em: ${largas.join(", ")}`).toEqual([]);
    await page.goto("/");
    await page.getByRole("button", { name: "Abrir menu" }).click();
    await expect(page.getByRole("link", { name: "Questões" }).first()).toBeVisible();
  });
});
