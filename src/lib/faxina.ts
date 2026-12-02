import { nomeSeguro } from "@/lib/imagem";

/** Regras puras da faxina (sem banco, sem rede, sem disco): o que está em uso, o que sobrou, o que está quebrado. */

export const CARENCIA_DIAS = 2; // nada mais novo que isso é apagado (pode ser uma importação em andamento)

/** O nome de uma imagem a partir de uma referência: "api/img/x.png", "/api/img/x.png" ou só "x.png". null se não parecer imagem nossa. */
export function nomeDaReferencia(ref: unknown): string | null {
  if (typeof ref !== "string") return null;
  const i = ref.lastIndexOf("api/img/");
  const nome = (i >= 0 ? ref.slice(i + "api/img/".length) : ref).split(/[?#]/)[0];
  return nomeSeguro(nome) ? nome : null;
}

/** Todas as "api/img/NOME" escritas dentro de um texto (enunciado, explicação, markdown...). */
export function nomesEmTexto(texto: string | null | undefined): string[] {
  if (!texto) return [];
  return [...texto.matchAll(/api\/img\/([A-Za-z0-9][A-Za-z0-9._-]{0,200})/g)].map((m) => m[1]);
}

export type FonteDeReferencias = {
  questoes: { id: string; images?: unknown; cropImage?: string | null; textos?: (string | null | undefined)[] }[];
  contextos: { id: string; images?: unknown; textos?: (string | null | undefined)[] }[];
  obras?: { imageUrl?: string | null }[];
};

/** nome da imagem → quem usa (para dizer "a questão X está com figura quebrada"). */
export function referencias(f: FonteDeReferencias): Map<string, string[]> {
  const mapa = new Map<string, string[]>();
  const anota = (nome: string | null, dono: string) => { if (nome) { const l = mapa.get(nome) ?? []; if (!l.includes(dono)) l.push(dono); mapa.set(nome, l); } };
  for (const q of f.questoes) {
    const dono = `questão ${q.id}`;
    if (Array.isArray(q.images)) q.images.forEach((r) => anota(nomeDaReferencia(r), dono));
    anota(nomeDaReferencia(q.cropImage), dono);
    (q.textos ?? []).forEach((t) => nomesEmTexto(t).forEach((n) => anota(n, dono)));
  }
  for (const c of f.contextos) {
    const dono = `texto-base ${c.id}`;
    if (Array.isArray(c.images)) c.images.forEach((r) => anota(nomeDaReferencia(r), dono));
    (c.textos ?? []).forEach((t) => nomesEmTexto(t).forEach((n) => anota(n, dono)));
  }
  for (const o of f.obras ?? []) if (o.imageUrl?.includes("api/img/")) anota(nomeDaReferencia(o.imageUrl), "obra");
  return mapa;
}

export type Existente = { nome: string; tamanho: number; data: Date | null };

/** Existe, ninguém usa e já passou da carência. Sem data conhecida = não mexe (na dúvida, fica). */
export function orfas(existentes: Existente[], emUso: Set<string>, agora: Date, carenciaDias = CARENCIA_DIAS): Existente[] {
  const limite = agora.getTime() - carenciaDias * 86_400_000;
  return existentes.filter((e) => !emUso.has(e.nome) && e.data !== null && e.data.getTime() <= limite);
}

/** Alguém usa, mas o arquivo não existe em lugar nenhum: figura quebrada na tela. */
export function quebradas(refs: Map<string, string[]>, existem: Set<string>): { nome: string; onde: string[] }[] {
  return [...refs].filter(([nome]) => !existem.has(nome)).map(([nome, onde]) => ({ nome, onde })).sort((a, b) => a.nome.localeCompare(b.nome));
}

/** Arquivos de manuais/ que nenhuma questão do lote usa. `usados` vem de manuais/NOME. */
export function manuaisOrfaos(noDisco: string[], usados: Set<string>): string[] {
  return noDisco.filter((n) => !usados.has(`manuais/${n}`));
}

/** Lê a resposta XML do ListObjectsV2 do R2/S3 (só o que precisamos). */
export function lerListaS3(xml: string): { itens: { chave: string; tamanho: number; data: Date | null }[]; proximo: string | null } {
  const des = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  const itens = [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map((m) => {
    const pega = (tag: string) => new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(m[1])?.[1];
    const d = pega("LastModified");
    const data = d ? new Date(d) : null;
    return { chave: des(pega("Key") ?? ""), tamanho: Number(pega("Size") ?? 0) || 0, data: data && !Number.isNaN(data.getTime()) ? data : null };
  }).filter((i) => i.chave);
  const truncado = /<IsTruncated>\s*true\s*<\/IsTruncated>/.test(xml);
  const prox = /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(xml)?.[1];
  return { itens, proximo: truncado && prox ? des(prox) : null };
}

export const formatarBytes = (n: number) => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);
