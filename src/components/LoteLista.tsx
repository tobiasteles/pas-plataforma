"use client";
import { useState, useTransition } from "react";
import LoteItem from "@/components/LoteItem";
import { aprovarSemAlerta, definirDisciplinaLote, definirStatus } from "@/actions/lotes";
import type { CtxDraft, Draft } from "@/lib/lotes";

export type ItemView = { itemId: number; status: string; edited: boolean; d: Draft; ctx: CtxDraft | null };

export default function LoteLista({ loteId, examLabel, itens, disciplinas, imagensDisponiveis }:
  { loteId: number; examLabel: string; itens: ItemView[]; disciplinas: string[]; imagensDisponiveis: string[] }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [foco, setFoco] = useState(0);
  const [disc, setDisc] = useState("");
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const ids = [...sel];
  const run = (f: () => Promise<{ ok?: string; error?: string } | undefined>) => start(async () => { const r = await f(); setMsg(r?.error ?? r?.ok ?? null); setSel(new Set()); });

  return (
    <div className="space-y-3">
      <div className="card sticky top-2 z-10 flex flex-wrap items-center gap-2 text-sm">
        <span className="font-bold">{sel.size} selecionada(s)</span>
        <button className="btn" onClick={() => setSel(new Set(itens.map((i) => i.itemId)))}>Selecionar todas desta página</button>
        <button className="btn" onClick={() => setSel(new Set())}>Limpar</button>
        <button className="btn btn-primary" disabled={pend || !sel.size} onClick={() => run(() => definirStatus(loteId, ids, "aprovada"))}>Aprovar selecionadas</button>
        <button className="btn" disabled={pend || !sel.size} onClick={() => run(() => definirStatus(loteId, ids, "rejeitada"))}>Descartar selecionadas</button>
        <select className="input !w-auto" value={disc} onChange={(e) => setDisc(e.target.value)}><option value="">Disciplina…</option>{disciplinas.map((n) => <option key={n}>{n}</option>)}</select>
        <button className="btn" disabled={pend || !sel.size || !disc} onClick={() => run(() => definirDisciplinaLote(loteId, ids, disc))}>Marcar selecionadas como {disc || "…"}</button>
        <button className="btn" disabled={pend} onClick={() => run(() => aprovarSemAlerta(loteId))}>Aprovar todas sem alerta</button>
        {msg && <span className="text-suave">{msg}</span>}
        <span className="ml-auto text-xs text-suave">Atalhos na questão em foco: A aprova · R exclui · E edita · J próxima · K anterior</span>
      </div>
      {itens.map((it, i) => (
        <LoteItem key={it.itemId} loteId={loteId} itemId={it.itemId} status={it.status} edited={it.edited} d={it.d} ctx={it.ctx} examLabel={examLabel}
          disciplinas={disciplinas} imagensDisponiveis={imagensDisponiveis} selecionada={sel.has(it.itemId)}
          onSelecionar={(v) => setSel((s) => { const n = new Set(s); v ? n.add(it.itemId) : n.delete(it.itemId); return n; })}
          foco={foco === i} onFoco={() => setFoco(i)} onProximo={(dlt) => setFoco((f) => Math.max(0, Math.min(itens.length - 1, f + dlt)))} />
      ))}
    </div>
  );
}
