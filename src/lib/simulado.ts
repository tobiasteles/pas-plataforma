/** Regras do simulado (tempo, rascunho, cartão-resposta, relatório). Funções puras: rodam no navegador e no servidor. */

export type Status = "certeza" | "duvida" | "branco";
export type RespostaRascunho = { answer: string | null; status: Status };
export type Rascunho = { respostas: Record<string, RespostaRascunho>; tempos: Record<string, number>; ultimo: number; salvoEm: string };

const ms = (d: Date | string | number) => new Date(d).getTime();

/** Segundos que faltam (a hora oficial é a do servidor). null = simulado sem limite de tempo. */
export function restanteSegundos(inicio: Date | string | number, limiteMin: number | null | undefined, agora: Date | string | number): number | null {
  if (!limiteMin || limiteMin <= 0) return null;
  const total = limiteMin * 60;
  return Math.min(total, Math.max(0, Math.floor(total - (ms(agora) - ms(inicio)) / 1000))); // nunca passa do limite, nem com diferença de relógio
}

export const decorridoSegundos = (inicio: Date | string | number, agora: Date | string | number) => Math.max(0, Math.floor((ms(agora) - ms(inicio)) / 1000));

export function formatarDuracao(seg: number): string {
  const s = Math.max(0, Math.round(seg));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}h${String(m).padStart(2, "0")}min` : m ? `${m}min${String(r).padStart(2, "0")}s` : `${r}s`;
}
export const relogio = (seg: number) => `${String(Math.floor(seg / 3600)).padStart(2, "0")}:${String(Math.floor((seg % 3600) / 60)).padStart(2, "0")}:${String(seg % 60).padStart(2, "0")}`;

/**
 * Tempo por item: o que passou desde a última mudança vai para o item que acabou de ser mexido (as somas dão o tempo total real).
 * (Antes se guardava "segundos desde que a página abriu", o que inflava o tempo de cada item.)
 */
export function somarTempo(tempos: Record<string, number>, ultimo: number, questionId: string, agoraSeg: number): { tempos: Record<string, number>; ultimo: number } {
  const delta = Math.max(0, agoraSeg - ultimo);
  return { tempos: { ...tempos, [questionId]: (tempos[questionId] ?? 0) + delta }, ultimo: Math.max(ultimo, agoraSeg) };
}

const num = (v: unknown, max: number) => (typeof v === "number" && Number.isFinite(v) ? Math.min(max, Math.max(0, Math.round(v))) : 0);

/** Tira de um rascunho vindo do navegador tudo que não seja de um item deste simulado, com limites de tamanho. */
export function limparRascunho(x: unknown, idsValidos: Set<string>, agora: Date = new Date()): Rascunho {
  const o = (x && typeof x === "object" ? x : {}) as { respostas?: unknown; tempos?: unknown; ultimo?: unknown };
  const respostas: Record<string, RespostaRascunho> = {}, tempos: Record<string, number> = {};
  const rs = (o.respostas && typeof o.respostas === "object" ? o.respostas : {}) as Record<string, { answer?: unknown; status?: unknown }>;
  const ts = (o.tempos && typeof o.tempos === "object" ? o.tempos : {}) as Record<string, unknown>;
  for (const id of idsValidos) {
    const r = rs[id];
    if (r && typeof r === "object") {
      const answer = typeof r.answer === "string" && r.answer.trim() ? r.answer.slice(0, 4000) : null;
      respostas[id] = { answer, status: answer ? (r.status === "duvida" ? "duvida" : "certeza") : "branco" };
    }
    if (ts[id] !== undefined) tempos[id] = num(ts[id], 86_400);
  }
  return { respostas, tempos, ultimo: num(o.ultimo, 172_800), salvoEm: agora.toISOString() };
}

export type EstadoCartao = "respondida" | "duvida" | "branco";
export const estadoDoCartao = (r?: RespostaRascunho | null): EstadoCartao => (!r?.answer ? "branco" : r.status === "duvida" ? "duvida" : "respondida");

export function resumoCartao(ids: string[], respostas: Record<string, RespostaRascunho | undefined>) {
  const c = { respondida: 0, duvida: 0, branco: 0 };
  for (const id of ids) c[estadoDoCartao(respostas[id])]++;
  return c;
}

export type LinhaDisc = { disciplinas: string[]; respondida: boolean; isCorrect: boolean | null };
export type DiscRelatorio = { nome: string; total: number; certas: number; erradas: number; brancas: number; semNota: number; pct: number | null };

/** Acertos por disciplina (um item de duas disciplinas conta nas duas). pct = acertos entre os itens respondidos e corrigidos. */
export function porDisciplina(linhas: LinhaDisc[]): DiscRelatorio[] {
  const m = new Map<string, DiscRelatorio>();
  for (const l of linhas) for (const nome of l.disciplinas.length ? l.disciplinas : ["Sem disciplina"]) {
    const d = m.get(nome) ?? { nome, total: 0, certas: 0, erradas: 0, brancas: 0, semNota: 0, pct: null };
    d.total++;
    if (!l.respondida) d.brancas++; else if (l.isCorrect === true) d.certas++; else if (l.isCorrect === false) d.erradas++; else d.semNota++;
    m.set(nome, d);
  }
  return [...m.values()].map((d) => ({ ...d, pct: d.certas + d.erradas ? (d.certas / (d.certas + d.erradas)) * 100 : null })).sort((a, b) => b.total - a.total || a.nome.localeCompare(b.nome));
}

export function tempoDoSimulado(linhas: { number: number; seg: number }[], top = 5) {
  const total = linhas.reduce((t, l) => t + l.seg, 0);
  const comTempo = linhas.filter((l) => l.seg > 0);
  return { total, media: comTempo.length ? total / comTempo.length : 0, maisDemorados: [...comTempo].sort((a, b) => b.seg - a.seg || a.number - b.number).slice(0, top) };
}
