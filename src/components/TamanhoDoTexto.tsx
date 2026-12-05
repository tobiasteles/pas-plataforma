"use client";
import { useEffect, useState } from "react";

/** Quem precisa de letra maior escolhe aqui; fica guardado neste navegador. Todo o site usa rem, então tudo cresce junto. */
const NIVEIS = [
  { v: "p", pct: "", nome: "Texto padrão", classe: "text-sm" },
  { v: "m", pct: "112.5%", nome: "Texto maior", classe: "text-base" },
  { v: "g", pct: "125%", nome: "Texto bem maior", classe: "text-xl" },
] as const;
export const CHAVE_TAMANHO = "tamanho-texto";

export default function TamanhoDoTexto() {
  const [nivel, setNivel] = useState<string>("p");
  useEffect(() => { try { const v = localStorage.getItem(CHAVE_TAMANHO); if (v === "m" || v === "g") setNivel(v); } catch { /* sem armazenamento */ } }, []);
  const escolher = (v: string, pct: string) => {
    setNivel(v);
    document.documentElement.style.fontSize = pct;
    try { if (v === "p") localStorage.removeItem(CHAVE_TAMANHO); else localStorage.setItem(CHAVE_TAMANHO, v); } catch { /* ok */ }
  };
  return (
    <div role="group" aria-label="Tamanho do texto" className="flex items-center gap-2">
      <span>Tamanho do texto:</span>
      {NIVEIS.map((n) => (
        <button key={n.v} type="button" onClick={() => escolher(n.v, n.pct)} aria-pressed={nivel === n.v} aria-label={n.nome}
          className={`btn !min-w-[2.75rem] ${n.classe} ${nivel === n.v ? "btn-primary" : ""}`}>A</button>
      ))}
    </div>
  );
}
