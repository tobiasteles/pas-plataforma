/**
 * Regras puras do endpoint POST /api/importar-extrator (sem banco, sem disco): chave, id da prova e caminhos.
 * Testadas por `npm run teste:importar`.
 */
import { createHash, timingSafeEqual } from "node:crypto";

/** Só estes arquivos .json, na raiz da pasta da prova. */
export const JSON_PERMITIDOS = ["prova.json", "relatorio.json", "gabarito.json", "paginas.json"] as const;
/** Só estas subpastas (a pasta `manuais/`, dos recortes feitos à mão, nunca é sobrescrita por aqui). */
export const PASTAS_PERMITIDAS = ["imagens", "recortes", "paginas"] as const;
export const EXT_IMAGEM = [".webp", ".png", ".jpg", ".jpeg"] as const;
export const MAX_ARQUIVO = 8 * 1024 * 1024; // 8 MB por arquivo

/** Compara a chave recebida com a esperada em tempo constante (compara os hashes, então o tamanho não vaza). */
export function chaveConfere(recebida: string | null | undefined, esperada: string | null | undefined): boolean {
  if (!recebida || !esperada) return false;
  const h = (t: string) => createHash("sha256").update(t).digest();
  return timingSafeEqual(h(recebida), h(esperada));
}

/** id da prova no padrão do extrator, ex.: pas3-2023, pas3-2020-p1. Vira nome de pasta, então é bem restrito. */
export const idProvaValido = (id: string): boolean => /^[a-z0-9][a-z0-9-]{0,63}$/.test(id);

/** Devolve o caminho normalizado (com "/") se for permitido, ou null. Nada de "..", caminho absoluto ou pasta fora da lista. */
export function caminhoSeguro(bruto: string): string | null {
  const rel = bruto.replace(/\\/g, "/");
  if (!rel || rel.length > 200 || rel.startsWith("/")) return null;
  const partes = rel.split("/");
  if (partes.some((p) => !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(p) || p.includes(".."))) return null;
  if (partes.length === 1) return (JSON_PERMITIDOS as readonly string[]).includes(partes[0]) ? rel : null;
  if (partes.length !== 2 || !(PASTAS_PERMITIDAS as readonly string[]).includes(partes[0])) return null;
  const ext = partes[1].slice(partes[1].lastIndexOf(".")).toLowerCase();
  return (EXT_IMAGEM as readonly string[]).includes(ext) ? rel : null;
}
