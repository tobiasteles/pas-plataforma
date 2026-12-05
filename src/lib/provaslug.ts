/** Endereço de cada prova: "<id>-<nome>" (ex.: 12-pas-1-2006). O número manda; o texto é só para ficar legível e para os buscadores. */

export const slugify = (t: string) =>
  t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60).replace(/-+$/g, "");

export const slugDaProva = (id: number, nome: string) => {
  const s = slugify(nome);
  return s ? `${id}-${s}` : String(id);
};

/** O id que vem no começo do endereço; null se não for um endereço de prova. */
export function idDaProva(slug: string): number | null {
  const m = /^(\d{1,9})(?:-|$)/.exec(slug);
  const n = m ? Number(m[1]) : NaN;
  return Number.isInteger(n) && n > 0 ? n : null;
}
