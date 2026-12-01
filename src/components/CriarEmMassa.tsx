"use client";
import { useState } from "react";
import { criarLote, criarLotes } from "@/actions/lotes";
import { AvisoTrabalhando, BotaoEnvio } from "@/components/BotaoEnvio";

export type PastaSaida = { nome: string; itens: number | null; gab: string | null; jaTem: boolean };

/** Provas que o extrator deixou em SAIDA: marque quais viram lote (as que ainda não têm lote já vêm marcadas). */
export default function CriarEmMassa({ pastas }: { pastas: PastaSaida[] }) {
  const [sel, setSel] = useState<Set<string>>(() => new Set(pastas.filter((p) => !p.jaTem).map((p) => p.nome)));
  const marcar = (f: (p: PastaSaida) => boolean) => setSel(new Set(pastas.filter(f).map((p) => p.nome)));
  const alternar = (nome: string) => setSel((s) => { const n = new Set(s); n.has(nome) ? n.delete(nome) : n.add(nome); return n; });
  const semLote = pastas.filter((p) => !p.jaTem).length;
  return (
    <form action={criarLotes} className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold">Marcar:</span>
        <button type="button" className="btn" onClick={() => marcar((p) => !p.jaTem)}>só as sem lote ({semLote})</button>
        <button type="button" className="btn" onClick={() => marcar(() => true)}>todas</button>
        <button type="button" className="btn" onClick={() => setSel(new Set())}>nenhuma</button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {pastas.map((p) => (
          <div key={p.nome} className="card flex items-center gap-2 text-sm">
            <input type="checkbox" name="pastas" value={p.nome} checked={sel.has(p.nome)} onChange={() => alternar(p.nome)} aria-label={`Marcar ${p.nome}`} />
            <div className="min-w-0 flex-1"><b className="break-all">{p.nome}</b><div className="text-xs text-suave">{p.itens ?? "?"} itens{p.gab ? ` · gabarito ${p.gab}` : " · sem gabarito"}{p.jaTem ? " · já tem lote" : ""}</div></div>
            <BotaoEnvio formAction={criarLote} name="pasta" value={p.nome} className="btn">{p.jaTem ? "Atualizar" : "Criar"}</BotaoEnvio>
          </div>
        ))}
      </div>
      <div className="card flex flex-wrap items-center gap-3 text-sm">
        <b>{sel.size} marcada(s)</b>
        <BotaoEnvio className="btn btn-primary" disabled={sel.size === 0}>Criar / atualizar as marcadas</BotaoEnvio>
        <span className="text-xs text-suave">Reenviar não apaga o que você já editou, aprovou ou excluiu.</span>
        <AvisoTrabalhando />
      </div>
    </form>
  );
}
