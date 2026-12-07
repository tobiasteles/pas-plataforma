import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireUser } from "@/lib/auth";
import { listProvas, listSubjects } from "@/lib/queries";
import { formatarDuracao } from "@/lib/simulado";
import { criarSimulado } from "@/actions/simulados";

export default async function Simulados({ searchParams }: { searchParams: Promise<{ erro?: string }> }) {
  const { userId } = await requireUser();
  const { erro } = await searchParams;
  const [subjects, provas, hist] = await Promise.all([listSubjects(), listProvas(), db.select().from(s.simulados).where(eq(s.simulados.userId, userId)).orderBy(desc(s.simulados.startedAt)).limit(20)]);
  return (
    <>
      <h1 className="text-2xl font-bold">Simulados</h1>
      {erro && <p className="text-sm text-erro">Nenhuma questão encontrada com esses filtros.</p>}
      <form action={criarSimulado} className="card grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-suave sm:col-span-3">Título<input name="title" className="input mt-0.5" placeholder="Simulado de Física" /></label>
        <label className="text-xs text-suave sm:col-span-2">Prova inteira (opcional)
          <select name="examId" className="input mt-0.5"><option value="">Não: sortear por filtros (abaixo)</option>{provas.map((p) => <option key={p.id} value={p.id}>{p.name} ({p.total} itens)</option>)}</select>
        </label>
        <label className="text-xs text-suave">Tempo limite (minutos, opcional)<input name="limitMin" type="number" min={5} max={600} className="input mt-0.5" placeholder="sem limite" /></label>
        <p className="text-xs text-suave sm:col-span-3">Com “prova inteira”, os filtros abaixo são ignorados e os itens vêm na ordem em que a prova foi aplicada. Com limite de tempo, o relógio é o do servidor: fechar a página não pausa, e ao acabar o tempo a prova é corrigida com o que estava salvo.</p>
        <label className="text-xs text-suave">Etapa<select name="stage" className="input mt-0.5"><option value="">Todas</option><option value="PAS1">PAS 1</option><option value="PAS2">PAS 2</option><option value="PAS3">PAS 3</option></select></label>
        <label className="text-xs text-suave">Disciplina<select name="subject" className="input mt-0.5"><option value="">Todas</option>{subjects.map((x) => <option key={x.id} value={x.slug}>{x.name}</option>)}</select></label>
        <label className="text-xs text-suave">Nº de itens<input name="count" type="number" min={5} max={120} defaultValue={30} className="input mt-0.5" /></label>
        <fieldset className="text-sm sm:col-span-3"><span className="text-xs text-suave">Tipos de item</span>
          <div className="flex gap-4">{["A", "B", "C", "D"].map((t) => <label key={t} className="flex items-center gap-1"><input type="checkbox" name="itemType" value={t} defaultChecked={t !== "D"} />Tipo {t}</label>)}</div>
        </fieldset>
        <button className="btn btn-primary sm:col-span-3">Gerar simulado</button>
      </form>
      <h2 className="font-semibold">Histórico</h2>
      {hist.map((h) => (
        <Link key={h.id} href={`/simulados/${h.id}`} className="card flex items-center hover:border-azul">
          <span>{h.title}</span><span className="ml-auto text-sm text-suave">{h.finishedAt ? `${h.result?.raw} pts · ${h.result?.percent.toFixed(0)}% · ${formatarDuracao((h.finishedAt.getTime() - h.startedAt.getTime()) / 1000)}` : "em andamento"}</span>
        </Link>))}
    </>
  );
}
