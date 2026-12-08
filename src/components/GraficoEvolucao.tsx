import { geometriaEvolucao } from "@/lib/graficos";
import type { Semana } from "@/lib/desempenho";

const L = 640, A = 240;
const dm = (d: Date) => d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", timeZone: "America/Sao_Paulo" });

/** Acerto por semana (linha) e quantas respostas foram dadas (barras claras). Desenhado no servidor, sem biblioteca; os números também estão numa tabela. */
export default function GraficoEvolucao({ semanas }: { semanas: Semana[] }) {
  const g = geometriaEvolucao(semanas.map((s) => s.pct), semanas.map((s) => s.respondidas), L, A);
  const comDado = semanas.filter((s) => s.pct !== null);
  const resumo = comDado.length
    ? `Acerto por semana nas últimas ${semanas.length} semanas: de ${Math.round(comDado[0].pct!)}% (semana de ${dm(comDado[0].inicio)}) a ${Math.round(comDado[comDado.length - 1].pct!)}% (semana de ${dm(comDado[comDado.length - 1].inicio)}).`
    : "Ainda não há respostas corrigidas nestas semanas.";
  return (
    <figure className="space-y-2">
      <svg viewBox={`0 0 ${L} ${A}`} role="img" aria-labelledby="graf-titulo graf-desc" className="h-auto w-full">
        <title id="graf-titulo">Evolução do acerto por semana</title>
        <desc id="graf-desc">{resumo}</desc>
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={g.areaUtil.x0} x2={g.areaUtil.x1} y1={g.y(v)} y2={g.y(v)} className="stroke-linha" strokeWidth={1} />
            <text x={g.areaUtil.x0 - 6} y={g.y(v) + 4} textAnchor="end" className="fill-suave" fontSize={11}>{v}%</text>
          </g>
        ))}
        {g.barras.map((b) => b.h > 0 && <rect key={b.i} x={b.x} y={b.y} width={b.w} height={b.h} rx={2} className="fill-linha" />)}
        {g.caminhos.map((d, i) => <path key={i} d={d} fill="none" className="stroke-mata" strokeWidth={2.5} strokeLinejoin="round" strokeLinecap="round" />)}
        {g.pontos.map((p) => <circle key={p.i} cx={p.x} cy={p.y} r={4} className="fill-mata stroke-papel" strokeWidth={1.5} />)}
        {semanas.map((s, i) => (i % 2 === (semanas.length - 1) % 2) && <text key={i} x={g.x(i)} y={A - 8} textAnchor="middle" className="fill-suave" fontSize={11}>{dm(s.inicio)}</text>)}
      </svg>
      <figcaption className="text-xs text-suave">Linha verde: % de acerto da semana (semanas sem resposta ficam sem ponto). Barras cinza: quantas respostas você deu. Semanas começam na segunda.</figcaption>
      <details className="text-sm">
        <summary className="cursor-pointer font-bold">Ver os números</summary>
        <div className="overflow-x-auto">
          <table className="mt-2 w-full text-sm">
            <thead><tr className="text-left text-xs text-suave"><th className="py-1 pr-2">Semana de</th><th className="pr-2">Respostas</th><th className="pr-2">Corrigidas</th><th>Acerto</th></tr></thead>
            <tbody>{semanas.map((s) => <tr key={s.inicio.toISOString()} className="border-t border-linha"><th scope="row" className="py-1 pr-2 text-left font-medium">{dm(s.inicio)}</th><td className="pr-2 tabular-nums">{s.respondidas}</td><td className="pr-2 tabular-nums">{s.corrigidas}</td><td className="tabular-nums">{s.pct === null ? "—" : `${Math.round(s.pct)}%`}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
