import { partirComDestaque } from "@/lib/destaque";

/** Texto com o que foi buscado em destaque (sem ligar para acento nem maiúscula). Sem "use client": serve em qualquer lugar. */
export default function Destacado({ texto, termos }: { texto: string; termos: string[] }) {
  return (
    <>
      {partirComDestaque(texto, termos).map((p, i) =>
        p.marca ? <mark key={i} className="rounded bg-yellow-200/80 px-0.5 text-inherit dark:bg-yellow-500/30">{p.texto}</mark> : <span key={i}>{p.texto}</span>)}
    </>
  );
}
