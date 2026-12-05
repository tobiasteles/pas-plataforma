/** Filtros da tela de questões: link sem um filtro e os "chips" dos filtros ativos. Funções puras. */

export type SP = Record<string, string | string[] | undefined>;
const lista = (v: string | string[] | undefined) => [v].flat().filter((x): x is string => !!x);

/** O mesmo endereço, sem um filtro (ou sem um valor dele, no caso de "tipo", que aceita vários). Sempre volta para a página 1. */
export function urlSem(sp: SP, chave: string, valor?: string): string {
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    if (k === "pagina") continue;
    for (const x of lista(v)) { if (k === chave && (valor === undefined || x === valor)) continue; u.append(k, x); }
  }
  const t = u.toString();
  return t ? `/questoes?${t}` : "/questoes";
}

export type Rotulos = Partial<Record<"etapa" | "disciplina" | "topico" | "obra" | "tipo" | "dificuldade" | "situacao", Record<string, string>>>;
export type Chip = { rotulo: string; href: string };

const CAMPOS: { chave: keyof Rotulos | "ano" | "q"; nome: string }[] = [
  { chave: "etapa", nome: "Etapa" }, { chave: "disciplina", nome: "Disciplina" }, { chave: "topico", nome: "Tópico" }, { chave: "obra", nome: "Obra" },
  { chave: "ano", nome: "Ano" }, { chave: "dificuldade", nome: "Dificuldade" }, { chave: "tipo", nome: "Tipo" }, { chave: "situacao", nome: "Situação" }, { chave: "q", nome: "Busca" },
];

/** Um chip por filtro aplicado (e por valor, em "tipo"). Cada chip leva ao mesmo link sem aquele filtro. */
export function chipsDosFiltros(sp: SP, rotulos: Rotulos): Chip[] {
  const out: Chip[] = [];
  for (const { chave, nome } of CAMPOS) {
    for (const v of lista(sp[chave])) {
      const nomeValor = chave === "q" ? `“${v.length > 40 ? `${v.slice(0, 40)}…` : v}”` : (rotulos[chave as keyof Rotulos]?.[v] ?? v);
      out.push({ rotulo: `${nome}: ${nomeValor}`, href: urlSem(sp, chave, v) });
    }
  }
  return out;
}

/** A tela veio com algum parâmetro (filtro, busca, ordem, página)? Se sim, ela não deve ser indexada: seriam milhares de páginas repetidas. */
export function temParametros(sp: SP): boolean {
  return Object.values(sp).some((v) => lista(v).length > 0);
}
