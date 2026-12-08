import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { linhasDeDesempenho } from "@/lib/queries";
import { evolucaoSemanal, pontosFracos, porAno, porDisciplinaD, porEtapa, porObra, porTipo, porTopico, resumoGeral } from "@/lib/desempenho";
import { formatarDuracao } from "@/lib/simulado";
import ScorePanel from "@/components/ScorePanel";
import GraficoEvolucao from "@/components/GraficoEvolucao";
import TabelaGrupos from "@/components/TabelaGrupos";

export const dynamic = "force-dynamic";

export default async function Desempenho() {
  const { userId } = await requireUser();
  const agora = new Date();
  const [linhas, sims] = await Promise.all([linhasDeDesempenho(userId), db.select().from(s.simulados).where(eq(s.simulados.userId, userId)).orderBy(desc(s.simulados.finishedAt)).limit(10)]);
  const feitos = sims.filter((x) => x.result);
  const media = feitos.length ? feitos.reduce((t, x) => t + x.result!.percent, 0) / feitos.length : null;

  if (!linhas.length) {
    return (
      <>
        <h1 className="text-2xl font-bold">Desempenho</h1>
        <div className="card space-y-2 text-sm">
          <p className="font-bold">Ainda não há respostas suas.</p>
          <p className="text-suave">Resolva algumas questões e aqui aparecem sua evolução, seus pontos fortes e onde vale treinar mais.</p>
          <Link href="/questoes" className="btn btn-primary inline-flex">Resolver questões</Link>
        </div>
      </>
    );
  }

  const r = resumoGeral(linhas, agora);
  const disc = porDisciplinaD(linhas, agora), top = porTopico(linhas, agora), obras = porObra(linhas, agora);
  const fracos = pontosFracos([...disc.map((g) => ({ ...g, chave: `d:${g.chave}`, rotulo: `${g.rotulo} (disciplina)` })), ...top.map((g) => ({ ...g, chave: `t:${g.chave}`, rotulo: `${g.rotulo} (tópico)` }))]);
  const hrefFraco = (chave: string) => (chave.startsWith("d:") ? `/questoes?disciplina=${chave.slice(2)}&situacao=erradas` : `/questoes?topico=${chave.slice(2)}`);

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">Desempenho</h1>

      <section aria-label="Resumo" className="grid gap-3 sm:grid-cols-4">
        <div className="card"><p className="text-xs text-suave">Respostas</p><p className="text-2xl font-bold">{r.respondidas}</p></div>
        <div className="card"><p className="text-xs text-suave">Acerto (nas corrigidas)</p><p className="text-2xl font-bold">{r.pct === null ? "—" : `${Math.round(r.pct)}%`}</p><p className="text-xs text-suave">{r.certas} de {r.corrigidas}</p></div>
        <div className="card"><p className="text-xs text-suave">Dias seguidos</p><p className="text-2xl font-bold">{r.sequencia}</p><p className="text-xs text-suave">{r.diasEstudados} {r.diasEstudados === 1 ? "dia" : "dias"} no total</p></div>
        <div className="card"><p className="text-xs text-suave">Tempo médio por resposta</p><p className="text-2xl font-bold">{r.tempoMedio ? formatarDuracao(r.tempoMedio) : "—"}</p><p className="text-xs text-suave">só o tempo registrado em simulados novos é confiável</p></div>
      </section>

      <section className="card space-y-2" aria-labelledby="evolucao">
        <h2 id="evolucao" className="font-bold">Evolução</h2>
        <GraficoEvolucao semanas={evolucaoSemanal(linhas, agora, 12)} />
      </section>

      <section className="card space-y-2" aria-labelledby="fracos">
        <h2 id="fracos" className="font-bold">Onde vale treinar mais</h2>
        {fracos.length === 0
          ? <p className="text-sm text-suave">Ainda não há nada com acerto baixo e respostas suficientes (pelo menos 5 corrigidas). Continue respondendo.</p>
          : <ul className="grid gap-2 sm:grid-cols-3">{fracos.map((g) => (
              <li key={g.chave} className="rounded-lg border border-linha p-3 text-sm">
                <p className="font-bold">{g.rotulo}</p>
                <p className="text-suave">{Math.round(g.pct!)}% de acerto em {g.corrigidas} respostas</p>
                <Link href={hrefFraco(g.chave)} className="mt-1 inline-block font-bold underline">Treinar agora</Link>
              </li>))}</ul>}
      </section>

      <TabelaGrupos titulo="Por disciplina" grupos={disc} treinar={(g) => `/questoes?disciplina=${g.chave}&situacao=erradas`} />
      <TabelaGrupos titulo="Por tópico" grupos={top} treinar={(g) => `/questoes?topico=${g.chave}`} />
      <TabelaGrupos titulo="Por obra" grupos={obras} treinar={(g) => `/obras/${g.chave}`} />
      <TabelaGrupos titulo="Por etapa" grupos={porEtapa(linhas, agora)} treinar={(g) => `/questoes?etapa=${g.chave}`} />
      <TabelaGrupos titulo="Por ano" grupos={porAno(linhas, agora)} treinar={(g) => `/questoes?ano=${g.chave}`} />
      <TabelaGrupos titulo="Por tipo de item" grupos={porTipo(linhas, agora)} treinar={(g) => `/questoes?tipo=${g.chave}`} />

      {media !== null && <p className="text-sm">Média dos últimos {feitos.length} simulados: <b>{media.toFixed(1)}%</b> do escore máximo. <Link className="underline" href="/cursos">Ver cursos ao seu alcance →</Link></p>}
      {feitos[0]?.result && <><h2 className="font-semibold">Último simulado</h2><ScorePanel r={feitos[0].result} /></>}
    </div>
  );
}
