/** Testes da exportação (modelo, HTML de impressão e Word):  npm run teste:exportar
 *  Se definir DOCX_SAIDA=caminho.docx, grava o arquivo gerado para você abrir e conferir. */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import sharp from "sharp";
import { OPCOES_PADRAO } from "../src/lib/avaliacao";
import { montarBlocos, nomeArquivo, nomeImagem, textoGabarito, type QuestaoDoc } from "../src/lib/documento";
import { esc, montarHtml, tamanhoMarca } from "../src/lib/exportar-html";
import { montarDocx } from "../src/lib/exportar-docx";

/** Leitor mínimo de .zip (docx): nome → conteúdo. Evita depender de biblioteca de zip no teste. */
function lerZip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  const fim = buf.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = buf.readUInt32LE(fim + 16);
  for (let n = buf.readUInt16LE(fim + 10); n > 0; n--) {
    const metodo = buf.readUInt16LE(p + 10), tam = buf.readUInt32LE(p + 20), nome = buf.subarray(p + 46, p + 46 + buf.readUInt16LE(p + 28)).toString();
    const local = buf.readUInt32LE(p + 42), ini = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const dados = buf.subarray(ini, ini + tam);
    out.set(nome, metodo === 8 ? zlib.inflateRawSync(dados) : dados);
    p += 46 + buf.readUInt16LE(p + 28) + buf.readUInt16LE(p + 30) + buf.readUInt16LE(p + 32);
  }
  return out;
}
const q = (o: Partial<QuestaoDoc> & { id: string; number: number }): QuestaoDoc => ({
  text: "Enunciado.", examLabel: "PAS 1 – Edital 2025", itemType: "A", options: null, images: [], contextId: null, contextText: "", contextImages: [], cropImage: null, correctAnswer: "C", ...o,
});
const qs: QuestaoDoc[] = [
  q({ id: "a", number: 12, text: "Texto <b>com</b> & símbolos", contextId: "ctx1", contextText: "Texto de apoio compartilhado.", contextImages: ["api/img/ctx.webp"] }),
  q({ id: "b", number: 13, itemType: "C", options: [{ letter: "A", text: "primeira" }, { letter: "B", text: "segunda" }], correctAnswer: "B", contextId: "ctx1", contextText: "Texto de apoio compartilhado.", contextImages: ["api/img/ctx.webp"], images: ["api/img/fig1.webp"] }),
  q({ id: "c", number: 14, itemType: "B", correctAnswer: "042", text: "" , cropImage: "recorte14.webp" }),
  q({ id: "d", number: 15, itemType: "D", correctAnswer: "Espelho: explicar o conceito.", images: ["api/img/some.webp"] }),
  q({ id: "e", number: 16, itemType: "A", correctAnswer: null }),
];

// --- modelo
assert.equal(nomeImagem("api/img/x.webp"), "x.webp"); assert.equal(nomeImagem("/api/img/x.webp"), "x.webp"); assert.equal(nomeImagem("x.webp"), "x.webp");
assert.equal(textoGabarito("A", "C"), "Certo"); assert.equal(textoGabarito("A", "E"), "Errado"); assert.equal(textoGabarito("B", "042"), "042");
assert.equal(textoGabarito("C", " B "), "B"); assert.equal(textoGabarito("D", "x"), "Ver espelho"); assert.equal(textoGabarito("A", null), "—"); assert.equal(textoGabarito("B", "  "), "—");
const blocos = montarBlocos(qs, OPCOES_PADRAO);
assert.deepEqual(blocos.map((b) => b.numero), [1, 2, 3, 4, 5], "numeração 1..n, não a do banco");
assert.ok(blocos[0].contexto && blocos[1].contexto === null, "contexto aparece só na primeira questão do grupo");
assert.deepEqual(blocos[2].imagens, ["recorte14.webp"], "sem texto, o recorte vira o enunciado");
assert.equal(blocos[0].fonte, "PAS 1 – Edital 2025 · item 12");
assert.equal(montarBlocos(qs, { ...OPCOES_PADRAO, mostrarFonte: false })[0].fonte, null);
assert.equal(blocos[3].espelho, "Espelho: explicar o conceito."); assert.equal(blocos[4].gabarito, "—");
assert.equal(nomeArquivo("Prova bimestral — Funções 2º ano!", "docx"), "prova-bimestral-funcoes-2-ano.docx"); assert.equal(nomeArquivo("***", "pdf"), "avaliacao.pdf");
assert.equal(esc(`<a href="x">&'`), "&lt;a href=&quot;x&quot;&gt;&amp;&#39;");

