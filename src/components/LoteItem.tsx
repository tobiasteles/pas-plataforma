"use client";
import Link from "next/link";
import { useEffect, useRef, useState, useTransition } from "react";
import ItemCard, { type Feedback } from "@/components/ItemCard";
import { salvarItem, desfazerItem, definirStatus, apagarItemManual } from "@/actions/lotes";
import { ALERTAS, TIPOS, alertasDe, paraItemCard, urlImg, type CtxDraft, type Draft } from "@/lib/lotes";

type Props = {
  loteId: number; itemId: number; status: string; edited: boolean; d: Draft; ctx: CtxDraft | null; examLabel: string;
  disciplinas: string[]; imagensDisponiveis: string[]; selecionada: boolean; onSelecionar: (v: boolean) => void;
  foco: boolean; onFoco: () => void; onProximo: (delta: number) => void;
};

const COR: Record<string, string> = { pendente: "bg-amber-100 text-amber-900", aprovada: "bg-green-100 text-green-900", rejeitada: "bg-red-100 text-red-900", importada: "bg-blue-100 text-blue-900" };

export default function LoteItem(p: Props) {
  const { d } = p;
  const [pend, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [edit, setEdit] = useState(false);
  const [enun, setEnun] = useState(d.enunciado);
  const [ops, setOps] = useState(d.opcoes ?? []);
  const [tipo, setTipo] = useState(d.tipo);
  const [gab, setGab] = useState(d.gabarito ?? "");
  const [prin, setPrin] = useState(d.disciplina_principal ?? "");
  const [sec1, setSec1] = useState(d.disciplinas?.[1] ?? "");
  const [sec2, setSec2] = useState(d.disciplinas?.[2] ?? "");
  const [imgs, setImgs] = useState(d.imagens ?? []);
  const ref = useRef<HTMLDivElement>(null);
  const alertas = alertasDe(d);
  const bloqueada = p.status === "importada";

  useEffect(() => { if (p.foco) ref.current?.scrollIntoView({ block: "start", behavior: "smooth" }); }, [p.foco]);

  const run = (f: () => Promise<{ ok?: string; error?: string } | undefined>) =>
    start(async () => { const r = await f(); setMsg(r?.error ?? r?.ok ?? null); });
  const mudar = (st: "pendente" | "aprovada" | "rejeitada", avancar = true) => run(async () => { const r = await definirStatus(p.loteId, [p.itemId], st); if (avancar && !r?.error) p.onProximo(1); return r; });
  const salvar = () => run(async () => {
    const r = await salvarItem(p.itemId, {
      enunciado: enun, tipo, opcoes: tipo === "multipla_escolha" ? ops : [], gabarito: gab || null, imagens: imgs,
      disciplina_principal: prin || null, disciplinas: [sec1, sec2].filter(Boolean),
    });
    if (!r?.error) setEdit(false);
    return r;
  });

  // atalhos quando esta questão está em foco (e não se está digitando)
  useEffect(() => {
    if (!p.foco) return;
    const h = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (/INPUT|TEXTAREA|SELECT/.test(t.tagName) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "a" && !bloqueada) mudar("aprovada");
      else if (e.key === "r" && !bloqueada) mudar("rejeitada");
      else if (e.key === "e") setEdit((v) => !v);
      else if (e.key === "j") p.onProximo(1);
      else if (e.key === "k") p.onProximo(-1);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  const feedbackFalso = async (): Promise<Feedback> => ({ isCorrect: null, delta: 0, correctAnswer: d.gabarito ?? null, explanation: null });
  const mostrarCrop = d.crop_image ? urlImg(p.loteId, d.crop_image) : null;
  const cropCtx = p.ctx?.crop_image ? urlImg(p.loteId, p.ctx.crop_image) : null;
  const prov = d.proveniencia?.[0];

  return (
    <div ref={ref} onClick={p.onFoco} className={`card space-y-3 ${p.foco ? "ring-2 ring-mata" : ""}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <input type="checkbox" checked={p.selecionada} onChange={(e) => p.onSelecionar(e.target.checked)} aria-label="Selecionar" />
        <b>{d.lingua ? `${d.lingua.toUpperCase()} ` : ""}item {d.numero}</b>
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${COR[p.status] ?? ""}`}>{p.status}</span>
        {p.edited && <span className="rounded bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-900">editada</span>}
        {d.crop_manual && <span className="rounded bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-900">recorte manual</span>}
        {alertas.map((a) => <span key={a} className="rounded bg-orange-100 px-2 py-0.5 text-xs text-orange-900">{ALERTAS.find((x) => x.v === a)?.nome}</span>)}
        <span className="text-xs text-suave">
          {d.disciplina_principal ?? "sem disciplina"}{d.confianca != null ? ` (${Math.round(d.confianca * 100)}%)` : ""}{d.motivo ? ` — ${d.motivo}` : ""}
        </span>
        {prov && <span className="ml-auto text-xs text-suave">{prov.pdf}, pág. {prov.pagina}</span>}
      </div>
      {(d.motivos_revisao ?? []).length > 0 && <ul className="list-disc pl-5 text-xs text-orange-800">{d.motivos_revisao!.map((m, i) => <li key={i}>{m}</li>)}</ul>}

      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <div className="text-xs font-bold text-suave">Como está na prova (recorte original)</div>
          {cropCtx && /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/${cropCtx}`} alt="texto-base original" className="w-full rounded border border-linha" loading="lazy" />}
          {mostrarCrop ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/${mostrarCrop}`} alt="questão original" className="w-full rounded border border-linha" loading="lazy" /> : <p className="text-sm text-suave">Sem recorte.</p>}
        </div>
        <div className="space-y-2">
          <div className="text-xs font-bold text-suave">Como o aluno vai ver</div>
          <ItemCard item={paraItemCard(p.loteId, { ...d, enunciado: edit ? enun : d.enunciado }, p.ctx, p.examLabel)} onSubmit={feedbackFalso} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn btn-primary" disabled={pend || bloqueada} onClick={() => mudar("aprovada")}>Aprovar (A)</button>
        <button className="btn" disabled={pend || bloqueada} onClick={() => mudar("rejeitada")}>Excluir (R)</button>
        <button className="btn" disabled={pend || bloqueada} onClick={() => mudar("pendente", false)}>Voltar a pendente</button>
        <button className="btn" onClick={() => setEdit((v) => !v)}>{edit ? "Fechar edição" : "Editar (E)"}</button>
        {bloqueada ? <button className="btn" disabled title="Já importada para o site">Editor de recorte</button> : <Link className="btn" href={`/admin/lotes/${p.loteId}/recorte/${p.itemId}`}>Editor de recorte</Link>}
        {p.edited && <button className="btn" disabled={pend} onClick={() => run(() => desfazerItem(p.itemId))}>Desfazer edições</button>}
        {d.origem_extracao === "manual" && !bloqueada && (
          <button className="btn !border-red-300 !text-red-800" disabled={pend} title="Só para questões criadas à mão"
            onClick={() => { if (window.confirm(`Apagar de vez o item ${d.lingua ?? ""}${d.numero}? Remove a questão do lote e os recortes dela.`)) run(async () => { const r = await apagarItemManual(p.itemId); return "error" in r ? { error: r.error } : { ok: "Apagada." }; }); }}>Apagar questão</button>
        )}
        {msg && <span className="text-sm text-suave">{msg}</span>}
      </div>

      {edit && !bloqueada && (
        <div className="space-y-3 rounded-lg border border-linha p-3 text-sm">
          <label className="block"><span className="font-bold">Enunciado</span>
            <textarea className="input mt-1 min-h-28" value={enun} onChange={(e) => setEnun(e.target.value)} /></label>
          <div className="grid gap-3 sm:grid-cols-3">
            <label><span className="font-bold">Tipo</span>
              <select className="input mt-1" value={tipo} onChange={(e) => setTipo(e.target.value as Draft["tipo"])}>{TIPOS.map((t) => <option key={t.v} value={t.v}>{t.nome}</option>)}</select></label>
            <label><span className="font-bold">Gabarito</span>
              <input className="input mt-1" value={gab} onChange={(e) => setGab(e.target.value)} placeholder={tipo === "certo_errado" ? "C ou E" : tipo === "multipla_escolha" ? "A–D" : tipo === "numerica" ? "0–999" : "—"} disabled={tipo === "discursiva"} /></label>
            <label><span className="font-bold">Disciplina principal</span>
              <select className="input mt-1" value={prin} onChange={(e) => setPrin(e.target.value)}><option value="">(nenhuma)</option>{p.disciplinas.map((n) => <option key={n}>{n}</option>)}</select></label>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[[sec1, setSec1, "Secundária 1"], [sec2, setSec2, "Secundária 2"]].map(([v, set, rot]) => (
              <label key={rot as string}><span className="font-bold">{rot as string}</span>
                <select className="input mt-1" value={v as string} onChange={(e) => (set as (x: string) => void)(e.target.value)}><option value="">(nenhuma)</option>{p.disciplinas.map((n) => <option key={n}>{n}</option>)}</select></label>
            ))}
          </div>
          {tipo === "multipla_escolha" && (
            <div className="space-y-2"><span className="font-bold">Alternativas</span>
              {(ops.length ? ops : "ABCD".split("").map((l) => ({ letra: l, texto: "" }))).map((o, i) => (
                <div key={o.letra} className="flex items-center gap-2"><b className="w-5">{o.letra}</b>
                  <input className="input" value={o.texto} onChange={(e) => { const novo = (ops.length ? ops : "ABCD".split("").map((l) => ({ letra: l, texto: "" }))).slice(); novo[i] = { ...o, texto: e.target.value }; setOps(novo); }} /></div>
              ))}</div>
          )}
          <div className="space-y-2"><span className="font-bold">Figuras da questão</span>
            <div className="flex flex-wrap gap-2">
              {imgs.map((rel) => (
                <div key={rel} className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/${urlImg(p.loteId, rel)}`} alt="" className="h-24 rounded border border-linha" />
                  <button className="btn absolute right-0 top-0 !px-1.5 !py-0" onClick={() => setImgs(imgs.filter((x) => x !== rel))} title="Remover">×</button>
                </div>
              ))}
              {imgs.length === 0 && <span className="text-suave">Nenhuma.</span>}
            </div>
            <select className="input" value="" onChange={(e) => { if (e.target.value) setImgs([...imgs, e.target.value]); }}>
              <option value="">Adicionar figura do lote…</option>
              {p.imagensDisponiveis.filter((x) => !imgs.includes(x)).map((x) => <option key={x} value={x}>{x.replace("imagens/", "")}</option>)}
            </select></div>
          <button className="btn btn-primary" disabled={pend} onClick={salvar}>Salvar edição</button>
        </div>
      )}
    </div>
  );
}
