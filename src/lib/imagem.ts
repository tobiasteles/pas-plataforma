/** Funções puras de imagem (sem banco, sem rede): usadas pelo storage, pela rota /api/img e pelo script de migração. */

export const MIME_POR_EXT: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
export const MIMES_OK = new Set(["image/png", "image/jpeg", "image/webp"]);

/** Nome seguro para virar chave no R2: sem "/", sem "..", só letras, números, ponto, hífen e sublinhado. */
export const NOME_VALIDO = /^[A-Za-z0-9][A-Za-z0-9._-]{0,200}$/;
export const nomeSeguro = (nome: string) => NOME_VALIDO.test(nome) && !nome.includes("..");

/** Tipo da imagem pela extensão do nome (padrão: png, como sempre foi no site). */
export function mimePorNome(nome: string): string {
  const i = nome.lastIndexOf(".");
  return (i >= 0 && MIME_POR_EXT[nome.slice(i).toLowerCase()]) || "image/png";
}

/** Só devolve tipos de imagem conhecidos (nunca deixa o banco ou o R2 mandar text/html, svg etc.). */
export const mimeSeguro = (mime: string | null | undefined, nome: string) => (mime && MIMES_OK.has(mime) ? mime : mimePorNome(nome));

/**
 * Aceita base64 puro OU data URL ("data:image/webp;base64,AAAA...").
 * O importador de lotes antigo gravava data URL e a rota esperava base64 puro: por isso as figuras saíam corrompidas.
 */
export function lerBase64(data: string, mimeSugerido?: string | null): { mime: string; base64: string } {
  const m = /^data:([^;,]+)(?:;[^,]*)?;base64,([\s\S]*)$/.exec(data);
  if (m) return { mime: m[1], base64: m[2] };
  return { mime: mimeSugerido || "image/png", base64: data };
}
