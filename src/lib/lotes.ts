/** Tipos e funções puras dos lotes de importação (rascunho → preview → aprovação). */
import type { ItemData, ItemType } from "@/components/ItemCard";

export type Disciplina = string;
export type Draft = {
  id: string; prova: string; etapa: "PAS1" | "PAS2" | "PAS3"; ano: number; subprograma?: number | string | null;
  numero: number; lingua?: "esp" | "fra" | "ing" | null; parte?: number | null;
  tipo: "certo_errado" | "multipla_escolha" | "numerica" | "discursiva"; tipo_origem?: string;
  enunciado: string; opcoes: { letra: string; texto: string }[];
  contexto_id?: string | null; imagens: string[]; crop_image?: string | null;
  gabarito?: string | null; status_gabarito?: string | null; gabarito_obs?: string | null;
  disciplinas: Disciplina[]; disciplina_principal?: Disciplina | null; confianca?: number; motivo?: string;
  origem_disciplina?: string; precisa_revisar_disciplina?: boolean; sugestoes_disciplina?: Disciplina[];
  revisar?: boolean; motivos_revisao?: string[]; origem_extracao?: string;
  crop_manual?: boolean; // true = o recorte da questão foi desenhado à mão (editor de recorte)
  recortes_manuais?: { alvo: "questao" | "figura"; arquivo: string; caixas: { pagina: number; bbox: number[] }[] }[];
  proveniencia?: { pdf: string; pagina: number; coluna: number; bbox: number[] }[];
};
export type CtxDraft = { text: string; images: string[]; crop_image?: string | null };

export const LINGUA_NOME = { esp: "Espanhola", fra: "Francesa", ing: "Inglesa" } as const;
export const TIPO_ITEM: Record<Draft["tipo"], ItemType> = { certo_errado: "A", numerica: "B", multipla_escolha: "C", discursiva: "D" };
export const TIPOS: { v: Draft["tipo"]; nome: string }[] = [
  { v: "certo_errado", nome: "Certo/Errado (A)" }, { v: "numerica", nome: "Numérica (B)" },
  { v: "multipla_escolha", nome: "Múltipla escolha (C)" }, { v: "discursiva", nome: "Discursiva (D)" },
];

/** Alertas que aparecem como filtros no preview. */
export type Alerta = "revisar" | "sem_gabarito" | "cita_figura" | "tipo_duvidoso" | "baixa_confianca" | "sem_disciplina";
export const ALERTAS: { v: Alerta; nome: string }[] = [
  { v: "revisar", nome: "Só com alerta" }, { v: "sem_gabarito", nome: "Sem gabarito" },
  { v: "cita_figura", nome: "Sem figura, mas cita figura" }, { v: "tipo_duvidoso", nome: "Tipo duvidoso" },
  { v: "baixa_confianca", nome: "Disciplina com baixa confiança" }, { v: "sem_disciplina", nome: "Sem disciplina" },
];

export function alertasDe(d: Draft): Alerta[] {
  const m = (d.motivos_revisao ?? []).join(" | ");
  const out: Alerta[] = [];
  if (d.revisar) out.push("revisar");
  if (!d.gabarito && d.tipo !== "discursiva" && d.status_gabarito !== "anulado") out.push("sem_gabarito");
  if (/cita figura/.test(m)) out.push("cita_figura");
  if (/tipo duvidoso|dedu[zç]ido|n[ãa]o combina/.test(m)) out.push("tipo_duvidoso");
  if (d.precisa_revisar_disciplina) out.push("baixa_confianca");
  if (!d.disciplina_principal && !(d.disciplinas?.length)) out.push("sem_disciplina");
  return out;
}

export const urlImg = (loteId: number, rel: string) => `api/lote/${loteId}/img?p=${encodeURIComponent(rel)}`;

/** Converte o rascunho no formato que o ItemCard (visão do aluno) entende. */
export function paraItemCard(loteId: number, d: Draft, ctx: CtxDraft | null, examLabel: string): ItemData {
  return {
    id: d.id, examLabel, number: d.numero, language: d.lingua ? LINGUA_NOME[d.lingua] : null,
    itemType: TIPO_ITEM[d.tipo], text: d.enunciado,
    options: d.opcoes?.length ? d.opcoes.map((o) => ({ letter: o.letra, text: o.texto })) : null,
    contextText: ctx?.text || undefined, contextImages: (ctx?.images ?? []).map((p) => urlImg(loteId, p)),
    images: (d.imagens ?? []).map((p) => urlImg(loteId, p)),
    cropImage: d.crop_image ? urlImg(loteId, d.crop_image) : null,
    subjects: (d.disciplinas ?? []).map((n) => ({ name: n, slug: n })),
  };
}

/** Valida a resposta contra o tipo (mesma regra do gabarito do extrator). */
export function respostaValida(tipo: Draft["tipo"], r: string | null | undefined): string | null {
  if (r == null || r === "") return null;
  if (tipo === "certo_errado") return r === "C" || r === "E" ? null : "Para certo/errado use C ou E.";
  if (tipo === "multipla_escolha") return /^[A-D]$/.test(r) ? null : "Para múltipla escolha use A, B, C ou D.";
  if (tipo === "numerica") return /^\d{1,3}$/.test(r) ? null : "Para numérica use de 0 a 999.";
  return "Item discursivo não tem gabarito.";
}

export const TAXONOMIA = ["Língua Portuguesa", "Literatura", "Matemática", "Física", "Química", "Biologia", "História", "Geografia", "Filosofia", "Sociologia", "Artes", "Música", "Teatro", "Língua Inglesa", "Língua Espanhola", "Língua Francesa"];
