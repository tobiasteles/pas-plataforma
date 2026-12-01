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
