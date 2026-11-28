/** Geometria do editor manual de recorte (funções puras: rodam no navegador e podem ser testadas sem nada). */

/** Uma página como o extrator a renderizou (renderizar_paginas.py → paginas.json). */
export type PaginaInfo = { n: number; arquivo: string; w: number; h: number; w_pt: number; h_pt: number };
export type IndicePaginas = { pdf: string; dpi: number; paginas: PaginaInfo[] };

/** Caixa em PONTOS do PDF (mesma unidade da proveniência): [x0, topo, x1, base]. Não depende do zoom nem do DPI. */
export type Bbox = [number, number, number, number];
export type Caixa = { pagina: number; bbox: Bbox };

export const ALVOS = ["questao", "figura"] as const;
export type Alvo = (typeof ALVOS)[number];

export const TAM_MIN_PT = 6; // caixas menores que isso são tratadas como clique sem querer
export const MAX_LARGURA_PX = 1000; // igual ao extrator (max_larg)
export const MAX_ALTURA_PX = 16000; // limite do WebP é 16383
export const ESPACO_PX = 6; // espaço entre peças empilhadas (igual ao extrator)

const entre = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/** Dois cantos (em pt) → caixa ordenada e presa dentro da página. null se for pequena demais. */
export function normalizar(pg: Pick<PaginaInfo, "w_pt" | "h_pt">, a: { x: number; y: number }, b: { x: number; y: number }): Bbox | null {
  const x0 = entre(Math.min(a.x, b.x), 0, pg.w_pt), x1 = entre(Math.max(a.x, b.x), 0, pg.w_pt);
  const y0 = entre(Math.min(a.y, b.y), 0, pg.h_pt), y1 = entre(Math.max(a.y, b.y), 0, pg.h_pt);
  if (x1 - x0 < TAM_MIN_PT || y1 - y0 < TAM_MIN_PT) return null;
  return [round1(x0), round1(y0), round1(x1), round1(y1)];
}
const round1 = (v: number) => Math.round(v * 10) / 10;

/** Pixels por ponto do PDF. É DPI/72 (a mesma conta do extrator), não largura_px/largura_pt: a imagem é arredondada para cima. */
export const escalaDoDpi = (dpi: number) => dpi / 72;

/** Caixa em pt → retângulo de origem em pixels da imagem da página (com folga `pad` em pt, presa na imagem). */
export function pxDaCaixa(pg: Pick<PaginaInfo, "w" | "h">, bbox: Bbox, esc: number, pad = 1) {
  const sx = Math.max(0, Math.floor((bbox[0] - pad) * esc)), sy = Math.max(0, Math.floor((bbox[1] - pad) * esc));
  const sx1 = Math.min(pg.w, Math.ceil((bbox[2] + pad) * esc)), sy1 = Math.min(pg.h, Math.ceil((bbox[3] + pad) * esc));
  return { sx, sy, sw: Math.max(1, sx1 - sx), sh: Math.max(1, sy1 - sy) };
}

/** Caixa em pt → porcentagens da imagem da página (para desenhar por cima dela em qualquer zoom). */
export function pctDaCaixa(pg: Pick<PaginaInfo, "w" | "h">, bbox: Bbox, esc: number) {
  return { left: (bbox[0] * esc / pg.w) * 100, top: (bbox[1] * esc / pg.h) * 100, width: ((bbox[2] - bbox[0]) * esc / pg.w) * 100, height: ((bbox[3] - bbox[1]) * esc / pg.h) * 100 };
}

/** Tamanho da imagem final ao empilhar as peças (uma sobre a outra, alinhadas à esquerda, como o extrator faz). */
export function tamanhoFinal(pecas: { sw: number; sh: number }[], maxLarg = MAX_LARGURA_PX, maxAlt = MAX_ALTURA_PX, espaco = ESPACO_PX) {
  const larg = Math.max(1, ...pecas.map((p) => p.sw));
  let esc = Math.min(1, maxLarg / larg);
  const alturaCom = (e: number) => pecas.reduce((s, p) => s + Math.max(1, Math.round(p.sh * e)), 0) + espaco * Math.max(0, pecas.length - 1);
  for (let i = 0; i < 4 && alturaCom(esc) > maxAlt; i++) esc *= maxAlt / alturaCom(esc);
  const ys: number[] = []; let y = 0;
  for (const p of pecas) { ys.push(y); y += Math.max(1, Math.round(p.sh * esc)) + espaco; }
  return { w: Math.max(1, Math.round(larg * esc)), h: Math.max(1, alturaCom(esc)), esc, ys };
}
