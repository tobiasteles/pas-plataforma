/**
 * Confere o contraste das cores do site (tema claro e escuro) lendo os tokens de src/app/globals.css.
 *   npm run a11y:contraste       (sai com erro se algum par ficar abaixo do mínimo da WCAG AA)
 */
import fs from "node:fs";
import path from "node:path";
import { razao, temasDoCss, type Par, type RGB } from "../src/lib/contraste";

const css = fs.readFileSync(path.join(process.cwd(), "src/app/globals.css"), "utf-8");
const { claro, escuro } = temasDoCss(css);

// O anel de foco tem 2 px de folga (outline-offset), então é desenhado contra o fundo da página e não contra o botão: por isso só se confere papel e folha.
const PARES: Par[] = [
  { nome: "texto principal (grafite) no papel", fg: "grafite", bg: "papel", min: 4.5 },
  { nome: "texto principal (grafite) no fundo da página (folha)", fg: "grafite", bg: "folha", min: 4.5 },
  { nome: "texto de apoio (suave) no papel", fg: "suave", bg: "papel", min: 4.5 },
  { nome: "texto de apoio (suave) no fundo da página (folha)", fg: "suave", bg: "folha", min: 4.5 },
  { nome: "texto de apoio (suave) no cartão tingido (mata-tinta)", fg: "suave", bg: "mata-tinta", min: 4.5 },
  { nome: "dica do campo (placeholder) no papel", fg: "suave", bg: "papel", min: 4.5 },
  { nome: "dica do campo (placeholder) no fundo da página (campos em cartões tingidos)", fg: "suave", bg: "mata-tinta", min: 4.5 },
  { nome: "verde (mata) como texto/link no papel", fg: "mata", bg: "papel", min: 4.5 },
  { nome: "etiqueta (.tag): verde sobre mata-tinta", fg: "mata", bg: "mata-tinta", min: 4.5 },
  { nome: "botão principal: papel sobre mata", fg: "papel", bg: "mata", min: 4.5 },
  { nome: "botão principal (passando o mouse): papel sobre mata-escura", fg: "papel", bg: "mata-escura", min: 4.5 },
  { nome: "azul como texto/link no papel", fg: "azul", bg: "papel", min: 4.5 },
  { nome: "azul sobre azul-tinta", fg: "azul", bg: "azul-tinta", min: 4.5 },
  { nome: "acerto: texto sobre o fundo de acerto", fg: "acerto-texto", bg: "acerto-fundo", min: 4.5 },
  { nome: "acerto: texto no papel", fg: "acerto-texto", bg: "papel", min: 4.5 },
  { nome: "erro: texto sobre o fundo de erro", fg: "erro", bg: "erro-fundo", min: 4.5 },
  { nome: "erro: texto (alertas) no papel", fg: "erro", bg: "papel", min: 4.5 },
  { nome: "dúvida: texto sobre o fundo de dúvida", fg: "duvida-texto", bg: "duvida-fundo", min: 4.5 },
  { nome: "anel de foco (azul) contra o papel", fg: "azul", bg: "papel", min: 3 },
  { nome: "anel de foco (azul) contra o fundo da página", fg: "azul", bg: "folha", min: 3 },
  { nome: "contorno de campo de texto (controle) contra o papel", fg: "controle", bg: "papel", min: 3 },
];

let falhas = 0;
if (/\.input[^\n]*placeholder:text-suave\//.test(css)) { console.log("FALHA  o placeholder do .input voltou a usar opacidade (placeholder:text-suave/NN): o contraste cai abaixo de 4,5:1"); falhas++; }
for (const [tema, t] of [["CLARO", claro], ["ESCURO", escuro]] as const) {
  console.log(`\n== tema ${tema} ==`);
  for (const p of PARES) {
    const get = (k: string): RGB | undefined => t[k];
    const fg = typeof p.fg === "string" ? get(p.fg) : p.fg(t);
    const bg = get(p.bg);
    if (!fg || !bg) { console.log(`  ?    ${p.nome}  (falta o token ${typeof p.fg === "string" && !fg ? p.fg : p.bg})`); falhas++; continue; }
    const r = razao(fg, bg);
    const ok = r >= p.min;
    if (!ok) falhas++;
    console.log(`  ${ok ? "ok " : "FALHA"} ${r.toFixed(2).padStart(5)}  (mín. ${p.min})  ${p.nome}`);
  }
}
console.log(falhas ? `\n${falhas} par(es) abaixo do mínimo.` : "\nTodos os pares passam na WCAG AA.");
process.exit(falhas ? 1 : 0);
