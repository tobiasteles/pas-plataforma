import Link from "next/link";
import { notFound } from "next/navigation";
import { and, asc, eq, inArray } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireProfessor } from "@/lib/auth";
import { listSubjects, listYears, questionsByIds, searchQuestions, type QuestionFilters } from "@/lib/queries";
import { adicionarQuestao, excluirAvaliacao, moverQuestao, removerQuestao, salvarConfig } from "@/actions/professor";
import { TIPOS_AVALIACAO } from "@/lib/avaliacao";
import QuestionCard from "@/components/QuestionCard";
import ConfirmButton from "@/components/ConfirmButton";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function Avaliacao({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { userId } = await requireProfessor();
  const [l] = await db.select().from(s.lists).where(and(eq(s.lists.id, Number(id)), eq(s.lists.userId, userId), inArray(s.lists.kind, ["lista", "prova"])));
  if (!l) notFound();

  // as questões da avaliação, na ordem escolhida
  const ordem = await db.select({ q: s.listItems.questionId }).from(s.listItems).where(eq(s.listItems.listId, l.id)).orderBy(asc(s.listItems.position), asc(s.listItems.addedAt));
  const ids = ordem.map((o) => o.q);
  const atuais = await questionsByIds(ids);
  const jaTem = new Set(ids);

  // busca no banco (mesmos filtros de /questoes)
  const types = [sp.tipo].flat().filter(Boolean) as ("A" | "B" | "C" | "D")[];
  const f: QuestionFilters = {
    stage: one(sp.etapa) as QuestionFilters["stage"], subject: one(sp.disciplina), itemType: types.length ? types : undefined,
    year: Number(one(sp.ano)) || undefined, q: one(sp.q), page: Number(one(sp.pagina)) || 1, pageSize: 10,
  };
  const buscou = !!(f.stage || f.subject || f.itemType || f.year || f.q);
  const [subjects, years, res] = await Promise.all([listSubjects(), listYears(), buscou ? searchQuestions(f) : Promise.resolve(null)]);
  const pages = res ? Math.ceil(res.total / res.pageSize) : 0;
  const qs = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of [v].flat()) if (x && k !== "pagina") u.append(k, x);
    u.set("pagina", String(p));
    return `?${u}#busca`;
  };
  const o = l.options;
  const sel = (name: string, label: string, opts: { v: string | number; l: string }[], cur?: string | number) => (
    <label className="text-xs text-suave">{label}
      <select name={name} defaultValue={cur ?? ""} className="input mt-0.5"><option value="">Todas</option>{opts.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select>
    </label>);

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/professor" className="text-sm text-azul underline">← Minhas avaliações</Link>
        <form action={excluirAvaliacao.bind(null, l.id)} className="ml-auto"><ConfirmButton className="btn" mensagem="Excluir esta avaliação? As questões continuam no banco.">Excluir</ConfirmButton></form>
      </div>
      <h1 className="text-2xl font-bold">{l.name}</h1>

      <form action={salvarConfig.bind(null, l.id)} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs text-suave sm:col-span-2">Título<input name="name" defaultValue={l.name} className="input mt-0.5" maxLength={120} required /></label>
        <label className="text-xs text-suave">Tipo
          <select name="kind" defaultValue={l.kind} className="input mt-0.5">{TIPOS_AVALIACAO.map((t) => <option key={t.v} value={t.v}>{t.nome}</option>)}</select></label>
        <label className="text-xs text-suave sm:col-span-2">Escola / instituição (vai no cabeçalho)<input name="institution" defaultValue={l.institution ?? ""} className="input mt-0.5" maxLength={120} /></label>
        <label className="text-xs text-suave">Turma / série<input name="className" defaultValue={l.className ?? ""} className="input mt-0.5" maxLength={60} /></label>
        <label className="text-xs text-suave">Disciplina<input name="subjectName" defaultValue={l.subjectName ?? ""} className="input mt-0.5" maxLength={60} /></label>
        <label className="text-xs text-suave">Data<input name="applyDate" type="date" defaultValue={l.applyDate ?? ""} className="input mt-0.5" /></label>
        <label className="text-xs text-suave sm:col-span-2 lg:col-span-3">Instruções (aparecem no começo)
          <textarea name="instructions" defaultValue={l.instructions ?? ""} className="input mt-0.5" rows={3} maxLength={2000} placeholder="Ex.: Leia com atenção. É proibido o uso de calculadora." /></label>
        <fieldset className="sm:col-span-2 lg:col-span-3 text-sm text-grafite">
          <legend className="text-xs text-suave">Ao exportar</legend>
          <div className="mt-1 flex flex-wrap gap-x-5 gap-y-1">
            <label className="flex items-center gap-1.5"><input type="checkbox" name="gabarito" defaultChecked={o.gabarito} />Gabarito no final</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" name="campoAluno" defaultChecked={o.campoAluno} />Espaço para nome e matrícula</label>
            <label className="flex items-center gap-1.5"><input type="checkbox" name="mostrarFonte" defaultChecked={o.mostrarFonte} />Mostrar prova e ano de cada questão</label>
          </div>
        </fieldset>
        <div className="sm:col-span-2 lg:col-span-3"><button className="btn btn-primary">Salvar</button></div>
      </form>

      <section className="card flex flex-wrap items-center gap-2" aria-label="Exportar">
        <b className="mr-2">Exportar</b>
        {atuais.length ? <>
          <a href={`/professor/${l.id}/imprimir`} target="_blank" rel="noopener" className="btn btn-primary">PDF (imprimir)</a>
          <a href={`/professor/${l.id}/docx`} className="btn">Word (.docx)</a>
          <span className="text-xs text-suave">As opções acima (gabarito, nome e matrícula, fonte) valem para os dois. Salve o cabeçalho antes de exportar.</span>
        </> : <span className="text-sm text-suave">Adicione pelo menos uma questão para exportar.</span>}
      </section>

      <h2 className="text-lg font-bold">Questões ({atuais.length})</h2>
      {!atuais.length && <p className="text-suave">Ainda não há questões. Use a busca abaixo e clique em “+ Adicionar”.</p>}
      {atuais.map((q, i) => (
        <QuestionCard key={q.id} q={q} mode="prova" actions={<>
          <span className="tag self-center">{i + 1} · gabarito: {q.correctAnswer ?? "—"}</span>
          <form action={moverQuestao.bind(null, l.id, q.id, "cima")}><button className="btn" disabled={i === 0} aria-label={`Subir a questão ${i + 1}`}>↑</button></form>
          <form action={moverQuestao.bind(null, l.id, q.id, "baixo")}><button className="btn" disabled={i === atuais.length - 1} aria-label={`Descer a questão ${i + 1}`}>↓</button></form>
          <form action={removerQuestao.bind(null, l.id, q.id)}><button className="btn">Remover</button></form>
        </>} />))}

      <h2 id="busca" className="text-lg font-bold">Buscar questões no banco</h2>
      <form className="card grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {sel("etapa", "Etapa", [{ v: "PAS1", l: "PAS 1" }, { v: "PAS2", l: "PAS 2" }, { v: "PAS3", l: "PAS 3" }], f.stage)}
        {sel("disciplina", "Disciplina", subjects.map((x) => ({ v: x.slug, l: x.name })), f.subject)}
        {sel("ano", "Ano", years.map((y) => ({ v: y, l: String(y) })), f.year)}
        <fieldset className="text-xs text-suave">Tipo de item
          <div className="mt-1 flex gap-3 text-sm text-grafite">
            {[["A", "C/E"], ["B", "Núm."], ["C", "Múlt."], ["D", "Disc."]].map(([v, t]) => (
              <label key={v} className="flex items-center gap-1"><input type="checkbox" name="tipo" value={v} defaultChecked={types.includes(v as "A")} />{t}</label>))}
          </div>
        </fieldset>
        <label className="text-xs text-suave sm:col-span-2">Buscar<input name="q" defaultValue={f.q} maxLength={200} className="input mt-0.5" placeholder='palavra, "frase exata", -excluir' /></label>
        <div className="flex items-end gap-2"><button className="btn btn-primary">Buscar</button><Link href={`/professor/${l.id}#busca`} className="btn">Limpar</Link></div>
      </form>
      {!buscou && <p className="text-sm text-suave">Escolha um filtro ou digite uma palavra para ver questões.</p>}
      {res && <p className="text-sm text-suave" role="status">{res.total} {res.total === 1 ? "questão" : "questões"}{pages > 1 ? ` · página ${res.page} de ${pages}` : ""}</p>}
      {res && res.total === 0 && <p className="card text-sm">Nenhuma questão com esses filtros. Tente menos filtros ou outras palavras.</p>}
      {res?.items.map((q) => (
        <QuestionCard key={q.id} q={q} mode="prova" actions={<>
          <span className="tag self-center">gabarito: {q.correctAnswer ?? "—"}</span>
          {jaTem.has(q.id)
            ? <span className="tag self-center">✓ já na avaliação</span>
            : <form action={adicionarQuestao.bind(null, l.id, q.id)}><button className="btn btn-primary">+ Adicionar</button></form>}
        </>} />))}
      {res && pages > 1 && (
        <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="Páginas da busca">
          {res.page > 1 && <Link href={qs(res.page - 1)} className="btn">← Anterior</Link>}
          {res.page < pages && <Link href={qs(res.page + 1)} className="btn">Próxima →</Link>}
        </nav>)}
    </>
  );
}
