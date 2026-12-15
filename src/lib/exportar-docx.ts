/** Gera o .docx (editável no Word/LibreOffice) a partir do modelo comum. A marca d'água fica no cabeçalho, atrás do texto, em todas as páginas. */
import {
  AlignmentType, BorderStyle, Document, Footer, Header, HorizontalPositionAlign, HorizontalPositionRelativeFrom, ImageRun, Packer, PageNumber,
  Paragraph, Table, TableCell, TableRow, TextRun, VerticalPositionAlign, VerticalPositionRelativeFrom, WidthType, PageBreak, type ParagraphChild,
} from "docx";
import sharp from "sharp";
import { linhaMeta, type Bloco, type Documento } from "@/lib/documento";

export type OpcoesDocx = {
  marca: string;                                                       // nome do site (cabeçalho e rodapé)
  marcaPng: Uint8Array | null;                                         // imagem da marca d'água (public/marca-dagua.png)
  carregarImagem: (nome: string) => Promise<Uint8Array | null>;        // bytes da figura (R2/Postgres); null = indisponível
};

const FONTE = "Arial";
const ESCALA = 0.65;   // as figuras do extrator são maiores que a página: reduz para o tamanho do papel
const MAX_L = 560;     // px (≈ 14,8 cm)
const MAX_A = 700;     // px

const run = (text: string, o: { bold?: boolean; italics?: boolean; size?: number; color?: string } = {}) => new TextRun({ text, font: FONTE, size: o.size ?? 22, bold: o.bold, italics: o.italics, color: o.color });
const par = (children: ParagraphChild[], o: { after?: number; before?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; indent?: number; keepNext?: boolean; border?: boolean } = {}) =>
  new Paragraph({ children, spacing: { after: o.after ?? 80, before: o.before ?? 0 }, alignment: o.align, indent: o.indent ? { left: o.indent } : undefined, keepNext: o.keepNext,
    border: o.border ? { bottom: { style: BorderStyle.SINGLE, size: 8, space: 4, color: "111111" } } : undefined });
const textoEmLinhas = (t: string, o: Parameters<typeof run>[1] = {}) => t.split(/\r?\n/).flatMap((l, i) => (i ? [new TextRun({ break: 1, font: FONTE }), run(l, o)] : [run(l, o)]));

/** Figura em PNG (o Word não abre WebP) com tamanho limitado; null se não der para ler. */
async function figura(nome: string, o: OpcoesDocx): Promise<Paragraph | null> {
  try {
    const bytes = await o.carregarImagem(nome);
    if (!bytes) return null;
    const { data, info } = await sharp(Buffer.from(bytes)).png().toBuffer({ resolveWithObject: true });
    let w = Math.min(info.width * ESCALA, MAX_L);
    let h = (info.height * w) / info.width;
    if (h > MAX_A) { w = (w * MAX_A) / h; h = MAX_A; }
    return new Paragraph({ spacing: { after: 100, before: 40 }, keepNext: true,
      children: [new ImageRun({ type: "png", data, transformation: { width: Math.round(w), height: Math.round(h) }, altText: { name: nome, description: "figura da questão", title: nome } })] });
  } catch { return null; }
}
const faltou = () => par([run("[figura indisponível]", { italics: true, color: "AA0000", size: 18 })], { keepNext: true });

async function figuras(nomes: string[], o: OpcoesDocx) {
  const ps = await Promise.all(nomes.map((n) => figura(n, o)));
  return ps.map((p) => p ?? faltou());
}

async function blocoQuestao(b: Bloco, mostrarFonte: boolean, o: OpcoesDocx): Promise<(Paragraph | Table)[]> {
  const out: (Paragraph | Table)[] = [];
  if (b.contexto) {
    if (b.contexto.texto) out.push(par(textoEmLinhas(b.contexto.texto, { size: 20, color: "333333" }), { indent: 240, after: 100 }));
    out.push(...(await figuras(b.contexto.imagens, o)));
  }
  const enun: ParagraphChild[] = [run(`${b.numero}. `, { bold: true }), ...(b.texto ? textoEmLinhas(b.texto) : [])];
  if (mostrarFonte && b.fonte) enun.push(run(`  (${b.fonte})`, { size: 16, color: "666666" }));
  out.push(par(enun, { keepNext: true, after: 100 }));
  out.push(...(await figuras(b.imagens, o)));
  if (b.tipo === "A") out.push(par([run("(   ) Certo        (   ) Errado")], { indent: 360, before: 40, after: 200 }));
  else if (b.tipo === "B") out.push(par([run("Resposta (000 a 999): ________")], { indent: 360, before: 40, after: 200 }));
  else if (b.tipo === "C") b.opcoes.forEach((p, i) => out.push(par([run(`${p.letter}) `, { bold: true }), ...textoEmLinhas(p.text)], { indent: 360, after: i === b.opcoes.length - 1 ? 200 : 60 })));
  else {
    // o Word junta parágrafos vizinhos com a mesma borda; um parágrafo vazio entre eles mantém as 6 linhas separadas
    for (let i = 0; i < 6; i++) out.push(par([run("")], { border: true, after: 0, keepNext: i < 5 }), par([run("", { size: 12 })], { after: 60, keepNext: i < 5 })); // juntas na mesma página
    out.push(par([run("")], { after: 120 }));
  }
  return out;
}

