import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { hideKey, questionsByIds } from "@/lib/queries";
import { restanteSegundos } from "@/lib/simulado";
import { finalizarPeloRascunho } from "@/actions/simulados";
import SimuladoRunner from "@/components/SimuladoRunner";
import ScorePanel from "@/components/ScorePanel";
import RelatorioSimulado from "@/components/RelatorioSimulado";
import { BotaoEnvio } from "@/components/BotaoEnvio";

export const dynamic = "force-dynamic";

export default async function Simulado({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { userId } = await requireUser();
  const [sim] = await db.select().from(s.simulados).where(and(eq(s.simulados.id, Number(id)), eq(s.simulados.userId, userId)));
  if (!sim) notFound();
  const ids = (await db.select().from(s.simuladoItems).where(eq(s.simuladoItems.simuladoId, sim.id)).orderBy(asc(s.simuladoItems.position))).map((x) => x.questionId);
  const qs = await questionsByIds(ids);

  if (!sim.finishedAt) {
    const agora = new Date();
    // o tempo acabou enquanto o aluno estava fora: corrige com o que estava guardado (não dá para "pausar" fechando a página)
    if (restanteSegundos(sim.startedAt, sim.timeLimitMin, agora) === 0) {
      return (
        <>
          <h1 className="text-2xl font-bold">{sim.title}</h1>
          <form action={finalizarPeloRascunho} className="card space-y-3 text-sm">
            <input type="hidden" name="simuladoId" value={sim.id} />
            <p className="font-bold">O tempo deste simulado acabou.</p>
            <p className="text-suave">Vamos corrigir com as respostas que estavam salvas. O que não foi respondido conta como branco.</p>
            <BotaoEnvio className="btn btn-primary">Ver meu resultado</BotaoEnvio>
          </form>
        </>
      );
    }
    return (
      <>
        <h1 className="text-2xl font-bold">{sim.title}</h1>
        <SimuladoRunner simuladoId={sim.id} questions={qs.map(hideKey)} iniciadoEm={sim.startedAt.toISOString()} agoraServidor={agora.toISOString()} limiteMin={sim.timeLimitMin ?? null} rascunho={sim.draft ?? null} />
      </>
    );
  }

  const ans = await db.select().from(s.userAnswers).where(eq(s.userAnswers.simuladoId, sim.id));
  const resp = new Map(ans.map((a) => [a.questionId, a]));
  const linhas = qs.map((q) => { const a = resp.get(q.id); return { disciplinas: q.subjects.map((x) => x.name), respondida: !!a?.answer, isCorrect: a?.isCorrect ?? null }; });
  const tempos = qs.map((q) => ({ number: q.number, seg: resp.get(q.id)?.timeSpentSec ?? 0 }));
  const duracao = Math.max(0, Math.round((sim.finishedAt.getTime() - sim.startedAt.getTime()) / 1000));
  const paraRevisar = ans.filter((a) => a.isCorrect === false || (a.isCorrect === true && a.status === "duvida")).length;

  return (
    <>
      <h1 className="text-2xl font-bold">{sim.title}</h1>
      <ScorePanel r={sim.result!} />
      <RelatorioSimulado linhas={linhas} tempos={tempos} duracaoSeg={duracao} limiteMin={sim.timeLimitMin ?? null} />
      {paraRevisar > 0 && (
        <p className="card text-sm">
          {paraRevisar} {paraRevisar === 1 ? "item que você errou ou acertou na dúvida entrou" : "itens que você errou ou acertou na dúvida entraram"} no seu <Link href="/revisao" className="font-bold underline">caderno de erros</Link>, para voltar na hora certa.
        </p>
      )}
      <h2 className="font-semibold">Correção</h2>
      {qs.map((q) => {
        const a = resp.get(q.id);
        return (
          <div key={q.id} className="card space-y-1 text-sm">
            <p className="whitespace-pre-line"><b>{q.number}.</b> {q.text}</p>
            <p>Sua resposta: <b>{a?.answer ?? "em branco"}</b> · Gabarito: <b>{q.correctAnswer ?? "—"}</b> ·{" "}
              {a?.isCorrect === true ? <span className="text-acerto-texto">acertou (+{a.scoreDelta})</span> : a?.isCorrect === false ? <span className="text-erro">errou ({a.scoreDelta})</span> : "sem pontuação"}
              {a?.timeSpentSec ? <span className="text-suave"> · {Math.max(1, a.timeSpentSec)} s</span> : null}</p>
            {q.explanation && <p className="whitespace-pre-line text-suave">{q.explanation}</p>}
          </div>);
      })}
    </>
  );
}
