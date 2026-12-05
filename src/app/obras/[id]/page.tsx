import { notFound } from "next/navigation";
import Link from "next/link";
import { eq } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { getSession } from "@/lib/auth";
import { hideKey, searchQuestions } from "@/lib/queries";
import QuestionCard from "@/components/QuestionCard";
import JsonLd from "@/components/JsonLd";
import { jsonLdObra, metadataObra } from "@/lib/seo";

type Props = { params: Promise<{ id: string }> };

async function carregar(id: string) {
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return null;
  const [w] = await db.select().from(s.works).where(eq(s.works.id, n));
  if (!w) return null;
  const { items, total } = await searchQuestions({ workId: w.id, pageSize: 50 });
  return { w, items, total };
}

export async function generateMetadata({ params }: Props) {
  const d = await carregar((await params).id);
  return d ? metadataObra({ id: d.w.id, title: d.w.title, author: d.w.author, summary: d.w.summary, total: d.total }) : { title: "Obra não encontrada" };
}

export default async function Obra({ params }: Props) {
  const d = await carregar((await params).id);
  if (!d) notFound();
  const { w, items, total } = d;
  const session = await getSession();
  return (
    <>
      <JsonLd dados={jsonLdObra({ id: w.id, title: w.title, author: w.author, summary: w.summary, total })} />
      <Link href="/obras" className="text-sm text-azul">← todas as obras</Link>
      <section className="card flex gap-4">
        {w.imageUrl && <img src={w.imageUrl} alt={w.title} className="h-32 w-32 rounded object-cover" />}
        <div>
          <h1 className="text-2xl font-bold">{w.title}</h1>
          <p className="text-suave">{w.author} · {w.type} · {w.stage.replace("PAS", "PAS ")}</p>
          {w.summary && <p className="mt-2 whitespace-pre-line">{w.summary}</p>}
        </div>
      </section>
      <h2 className="font-semibold">{total} questões do PAS que cobraram esta obra</h2>
      {items.map((q) => session
        ? <QuestionCard key={q.id} q={hideKey(q)} mode="treino" />
        : <p key={q.id} className="card text-sm">{q.examLabel} · item {q.number}: {q.text.slice(0, 200)}…</p>)}
    </>
  );
}
