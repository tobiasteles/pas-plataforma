"use client";
import { useState } from "react";
import Link from "next/link";
import { aprovarGabaritoVarios, aprovarSemAlertaVarios, importarVarios } from "@/actions/lotes";
import { AvisoTrabalhando, BotaoEnvio } from "@/components/BotaoEnvio";

export type LoteResumo = {
  id: number; label: string; exam: string; status: string; gab: string | null;
  pend: number; apr: number; rej: number; imp: number; gabAprovado: boolean; gabOk: boolean; gabMotivo: string | null;
  conflitos: { id: string; problema: string }[];
};

/** Lista dos lotes com marcação: aprovar sem alerta, aprovar gabarito e importar, tudo para vários de uma vez. */
export default function LotesEmMassa({ lotes }: { lotes: LoteResumo[] }) {
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [semGab, setSemGab] = useState(false);
  const marcar = (f: (l: LoteResumo) => boolean) => setSel(new Set(lotes.filter(f).map((l) => l.id)));
  const alternar = (id: number) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const naoImportadas = lotes.filter((l) => l.pend + l.apr > 0).length;
  const marcados = lotes.filter((l) => sel.has(l.id));
  const semGabarito = marcados.filter((l) => l.apr > 0 && !l.gabAprovado).length;
  return (
    <form className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-bold">Marcar:</span>
        <button type="button" className="btn" onClick={() => marcar((l) => l.apr > 0)}>com aprovadas ({lotes.filter((l) => l.apr > 0).length})</button>
        <button type="button" className="btn" onClick={() => marcar((l) => l.pend + l.apr > 0)}>com algo por fazer ({naoImportadas})</button>
        <button type="button" className="btn" onClick={() => marcar(() => true)}>todos</button>
        <button type="button" className="btn" onClick={() => setSel(new Set())}>nenhum</button>
      </div>
      <div className="grid gap-2">
        {lotes.map((l) => (
          <div key={l.id} className="card flex flex-wrap items-center gap-3 text-sm">
            <input type="checkbox" name="ids" value={l.id} checked={sel.has(l.id)} onChange={() => alternar(l.id)} aria-label={`Marcar ${l.label}`} />
            <Link href={`/admin/lotes/${l.id}`} className="flex min-w-0 flex-1 flex-wrap items-center gap-3 hover:underline">
              <b>{l.exam}</b><span className="text-suave">{l.label}</span>
              <span>{l.pend} pendentes · {l.apr} aprovadas · {l.rej} excluídas · {l.imp} importadas</span>
            </Link>
            <span className="text-xs text-suave">
              {l.status} · {l.gabAprovado ? "gabarito aprovado" : !l.gab ? "sem gabarito" : l.gabOk ? `gabarito ${l.gab} (limpo, pode aprovar)` : <span className="text-orange-800">{l.gabMotivo} → conferir</span>}
            </span>
            {l.conflitos.length > 0 && !l.gabAprovado && (
              <details className="w-full text-xs">
                <summary className="cursor-pointer font-bold text-red-700">Ver os {l.conflitos.length} conflito(s) do gabarito</summary>
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-red-700">{l.conflitos.map((c) => <li key={c.id}><code>{c.id}</code>: {c.problema}</li>)}</ul>
                <Link href={`/admin/lotes/${l.id}`} className="mt-1 inline-block underline">abrir o lote para conferir e aprovar</Link>
              </details>
            )}
          </div>
        ))}
      </div>

      <div className="card space-y-3 text-sm">
        <div className="flex flex-wrap items-center gap-3"><b>{sel.size} lote(s) marcado(s)</b><AvisoTrabalhando /></div>
        <div className="space-y-1">
          <div className="text-xs font-bold text-suave">1 · Preparar</div>
          <div className="flex flex-wrap gap-2">
            <BotaoEnvio formAction={aprovarSemAlertaVarios} disabled={sel.size === 0}>Aprovar as questões sem alerta</BotaoEnvio>
            <BotaoEnvio formAction={aprovarGabaritoVarios} disabled={sel.size === 0} confirmar="Aprovar o gabarito dos lotes marcados? Só entram os que o relatório do extrator marca como definitivos, sem conflito e sem aviso. Os outros ficam para você conferir.">Aprovar gabarito (só os limpos)</BotaoEnvio>
          </div>
        </div>
        <div className="space-y-1">
          <div className="text-xs font-bold text-suave">2 · Publicar no site</div>
          <label className="flex items-center gap-2"><input type="checkbox" name="atualizar" /> Atualizar também as questões que já existem no site (cuidado: sobrescreve edições feitas no admin).</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="recortes" /> Guardar o recorte original de TODAS as questões (todas ganham “Ver na prova original”).</label>
          <label className="flex items-center gap-2"><input type="checkbox" name="semGabarito" checked={semGab} onChange={(e) => setSemGab(e.target.checked)} /> Importar também os lotes sem gabarito aprovado (as questões ficam SEM resposta correta até você reimportar).</label>
          {semGabarito > 0 && (semGab
            ? <p className="text-xs text-red-700">{semGabarito} lote(s) marcado(s) têm aprovadas mas o gabarito NÃO está aprovado: as questões vão entrar SEM resposta correta.</p>
            : <p className="text-xs text-orange-800">{semGabarito} lote(s) marcado(s) têm aprovadas mas o gabarito NÃO está aprovado: esses serão PULADOS (aprove o gabarito primeiro).</p>)}
          <BotaoEnvio className="btn btn-primary" formAction={importarVarios} disabled={sel.size === 0}
            confirmar={`Importar as questões aprovadas de ${sel.size} lote(s) para o site? Elas ficam visíveis para os alunos.`}>Importar aprovadas dos marcados</BotaoEnvio>
        </div>
      </div>
    </form>
  );
}
