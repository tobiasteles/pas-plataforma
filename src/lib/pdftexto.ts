import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Lê o texto de áreas de um PDF chamando extrator/extrair_regiao.py (Python). Só funciona onde o site roda junto com o
 * extrator, ou seja, no seu computador. O Python usado é o de PYTHON_BIN (.env.local) ou "python" (Windows) / "python3".
 */
export type CaixaPt = { pagina: number; bbox: number[] };
export type TextoDaArea = { enunciado: string; opcoes: { letra: string; texto: string }[] | null; avisos: string[] };

export const MAX_CAIXAS = 8;
export const caixasValidas = (c: unknown): c is CaixaPt[] =>
  Array.isArray(c) && c.length >= 1 && c.length <= MAX_CAIXAS &&
  c.every((x) => Number.isInteger(x?.pagina) && x.pagina >= 1 && Array.isArray(x?.bbox) && x.bbox.length === 4 && x.bbox.every((n: unknown) => typeof n === "number" && Number.isFinite(n)));

const existe = (p: string) => fs.access(p).then(() => true, () => false);

async function procurar(dir: string, nome: string, nivel: number): Promise<string | null> {
  let itens;
  try { itens = await fs.readdir(dir, { withFileTypes: true }); } catch { return null; }
  const achou = itens.find((i) => i.isFile() && i.name.toLowerCase() === nome.toLowerCase());
  if (achou) return path.join(dir, achou.name);
  if (nivel <= 0) return null;
  for (const i of itens) {
    if (!i.isDirectory() || i.name.startsWith(".") || i.name === "node_modules") continue;
    const r = await procurar(path.join(dir, i.name), nome, nivel - 1);
    if (r) return r;
  }
  return null;
}

/** Onde está o PDF da prova: o caminho gravado em paginas.json ou, se não houver, procura pelo nome em PDF_DIR (padrão extrator/PASTA_PDFS). */
export async function acharPdf(pastaDoLote: string): Promise<{ caminho: string | null; nome: string | null }> {
  let nome: string | null = null;
  try {
    const ind = JSON.parse(await fs.readFile(path.join(pastaDoLote, "paginas.json"), "utf-8"));
    if (typeof ind.pdf === "string" && path.basename(ind.pdf) === ind.pdf) nome = ind.pdf;
    if (typeof ind.caminho === "string" && /\.pdf$/i.test(ind.caminho) && (await existe(ind.caminho))) return { caminho: ind.caminho, nome };
  } catch { /* sem paginas.json */ }
  if (!nome) return { caminho: null, nome: null };
  const raiz = path.resolve(process.env.PDF_DIR ?? path.join(process.cwd(), "extrator", "PASTA_PDFS"));
  return { caminho: await procurar(raiz, nome, 3), nome };
}

export function lerTextoDaArea(pdf: string, caixas: CaixaPt[], numero: number, separarOpcoes: boolean): Promise<TextoDaArea | { erro: string }> {
  return new Promise((resolve) => {
    const py = process.env.PYTHON_BIN || (process.platform === "win32" ? "python" : "python3");
    const dir = path.join(process.cwd(), "extrator");
    let out = "", err = "", fim = false;
    const terminar = (r: TextoDaArea | { erro: string }) => { if (!fim) { fim = true; clearTimeout(timer); resolve(r); } };
    const proc = spawn(py, [path.join(dir, "extrair_regiao.py")], { cwd: dir, windowsHide: true });
    const timer = setTimeout(() => { proc.kill(); terminar({ erro: "Demorou demais (mais de 60 segundos)." }); }, 60_000);
    proc.stdout.on("data", (d) => (out += d));
    proc.stderr.on("data", (d) => (err += d));
    proc.on("error", (e: NodeJS.ErrnoException) => terminar({ erro: e.code === "ENOENT" ? `Não encontrei o Python (“${py}”). Defina PYTHON_BIN no .env.local com o caminho do python que você usa no extrator.` : String(e) }));
    proc.on("close", () => {
      try {
        const j = JSON.parse(out);
        terminar(j.erro ? { erro: String(j.erro) } : { enunciado: String(j.enunciado ?? ""), opcoes: Array.isArray(j.opcoes) ? j.opcoes : null, avisos: Array.isArray(j.avisos) ? j.avisos.map(String) : [] });
      } catch {
        terminar({ erro: /ModuleNotFoundError/.test(err) ? "O Python usado pelo site não tem as bibliotecas do extrator (pdfplumber). Defina PYTHON_BIN no .env.local com o python do ambiente onde você roda o extrator." : (err.trim().split("\n").pop() || "O Python não respondeu.") });
      }
    });
    proc.stdin.on("error", () => undefined);
    proc.stdin.end(JSON.stringify({ pdf, caixas, numero, opcoes: separarOpcoes }));
  });
}
