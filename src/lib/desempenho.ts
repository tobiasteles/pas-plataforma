import { FUSO_BRASILIA, inicioDoDia } from "@/lib/revisao";

/**
 * Contas da página de desempenho (funções puras). Regras:
 * - "corrigida" = resposta com isCorrect definido (em branco e discursiva não entram no % de acerto).
 * - % de acerto = certas / corrigidas. Todas as tentativas contam (refazer questão no caderno de erros também aparece aqui).
 * - Semanas começam na segunda-feira, no horário de Brasília.
 */
const DIA = 86_400_000;

export type Linha = {
  questionId: string; isCorrect: boolean | null; createdAt: Date; seg: number;
  year: number; stage: string; itemType: string;
  disciplinas: { nome: string; slug: string }[]; topicos: { id: number; nome: string }[]; obras: { id: number; titulo: string }[];
};

const corrigida = (l: Linha) => l.isCorrect !== null;
const pct = (certas: number, corrigidas: number) => (corrigidas ? (certas / corrigidas) * 100 : null);

export function inicioDaSemana(d: Date, fusoMin = FUSO_BRASILIA): Date {
  const dia = Math.floor((d.getTime() + fusoMin * 60_000) / DIA);
  const diasDesdeSegunda = (dia + 3) % 7; // 01/01/1970 foi uma quinta
  return new Date((dia - diasDesdeSegunda) * DIA - fusoMin * 60_000);
}

export type Semana = { inicio: Date; respondidas: number; corrigidas: number; certas: number; pct: number | null };

/** As últimas `semanas` semanas (a atual por último), mesmo as sem nenhuma resposta (pct nulo). */
export function evolucaoSemanal(linhas: Linha[], agora: Date, semanas = 12, fusoMin = FUSO_BRASILIA): Semana[] {
  const atual = inicioDaSemana(agora, fusoMin).getTime();
  const out: Semana[] = Array.from({ length: semanas }, (_, i) => ({ inicio: new Date(atual - (semanas - 1 - i) * 7 * DIA), respondidas: 0, corrigidas: 0, certas: 0, pct: null }));
  for (const l of linhas) {
    const k = Math.round((inicioDaSemana(l.createdAt, fusoMin).getTime() - atual) / (7 * DIA)) + semanas - 1;
    if (k < 0 || k >= semanas) continue;
    out[k].respondidas++;
    if (corrigida(l)) { out[k].corrigidas++; if (l.isCorrect) out[k].certas++; }
  }
  return out.map((w) => ({ ...w, pct: pct(w.certas, w.corrigidas) }));
}

/** Dias seguidos com pelo menos uma resposta, terminando hoje (ou ontem, se hoje ainda não respondeu). */
export function sequenciaDeDias(linhas: Linha[], agora: Date, fusoMin = FUSO_BRASILIA): number {
  const dias = new Set(linhas.map((l) => inicioDoDia(l.createdAt, fusoMin).getTime()));
  let d = inicioDoDia(agora, fusoMin).getTime();
  if (!dias.has(d)) d -= DIA;
  let n = 0;
  while (dias.has(d)) { n++; d -= DIA; }
  return n;
}

export function resumoGeral(linhas: Linha[], agora: Date) {
  const cor = linhas.filter(corrigida), certas = cor.filter((l) => l.isCorrect).length;
  const comTempo = linhas.filter((l) => l.seg > 0);
  const tempoTotal = comTempo.reduce((t, l) => t + l.seg, 0);
  return { respondidas: linhas.length, corrigidas: cor.length, certas, pct: pct(certas, cor.length), tempoTotal, tempoMedio: comTempo.length ? tempoTotal / comTempo.length : 0, sequencia: sequenciaDeDias(linhas, agora), diasEstudados: new Set(linhas.map((l) => inicioDoDia(l.createdAt).getTime())).size };
}

export type Tendencia = "subindo" | "caindo" | "estavel" | null;
export type Grupo = { chave: string; rotulo: string; respondidas: number; corrigidas: number; certas: number; pct: number | null; tempoMedio: number; tendencia: Tendencia; ultima: Date };