// --- HTML de impressão
const meta = { name: "Prova <1>", kind: "prova", institution: "Colégio Teste", className: "2º B", subjectName: "Matemática", applyDate: "2026-12-14", instructions: "Sem calculadora.", options: OPCOES_PADRAO };
const html = montarHtml({ meta, blocos }, "Triênio · exemplo.com", "/professor/7");
assert.ok(html.includes('class="marca"') && html.includes("Triênio · exemplo.com"), "marca d'água presente");
assert.equal(tamanhoMarca("Triênio"), 96, "nome curto: tamanho cheio");
assert.ok(tamanhoMarca("Triênio · seu-dominio.com.br") < 70 && tamanhoMarca("x".repeat(200)) === 34, "texto longo: letra menor (nunca passa da folha)");
assert.ok(html.includes('style="font-size:'), "tamanho da marca vai inline");
assert.ok(html.includes("Prova &lt;1&gt;") && !html.includes("<b>com</b>"), "escapa HTML do professor e da questão");
assert.ok(html.includes("Colégio Teste") && html.includes("Turma: 2º B") && html.includes("Data: 14/12/2026") && html.includes("Sem calculadora."));
assert.ok(html.includes("Nome:") && html.includes("Matrícula:"), "campo do aluno");
assert.ok(html.includes('class="gab"') && html.includes("Ver espelho") && html.includes("Espelho: explicar o conceito."), "gabarito e espelho");
assert.equal((html.match(/Texto de apoio compartilhado/g) ?? []).length, 1, "contexto não repete");
assert.ok(html.includes("/api/img/recorte14.webp") && html.includes("[figura indisponível]") && html.includes('href="/professor/7"'));
const sem = montarHtml({ meta: { ...meta, options: { gabarito: false, campoAluno: false, mostrarFonte: false } }, blocos: montarBlocos(qs, { ...OPCOES_PADRAO, mostrarFonte: false }) }, "Triênio");
assert.ok(!sem.includes('class="gab"') && !sem.includes("Matrícula:") && !sem.includes("PAS 1 – Edital"), "opções desligadas somem do documento");
assert.ok(montarHtml({ meta, blocos: [] }, "Triênio").includes("ainda não tem questões"));

// --- Word
(async () => {
  const cores: Record<string, string> = { "ctx.webp": "#3a6ea5", "fig1.webp": "#a56e3a", "recorte14.webp": "#3aa56e" }; // cada figura com cor própria (o docx junta imagens idênticas)
  const webpDe = (n: string) => sharp({ create: { width: 500, height: 260, channels: 3, background: cores[n] ?? "#888888" } }).webp().toBuffer();
  const marcaPng = new Uint8Array(fs.readFileSync(path.join(__dirname, "..", "public", "marca-dagua.png")));
  const pedidos: string[] = [];
  const carregarImagem = async (n: string) => { pedidos.push(n); return n === "some.webp" ? null : new Uint8Array(await webpDe(n)); }; // "some.webp" = imagem que sumiu
  const buf = await montarDocx({ meta, blocos }, { marca: "Triênio", marcaPng, carregarImagem });
  if (process.env.DOCX_SAIDA) fs.writeFileSync(process.env.DOCX_SAIDA, buf);
  assert.equal(buf.subarray(0, 2).toString(), "PK", "é um zip/docx");
  const zip = lerZip(buf);
  const txt = (re: RegExp) => zip.get([...zip.keys()].find((f) => re.test(f))!)!.toString("utf8");
  const corpo = txt(/^word\/document\.xml$/), cabXml = txt(/^word\/header\d*\.xml$/), rod = txt(/^word\/footer\d*\.xml$/);
  for (const t of ["Prova &lt;1&gt;", "COLÉGIO TESTE", "Turma: 2º B", "Sem calculadora.", "Gabarito", "Ver espelho", "Espelho: explicar o conceito.", "[figura indisponível]", "primeira", "Resposta (000 a 999)"])
    assert.ok(corpo.includes(t), `Word deve conter: ${t}`);
  assert.equal((corpo.match(/Texto de apoio compartilhado/g) ?? []).length, 1, "Word: contexto não repete");
  assert.ok(cabXml.includes("behindDoc=\"1\"") && cabXml.includes("<w:drawing"), "marca d'água flutuante atrás do texto no cabeçalho");
  assert.ok(rod.includes("PAGE") && rod.includes("NUMPAGES"), "rodapé com número de páginas");
  const midias = [...zip.keys()].filter((f) => f.startsWith("word/media/"));
  assert.ok(midias.length >= 4, `imagens embutidas (${midias.length})`);
  assert.ok(pedidos.includes("recorte14.webp") && pedidos.includes("fig1.webp"));
  // sem marca d'água e sem imagens: não quebra
  const simples = await montarDocx({ meta: { ...meta, options: { gabarito: false, campoAluno: false, mostrarFonte: false } }, blocos: montarBlocos(qs, { ...OPCOES_PADRAO, mostrarFonte: false }) }, { marca: "Triênio", marcaPng: null, carregarImagem: async () => { throw new Error("falha de rede"); } });
  const c2 = lerZip(simples).get("word/document.xml")!.toString("utf8");
  assert.ok(!c2.includes("Gabarito") && c2.includes("[figura indisponível]"), "sem gabarito, e erro ao ler imagem vira aviso (não derruba)");
  assert.ok(Buffer.isBuffer(await montarDocx({ meta, blocos: [] }, { marca: "Triênio", marcaPng, carregarImagem })), "avaliação vazia");
  console.log("teste:exportar — tudo certo");
})();
