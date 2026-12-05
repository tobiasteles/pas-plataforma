/** Contraste de cores segundo a WCAG 2.x (usado pelo verificador scripts/contraste.ts e pelos testes). Funções puras. */

export type RGB = [number, number, number];

const canal = (v: number) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
export const luminancia = ([r, g, b]: RGB) => 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);

/** Razão de contraste entre duas cores (1 a 21). */
export function razao(a: RGB, b: RGB): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

/** Cor `fg` com opacidade `alfa` sobre o fundo `bg` (como o navegador mistura). */
export const misturar = (fg: RGB, bg: RGB, alfa: number): RGB => fg.map((c, i) => Math.round(c * alfa + bg[i] * (1 - alfa))) as RGB;

/** Lê as variáveis "--nome: R G B;" de um bloco de CSS. */
export function lerTokens(css: string): Record<string, RGB> {
  const out: Record<string, RGB> = {};
  for (const m of css.matchAll(/--([a-z-]+):\s*(\d{1,3})\s+(\d{1,3})\s+(\d{1,3})\s*;/g)) out[m[1]] = [Number(m[2]), Number(m[3]), Number(m[4])];
  return out;
}

/** Separa o tema claro (:root) do escuro (@media prefers-color-scheme: dark) no globals.css. */
export function temasDoCss(css: string): { claro: Record<string, RGB>; escuro: Record<string, RGB> } {
  const i = css.indexOf("@media (prefers-color-scheme: dark)");
  const claro = lerTokens(i >= 0 ? css.slice(0, i) : css);
  const escuro = i >= 0 ? { ...claro, ...lerTokens(css.slice(i, css.indexOf("@layer", i) > 0 ? css.indexOf("@layer", i) : undefined)) } : claro;
  return { claro, escuro };
}

/** 4.5 = texto normal · 3 = texto grande, ícones e contorno de campos (WCAG 1.4.3 e 1.4.11) */
export type Par = { nome: string; fg: string | ((t: Record<string, RGB>) => RGB); bg: string; min: number };
