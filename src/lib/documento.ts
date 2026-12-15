/** Modelo comum da exportação (PDF por impressão e Word): numeração, contexto sem repetir, gabarito. Sem banco; testado por `npm run teste:exportar`. */
import type { OpcoesAvaliacao } from "@/lib/avaliacao";

export type QuestaoDoc = {
  id: string; text: string; number: number; examLabel: string; itemType: "A" | "B" | "C" | "D";
  options: { letter: string; text: string }[] | null; images: string[];
  contextId: string | null; contextText: string; contextImages: string[]; cropImage: string | null; correctAnswer: string | null;
};
export type MetaDoc = {
  name: string; kind: string; institution: string | null; className: string | null; subjectName: string | null;
  applyDate: string | null; instructions: string | null; options: OpcoesAvaliacao;
};
export type Bloco = {
  numero: number;
  fonte: string | null;                                    // "PAS 1 – Edital 2025 · item 12" (só se mostrarFonte)
  contexto: { texto: string; imagens: string[] } | null;  // só na 1ª questão de cada contexto
  texto: string; imagens: string[];                        // imagens = nomes de arquivo (sem "api/img/")
  tipo: QuestaoDoc["itemType"]; opcoes: { letter: string; text: string }[];
  gabarito: string; espelho: string | null;                // espelho: só para discursivas
};
export type Documento = { meta: MetaDoc; blocos: Bloco[] };

/** "api/img/fig.webp" ou "/api/img/fig.webp" → "fig.webp". */
export const nomeImagem = (ref: string) => ref.replace(/^\/+/, "").replace(/^api\/img\//, "");
const vazio = (t: string | null | undefined) => !t || !t.trim();

export function textoGabarito(tipo: QuestaoDoc["itemType"], resposta: string | null): string {
  if (vazio(resposta)) return "—";
  if (tipo === "A") return resposta === "C" ? "Certo" : resposta === "E" ? "Errado" : resposta!;
  if (tipo === "D") return "Ver espelho";
  return resposta!.trim();
}

export function montarBlocos(qs: QuestaoDoc[], opcoes: OpcoesAvaliacao): Bloco[] {
  let ctxAnterior: string | null = null;
  return qs.map((q, i) => {
    const temCtx = !!q.contextId && (!vazio(q.contextText) || q.contextImages.length > 0);
    const contexto = temCtx && q.contextId !== ctxAnterior ? { texto: q.contextText.trim(), imagens: q.contextImages.map(nomeImagem) } : null;
    ctxAnterior = q.contextId;
    const soImagem = vazio(q.text) && !!q.cropImage; // enunciado só como recorte da prova
    return {
      numero: i + 1,
      fonte: opcoes.mostrarFonte ? `${q.examLabel} · item ${q.number}` : null,
      contexto,
      texto: q.text.trim(),
      imagens: [...(soImagem ? [nomeImagem(q.cropImage!)] : []), ...q.images.map(nomeImagem)],
      tipo: q.itemType,
      opcoes: q.itemType === "C" ? (q.options ?? []) : [],
      gabarito: textoGabarito(q.itemType, q.correctAnswer),
      espelho: q.itemType === "D" && !vazio(q.correctAnswer) ? q.correctAnswer!.trim() : null,
    };
  });
}

export const dataBr = (d: string | null) => (d ? d.split("-").reverse().join("/") : null);

/** Linha "Turma · Disciplina · Data" (só o que foi preenchido). */
export const linhaMeta = (m: MetaDoc) => [m.className && `Turma: ${m.className}`, m.subjectName && `Disciplina: ${m.subjectName}`, m.applyDate && `Data: ${dataBr(m.applyDate)}`].filter(Boolean).join("  ·  ");

/** Nome de arquivo seguro: sem acento, minúsculas, hífens. */
export function nomeArquivo(titulo: string, ext: string): string {
  const base = titulo.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);
  return `${base || "avaliacao"}.${ext}`;
}
