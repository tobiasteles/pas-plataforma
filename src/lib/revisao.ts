/**
 * Caderno de erros com revisão espaçada. Tudo é calculado a partir das respostas já guardadas (user_answers): não há tabela nova.
 *
 * Regras:
 * - Entra no caderno: errou, ou acertou marcando "dúvida".
 * - Volta depois de 1, 3, 7 e 21 dias (contados a partir do início do dia da última tentativa, no fuso de Brasília).
 * - Acerto com certeza dentro do caderno avança um degrau; errar volta ao primeiro; acerto na dúvida não avança (repete o degrau).
 * - Passou pelos 4 degraus acertando com certeza: "dominada", sai do caderno (se errar de novo, volta).
 * - Resposta em branco, discursiva ou sem gabarito (isCorrect nulo) não muda nada.
 */
export const INTERVALOS_DIAS = [1, 3, 7, 21] as const;
export const META_DIARIA = 10;
const DIA = 86_400_000;
export const FUSO_BRASILIA = -180; // minutos em relação a UTC (sem horário de verão desde 2019)

export type Resposta = { questionId: string; isCorrect: boolean | null; status: "certeza" | "duvida" | "branco"; createdAt: Date };
export type EstadoRevisao = "vencida" | "agendada" | "dominada";
export type ItemRevisao = { questionId: string; estado: EstadoRevisao; passo: number; proxima: Date | null; ultima: Date; erros: number };

/** Início (00:00) do dia de `d` no fuso dado. */
export const inicioDoDia = (d: Date, fusoMin = FUSO_BRASILIA) => new Date(Math.floor((d.getTime() + fusoMin * 60_000) / DIA) * DIA - fusoMin * 60_000);

type Est = { no: boolean; passo: number; ultima: Date; erros: number; dominada: boolean };

export function calcularRevisao(respostas: Resposta[], agora: Date, fusoMin = FUSO_BRASILIA): ItemRevisao[] {
  const porQuestao = new Map<string, Resposta[]>();
  for (const r of respostas) { const l = porQuestao.get(r.questionId); if (l) l.push(r); else porQuestao.set(r.questionId, [r]); }
  const itens: ItemRevisao[] = [];
  for (const [questionId, lista] of porQuestao) {
    const st: Est = { no: false, passo: 0, ultima: lista[0].createdAt, erros: 0, dominada: false };
    for (const r of [...lista].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())) {
      if (r.isCorrect === null) continue;
      if (r.isCorrect === false) { st.no = true; st.passo = 0; st.dominada = false; st.erros++; st.ultima = r.createdAt; }
      else if (r.status === "duvida") { if (!st.no) { st.no = true; st.passo = 0; } st.dominada = false; st.ultima = r.createdAt; }
      else if (st.no && !st.dominada) { st.passo++; st.ultima = r.createdAt; if (st.passo >= INTERVALOS_DIAS.length) st.dominada = true; }
    }
    if (!st.no) continue;
    if (st.dominada) { itens.push({ questionId, estado: "dominada", passo: st.passo, proxima: null, ultima: st.ultima, erros: st.erros }); continue; }
    const proxima = new Date(inicioDoDia(st.ultima, fusoMin).getTime() + INTERVALOS_DIAS[st.passo] * DIA);
    itens.push({ questionId, estado: proxima.getTime() <= agora.getTime() ? "vencida" : "agendada", passo: st.passo, proxima, ultima: st.ultima, erros: st.erros });
  }
  const ordem = { vencida: 0, agendada: 1, dominada: 2 } as const;
  return itens.sort((a, b) => ordem[a.estado] - ordem[b.estado] || (a.proxima?.getTime() ?? 0) - (b.proxima?.getTime() ?? 0) || b.ultima.getTime() - a.ultima.getTime());
}

export function resumoRevisao(itens: ItemRevisao[]) {
  const vencidas = itens.filter((i) => i.estado === "vencida").length;
  const agendadas = itens.filter((i) => i.estado === "agendada");
  return { vencidas, agendadas: agendadas.length, dominadas: itens.filter((i) => i.estado === "dominada").length, proxima: agendadas[0]?.proxima ?? null };
}

/** Quantas questões vencem em cada um dos próximos dias (a partir de amanhã). */
export function agendaPorDia(itens: ItemRevisao[], agora: Date, dias = 7, fusoMin = FUSO_BRASILIA): { dia: Date; n: number }[] {
  const hoje = inicioDoDia(agora, fusoMin).getTime();
  return Array.from({ length: dias }, (_, k) => {
    const ini = hoje + (k + 1) * DIA;
    return { dia: new Date(ini), n: itens.filter((i) => i.estado === "agendada" && i.proxima && inicioDoDia(i.proxima, fusoMin).getTime() === ini).length };
  });
}

/** Quantas respostas o aluno deu HOJE a questões que estão (ou estiveram) no caderno: o progresso da meta diária. */
export function respondidasHoje(respostas: Resposta[], itens: ItemRevisao[], agora: Date, fusoMin = FUSO_BRASILIA): number {
  const noCaderno = new Set(itens.map((i) => i.questionId));
  const ini = inicioDoDia(agora, fusoMin).getTime();
  return respostas.filter((r) => noCaderno.has(r.questionId) && r.createdAt.getTime() >= ini && r.isCorrect !== null).length;
}
