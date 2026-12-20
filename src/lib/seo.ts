import type { Metadata } from "next";

/** Endereço do site sem a barra final (com ela, os links ficariam https://site//questoes). */
export const SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").trim().replace(/\/+$/, "");
export const NOME = "Triênio";

/** Home: título com a intenção de busca (questões + PAS + UnB), descrição com benefício e escopo. */
export const metadataHome: Metadata = {
  title: { absolute: "Questões do PAS/UnB com resolução e simulados | Triênio" },
  description:
    "Resolva questões do PAS 1, 2 e 3 da UnB por matéria, ano e obra obrigatória. Monte simulados no modelo Cebraspe e acompanhe seu escore. Plataforma independente.",
  alternates: { canonical: "/" },
  openGraph: {
    type: "website", locale: "pt_BR", siteName: NOME, url: "/",
    title: "Questões do PAS e da UnB com resolução e escore",
    description: "Filtre por etapa, matéria e obra, faça simulados no modelo Cebraspe e veja seu escore.",
  },
  twitter: { card: "summary_large_image", title: "Questões do PAS e da UnB com resolução e escore", description: "Simulados no modelo Cebraspe, filtro por obra e escore." },
};

type ItemSeo = { id: string; examLabel: string; number: number; text: string; subject?: string; language?: string | null; stage?: string; year?: number };

const limpa = (t: string, n: number) => {
  const s = t.replace(/\s+/g, " ").trim();
  return s.length <= n ? s : s.slice(0, s.lastIndexOf(" ", n)) + "…";
};

/** Página de um item: título único (prova + número + matéria), descrição com o começo do enunciado. */
export function metadataItem(i: ItemSeo): Metadata {
  const mat = i.subject ? ` de ${i.subject}` : "";
  const title = `Item ${i.number}${mat}, ${i.examLabel}`;
  const description = limpa(`${i.examLabel}, item ${i.number}${mat}. ${i.text}`, 155);
  const url = `/questao/${i.id}`;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "article", locale: "pt_BR", siteName: NOME, url, title, description },
    twitter: { card: "summary_large_image", title, description },
  };
}

/** Dados estruturados da página do item. NÃO inclui a resposta: ela só aparece depois que o aluno responde,
 *  e o marcado precisa refletir o que está visível na página. */
export function jsonLdItem(i: ItemSeo) {
  const url = `${SITE}/questao/${i.id}`;
  return [
    {
      "@context": "https://schema.org",
      "@type": "LearningResource",
      "@id": `${url}#item`,
      name: `Item ${i.number}, ${i.examLabel}`,
      description: limpa(i.text, 300),
      inLanguage: "pt-BR",
      learningResourceType: "Questão de prova",
      educationalLevel: "Ensino médio",
      about: i.subject ? { "@type": "Thing", name: i.subject } : undefined,
      isPartOf: { "@type": "Quiz", name: i.examLabel },
      isAccessibleForFree: true,
      url,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: SITE },
        { "@type": "ListItem", position: 2, name: "Questões", item: `${SITE}/questoes` },
        { "@type": "ListItem", position: 3, name: `${i.examLabel}, item ${i.number}`, item: url },
      ],
    },
  ];
}

/** Home: organização e site. */
export const jsonLdHome = [
  { "@context": "https://schema.org", "@type": "Organization", name: NOME, url: SITE, logo: `${SITE}/icon.svg` },
  { "@context": "https://schema.org", "@type": "WebSite", name: NOME, url: SITE, inLanguage: "pt-BR" },
];

/** Como colocar no <head> de uma página (Server Component):
 *   <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLdItem(x)).replace(/</g, "\\u003c") }} />
 */

// ---------------------------------------------------------------- provas e obras
/** Lista de provas (/provas). */
export const metadataProvas: Metadata = {
  title: "Provas anteriores do PAS/UnB: PAS 1, 2 e 3 por ano",
  description: "Todas as provas do PAS/UnB já importadas, de cada etapa e ano, com as questões organizadas por disciplina e tipo de item.",
  alternates: { canonical: "/provas" },
};

type ProvaSeo = { slug: string; nome: string; total: number; disciplinas?: string[] };

/** Página de uma prova: nome + o que ela tem (para a pessoa saber o que vai achar antes de clicar). */
export function metadataProva(p: ProvaSeo): Metadata {
  const title = `${p.nome}: ${p.total} questões para resolver`;
  const mat = p.disciplinas?.length ? ` Disciplinas: ${p.disciplinas.slice(0, 6).join(", ")}.` : "";
  const description = limpa(`Resolva os ${p.total} itens da prova ${p.nome} do PAS/UnB, um a um, com o gabarito conferido depois que você responde.${mat}`, 160);
  const url = `/provas/${p.slug}`;
  return { title, description, alternates: { canonical: url }, openGraph: { type: "website", locale: "pt_BR", siteName: NOME, url, title, description }, twitter: { card: "summary_large_image", title, description } };
}

export function jsonLdProva(p: ProvaSeo & { itens: { id: string; number: number }[] }) {
  const url = `${SITE}/provas/${p.slug}`;
  return [
    {
      "@context": "https://schema.org", "@type": "CollectionPage", name: p.nome, url, inLanguage: "pt-BR", isAccessibleForFree: true,
      about: { "@type": "Thing", name: "PAS/UnB" },
      mainEntity: { "@type": "ItemList", numberOfItems: p.total, itemListElement: p.itens.map((i, k) => ({ "@type": "ListItem", position: k + 1, name: `Item ${i.number}`, url: `${SITE}/questao/${i.id}` })) },
    },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: SITE },
        { "@type": "ListItem", position: 2, name: "Provas", item: `${SITE}/provas` },
        { "@type": "ListItem", position: 3, name: p.nome, item: url },
      ],
    },
  ];
}

type ObraSeo = { id: number; title: string; author: string; summary?: string | null; total: number };

export function metadataObra(o: ObraSeo): Metadata {
  const title = `${o.title}, ${o.author}: questões do PAS/UnB`;
  const description = limpa(`${o.total} questões do PAS/UnB que cobraram "${o.title}", de ${o.author}.${o.summary ? ` ${o.summary}` : ""}`, 160);
  const url = `/obras/${o.id}`;
  return { title, description, alternates: { canonical: url }, openGraph: { type: "website", locale: "pt_BR", siteName: NOME, url, title, description }, twitter: { card: "summary_large_image", title, description } };
}

export function jsonLdObra(o: ObraSeo) {
  const url = `${SITE}/obras/${o.id}`;
  return [
    { "@context": "https://schema.org", "@type": "CreativeWork", name: o.title, author: { "@type": "Person", name: o.author }, description: o.summary ? limpa(o.summary, 300) : undefined, inLanguage: "pt-BR", url },
    {
      "@context": "https://schema.org", "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Início", item: SITE },
        { "@type": "ListItem", position: 2, name: "Obras", item: `${SITE}/obras` },
        { "@type": "ListItem", position: 3, name: o.title, item: url },
      ],
    },
  ];
}
