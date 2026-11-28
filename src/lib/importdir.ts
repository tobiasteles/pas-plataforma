import path from "node:path";

/** Pasta onde o extrator grava as provas (SAIDA). Pode ser trocada com IMPORT_DIR no .env. */
export const importDir = () => path.resolve(process.env.IMPORT_DIR ?? path.join(process.cwd(), "extrator", "SAIDA"));

/** Pasta de um lote dentro de IMPORT_DIR. Nunca sai dela (barra "..", caminhos absolutos etc.). */
export function pastaDoLote(sourceDir: string) {
  const base = importDir();
  const p = path.resolve(base, sourceDir);
  if (sourceDir.includes("..") || !p.startsWith(base + path.sep)) throw new Error("Pasta inválida.");
  return p;
}
