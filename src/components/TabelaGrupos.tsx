import Link from "next/link";
import type { Grupo } from "@/lib/desempenho";
import { formatarDuracao } from "@/lib/simulado";

const TEND = { subindo: "↑ subindo", caindo: "↓ caindo", estavel: "→ estável" } as const;

/** Uma quebra do desempenho (por disciplina, tópico, obra...). Mostra as primeiras linhas e deixa o resto atrás de "ver todos". */
export default function TabelaGrupos({ titulo, grupos, treinar, limite = 8 }: { titulo: string; grupos: Grupo[]; treinar?: (g: Grupo) => string; limite?: number }) {
  if (!grupos.length) return null;
  const id = `tab-${titulo.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const linha = (g: Grupo) => (
    <tr key={g.chave} className="border-t border-linha align-middle">
      <th scope="row" className="py-1.5 pr-2 text-left font-medium">{g.rotulo}</th>
      <td className="pr-2 tabular-nums">{g.respondidas}</td>
      <td className="pr-3">
        {g.pct === null ? "—" : (
          <span className="flex items-center gap-2">
            <span className="h-2 w-20 overflow-hidden rounded bg-linha" aria-hidden="true"><span className="block h-full bg-mata" style={{ width: `${g.pct}%` }} /></span>
            <span className="tabular-nums">{Math.round(g.pct)}%</span>
          </span>
        )}
      </td>
      <td className="pr-2 text-xs text-suave">{g.tendencia ? TEND[g.tendencia] : ""}</td>
      <td className="pr-2 text-xs tabular-nums text-suave">{g.tempoMedio ? formatarDuracao(g.tempoMedio) : ""}</td>
      <td>{treinar && <Link href={treinar(g)} className="text-xs font-bold underline">Treinar</Link>}</td>
    </tr>
  );
  return (
    <section className="card space-y-2" aria-labelledby={id}>
      <h2 id={id} className="font-bold">{titulo}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-xs text-suave"><th className="py-1 pr-2">Nome</th><th className="pr-2">Respostas</th><th className="pr-3">Acerto</th><th className="pr-2">Últimos 30 dias</th><th className="pr-2">Tempo médio</th><th><span className="sr-only">Ação</span></th></tr></thead>
          <tbody>{grupos.slice(0, limite).map(linha)}</tbody>
        </table>
      </div>
      {grupos.length > limite && (
        <details className="text-sm">
          <summary className="cursor-pointer font-bold">Ver todos ({grupos.length})</summary>
          <div className="overflow-x-auto"><table className="mt-2 w-full text-sm"><tbody>{grupos.slice(limite).map(linha)}</tbody></table></div>
        </details>
      )}
    </section>
  );
}