function tabelaGabarito(blocos: Bloco[]): Table {
  const COLS = 3;
  const borda = { style: BorderStyle.SINGLE, size: 4, color: "999999" };
  const bordas = { top: borda, bottom: borda, left: borda, right: borda };
  const cel = (t: string, bold = false, w = 1000) => new TableCell({ borders: bordas, width: { size: w, type: WidthType.DXA }, margins: { top: 60, bottom: 60, left: 100, right: 100 }, children: [par([run(t, { bold, size: 20 })], { after: 0 })] });
  const linhas: TableRow[] = [new TableRow({ tableHeader: true, children: Array.from({ length: COLS }, () => [cel("Nº", true, 700), cel("Resposta", true, 2300)]).flat() })];
  for (let i = 0; i < blocos.length; i += COLS) {
    const grupo = blocos.slice(i, i + COLS);
    linhas.push(new TableRow({ cantSplit: true, children: Array.from({ length: COLS }, (_, k) => [cel(grupo[k] ? String(grupo[k].numero) : "", false, 700), cel(grupo[k]?.gabarito ?? "", false, 2300)]).flat() }));
  }
  return new Table({ width: { size: 9000, type: WidthType.DXA }, columnWidths: Array.from({ length: COLS }, () => [700, 2300]).flat(), rows: linhas });
}

export async function montarDocx(doc: Documento, o: OpcoesDocx): Promise<Buffer> {
  const { meta, blocos } = doc;
  const op = meta.options;
  const filhos: (Paragraph | Table)[] = [];

  if (meta.institution) filhos.push(par([run(meta.institution.toUpperCase(), { bold: true, size: 20 })], { align: AlignmentType.CENTER, after: 40 }));
  filhos.push(par([run(meta.name, { bold: true, size: 34 })], { align: AlignmentType.CENTER, after: 60 }));
  const m = linhaMeta(meta);
  if (m) filhos.push(par([run(m, { size: 20, color: "333333" })], { align: AlignmentType.CENTER, after: 120, border: !op.campoAluno }));
  if (op.campoAluno) filhos.push(par([run("Nome: ______________________________________________    Matrícula: ______________", { size: 20 })], { before: 120, after: 160, border: true }));
  if (meta.instructions) filhos.push(par([run("Instruções: ", { bold: true, size: 20 }), ...textoEmLinhas(meta.instructions, { size: 20 })], { after: 240, before: 80 }));
  if (!blocos.length) filhos.push(par([run("Esta avaliação ainda não tem questões.", { italics: true })]));

  for (const b of blocos) filhos.push(...(await blocoQuestao(b, op.mostrarFonte, o)));

  if (op.gabarito && blocos.length) {
    filhos.push(new Paragraph({ children: [new PageBreak()] }));
    filhos.push(par([run("Gabarito", { bold: true, size: 30 })], { after: 160 }));
    filhos.push(tabelaGabarito(blocos));
    const esp = blocos.filter((b) => b.espelho);
    if (esp.length) filhos.push(par([run("Espelhos das questões discursivas", { bold: true, size: 24 })], { before: 300, after: 100 }));
    for (const b of esp) filhos.push(par([run(`Questão ${b.numero}: `, { bold: true, size: 20 }), ...textoEmLinhas(b.espelho!, { size: 20 })], { after: 120 }));
  }

  const marcaDagua: ParagraphChild[] = o.marcaPng
    ? [new ImageRun({ type: "png", data: o.marcaPng, transformation: { width: 560, height: 560 }, altText: { name: "marca-dagua", description: `marca d'água ${o.marca}`, title: "marca d'água" },
        floating: { horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, align: HorizontalPositionAlign.CENTER },
          verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, align: VerticalPositionAlign.CENTER }, behindDocument: true, allowOverlap: true } })]
    : [];
  const documento = new Document({
    creator: o.marca, title: meta.name,
    styles: { default: { document: { run: { font: FONTE, size: 22 } } } },
    sections: [{
      properties: { page: { margin: { top: 1134, bottom: 1134, left: 1134, right: 1134 } } }, // ≈ 2 cm
      headers: { default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [...marcaDagua, run(o.marca, { size: 16, color: "888888" })] })] }) },
      footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [
        run(`${o.marca} · página `, { size: 16, color: "888888" }),
        new TextRun({ children: [PageNumber.CURRENT], font: FONTE, size: 16, color: "888888" }),
        run(" de ", { size: 16, color: "888888" }),
        new TextRun({ children: [PageNumber.TOTAL_PAGES], font: FONTE, size: 16, color: "888888" }),
      ] })] }) },
      children: filhos,
    }],
  });
  return Packer.toBuffer(documento);
}
