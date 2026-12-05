import Link from "next/link";
import { listProvas } from "@/lib/queries";
import { metadataProvas } from "@/lib/seo";
import { slugDaProva } from "@/lib/provaslug";

export const metadata = metadataProvas;
export const revalidate = 3600; // a lista muda só quando se importa prova: uma vez por hora basta

const ETAPAS = { PAS1: "PAS 1", PAS2: "PAS 2", PAS3: "PAS 3" } as const;

export default async function Provas() {
  const provas = await listProvas();
  return (
    <div className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-bold">Provas anteriores do PAS/UnB</h1>
        <p className="text-suave">Escolha uma prova para resolver os itens um a um. {provas.length ? `${provas.length} provas, ${provas.reduce((t, p) => t + p.total, 0)} questões.` : ""}</p>
      </header>
      {provas.length === 0 && <p className="card text-sm">Ainda não há provas publicadas. Volte em breve.</p>}
      {(Object.keys(ETAPAS) as (keyof typeof ETAPAS)[]).map((et) => {
        const lista = provas.filter((p) => p.stage === et);
        if (!lista.length) return null;
        return (
          <section key={et} aria-labelledby={`etapa-${et}`} className="space-y-2">
            <h2 id={`etapa-${et}`} className="text-lg font-bold">{ETAPAS[et]}</h2>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {lista.map((p) => (
                <li key={p.id}>
                  <Link href={`/provas/${slugDaProva(p.id, p.name)}`} className="card block hover:border-mata">
                    <span className="font-bold">{p.name}</span>
                    <span className="block text-sm text-suave">{p.total} {p.total === 1 ? "questão" : "questões"}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
