import Link from "next/link";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireProfessor } from "@/lib/auth";
import { criarAvaliacao } from "@/actions/professor";
import { TIPOS_AVALIACAO } from "@/lib/avaliacao";

const NOME_TIPO = Object.fromEntries(TIPOS_AVALIACAO.map((t) => [t.v, t.nome]));
const dataBr = (d: string) => d.split("-").reverse().join("/");

export default async function Professor() {
  const { userId } = await requireProfessor();
  const rows = await db.select({
    id: s.lists.id, name: s.lists.name, kind: s.lists.kind, className: s.lists.className, subjectName: s.lists.subjectName, applyDate: s.lists.applyDate,
    n: sql<number>`(select count(*)::int from list_items li where li.list_id = lists.id)`,
  }).from(s.lists).where(and(eq(s.lists.userId, userId), inArray(s.lists.kind, ["lista", "prova"]))).orderBy(desc(s.lists.createdAt));
  return (
    <>
      <h1 className="text-2xl font-bold">Painel do professor</h1>
      <form action={criarAvaliacao} className="card grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label className="text-xs text-suave sm:col-span-2 lg:col-span-3">Título<input name="name" className="input mt-0.5" maxLength={120} placeholder="Ex.: Prova bimestral — Funções" required /></label>
        <label className="text-xs text-suave">Tipo
          <select name="kind" className="input mt-0.5">{TIPOS_AVALIACAO.map((t) => <option key={t.v} value={t.v}>{t.nome}</option>)}</select></label>
        <label className="text-xs text-suave">Turma / série<input name="className" className="input mt-0.5" maxLength={60} placeholder="Ex.: 2º ano B" /></label>
        <label className="text-xs text-suave">Disciplina<input name="subjectName" className="input mt-0.5" maxLength={60} placeholder="Ex.: Matemática" /></label>
        <label className="text-xs text-suave">Data<input name="applyDate" type="date" className="input mt-0.5" /></label>
        <div className="flex items-end"><button className="btn btn-primary">Criar e escolher questões</button></div>
      </form>
      {rows.map((l) => (
        <Link key={l.id} href={`/professor/${l.id}`} className="card block hover:border-azul">
          <span className="font-bold">{l.name}</span> <span className="tag ml-2">{NOME_TIPO[l.kind] ?? l.kind}</span> <span className="tag ml-1">{l.n} {l.n === 1 ? "questão" : "questões"}</span>
          <span className="mt-1 block text-sm text-suave">{[l.className, l.subjectName, l.applyDate && dataBr(l.applyDate)].filter(Boolean).join(" · ") || "Sem turma, disciplina ou data"}</span>
        </Link>))}
      {!rows.length && <p className="text-suave">Você ainda não criou nenhuma lista ou prova. Preencha o formulário acima para começar.</p>}
    </>
  );
}
