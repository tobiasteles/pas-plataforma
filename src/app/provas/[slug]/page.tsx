import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { disciplinasDaProva, searchQuestions } from "@/lib/queries";
import { jsonLdProva, metadataProva } from "@/lib/seo";
import { idDaProva, slugDaProva } from "@/lib/provaslug";
import JsonLd from "@/components/JsonLd";

type Props = { params: Promise<{ slug: string }>; searchParams: Promise<{ pagina?: string }> };
const POR_PAGINA = 40;
const TIPOS = { A: "Certo/Errado", B: "Numérico", C: "Múltipla escolha", D: "Discursivo" } as const;

async function carregar(slug: string, pagina: number) {
  const id = idDaProva(decodeURIComponent(slug));
  if (!id) return null;
  const [ex] = await db.select().from(s.exams).where(eq(s.exams.id, id));
  if (!ex) return null;
  const [res, discs] = await Promise.all([searchQuestions({ examId: ex.id, order: "antigas", page: pagina, pageSize: POR_PAGINA }), disciplinasDaProva(ex.id)]);
  if (res.total === 0) return null;
  return { ex, res, discs, slug: slugDaProva(ex.id, ex.name) };
}

export async function generateMetadata({ params }: Props) {
  const d = await carregar((await params).slug, 1);
  return d ? metadataProva({ slug: d.slug, nome: d.ex.name, total: d.res.total, disciplinas: d.discs.map((x) => x.nome) }) : { title: "Prova não encontrada" };
}

export default async function Prova({ params, searchParams }: Props) {
  const { slug } = await params;
  const pagina = Math.max(1, Number((await searchParams).pagina) || 1);
  const d = await carregar(slug, pagina);
  if (!d) notFound();
  if (decodeURIComponent(slug) !== d.slug) permanentRedirect(`/provas/${d.slug}`); // o nome da prova mudou: manda para o endereço atual
  const { ex, res, discs } = d;
  const paginas = Math.max(1, Math.ceil(res.total / POR_PAGINA));
  const etapa = ex.stage.replace("PAS", "PAS ");
  const link = (p: number) => `/provas/${d.slug}${p > 1 ? `?pagina=${p}` : ""}`;
  return (
    <div className="space-y-5">
      <JsonLd dados={jsonLdProva({ slug: d.slug, nome: ex.name, total: res.total, itens: res.items.map((q) => ({ id: q.id, number: q.number })) })} />
      <nav aria-label="Você está em" className="text-sm text-suave"><Link href="/provas" className="underline">Provas</Link> <span aria-hidden="true">/</span> <span>{ex.name}</span></nav>
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">{ex.name}</h1>
        <p className="text-suave">{res.total} questões · {etapa} · {ex.year}. Responda um item por vez; o gabarito aparece depois que você responde.</p>
      </header>

      {discs.length > 0 && (
        <section aria-label="Disciplinas desta prova" className="flex flex-wrap gap-2 text-sm">
          {discs.map((x) => <Link key={x.slug} href={`/questoes?etapa=${ex.stage}&ano=${ex.year}&disciplina=${x.slug}`} className="tag">{x.nome} ({x.n})</Link>)}
        </section>
      )}

      <ol className="space-y-2">
        {res.items.map((q) => (
          <li key={q.id}>
            <Link href={`/questao/${q.id}`} className="card block text-sm hover:border-mata">
              <span className="font-bold">{q.language ? `${q.language} · ` : ""}Item {q.number}</span>
              <span className="text-suave"> · {TIPOS[q.itemType as keyof typeof TIPOS] ?? q.itemType}{q.subjects[0] ? ` · ${q.subjects[0].name}` : ""}</span>
              <span className="mt-0.5 block text-suave">{q.text.trim() ? `${q.text.replace(/\s+/g, " ").slice(0, 180)}${q.text.length > 180 ? "…" : ""}` : "(item em imagem: abra para ver)"}</span>
            </Link>
          </li>
        ))}
      </ol>

      {paginas > 1 && (
        <nav aria-label="Páginas" className="flex flex-wrap items-center justify-center gap-1">
          {res.page > 1 && <Link href={link(res.page - 1)} className="btn" rel="prev">← Anterior</Link>}
          {Array.from({ length: paginas }, (_, i) => i + 1).map((p) => <Link key={p} href={link(p)} aria-current={p === res.page ? "page" : undefined} className={`btn ${p === res.page ? "btn-primary" : ""}`}>{p}</Link>)}
          {res.page < paginas && <Link href={link(res.page + 1)} className="btn" rel="next">Próxima →</Link>}
        </nav>
      )}
    </div>
  );
}
