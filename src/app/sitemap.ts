import type { MetadataRoute } from "next";
import { db, schema as s } from "@/db";
import { SITE } from "@/lib/seo";
import { listProvas } from "@/lib/queries";
import { slugDaProva } from "@/lib/provaslug";

export const revalidate = 86400; // regera no máximo uma vez por dia

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [qs, ws, provas] = await Promise.all([
    db.select({ id: s.questions.id }).from(s.questions).limit(45000), // limite do formato: 50 mil URLs por sitemap
    db.select({ id: s.works.id }).from(s.works),
    listProvas(),
  ]);
  return [
    { url: SITE, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE}/questoes`, changeFrequency: "daily", priority: 0.8 },
    { url: `${SITE}/provas`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${SITE}/obras`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${SITE}/contato`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${SITE}/termos`, changeFrequency: "yearly", priority: 0.2 },
    { url: `${SITE}/privacidade`, changeFrequency: "yearly", priority: 0.2 },
    ...provas.map((p) => ({ url: `${SITE}/provas/${slugDaProva(p.id, p.name)}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    ...ws.map((w) => ({ url: `${SITE}/obras/${w.id}`, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...qs.map((q) => ({ url: `${SITE}/questao/${q.id}`, changeFrequency: "yearly" as const, priority: 0.5 })),
  ];
}
