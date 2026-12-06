import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { getSession } from "@/lib/auth";
import { listSubjects, listWorks, listYears, respostasDoAluno, searchQuestions, type QuestionFilters, type QuestionView } from "@/lib/queries";
import QuestionCard from "@/components/QuestionCard";
import AddToList from "@/components/AddToList";
import QuestionSelector from "@/components/QuestionSelector";
import { EnunciadoEmImagem, textoVazio, urlRecorte } from "@/components/RecorteDaQuestao";
import Destacado from "@/components/Destacado";
import { chipsDosFiltros, temParametros } from "@/lib/filtros";
import { termosDaBusca } from "@/lib/destaque";
import { calcularRevisao } from "@/lib/revisao";

type SP = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** A lista pura (/questoes) é indexada; qualquer filtro, busca, ordem ou página vira "não indexar" (milhares de combinações repetidas), sempre apontando para /questoes. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  return { alternates: { canonical: "/questoes" }, ...(temParametros(await searchParams) ? { robots: { index: false, follow: true } } : {}) };
}

export default async function Questoes({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const types = [sp.tipo].flat().filter(Boolean) as ("A" | "B" | "C" | "D")[];
  const f: QuestionFilters = {
    stage: one(sp.etapa) as QuestionFilters["stage"], subject: one(sp.disciplina), itemType: types.length ? types : undefined,
    topicId: Number(one(sp.topico)) || undefined, workId: Number(one(sp.obra)) || undefined, year: Number(one(sp.ano)) || undefined,
    difficulty: one(sp.dificuldade) as QuestionFilters["difficulty"], q: one(sp.q), page: Number(one(sp.pagina)) || 1,
  };
  const session = await getSession();
  const SITUACOES = { revisar: "Para revisar hoje", "nao-resolvidas": "Ainda não resolvi", erradas: "Que errei", certas: "Que acertei" } as const;
  const ORDENS = { recentes: "Mais recentes", antigas: "Mais antigas", relevancia: "Mais parecidas com a busca" } as const;
  const situacao = one(sp.situacao) as keyof typeof SITUACOES | undefined;
  const ordem = one(sp.ordem) as keyof typeof ORDENS | undefined;
  if (session && situacao && situacao in SITUACOES) { f.userId = session.userId; f.situacao = situacao; }
  // "Para revisar hoje" vem do caderno de erros (calculado das suas respostas), não de uma consulta SQL
  if (session && f.situacao === "revisar") f.ids = calcularRevisao(await respostasDoAluno(session.userId), new Date()).filter((i) => i.estado === "vencida").map((i) => i.questionId);
  if (ordem && ordem in ORDENS) f.order = ordem;
  const destacar = termosDaBusca(f.q);
  const [res, subjects, works, years, topics, lists] = await Promise.all([
    searchQuestions(f), listSubjects(), listWorks(), listYears(),
    db.select({ id: s.topics.id, name: s.topics.name, subject: s.subjects.name, slug: s.subjects.slug }).from(s.topics).innerJoin(s.subjects, eq(s.subjects.id, s.topics.subjectId)).orderBy(asc(s.subjects.name), asc(s.topics.name)),
    session ? db.select({ id: s.lists.id, name: s.lists.name }).from(s.lists).where(eq(s.lists.userId, session.userId)) : Promise.resolve([]),
  ]);
  const pages = Math.ceil(res.total / res.pageSize);
  const qs = (p: number) => {
    const u = new URLSearchParams();
    for (const [k, v] of Object.entries(sp)) for (const x of [v].flat()) if (x && k !== "pagina") u.append(k, x);
    u.set("pagina", String(p));
    return `?${u}`;
  };
  const sel = (name: string, label: string, opts: { v: string | number; l: string }[], cur?: string | number) => (
    <label className="text-xs text-suave">{label}
      <select name={name} defaultValue={cur ?? ""} className="input mt-0.5"><option value="">Todas</option>{opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}</select>
    </label>);
  const questionIds = res.items.map((q) => q.id);
  // o chip de "Situação" só aparece se o filtro de fato vale (aluno logado e valor conhecido)
  const spValido = { ...sp };
  if (!f.situacao) delete spValido.situacao;
  const chips = chipsDosFiltros(spValido, {
    etapa: { PAS1: "PAS 1", PAS2: "PAS 2", PAS3: "PAS 3" }, disciplina: Object.fromEntries(subjects.map((x) => [x.slug, x.name])),
    topico: Object.fromEntries(topics.map((t) => [String(t.id), t.name])), obra: Object.fromEntries(works.map((w) => [String(w.id), w.title])),
    tipo: { A: "A · C/E", B: "B · Núm.", C: "C · Múlt.", D: "D · Disc." }, dificuldade: { facil: "Fácil", media: "Média", dificil: "Difícil" }, situacao: SITUACOES,
  });
  return (
    <>
      <form className="card grid gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {sel("etapa", "Etapa", [{ v: "PAS1", l: "PAS 1" }, { v: "PAS2", l: "PAS 2" }, { v: "PAS3", l: "PAS 3" }], f.stage)}
        {sel("disciplina", "Disciplina", subjects.map((x) => ({ v: x.slug, l: x.name })), f.subject)}
        {sel("topico", "Tópico", topics.filter((t) => !f.subject || t.slug === f.subject).map((t) => ({ v: t.id, l: f.subject ? t.name : `${t.subject} · ${t.name}` })), f.topicId)}
        {sel("obra", "Obra obrigatória", works.map((w) => ({ v: w.id, l: `${w.title} (${w.author})` })), f.workId)}
        {sel("ano", "Ano", years.map((y) => ({ v: y, l: String(y) })), f.year)}
        {sel("dificuldade", "Dificuldade", [{ v: "facil", l: "Fácil" }, { v: "media", l: "Média" }, { v: "dificil", l: "Difícil" }], f.difficulty)}
        <fieldset className="text-xs text-suave">Tipo de item
          <div className="mt-1 flex gap-3 text-sm text-grafite">
            {[["A", "A · C/E"], ["B", "B · Núm."], ["C", "C · Múlt."], ["D", "D · Disc."]].map(([v, l]) => (
              <label key={v} className="flex items-center gap-1"><input type="checkbox" name="tipo" value={v} defaultChecked={types.includes(v as "A")} />{l}</label>))}
          </div>
        </fieldset>
        {session && sel("situacao", "Situação", Object.entries(SITUACOES).map(([v, l]) => ({ v, l })), f.situacao)}
        <label className="text-xs text-suave">Ordenar por
          <select name="ordem" defaultValue={f.order ?? (f.q ? "relevancia" : "recentes")} className="input mt-0.5">
            {Object.entries(ORDENS).filter(([v]) => v !== "relevancia" || f.q).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </label>
        <label className="text-xs text-suave">Buscar<input name="q" defaultValue={f.q} maxLength={200} className="input mt-0.5" placeholder='palavra, "frase exata", -excluir' />
          <span className="mt-0.5 block text-[11px]">Ignora acentos. Aspas = frase exata; <code>-palavra</code> = sem essa palavra.</span></label>
        <div className="flex items-end gap-2"><button className="btn btn-primary">Filtrar</button><Link href="/questoes" className="btn">Limpar</Link></div>
      </form>

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm" aria-label="Filtros aplicados">
          {chips.map((c) => <Link key={c.rotulo} href={c.href} className="tag inline-flex items-center gap-1" title="Tirar este filtro">{c.rotulo} <span aria-hidden="true">×</span><span className="sr-only">(tirar este filtro)</span></Link>)}
          <Link href="/questoes" className="text-xs underline">limpar tudo</Link>
        </div>)}
      <p className="text-sm text-suave" role="status">{res.total} {res.total === 1 ? "questão" : "questões"}{pages > 1 ? ` · página ${res.page} de ${pages}` : ""}</p>
      {res.total === 0 && (
        <div className="card space-y-2 text-sm">
          <p className="font-bold">Nenhuma questão com esses filtros.</p>
          <p className="text-suave">{chips.length ? "Tire um filtro pelo × acima, ou " : ""}{f.q ? "tente menos palavras (a busca ignora acentos; use aspas só para frases exatas)." : "tente outros filtros."}</p>
          {f.situacao === "revisar" && <p className="text-suave">Você está em dia com o caderno de erros. <Link href="/revisao" className="underline">Ver o caderno</Link></p>}
          {f.situacao && f.situacao !== "revisar" && <p className="text-suave">O filtro “{SITUACOES[f.situacao]}” usa o que você já respondeu aqui.</p>}
          <Link href="/questoes" className="btn inline-block">Ver todas as questões</Link>
        </div>)}
      {res.items.map((q) => session
        ? <QuestionCard key={q.id} q={noKey(q)} mode="treino" destacar={destacar} actions={<AddToList questionId={q.id} lists={lists} />} />
        : textoVazio(q.text) && urlRecorte(q.cropImage)
          ? <div key={q.id} className="card space-y-2 text-sm"><span className="tag">{q.examLabel} · item {q.number}</span><EnunciadoEmImagem src={urlRecorte(q.cropImage)!} numero={q.number} /></div>
          : <p key={q.id} className="card whitespace-pre-line text-sm"><span className="tag mr-2">{q.examLabel} · item {q.number}</span>{destacar.length ? <Destacado texto={q.text.slice(0, 280)} termos={destacar} /> : q.text.slice(0, 280)}{q.text.length > 280 ? "…" : ""}</p>)}
      {!session && <p className="text-sm"><Link href="/cadastrar" className="underline">Crie uma conta</Link> para responder, conferir o gabarito e montar listas.</p>}
      {pages > 1 && (
        <nav className="flex flex-wrap items-center justify-center gap-1" aria-label="Páginas">
          {res.page > 1 && <Link href={qs(res.page - 1)} className="btn" rel="prev">← Anterior</Link>}
          {Array.from({ length: pages }, (_, i) => i + 1).filter((p) => p === 1 || p === pages || Math.abs(p - res.page) <= 2)
            .map((p) => <Link key={p} href={qs(p)} aria-current={p === res.page ? "page" : undefined} className={`btn ${p === res.page ? "btn-primary" : ""}`}>{p}</Link>)}
          {res.page < pages && <Link href={qs(res.page + 1)} className="btn" rel="next">Próxima →</Link>}
        </nav>)}
    </>
  );
}
/** No treino o gabarito só volta DEPOIS de responder (via server action). */
function noKey(q: QuestionView): QuestionView { return { ...q, correctAnswer: null, explanation: null }; }
