import Link from "next/link";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAdmin } from "@/lib/auth";
import { aprovarGabarito, descartarLote, importarAprovadas } from "@/actions/lotes";
import LoteLista, { type ItemView } from "@/components/LoteLista";
import { ALERTAS, TAXONOMIA, alertasDe, type Alerta, type CtxDraft, type Draft } from "@/lib/lotes";

export const dynamic = "force-dynamic";
const POR_PAGINA = 20;
type SP = { alerta?: string; status?: string; disc?: string; q?: string; pagina?: string; msg?: string; erro?: string };

export default async function LotePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<SP> }) {
  await requireAdmin();
  const { id } = await params;
  const sp = await searchParams;
  const loteId = Number(id);
  const [b] = await db.select().from(s.importBatches).where(eq(s.importBatches.id, loteId));
  if (!b) notFound();
  const rows = await db.select().from(s.importItems).where(eq(s.importItems.batchId, loteId)).orderBy(asc(s.importItems.position));
  const ctxRows = await db.select().from(s.importContexts).where(eq(s.importContexts.batchId, loteId));
  const ctxMap = new Map(ctxRows.map((c) => [c.contextId, c.data as CtxDraft]));
  const subjNomes = (await db.select({ n: s.subjects.name }).from(s.subjects)).map((x) => x.n);
  const disciplinas = [...new Set([...TAXONOMIA, ...subjNomes])].sort((a, b) => a.localeCompare(b));

  const todos = rows.map((r) => ({ r, d: r.data as Draft, al: alertasDe(r.data as Draft) }));
  const cont = { total: todos.length, pendente: 0, aprovada: 0, rejeitada: 0, importada: 0 } as Record<string, number>;
  const porAlerta = Object.fromEntries(ALERTAS.map((a) => [a.v, 0])) as Record<Alerta, number>;
  for (const t of todos) { cont[t.r.status]++; t.al.forEach((a) => porAlerta[a]++); }

  // filtros
  const filtrados = todos.filter((t) =>
    (!sp.alerta || t.al.includes(sp.alerta as Alerta)) && (!sp.status || t.r.status === sp.status) &&
    (!sp.disc || (sp.disc === "_sem" ? !t.d.disciplina_principal : t.d.disciplina_principal === sp.disc)) &&
    (!sp.q || String(t.d.numero) === sp.q.trim() || t.d.id.includes(sp.q.trim())));
  const pagina = Math.max(1, Number(sp.pagina ?? 1));
  const totalPag = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const visiveis: ItemView[] = filtrados.slice((pagina - 1) * POR_PAGINA, pagina * POR_PAGINA)
    .map(({ r, d }) => ({ itemId: r.id, status: r.status, edited: r.edited, d, ctx: d.contexto_id ? ctxMap.get(d.contexto_id) ?? null : null }));
  const imagensDisponiveis = [...new Set([...todos.flatMap((t) => t.d.imagens ?? []), ...ctxRows.flatMap((c) => (c.data as CtxDraft).images ?? [])])].sort();
  const discPresentes = [...new Set(todos.map((t) => t.d.disciplina_principal).filter(Boolean) as string[])].sort();

  const rel = b.report as any;
  const grel = rel?.gabarito as null | { com_gabarito: number; questoes: number; pct_com_gabarito: number; discursivas: number; anuladas: number; conflitos: { id: string; problema: string }[]; sem_gabarito: string[]; avisos: string[]; tipos_corrigidos_pelo_gabarito: string[] };
  const href = (extra: Partial<SP>) => {
    const q = new URLSearchParams(); const m = { ...sp, ...extra, msg: undefined, erro: undefined } as Record<string, string | undefined>;
    for (const [k, v] of Object.entries(m)) if (v) q.set(k, v);
    return `/admin/lotes/${loteId}?${q}`;
  };
  async function alternarGabarito() { "use server"; await aprovarGabarito(loteId, !b.gabaritoAprovado); }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold">{b.examLabel}</h1><span className="text-suave">{b.label}</span>
        <Link href="/admin/lotes" className="text-sm text-suave underline">todos os lotes</Link>
      </div>
      {sp.msg && <p className="card text-sm text-green-800">{sp.msg}</p>}
      {sp.erro && <p className="card text-sm text-red-700">{sp.erro}</p>}

      <section className="card space-y-2 text-sm">
        <h2 className="font-bold">Relatório de qualidade</h2>
        <p>Itens: <b>{rel?.itens_extraidos ?? cont.total}</b>{rel?.itens_esperados ? <> de <b>{rel.itens_esperados}</b> esperados</> : null}
          {" · "}lacunas: {(rel?.lacunas ?? []).length ? (rel.lacunas as string[]).join(", ") : "nenhuma"}
          {" · "}com alerta: <b>{porAlerta.revisar}</b> · sem gabarito: <b>{porAlerta.sem_gabarito}</b> · disciplina incerta: <b>{porAlerta.baixa_confianca}</b></p>
        <p className="text-suave">Pendentes {cont.pendente} · aprovadas {cont.aprovada} · excluídas {cont.rejeitada} · importadas {cont.importada}</p>
      </section>

      <details className="card text-sm">
        <summary className="cursor-pointer font-bold">Gabarito {b.gabaritoStatus ? `(${b.gabaritoStatus})` : "(não fornecido)"} — {b.gabaritoAprovado ? "APROVADO" : "ainda não aprovado"}</summary>
        {grel ? (
          <div className="mt-3 space-y-3">
            <p>Respostas casadas: {grel.com_gabarito} de {grel.questoes} ({grel.pct_com_gabarito}% das esperadas) · discursivas {grel.discursivas} · anuladas {grel.anuladas} · tipos corrigidos pelo gabarito: {grel.tipos_corrigidos_pelo_gabarito.length}</p>
            {grel.avisos.length > 0 && <p className="text-orange-800">Avisos: {grel.avisos.join("; ")}</p>}
            {grel.conflitos.length > 0 && <ul className="list-disc pl-5 text-red-700">{grel.conflitos.map((c) => <li key={c.id}>{c.id}: {c.problema}</li>)}</ul>}
            <div className="max-h-72 overflow-auto rounded border border-linha">
              <table className="w-full text-xs"><thead className="sticky top-0 bg-white"><tr><th className="p-1 text-left">Item</th><th>Tipo</th><th>Resposta</th><th>Situação</th></tr></thead>
                <tbody>{todos.map(({ d }) => (
                  <tr key={d.id} className="border-t border-linha text-center"><td className="p-1 text-left">{d.lingua ? d.lingua + " " : ""}{d.numero}</td><td>{d.tipo}</td>
                    <td className="font-bold">{d.gabarito ?? "—"}</td><td>{d.status_gabarito ?? "sem gabarito"}{d.gabarito_obs ? ` (${d.gabarito_obs})` : ""}</td></tr>))}</tbody></table>
            </div>
            <form action={alternarGabarito}><button className="btn btn-primary">{b.gabaritoAprovado ? "Revogar aprovação do gabarito" : "Aprovar gabarito (será gravado ao importar)"}</button></form>
          </div>
        ) : <p className="mt-2 text-suave">Este lote veio sem gabarito. As questões serão importadas sem resposta; você pode digitar o gabarito na edição de cada questão e aprová-lo aqui.</p>}
        {!grel && <form action={alternarGabarito} className="mt-2"><button className="btn">{b.gabaritoAprovado ? "Revogar" : "Aprovar as respostas que eu digitei"}</button></form>}
      </details>

      <section className="space-y-2 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <b>Filtros:</b>
          <Link href={href({ alerta: undefined, status: undefined, disc: undefined, q: undefined, pagina: undefined })} className="btn">Limpar</Link>
          {ALERTAS.map((a) => <Link key={a.v} href={href({ alerta: sp.alerta === a.v ? undefined : a.v, pagina: undefined })} className={`btn ${sp.alerta === a.v ? "btn-primary" : ""}`}>{a.nome} ({porAlerta[a.v]})</Link>)}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {["pendente", "aprovada", "rejeitada", "importada"].map((st) => <Link key={st} href={href({ status: sp.status === st ? undefined : st, pagina: undefined })} className={`btn ${sp.status === st ? "btn-primary" : ""}`}>{st} ({cont[st]})</Link>)}
          <span className="mx-1 text-suave">|</span>
          <Link href={href({ disc: sp.disc === "_sem" ? undefined : "_sem", pagina: undefined })} className={`btn ${sp.disc === "_sem" ? "btn-primary" : ""}`}>sem disciplina</Link>
          {discPresentes.map((n) => <Link key={n} href={href({ disc: sp.disc === n ? undefined : n, pagina: undefined })} className={`btn ${sp.disc === n ? "btn-primary" : ""}`}>{n}</Link>)}
          <form action={`/admin/lotes/${loteId}`} className="ml-auto flex gap-1"><input name="q" defaultValue={sp.q} placeholder="nº ou id" className="input !w-28" /><button className="btn">Buscar</button></form>
        </div>
        <p className="text-suave">{filtrados.length} questões nesta visão · página {pagina} de {totalPag}</p>
      </section>

      <LoteLista loteId={loteId} examLabel={b.examLabel} itens={visiveis} disciplinas={disciplinas} imagensDisponiveis={imagensDisponiveis} />

      <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
        {pagina > 1 && <Link className="btn" href={href({ pagina: String(pagina - 1) })}>← anterior</Link>}
        <span>página {pagina} / {totalPag}</span>
        {pagina < totalPag && <Link className="btn" href={href({ pagina: String(pagina + 1) })}>próxima →</Link>}
      </div>

      <section className="card space-y-3 text-sm">
        <h2 className="font-bold">Importar para o site</h2>
        <p>Vão para o site <b>{cont.aprovada}</b> questões aprovadas{b.gabaritoAprovado ? ", com gabarito" : ", SEM gabarito (ele ainda não foi aprovado)"}. {cont.pendente} pendentes e {cont.rejeitada} excluídas <b>não</b> entram.</p>
        <form action={importarAprovadas} className="space-y-2">
          <input type="hidden" name="id" value={loteId} />
          <label className="flex items-center gap-2"><input type="checkbox" name="atualizar" /> Atualizar também as questões que já existem no site (cuidado: sobrescreve edições feitas no admin).</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="recortes" /> Guardar o recorte original de TODAS as questões (todas ganham o botão “Ver na prova original” no site; por padrão só as marcadas para revisar ou com recorte manual).</label>
          <button className="btn btn-primary" disabled={cont.aprovada === 0}>Importar aprovadas ({cont.aprovada})</button>
        </form>
        <form action={descartarLote}><input type="hidden" name="id" value={loteId} /><button className="btn text-red-700">Descartar este lote inteiro</button></form>
      </section>
    </div>
  );
}
