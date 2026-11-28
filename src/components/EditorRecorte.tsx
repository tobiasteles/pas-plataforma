"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { urlImg } from "@/lib/lotes";
import { escalaDoDpi, normalizar, pctDaCaixa, pxDaCaixa, tamanhoFinal, type Alvo, type Bbox, type Caixa, type IndicePaginas, type PaginaInfo } from "@/lib/recorte";

type Props = {
  loteId: number; itemId: number; titulo: string; enunciado: string; bloqueada: boolean;
  indice: IndicePaginas | null; sourceDir: string; sugeridas: Caixa[];
  cropAtual: string | null; cropManual: boolean; figuras: string[];
  anteriorId: number | null; proximoId: number | null;
};

const ZOOMS = [1, 1.5, 2, 3];
const src = (loteId: number, rel: string) => `/${urlImg(loteId, rel)}`;

export default function EditorRecorte(p: Props) {
  const router = useRouter();
  const paginas = p.indice?.paginas ?? [];
  const esc = escalaDoDpi(p.indice?.dpi ?? 150);
  const [n, setN] = useState(() => p.sugeridas.find((s) => paginas.some((x) => x.n === s.pagina))?.pagina ?? paginas[0]?.n ?? 1);
  const [caixas, setCaixas] = useState<Caixa[]>([]);
  const [zoom, setZoom] = useState(1);
  const [ini, setIni] = useState<{ x: number; y: number } | null>(null);
  const [fim, setFim] = useState<{ x: number; y: number } | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [salvo, setSalvo] = useState<{ alvo: Alvo; arquivo: string } | null>(null);
  const areaRef = useRef<HTMLDivElement>(null);
  const cache = useRef(new Map<string, Promise<HTMLImageElement>>());
  const pg: PaginaInfo | undefined = paginas.find((x) => x.n === n);

  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa); }, [previa]);
  const sobPagina = useMemo(() => caixas.map((c, i) => ({ c, i })).filter((x) => x.c.pagina === n), [caixas, n]);
  const limparPrevia = () => setPrevia(null);

  if (!p.indice || paginas.length === 0 || !pg) {
    return (
      <div className="card space-y-2 text-sm">
        <p className="font-bold">As páginas desta prova ainda não foram geradas.</p>
        <p>Na pasta <code>extrator</code>, rode (troque o caminho do PDF pelo da prova):</p>
        <pre className="overflow-auto rounded bg-folha p-3 text-xs">{`python renderizar_paginas.py "C:\\caminho\\da\\prova.pdf" "SAIDA\\${p.sourceDir}"`}</pre>
        <p className="text-suave">Provas processadas de agora em diante já saem com as páginas. Depois de rodar, recarregue esta página.</p>
      </div>
    );
  }

  const ptDe = (e: React.PointerEvent) => {
    const r = areaRef.current!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * (pg.w / esc), y: ((e.clientY - r.top) / r.height) * (pg.h / esc) };
  };
  const aoPressionar = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || p.bloqueada) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const q = ptDe(e); setIni(q); setFim(q);
  };
  const aoMover = (e: React.PointerEvent) => { if (ini) setFim(ptDe(e)); };
  const aoSoltar = (e: React.PointerEvent) => {
    if (!ini) return;
    const b = normalizar(pg, ini, ptDe(e));
    if (b) { setCaixas((c) => [...c, { pagina: pg.n, bbox: b }]); limparPrevia(); setSalvo(null); setMsg(null); }
    setIni(null); setFim(null);
  };
  const cancelar = () => { setIni(null); setFim(null); };

  const carregar = (arquivo: string) => {
    let pr = cache.current.get(arquivo);
    if (!pr) {
      pr = new Promise<HTMLImageElement>((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error("imagem da página não carregou")); im.src = src(p.loteId, arquivo); });
      cache.current.set(arquivo, pr);
    }
    return pr;
  };

  /** Recorta cada caixa da imagem da página (resolução cheia) e empilha como o extrator faz. */
  const montar = async (): Promise<Blob> => {
    const pecas = [];
    for (const c of caixas) {
      const info = paginas.find((x) => x.n === c.pagina)!;
      pecas.push({ im: await carregar(info.arquivo), ...pxDaCaixa(info, c.bbox, esc) });
    }
    const t = tamanhoFinal(pecas);
    const cv = document.createElement("canvas"); cv.width = t.w; cv.height = t.h;
    const g = cv.getContext("2d")!;
    g.fillStyle = "#fff"; g.fillRect(0, 0, t.w, t.h); g.imageSmoothingQuality = "high";
    pecas.forEach((pc, i) => g.drawImage(pc.im, pc.sx, pc.sy, pc.sw, pc.sh, 0, t.ys[i], Math.round(pc.sw * t.esc), Math.round(pc.sh * t.esc)));
    return new Promise((ok, no) => cv.toBlob((b) => (b ? ok(b) : no(new Error("não consegui gerar a imagem"))), "image/webp", 0.8));
  };

  const verPrevia = async () => {
    setOcupado(true); setMsg(null);
    try { limparPrevia(); setPrevia(URL.createObjectURL(await montar())); }
    catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); }
    setOcupado(false);
  };

  const salvar = async (alvo: Alvo) => {
    setOcupado(true); setMsg(null);
    try {
      const blob = await montar();
      const fd = new FormData();
      fd.set("item", String(p.itemId)); fd.set("alvo", alvo); fd.set("caixas", JSON.stringify(caixas)); fd.set("arquivo", blob, "recorte.webp");
      const r = await fetch(`/api/lote/${p.loteId}/recorte`, { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) setMsg({ tipo: "erro", texto: j.error ?? "Não consegui salvar." });
      else {
        setMsg({ tipo: "ok", texto: alvo === "questao" ? "Recorte da questão salvo." : "Figura adicionada à questão." });
        setSalvo({ alvo, arquivo: j.arquivo }); setCaixas([]); limparPrevia(); router.refresh();
      }
    } catch (e) { setMsg({ tipo: "erro", texto: (e as Error).message }); }
    setOcupado(false);
  };

  const mover = (i: number, d: -1 | 1) => setCaixas((c) => { const j = i + d; if (j < 0 || j >= c.length) return c; const o = c.slice(); [o[i], o[j]] = [o[j], o[i]]; return o; });
  const rascunho = ini && fim ? pctDaCaixa(pg, [Math.min(ini.x, fim.x), Math.min(ini.y, fim.y), Math.max(ini.x, fim.x), Math.max(ini.y, fim.y)] as Bbox, esc) : null;
  const usarSugeridas = () => { setCaixas(p.sugeridas.map((s) => ({ pagina: s.pagina, bbox: s.bbox }))); limparPrevia(); setSalvo(null); if (p.sugeridas[0]) setN(p.sugeridas[0].pagina); };
  const indicePg = paginas.findIndex((x) => x.n === n);
  const irPara = (d: number) => { const alvo = paginas[indicePg + d]; if (alvo) setN(alvo.n); };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
      <section className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <button className="btn" disabled={indicePg <= 0} onClick={() => irPara(-1)}>← página</button>
          <select className="input !w-auto" value={n} onChange={(e) => setN(Number(e.target.value))} aria-label="Página">
            {paginas.map((x) => <option key={x.n} value={x.n}>Página {x.n}{p.sugeridas.some((s) => s.pagina === x.n) ? " (desta questão)" : ""}</option>)}
          </select>
          <button className="btn" disabled={indicePg >= paginas.length - 1} onClick={() => irPara(1)}>página →</button>
          <span className="ml-auto flex items-center gap-1">Zoom
            {ZOOMS.map((z) => <button key={z} className={`btn ${zoom === z ? "btn-primary" : ""}`} onClick={() => setZoom(z)}>{z * 100}%</button>)}
          </span>
        </div>
        <div className="max-h-[78vh] overflow-auto rounded border border-linha bg-folha">
          <div ref={areaRef} className="relative select-none" style={{ width: `${zoom * 100}%`, cursor: p.bloqueada ? "not-allowed" : "crosshair", touchAction: "none" }}
            onPointerDown={aoPressionar} onPointerMove={aoMover} onPointerUp={aoSoltar} onPointerCancel={cancelar}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(p.loteId, pg.arquivo)} alt={`Página ${pg.n} da prova`} draggable={false} className="block w-full" />
            {p.sugeridas.filter((s) => s.pagina === n).map((s, i) => {
              const r = pctDaCaixa(pg, s.bbox, esc);
              return <div key={`s${i}`} className="pointer-events-none absolute border border-dashed border-azul" title="onde o extrator achou a questão" style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }} />;
            })}
            {sobPagina.map(({ c, i }) => {
              const r = pctDaCaixa(pg, c.bbox, esc);
              return (
                <div key={i} className="pointer-events-none absolute border-2 border-mata bg-mata/15" style={{ left: `${r.left}%`, top: `${r.top}%`, width: `${r.width}%`, height: `${r.height}%` }}>
                  <span className="absolute -left-0.5 -top-5 rounded bg-mata px-1.5 text-xs font-bold text-white">{i + 1}</span>
                </div>
              );
            })}
            {rascunho && <div className="pointer-events-none absolute border-2 border-ipe bg-ipe/20" style={{ left: `${rascunho.left}%`, top: `${rascunho.top}%`, width: `${rascunho.width}%`, height: `${rascunho.height}%` }} />}
          </div>
        </div>
        <p className="text-xs text-suave">Arraste para marcar uma área. Para uma questão que continua em outra coluna ou página, marque uma área em cada uma, na ordem de leitura: elas são empilhadas na imagem final. A linha tracejada azul é onde o extrator achou a questão.</p>
      </section>

      <aside className="space-y-3 text-sm">
        <div className="card space-y-1">
          <div className="flex items-center gap-2"><b>{p.titulo}</b>{p.cropManual && <span className="rounded bg-purple-100 px-2 py-0.5 text-xs font-bold text-purple-900">recorte manual</span>}</div>
          <p className="line-clamp-4 text-suave">{p.enunciado || "(sem texto extraído)"}</p>
          <div className="flex gap-2 pt-1">
            {p.anteriorId && <Link className="btn" href={`/admin/lotes/${p.loteId}/recorte/${p.anteriorId}`}>← anterior</Link>}
            {p.proximoId && <Link className="btn" href={`/admin/lotes/${p.loteId}/recorte/${p.proximoId}`}>próxima →</Link>}
          </div>
        </div>

        <div className="card space-y-2">
          <div className="font-bold">Áreas marcadas ({caixas.length})</div>
          {caixas.length === 0 && <p className="text-suave">Nenhuma ainda. Desenhe na página, ou use as caixas do extrator como ponto de partida.</p>}
          <ol className="space-y-1">
            {caixas.map((c, i) => (
              <li key={i} className="flex items-center gap-1">
                <button className="btn !px-2 !py-0.5" onClick={() => setN(c.pagina)} title="Ir para a página">{i + 1}</button>
                <span className="flex-1 text-xs text-suave">pág. {c.pagina} · {Math.round(c.bbox[2] - c.bbox[0])}×{Math.round(c.bbox[3] - c.bbox[1])} pt</span>
                <button className="btn !px-1.5 !py-0.5" disabled={i === 0} onClick={() => mover(i, -1)} aria-label="Subir">↑</button>
                <button className="btn !px-1.5 !py-0.5" disabled={i === caixas.length - 1} onClick={() => mover(i, 1)} aria-label="Descer">↓</button>
                <button className="btn !px-1.5 !py-0.5" onClick={() => { setCaixas(caixas.filter((_, j) => j !== i)); limparPrevia(); }} aria-label="Remover">×</button>
              </li>
            ))}
          </ol>
          <div className="flex flex-wrap gap-2">
            <button className="btn" disabled={!p.sugeridas.length} onClick={usarSugeridas}>Usar as caixas do extrator</button>
            <button className="btn" disabled={!caixas.length} onClick={() => { setCaixas([]); limparPrevia(); }}>Limpar</button>
          </div>
        </div>

        <div className="card space-y-2">
          <button className="btn w-full" disabled={!caixas.length || ocupado} onClick={verPrevia}>Ver prévia do recorte</button>
          {previa && /* eslint-disable-next-line @next/next/no-img-element */ <img src={previa} alt="Prévia do recorte" className="max-h-72 w-full rounded border border-linha object-contain" />}
          <button className="btn btn-primary w-full" disabled={!caixas.length || ocupado || p.bloqueada} onClick={() => salvar("questao")}>Salvar como recorte da questão</button>
          <button className="btn w-full" disabled={!caixas.length || ocupado || p.bloqueada} onClick={() => salvar("figura")}>Adicionar como figura da questão</button>
          {p.bloqueada && <p className="text-xs text-red-700">Esta questão já foi importada para o site: não dá mais para editar no lote.</p>}
          {msg && <p className={msg.tipo === "ok" ? "text-green-800" : "text-red-700"} role="status">{msg.texto}</p>}
          {salvo && <p className="text-xs text-suave">Salvo em <code>{salvo.arquivo}</code>. {p.proximoId ? "Pode seguir para a próxima questão." : ""}</p>}
        </div>

        {(p.cropAtual || p.figuras.length > 0) && (
          <div className="card space-y-2">
            {p.cropAtual && <><div className="font-bold">Recorte atual da questão</div>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src(p.loteId, p.cropAtual)} alt="Recorte atual" className="max-h-60 w-full rounded border border-linha object-contain" /></>}
            {p.figuras.length > 0 && <><div className="font-bold">Figuras da questão ({p.figuras.length})</div>
              <div className="flex flex-wrap gap-2">{p.figuras.map((f) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={f} src={src(p.loteId, f)} alt="" className="h-16 rounded border border-linha" />)}</div>
              <p className="text-xs text-suave">Para tirar uma figura, use “Editar” na lista do lote.</p></>}
          </div>
        )}
      </aside>
    </div>
  );
}
