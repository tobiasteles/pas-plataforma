import fs from "node:fs/promises";
import path from "node:path";
import Link from "next/link";
import { sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { requireAdmin } from "@/lib/auth";
import CriarEmMassa from "@/components/CriarEmMassa";
import LotesEmMassa from "@/components/LotesEmMassa";
import { conflitosDoRelatorio, gabaritoLimpo } from "@/lib/massa";

export const dynamic = "force-dynamic";

async function pastasDaSaida() {
  const base = path.resolve(process.env.IMPORT_DIR ?? path.join(process.cwd(), "extrator", "SAIDA"));
  const out: { nome: string; itens: number | null; gab: string | null }[] = [];
  try {
    for (const e of await fs.readdir(base, { withFileTypes: true })) {
      if (!e.isDirectory()) continue;
      try {
        const r = JSON.parse(await fs.readFile(path.join(base, e.name, "relatorio.json"), "utf-8"));
        out.push({ nome: e.name, itens: r.itens_extraidos ?? null, gab: r.gabarito?.status ?? null });
      } catch { /* não é uma saída do extrator */ }
    }
  } catch { return { base, out: null }; }
  return { base, out: out.sort((a, b) => a.nome.localeCompare(b.nome)) };
}

export default async function LotesPage({ searchParams }: { searchParams: Promise<{ erro?: string; msg?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const lotes = await db.select({
    id: s.importBatches.id, label: s.importBatches.label, exam: s.importBatches.examLabel, status: s.importBatches.status, gab: s.importBatches.gabaritoStatus,
    gabAprovado: s.importBatches.gabaritoAprovado, report: s.importBatches.report,
    pend: sql<number>`count(*) filter (where ${s.importItems.status}='pendente')::int`, apr: sql<number>`count(*) filter (where ${s.importItems.status}='aprovada')::int`,
    rej: sql<number>`count(*) filter (where ${s.importItems.status}='rejeitada')::int`, imp: sql<number>`count(*) filter (where ${s.importItems.status}='importada')::int`,
  }).from(s.importBatches).leftJoin(s.importItems, sql`${s.importItems.batchId} = ${s.importBatches.id}`)
    .groupBy(s.importBatches.id).orderBy(s.importBatches.label);
  const { base, out } = await pastasDaSaida();
  const criados = new Set(lotes.map((l) => l.label));
  return (
    <div className="space-y-6">
      <div className="flex items-baseline gap-3"><h1 className="text-2xl font-bold">Lotes de importação</h1><Link href="/admin" className="text-sm text-suave underline">voltar ao admin</Link></div>
      <p className="text-sm text-suave">Aqui você revisa o que o extrator leu <b>antes</b> de publicar. Nada aparece no site até você aprovar e clicar em “importar aprovadas”.</p>
      {sp.erro && <p className="card text-sm text-red-700">{sp.erro}</p>}
      {sp.msg && <p className="card text-sm text-green-800">{sp.msg}</p>}

      <section className="space-y-2">
        <h2 className="font-bold">Lotes criados</h2>
        {lotes.length === 0 && <p className="text-sm text-suave">Nenhum lote ainda.</p>}
        {lotes.length > 0 && <LotesEmMassa lotes={lotes.map(({ report, ...l }) => { const g = gabaritoLimpo(report); return { ...l, gabOk: g.ok, gabMotivo: g.ok ? null : g.motivo, conflitos: conflitosDoRelatorio(report).slice(0, 15) }; })} />}
      </section>

      <section className="space-y-2">
        <h2 className="font-bold">Criar lote a partir da saída do extrator</h2>
        <p className="text-xs text-suave">Pasta lida: <code>{base}</code>. Gere com <code>python processar_pasta.py PASTA_PDFS SAIDA</code> (dentro de <code>extrator/</code>; use <code>SAIDA</code> como nome da saída ou defina <code>IMPORT_DIR</code> no <code>.env.local</code>).</p>
        {out === null && <p className="card text-sm text-red-700">A pasta não existe ainda. Rode o extrator primeiro.</p>}
        {out?.length === 0 && <p className="text-sm text-suave">A pasta está vazia.</p>}
        {out && out.length > 0 && <CriarEmMassa pastas={out.map((p) => ({ ...p, jaTem: criados.has(p.nome) }))} />}
      </section>
    </div>
  );
}
