/** Testes das regras puras do endpoint de importação:  npm run teste:importar  (ou npx tsx scripts/teste-importar.ts) */
import assert from "node:assert/strict";
import { caminhoSeguro, chaveConfere, idProvaValido } from "../src/lib/importar";
import { ehProfessor } from "../src/lib/papeis";

// chave
assert.equal(chaveConfere("abc", "abc"), true);
assert.equal(chaveConfere("abc", "abd"), false);
assert.equal(chaveConfere("abc", "abcd"), false);
assert.equal(chaveConfere(null, "abc"), false);
assert.equal(chaveConfere("abc", ""), false, "chave vazia no servidor nunca confere");
assert.equal(chaveConfere("", ""), false);

// id da prova
for (const ok of ["pas3-2023", "pas3-2020-p1", "pas1-2013"]) assert.equal(idProvaValido(ok), true, ok);
for (const ruim of ["", "../x", "PAS3", "pas3/2023", "-pas", "a".repeat(65), "pas 3"]) assert.equal(idProvaValido(ruim), false, ruim);

// caminhos
for (const ok of ["prova.json", "relatorio.json", "gabarito.json", "paginas.json", "imagens/fig_ab12.webp", "recortes/pas3-2023-q042.webp", "paginas/p001.webp", "imagens\\x.PNG"])
  assert.ok(caminhoSeguro(ok), ok);
assert.equal(caminhoSeguro("imagens\\x.PNG"), "imagens/x.PNG", "barra invertida vira /");
for (const ruim of ["../prova.json", "imagens/../prova.json", "/etc/passwd", "C:/x.webp", "manuais/x.webp", "imagens/x.svg", "imagens/x.json", "outro.json",
  "imagens/sub/x.webp", "imagens/.env", "imagens/x.webp.exe", "", "imagens/", "prova.json/x.webp", ".git/config"])
  assert.equal(caminhoSeguro(ruim), null, ruim);

// papéis
assert.equal(ehProfessor("professor"), true);
assert.equal(ehProfessor("admin"), true);
assert.equal(ehProfessor("student"), false);
assert.equal(ehProfessor(undefined), false);

console.log("teste:importar — tudo certo");