/** Agrupa por qualquer critério (uma linha pode cair em vários grupos: disciplina, tópico, obra). Tendência: últimos 30 dias contra o resto. */
export function agrupar(linhas: Linha[], chaves: (l: Linha) => { chave: string; rotulo: string }[], agora: Date, janelaDias = 30): Grupo[] {
  const corte = agora.getTime() - janelaDias * DIA;
  const m = new Map<string, { rotulo: string; ls: Linha[] }>();
  for (const l of linhas) for (const c of chaves(l)) { const g = m.get(c.chave) ?? { rotulo: c.rotulo, ls: [] }; g.ls.push(l); m.set(c.chave, g); }
  const taxa = (ls: Linha[]) => { const c = ls.filter(corrigida); return { n: c.length, p: pct(c.filter((l) => l.isCorrect).length, c.length) }; };
  return [...m].map(([chave, { rotulo, ls }]) => {
    const cor = ls.filter(corrigida), certas = cor.filter((l) => l.isCorrect).length, comTempo = ls.filter((l) => l.seg > 0);
    const rec = taxa(ls.filter((l) => l.createdAt.getTime() >= corte)), ant = taxa(ls.filter((l) => l.createdAt.getTime() < corte));
    const tendencia: Tendencia = rec.n >= 3 && ant.n >= 3 && rec.p !== null && ant.p !== null ? (rec.p - ant.p >= 5 ? "subindo" : ant.p - rec.p >= 5 ? "caindo" : "estavel") : null;
    return { chave, rotulo, respondidas: ls.length, corrigidas: cor.length, certas, pct: pct(certas, cor.length), tempoMedio: comTempo.length ? comTempo.reduce((t, l) => t + l.seg, 0) / comTempo.length : 0, tendencia, ultima: new Date(Math.max(...ls.map((l) => l.createdAt.getTime()))) };
  }).sort((a, b) => b.respondidas - a.respondidas || a.rotulo.localeCompare(b.rotulo));
}

/** Onde o aluno mais erra: só grupos com respostas corrigidas suficientes (senão um erro solto vira "ponto fraco"). */
export function pontosFracos(grupos: Grupo[], minCorrigidas = 5, top = 3, limite = 75): Grupo[] {
  return grupos.filter((g) => g.corrigidas >= minCorrigidas && g.pct !== null && g.pct < limite)
    .sort((a, b) => (a.pct! - b.pct!) || b.corrigidas - a.corrigidas).slice(0, top);
}

export const porDisciplinaD = (ls: Linha[], agora: Date) => agrupar(ls, (l) => l.disciplinas.map((d) => ({ chave: d.slug, rotulo: d.nome })), agora);
export const porTopico = (ls: Linha[], agora: Date) => agrupar(ls, (l) => l.topicos.map((t) => ({ chave: String(t.id), rotulo: t.nome })), agora);
export const porObra = (ls: Linha[], agora: Date) => agrupar(ls, (l) => l.obras.map((o) => ({ chave: String(o.id), rotulo: o.titulo })), agora);
export const porAno = (ls: Linha[], agora: Date) => agrupar(ls, (l) => [{ chave: String(l.year), rotulo: String(l.year) }], agora).sort((a, b) => Number(b.chave) - Number(a.chave));
export const porEtapa = (ls: Linha[], agora: Date) => agrupar(ls, (l) => [{ chave: l.stage, rotulo: l.stage.replace("PAS", "PAS ") }], agora).sort((a, b) => a.chave.localeCompare(b.chave));
const TIPOS: Record<string, string> = { A: "A · Certo/Errado", B: "B · Numérico", C: "C · Múltipla escolha", D: "D · Discursivo" };
export const porTipo = (ls: Linha[], agora: Date) => agrupar(ls, (l) => [{ chave: l.itemType, rotulo: TIPOS[l.itemType] ?? l.itemType }], agora).sort((a, b) => a.chave.localeCompare(b.chave));
