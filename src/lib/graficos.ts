/** Geometria do gráfico de evolução (pura, para ser testada sem navegador). Valores 0-100 no eixo vertical. */
export type PontoGrafico = { i: number; x: number; y: number; pct: number };

export function geometriaEvolucao(valores: (number | null)[], contagens: number[], largura: number, altura: number, margem = { e: 40, d: 12, t: 12, b: 30 }) {
  const w = largura - margem.e - margem.d, h = altura - margem.t - margem.b, n = valores.length;
  const x = (i: number) => margem.e + (n <= 1 ? w / 2 : (i * w) / (n - 1));
  const y = (pct: number) => margem.t + h - (Math.min(100, Math.max(0, pct)) / 100) * h;
  const pontos: PontoGrafico[] = valores.flatMap((v, i) => (v === null ? [] : [{ i, x: x(i), y: y(v), pct: v }]));
  // a linha é cortada nas semanas sem resposta (semana vazia não é 0%)
  const trechos: PontoGrafico[][] = [];
  valores.forEach((v, i) => { if (v === null) return; const p = pontos.find((q) => q.i === i)!; const ult = trechos[trechos.length - 1]; if (ult && ult[ult.length - 1].i === i - 1) ult.push(p); else trechos.push([p]); });
  const caminhos = trechos.filter((t) => t.length > 1).map((t) => t.map((p, k) => `${k ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" "));
  const maxN = Math.max(1, ...contagens), larguraBarra = Math.max(4, (w / Math.max(1, n)) * 0.55);
  const barras = contagens.map((c, i) => { const alt = (c / maxN) * h * 0.35; return { i, x: x(i) - larguraBarra / 2, y: margem.t + h - alt, w: larguraBarra, h: alt }; });
  return { pontos, caminhos, barras, x, y, areaUtil: { x0: margem.e, x1: largura - margem.d, y0: margem.t, y1: margem.t + h } };
}
