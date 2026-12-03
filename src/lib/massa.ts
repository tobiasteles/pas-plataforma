/** Peças puras do trabalho em massa (várias provas de uma vez): paralelismo, regra do gabarito, texto do resumo. */

/**
 * Roda `fn` em todos os itens, no máximo `limite` ao mesmo tempo, e devolve os resultados NA ORDEM dos itens.
 * Se um falhar, não começa mais nenhum, espera os que já estavam rodando e então lança o primeiro erro.
 */
export async function emParalelo<T, R>(itens: T[], limite: number, fn: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(itens.length);
  let proximo = 0, erro: unknown, falhou = false;
  const trabalhador = async () => {
    while (!falhou) {
      const i = proximo++;
      if (i >= itens.length) return;
      try { out[i] = await fn(itens[i], i); } catch (e) { if (!falhou) { falhou = true; erro = e; } return; }
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limite, itens.length)) }, trabalhador));
  if (falhou) throw erro;
  return out;
}

/**
 * Dá para aprovar o gabarito deste lote sem olhar? Só se o relatório do extrator disser que é o DEFINITIVO,
 * sem conflitos, sem avisos e com (quase) todas as respostas casadas. Qualquer outra coisa pede conferência humana.
 */
export function gabaritoLimpo(relatorio: unknown): { ok: true } | { ok: false; motivo: string } {
  const g = (relatorio as { gabarito?: { status?: string | null; conflitos?: unknown[]; avisos?: unknown[]; pct_com_gabarito?: number } | null } | null)?.gabarito;
  if (!g) return { ok: false, motivo: "veio sem gabarito" };
  if (g.status !== "definitivo") return { ok: false, motivo: `gabarito ${g.status ?? "sem status"} (não é o definitivo)` };
  if (g.conflitos?.length) return { ok: false, motivo: `${g.conflitos.length} conflito(s) no gabarito` };
  if (g.avisos?.length) return { ok: false, motivo: "o gabarito tem avisos" };
  if ((g.pct_com_gabarito ?? 0) < 95) return { ok: false, motivo: `só ${g.pct_com_gabarito ?? 0}% das respostas casadas` };
  return { ok: true };
}

/** "a, b, c e mais 4" — para mensagens que cabem na URL. */
export function listarCurto(itens: string[], max = 4): string {
  if (itens.length <= max) return itens.join("; ");
  return `${itens.slice(0, max).join("; ")}; e mais ${itens.length - max}`;
}

/** Números que vêm de formulário (ids): só inteiros positivos, sem repetir, no máximo `max`. */
export function idsDoForm(valores: FormDataEntryValue[], max = 100): number[] {
  return [...new Set(valores.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0))].slice(0, max);
}

/** Os conflitos do gabarito que o extrator anotou no relatório do lote: [{ id, problema }]. Qualquer coisa estranha vira lista vazia. */
export function conflitosDoRelatorio(relatorio: unknown): { id: string; problema: string }[] {
  const c = (relatorio as { gabarito?: { conflitos?: unknown } | null } | null)?.gabarito?.conflitos;
  if (!Array.isArray(c)) return [];
  return c.filter((x): x is { id: string; problema: string } => typeof x?.id === "string" && typeof x?.problema === "string").map((x) => ({ id: x.id, problema: x.problema }));
}

/**
 * Importação em massa: lote sem gabarito aprovado fica de fora (as questões entrariam SEM resposta correta),
 * a não ser que a pessoa peça de propósito (`permitirSemGabarito`).
 */
export function separarPorGabarito<T extends { gabaritoAprovado: boolean }>(lotes: T[], permitirSemGabarito: boolean): { importar: T[]; pulados: T[] } {
  if (permitirSemGabarito) return { importar: lotes, pulados: [] };
  return { importar: lotes.filter((l) => l.gabaritoAprovado), pulados: lotes.filter((l) => !l.gabaritoAprovado) };
}
