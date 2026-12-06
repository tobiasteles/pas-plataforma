import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { respostasDoAluno } from "@/lib/queries";
import { agendaPorDia, calcularRevisao, INTERVALOS_DIAS, META_DIARIA, respondidasHoje, resumoRevisao } from "@/lib/revisao";

export const dynamic = "force-dynamic";

const dia = (d: Date) => d.toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

export default async function Revisao() {
  const { userId } = await requireUser();
  const agora = new Date();
  const respostas = await respostasDoAluno(userId);
  const itens = calcularRevisao(respostas, agora);
  const r = resumoRevisao(itens);
  const hoje = respondidasHoje(respostas, itens, agora);
  const agenda = agendaPorDia(itens, agora, 7);
  const meta = Math.min(100, Math.round((hoje / META_DIARIA) * 100));

  return (
    <div className="space-y-5">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Caderno de erros</h1>
        <p className="max-w-2xl text-suave">
          As questões que você erra, ou acerta marcando “dúvida”, voltam aqui depois de {INTERVALOS_DIAS.slice(0, -1).join(", ")} e {INTERVALOS_DIAS[INTERVALOS_DIAS.length - 1]} dias.
          Cada acerto com certeza avança um degrau; errar de novo volta ao começo. Acertando com certeza em todos, a questão sai do caderno.
        </p>
      </header>

      {itens.length === 0 ? (
        <div className="card space-y-2 text-sm">
          <p className="font-bold">Seu caderno ainda está vazio.</p>
          <p className="text-suave">Responda questões: as que você errar (ou acertar na dúvida) aparecem aqui automaticamente.</p>
          <Link href="/questoes" className="btn btn-primary inline-flex">Resolver questões</Link>
        </div>
      ) : (
        <>
          <section aria-label="Resumo do caderno" className="grid gap-3 sm:grid-cols-3">
            <div className={`card ${r.vencidas ? "border-mata" : ""}`}><p className="text-xs text-suave">Para revisar hoje</p><p className="text-3xl font-bold">{r.vencidas}</p></div>
            <div className="card"><p className="text-xs text-suave">Agendadas</p><p className="text-3xl font-bold">{r.agendadas}</p>{r.proxima && <p className="text-xs text-suave">próxima: {dia(r.proxima)}</p>}</div>
            <div className="card"><p className="text-xs text-suave">Dominadas</p><p className="text-3xl font-bold">{r.dominadas}</p></div>
          </section>

          <section className="card space-y-3">
            {r.vencidas > 0
              ? <><p className="font-bold">Você tem {r.vencidas} {r.vencidas === 1 ? "questão" : "questões"} para revisar hoje.</p>
                  <Link href="/questoes?situacao=revisar" className="btn btn-primary inline-flex">Revisar agora</Link></>
              : <p className="font-bold">Você está em dia. Nada para revisar hoje.</p>}
            <div>
              <p className="text-sm text-suave">Meta de hoje: {Math.min(hoje, META_DIARIA)} de {META_DIARIA} respostas do caderno</p>
              <div className="mt-1 h-2 overflow-hidden rounded bg-linha" role="progressbar" aria-valuemin={0} aria-valuemax={META_DIARIA} aria-valuenow={Math.min(hoje, META_DIARIA)} aria-label="Meta diária do caderno de erros">
                <div className="h-full bg-mata" style={{ width: `${meta}%` }} />
              </div>
            </div>
          </section>

          {agenda.some((a) => a.n > 0) && (
            <section aria-label="Próximos dias" className="card space-y-2">
              <h2 className="font-bold">Próximos dias</h2>
              <ul className="grid gap-1 text-sm sm:grid-cols-2">
                {agenda.filter((a) => a.n > 0).map((a) => <li key={a.dia.toISOString()} className="flex justify-between gap-3"><span>{dia(a.dia)}</span><b>{a.n} {a.n === 1 ? "questão" : "questões"}</b></li>)}
              </ul>
            </section>
          )}

          <p className="text-sm text-suave">Quer ver só as que você ainda não acertou depois? <Link href="/questoes?situacao=erradas" className="underline">Questões que errei</Link></p>
        </>
      )}
    </div>
  );
}
