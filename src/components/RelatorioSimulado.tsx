import { formatarDuracao, porDisciplina, tempoDoSimulado, type LinhaDisc } from "@/lib/simulado";

/** Depois da prova: quanto tempo levou, quais itens mais demoraram e como foi em cada disciplina. */
export default function RelatorioSimulado({ linhas, tempos, duracaoSeg, limiteMin }: { linhas: LinhaDisc[]; tempos: { number: number; seg: number }[]; duracaoSeg: number; limiteMin: number | null }) {
  const disc = porDisciplina(linhas);
  const t = tempoDoSimulado(tempos);
  return (
    <div className="space-y-4">
      <section className="card space-y-2" aria-labelledby="rel-tempo">
        <h2 id="rel-tempo" className="font-bold">Tempo</h2>
        <p className="text-sm">
          Você levou <b>{formatarDuracao(duracaoSeg)}</b>{limiteMin ? <> de <b>{limiteMin} min</b> disponíveis</> : null}.
          {t.media > 0 && <> Em média, <b>{formatarDuracao(t.media)}</b> por item respondido.</>}
        </p>
        {t.maisDemorados.length > 0 && (
          <div className="text-sm">
            <p className="text-suave">Itens que mais demoraram:</p>
            <ul className="mt-1 flex flex-wrap gap-2">{t.maisDemorados.map((x) => <li key={x.number} className="tag">Item {x.number} · {formatarDuracao(x.seg)}</li>)}</ul>
          </div>
        )}
      </section>
      <section className="card space-y-2" aria-labelledby="rel-disc">
        <h2 id="rel-disc" className="font-bold">Por disciplina</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-suave"><th className="py-1 pr-2">Disciplina</th><th className="pr-2">Itens</th><th className="pr-2">Certos</th><th className="pr-2">Errados</th><th className="pr-2">Em branco</th><th>Acerto nos respondidos</th></tr></thead>
            <tbody>
              {disc.map((d) => (
                <tr key={d.nome} className="border-t border-linha">
                  <th scope="row" className="py-1.5 pr-2 text-left font-medium">{d.nome}</th>
                  <td className="pr-2 tabular-nums">{d.total}</td><td className="pr-2 tabular-nums">{d.certas}</td><td className="pr-2 tabular-nums">{d.erradas}</td><td className="pr-2 tabular-nums">{d.brancas}</td>
                  <td className="tabular-nums">{d.pct === null ? "—" : `${d.pct.toFixed(0)}%`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-suave">Um item de duas disciplinas conta nas duas. O acerto considera só o que você respondeu e foi corrigido.</p>
      </section>
    </div>
  );
}
