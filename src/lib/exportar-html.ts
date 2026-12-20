/**
 * Página de impressão (HTML + CSS @media print) da lista/prova. O professor abre, clica em "Imprimir / Salvar como PDF" e escolhe
 * "Salvar como PDF". A marca d'água é um elemento fixo: o navegador o repete em todas as páginas impressas.
 */
import { linhaMeta, type Documento } from "@/lib/documento";

export const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const img = (nome: string, alt: string) => `<img src="/api/img/${encodeURIComponent(nome)}" alt="${esc(alt)}" onerror="this.outerHTML='<p class=falta>[figura indisponível]</p>'">`;

const CSS = `
@page{size:A4;margin:18mm 16mm 20mm}
*{box-sizing:border-box}
body{margin:0;font:11pt/1.45 Georgia,"Times New Roman",serif;color:#111;background:#fff}
.pagina{max-width:182mm;margin:0 auto;padding:8mm 0}
.barra{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;padding:10px 16px;background:#f1f5f9;border-bottom:1px solid #cbd5e1;font:14px system-ui,sans-serif}
.barra button,.barra a{padding:7px 14px;border:1px solid #475569;border-radius:8px;background:#fff;color:#0f172a;font:inherit;text-decoration:none;cursor:pointer}
.barra button{background:#0f172a;color:#fff}
.barra small{color:#475569;margin-left:auto}
.marca{position:fixed;top:50%;left:50%;transform:translate(-50%,-50%) rotate(-35deg);font:800 96px/1 Arial,sans-serif;white-space:nowrap;color:rgba(0,0,0,.07);z-index:-1;pointer-events:none;user-select:none;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.rodape{position:fixed;left:0;right:0;bottom:0;text-align:center;font:8pt Arial,sans-serif;color:#666}
.cab{border-bottom:2px solid #111;padding-bottom:4mm;margin-bottom:5mm}
.cab .inst{font:700 10pt Arial,sans-serif;text-transform:uppercase;letter-spacing:.04em}
.cab h1{margin:1mm 0;font-size:17pt}
.cab .meta{font:10pt Arial,sans-serif;color:#333}
.aluno{margin-top:4mm;font:10pt Arial,sans-serif;display:flex;gap:6mm}
.aluno span{flex:1;border-bottom:1px solid #111;padding-bottom:1mm}.aluno span:last-child{flex:.5}
.instr{margin:0 0 6mm;padding:3mm 4mm;border:1px solid #999;font-size:10pt;white-space:pre-line}
.q{margin:0 0 7mm;break-inside:avoid}
.q .fonte{font:8pt Arial,sans-serif;color:#666;margin-left:6px}
.ctx{margin:0 0 3mm;padding-left:4mm;border-left:2px solid #999;font-size:10pt;color:#333;white-space:pre-line}
.txt{white-space:pre-line;margin:0 0 2mm}
.q img,.ctx img{display:block;max-width:100%;max-height:120mm;margin:2mm 0;break-inside:avoid}
.falta{font:9pt Arial,sans-serif;color:#a00}
.op{margin:1mm 0 1mm 6mm;white-space:pre-line}.op b{margin-right:6px}
.ce{margin:2mm 0 0 6mm;font-family:Arial,sans-serif}
.res{margin:2mm 0 0 6mm;font-family:Arial,sans-serif}
.linhas{margin-top:3mm}.linhas div{border-bottom:1px solid #999;height:8mm}
.gab{break-before:page}.gab h2{font-size:14pt;margin:0 0 4mm}
.gab table{width:100%;border-collapse:collapse;font:10pt Arial,sans-serif}
.gab td,.gab th{border:1px solid #999;padding:1.5mm 2mm;text-align:left}.gab th{background:#eee}
.esp{margin:3mm 0;font-size:10pt;white-space:pre-line;break-inside:avoid}
@media print{.barra{display:none}.pagina{max-width:none;padding:0}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}@page{@bottom-right{content:counter(page);font:8pt Arial}}}
`;

/** Tamanho (px) da marca d'água diagonal: cabe na diagonal da folha mesmo com nome + endereço compridos. */
export const tamanhoMarca = (texto: string) => Math.max(34, Math.min(96, Math.floor(1000 / (Math.max(texto.length, 1) * 0.62))));

export function montarHtml(doc: Documento, marca: string, voltar = "/professor"): string {
  const { meta, blocos } = doc;
  const o = meta.options;
  const corpo = blocos.map((b) => {
    const ctx = b.contexto ? `<div class="ctx">${esc(b.contexto.texto)}${b.contexto.imagens.map((n) => img(n, "figura do texto de apoio")).join("")}</div>` : "";
    const tipo =
      b.tipo === "A" ? `<div class="ce">( ) Certo &nbsp;&nbsp;&nbsp; ( ) Errado</div>`
      : b.tipo === "B" ? `<div class="res">Resposta (000 a 999): ______</div>`
      : b.tipo === "C" ? b.opcoes.map((p) => `<div class="op"><b>${esc(p.letter)})</b>${esc(p.text)}</div>`).join("")
      : `<div class="linhas">${"<div></div>".repeat(6)}</div>`;
    return `<section class="q">${ctx}<p class="txt"><b>${b.numero}.</b> ${esc(b.texto)}${b.fonte ? `<span class="fonte">(${esc(b.fonte)})</span>` : ""}</p>${b.imagens.map((n) => img(n, `figura da questão ${b.numero}`)).join("")}${tipo}</section>`;
  }).join("\n");
  const gab = o.gabarito && blocos.length
    ? `<section class="gab"><h2>Gabarito</h2><table><tr><th>Questão</th><th>Resposta</th></tr>${blocos.map((b) => `<tr><td>${b.numero}</td><td>${esc(b.gabarito)}</td></tr>`).join("")}</table>${blocos.filter((b) => b.espelho).map((b) => `<div class="esp"><b>Questão ${b.numero} — espelho:</b> ${esc(b.espelho!)}</div>`).join("")}</section>`
    : "";
  const m = linhaMeta(meta);
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(meta.name)}</title><style>${CSS}</style></head><body>
<div class="marca" style="font-size:${tamanhoMarca(marca)}px" aria-hidden="true">${esc(marca)}</div>
<div class="barra"><button type="button" onclick="imprimir()">Imprimir / Salvar como PDF</button><a href="${esc(voltar)}">← Voltar</a><small>Na janela de impressão, escolha “Salvar como PDF”.</small></div>
<div class="pagina">
<header class="cab">${meta.institution ? `<div class="inst">${esc(meta.institution)}</div>` : ""}<h1>${esc(meta.name)}</h1>${m ? `<div class="meta">${esc(m)}</div>` : ""}${o.campoAluno ? `<div class="aluno"><span>Nome:</span><span>Matrícula:</span></div>` : ""}</header>
${meta.instructions ? `<div class="instr"><b>Instruções:</b> ${esc(meta.instructions)}</div>` : ""}
${corpo || "<p>Esta avaliação ainda não tem questões.</p>"}
${gab}
</div>
<div class="rodape">${esc(marca)}</div>
<script>function imprimir(){var p=[].slice.call(document.images).filter(function(i){return !i.complete});if(!p.length){window.print();return}Promise.all(p.map(function(i){return new Promise(function(r){i.onload=i.onerror=r})})).then(function(){window.print()})}</script>
</body></html>`;
}
