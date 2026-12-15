/** Regras puras do painel do professor (listas e provas). Sem banco: testadas por `npm run teste:professor`. */

export type OpcoesAvaliacao = {
  gabarito: boolean;     // gabarito no fim do documento
  campoAluno: boolean;   // espaço para nome/matrícula do aluno
  mostrarFonte: boolean; // mostrar prova/ano de cada questão
};
export const OPCOES_PADRAO: OpcoesAvaliacao = { gabarito: true, campoAluno: true, mostrarFonte: true };

export const TIPOS_AVALIACAO = [{ v: "lista", nome: "Lista de exercícios" }, { v: "prova", nome: "Prova" }] as const;
export type TipoAvaliacao = (typeof TIPOS_AVALIACAO)[number]["v"];
export const ehTipo = (v: unknown): v is TipoAvaliacao => v === "lista" || v === "prova";

/** Texto de formulário: tira espaços, vazio vira null, corta no tamanho máximo. */
export function texto(v: FormDataEntryValue | null, max: number): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim().slice(0, max);
  return t || null;
}

/** AAAA-MM-DD de verdade (rejeita 2026-02-31). */
export function dataValida(v: FormDataEntryValue | null): string | null {
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
}

/** Caixas marcadas = true; desmarcadas não vêm no formulário = false. */
export function opcoesDoForm(fd: FormData): OpcoesAvaliacao {
  return { gabarito: fd.has("gabarito"), campoAluno: fd.has("campoAluno"), mostrarFonte: fd.has("mostrarFonte") };
}

/** Troca um item de lugar com o vizinho. Se já está na ponta (ou não existe), devolve a lista igual. */
export function mover<T>(itens: T[], item: T, direcao: "cima" | "baixo"): T[] {
  const i = itens.indexOf(item);
  const j = direcao === "cima" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= itens.length) return itens;
  const out = [...itens];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}
