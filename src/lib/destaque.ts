/** Destaque do que foi buscado dentro do texto da questão (ignora acento e maiúscula). Funções puras. */

/** As palavras que a pessoa quer ver destacadas: tira o que ela mandou excluir (-palavra) e o "ou"; "frase exata" vira um termo só. */
export function termosDaBusca(q: string | null | undefined): string[] {
  if (!q) return [];
  const termos: string[] = [];
  for (const m of q.matchAll(/"([^"]+)"|(\S+)/g)) {
    const t = (m[1] ?? m[2] ?? "").trim();
    if (!t) continue;
    if (m[2] && (m[2].startsWith("-") || /^(or|ou)$/i.test(m[2]))) continue;
    if (t.length >= 2) termos.push(t.toLowerCase());
  }
  return [...new Set(termos)].slice(0, 8);
}

const semAcento = (c: string) => c.normalize("NFD").replace(/\p{M}/gu, "");

/** Parte o texto em pedaços, marcando os que casam com algum termo. Se acentos/maiúsculas mudarem o tamanho do texto, não destaca nada (melhor que destacar no lugar errado). */
export function partirComDestaque(texto: string, termos: string[]): { texto: string; marca: boolean }[] {
  if (!texto || !termos.length) return [{ texto, marca: false }];
  let norm = "";
  for (const c of texto) {
    const n = semAcento(c).toLowerCase();
    if (n.length !== c.length) return [{ texto, marca: false }];
    norm += n;
  }
  const faixas: [number, number][] = [];
  for (const t of termos) {
    const alvo = semAcento(t).toLowerCase();
    if (!alvo) continue;
    for (let i = norm.indexOf(alvo); i >= 0 && faixas.length < 300; i = norm.indexOf(alvo, i + alvo.length)) faixas.push([i, i + alvo.length]);
  }
  if (!faixas.length) return [{ texto, marca: false }];
  faixas.sort((a, b) => a[0] - b[0]);
  const juntas: [number, number][] = [];
  for (const f of faixas) { const u = juntas[juntas.length - 1]; if (u && f[0] <= u[1]) u[1] = Math.max(u[1], f[1]); else juntas.push([...f]); }
  const out: { texto: string; marca: boolean }[] = [];
  let pos = 0;
  for (const [a, b] of juntas) { if (a > pos) out.push({ texto: texto.slice(pos, a), marca: false }); out.push({ texto: texto.slice(a, b), marca: true }); pos = b; }
  if (pos < texto.length) out.push({ texto: texto.slice(pos), marca: false });
  return out;
}
