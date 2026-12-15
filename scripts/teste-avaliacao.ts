/** Testes das regras puras do painel do professor:  npm run teste:professor */
import assert from "node:assert/strict";
import { dataValida, ehTipo, mover, opcoesDoForm, texto } from "../src/lib/avaliacao";

assert.equal(ehTipo("lista"), true); assert.equal(ehTipo("prova"), true); assert.equal(ehTipo("estudo"), false); assert.equal(ehTipo(null), false);

assert.equal(texto("  oi  ", 10), "oi"); assert.equal(texto("   ", 10), null); assert.equal(texto(null, 10), null);
assert.equal(texto("abcdef", 3), "abc");

assert.equal(dataValida("2026-12-14"), "2026-12-14");
for (const ruim of ["2026-02-31", "14/12/2026", "", "2026-13-01", null]) assert.equal(dataValida(ruim as string | null), null, String(ruim));

const fd = new FormData(); fd.set("gabarito", "on"); fd.set("mostrarFonte", "on");
assert.deepEqual(opcoesDoForm(fd), { gabarito: true, campoAluno: false, mostrarFonte: true });
assert.deepEqual(opcoesDoForm(new FormData()), { gabarito: false, campoAluno: false, mostrarFonte: false });

assert.deepEqual(mover(["a", "b", "c"], "b", "cima"), ["b", "a", "c"]);
assert.deepEqual(mover(["a", "b", "c"], "b", "baixo"), ["a", "c", "b"]);
assert.deepEqual(mover(["a", "b", "c"], "a", "cima"), ["a", "b", "c"], "na ponta não muda");
assert.deepEqual(mover(["a", "b", "c"], "c", "baixo"), ["a", "b", "c"]);
assert.deepEqual(mover(["a", "b"], "z", "cima"), ["a", "b"], "item que não existe");
const orig = ["a", "b"]; mover(orig, "a", "baixo"); assert.deepEqual(orig, ["a", "b"], "não altera a lista original");

console.log("teste:professor — tudo certo");
