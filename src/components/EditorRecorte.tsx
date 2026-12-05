"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { urlImg, TIPOS, type Draft } from "@/lib/lotes";
import { apagarItemManual, criarItemManual, definirTextoItem, extrairTextoDaArea, voltarRecorteDoExtrator } from "@/actions/lotes";
import { escalaDoDpi, normalizar, paginaInicial, pctDaCaixa, pxDaCaixa, tamanhoFinal, type Alvo, type Bbox, type Caixa, type IndicePaginas, type ItemResumo, type PaginaInfo } from "@/lib/recorte";

type Props = {
  loteId: number; itemId: number; titulo: string; enunciado: string; bloqueada: boolean;
  indice: IndicePaginas | null; sourceDir: string; sugeridas: Caixa[];
  cropAtual: string | null; cropManual: boolean; figuras: string[];
  anteriorId: number | null; proximoId: number | null;
  paginaPedida: number | null; manual: boolean; idQuestao: string;
  resumo: ItemResumo[]; proximaPendenteId: number | null; numeroSugerido: number; tipoPadrao: Draft["tipo"];
};

const ZOOMS = [1, 1.5, 2, 3];
const src = (loteId: number, rel: string) => `/${urlImg(loteId, rel)}`;

export default function EditorRecorte(p: Props) {
  const router = useRouter();
  const paginas = p.indice?.paginas ?? [];
  const esc = escalaDoDpi(p.indice?.dpi ?? 150);
  const [n, setN] = useState(() => paginaInicial(paginas, p.paginaPedida, p.sugeridas));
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
  const [lido, setLido] = useState<{ opcoes: { letra: string; texto: string }[] | null; avisos: string[] } | null>(null);
  const [textoLido, setTextoLido] = useState("");
  const [lendo, setLendo] = useState(false);
  const [novoNum, setNovoNum] = useState(String(p.numeroSugerido));
  const [novoTipo, setNovoTipo] = useState<Draft["tipo"]>(p.tipoPadrao);
  const [criando, setCriando] = useState(false);
  const [erroNovo, setErroNovo] = useState<string | null>(null);

  // Lembra a última página vista neste lote: questões sem posição no PDF (as criadas à mão) abrem nela, e não na página 1.
  const chavePagina = `recorte:pagina:${p.loteId}`;
  const semPosicao = !p.paginaPedida && !p.sugeridas.some((s) => paginas.some((x) => x.n === s.pagina));
  useEffect(() => {
    if (!semPosicao) return;
    try { const v = Number(localStorage.getItem(chavePagina)); if (v && paginas.some((x) => x.n === v)) setN(v); } catch { /* sem armazenamento */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chavePagina]);
  useEffect(() => { try { localStorage.setItem(chavePagina, String(n)); } catch { /* sem armazenamento */ } }, [n, chavePagina]);

  // Rascunho automático: o que você desenhou e ainda não salvou fica guardado neste navegador (por questão).
  const chave = `recorte:${p.loteId}:${p.itemId}`;
  const [restaurado, setRestaurado] = useState(false);
  const [recuperou, setRecuperou] = useState(false);
  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem(chave) ?? "null");
      const ok = (Array.isArray(r) ? r : []).filter((c: Caixa) => paginas.some((x) => x.n === c?.pagina) && Array.isArray(c?.bbox) && c.bbox.length === 4 && c.bbox.every((v) => Number.isFinite(v)));
      if (ok.length) { setCaixas(ok); setRecuperou(true); }
    } catch { /* sem rascunho */ }
    setRestaurado(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  useEffect(() => {
    if (!restaurado) return; // não apaga o rascunho antes de lê-lo
    try { if (caixas.length) localStorage.setItem(chave, JSON.stringify(caixas)); else localStorage.removeItem(chave); } catch { /* navegador sem armazenamento */ }
  }, [caixas, chave, restaurado]);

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

  const criar = async () => {
    setCriando(true); setErroNovo(null);
    const r = await criarItemManual(p.loteId, p.itemId, Number(novoNum), novoTipo);
    if ("error" in r) { setErroNovo(r.error); setCriando(false); } else router.push(`/admin/lotes/${p.loteId}/recorte/${r.itemId}?pagina=${n}`);
  };
  const lerTexto = async () => {
    setLendo(true); setMsg(null); setLido(null);
    const r = await extrairTextoDaArea(p.loteId, p.itemId, caixas);
    if ("error" in r) setMsg({ tipo: "erro", texto: r.error });
    else { setLido({ opcoes: r.opcoes, avisos: r.avisos }); setTextoLido(r.enunciado); }
    setLendo(false);
  };
  const usarTexto = async () => {
    if (p.enunciado && !window.confirm("Esta questão já tem texto. Substituir pelo texto extraído?")) return;
    setOcupado(true);
    const r = await definirTextoItem(p.itemId, textoLido, lido?.opcoes ?? null);
    setMsg(r?.error ? { tipo: "erro", texto: r.error } : { tipo: "ok", texto: r?.ok ?? "Texto salvo." });
    if (!r?.error) { setLido(null); router.refresh(); }
    setOcupado(false);
  };
  const apagar = async () => {
    if (!window.confirm(`Apagar de vez o item ${p.titulo}? Isso remove a questão do lote e os recortes dela. Não dá para desfazer.`)) return;
    setOcupado(true); setMsg(null);
    const r = await apagarItemManual(p.itemId);
    if ("error" in r) { setMsg({ tipo: "erro", texto: r.error }); setOcupado(false); return; }
    try { localStorage.removeItem(chave); } catch { /* ok */ }
    router.push(r.irPara ? `/admin/lotes/${p.loteId}/recorte/${r.irPara}` : `/admin/lotes/${p.loteId}`);
  };
  const voltarRecorte = async () => {
    if (!window.confirm("Tirar o recorte que você desenhou e voltar ao do extrator?")) return;
    setOcupado(true); setMsg(null);
    const r = await voltarRecorteDoExtrator(p.itemId);
    setMsg(r?.error ? { tipo: "erro", texto: r.error } : { tipo: "ok", texto: r?.ok ?? "Feito." });
    setSalvo(null); router.refresh(); setOcupado(false);
  };
  const mover = (i: number, d: -1 | 1) => setCaixas((c) => { const j = i + d; if (j < 0 || j >= c.length) return c; const o = c.slice(); [o[i], o[j]] = [o[j], o[i]]; return o; });
  const rascunho = ini && fim ? pctDaCaixa(pg, [Math.min(ini.x, fim.x), Math.min(ini.y, fim.y), Math.max(ini.x, fim.x), Math.max(ini.y, fim.y)] as Bbox, esc) : null;
  const usarSugeridas = () => { setCaixas(p.sugeridas.map((s) => ({ pagina: s.pagina, bbox: s.bbox }))); limparPrevia(); setSalvo(null); if (p.sugeridas[0]) setN(p.sugeridas[0].pagina); };
  const feitas = p.resumo.filter((x) => x.situacao === "feito").length;
  const comAlerta = p.resumo.filter((x) => x.situacao === "pendente").length;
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
          {p.enunciado
            ? <p className="line-clamp-4 text-suave">{p.enunciado}</p>
            : <p className="text-xs text-suave">Sem texto. Marque a área da questão e use <b>Extrair texto da área</b>, ou escreva em <Link className="underline" href={`/admin/lotes/${p.loteId}?q=${encodeURIComponent(p.idQuestao)}`}>Editar, na lista do lote</Link>. Enquanto estiver vazio, o aluno vê o recorte no lugar do texto.</p>}
          <div className="flex gap-2 pt-1">
            {p.anteriorId && <Link className="btn" href={`/admin/lotes/${p.loteId}/recorte/${p.anteriorId}`}>← anterior</Link>}
            {p.proximoId && <Link className="btn" href={`/admin/lotes/${p.loteId}/recorte/${p.proximoId}`}>próxima →</Link>}
          </div>
          {!p.proximoId && <p className="pt-1 text-xs text-suave">Esta é a última questão que o extrator achou. Faltou alguma? Use o quadro “Faltou alguma questão?” abaixo.</p>}
        </div>

        <div className="card space-y-2">
          <div className="font-bold">Progresso do lote</div>
          <p className="text-xs text-suave">
            <span className="font-bold text-acerto-texto">{feitas} feitas</span> · <span className="font-bold text-duvida-texto">{comAlerta} com alerta</span> · {p.resumo.length} no total.
            Cada “Salvar” já grava na hora; sair e voltar não perde nada.
          </p>
          <div className="h-2 overflow-hidden rounded bg-folha" role="progressbar" aria-valuemin={0} aria-valuemax={p.resumo.length} aria-valuenow={feitas}><div className="h-full bg-mata" style={{ width: `${p.resumo.length ? (feitas / p.resumo.length) * 100 : 0}%` }} /></div>
          {p.proximaPendenteId && p.proximaPendenteId !== p.itemId && <Link className="btn w-full" href={`/admin/lotes/${p.loteId}/recorte/${p.proximaPendenteId}`}>Ir para a próxima com alerta →</Link>}
          <div className="flex max-h-36 flex-wrap gap-1 overflow-auto">
            {p.resumo.map((x) => (
              <Link key={x.id} href={`/admin/lotes/${p.loteId}/recorte/${x.id}`} title={x.situacao === "feito" ? "recorte feito" : x.situacao === "pendente" ? "com alerta" : "sem alerta"}
                className={`rounded px-1.5 py-0.5 text-xs font-bold ${x.situacao === "feito" ? "bg-green-100 text-green-900" : x.situacao === "pendente" ? "bg-orange-100 text-orange-900" : "bg-folha text-suave"} ${x.id === p.itemId ? "ring-2 ring-mata" : ""}`}>{x.rotulo}</Link>
            ))}
          </div>
          <p className="text-xs text-suave"><span className="text-acerto-texto">verde</span> = recorte feito · <span className="text-duvida-texto">laranja</span> = ainda tem alerta · cinza = sem alerta</p>
        </div>

        <div className="card space-y-2">
          <div className="font-bold">Faltou alguma questão?</div>
          <p className="text-xs text-suave">Se o extrator não achou um item (depois da última ou no meio), crie aqui. Ela nasce vazia, abre este editor e você marca o recorte. O gabarito vem da prova, quando existe.</p>
          <div className="grid grid-cols-[5rem_1fr] gap-2">
            <label className="text-xs text-suave">Item nº<input className="input mt-0.5" inputMode="numeric" value={novoNum} onChange={(e) => setNovoNum(e.target.value.replace(/\D/g, "").slice(0, 3))} /></label>
            <label className="text-xs text-suave">Tipo<select className="input mt-0.5" value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as Draft["tipo"])}>{TIPOS.map((t) => <option key={t.v} value={t.v}>{t.nome}</option>)}</select></label>
          </div>
          <button className="btn w-full" disabled={criando || !novoNum} onClick={criar}>{criando ? "Criando…" : "Criar e abrir o editor"}</button>
          {erroNovo && <p className="text-xs text-erro" role="alert">{erroNovo}</p>}
        </div>

        <div className="card space-y-2">
          <div className="font-bold">Áreas marcadas ({caixas.length})</div>
          {recuperou && caixas.length > 0 && !salvo && <p className="text-xs text-suave">Recuperei as áreas que você tinha marcado aqui e ainda não tinha salvado.</p>}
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
          <button className="btn w-full" disabled={!caixas.length || lendo || ocupado || p.bloqueada} onClick={lerTexto} title="Lê o texto do PDF dentro das áreas marcadas">{lendo ? "Lendo o PDF…" : "Extrair texto da área"}</button>
        </div>

        {lido && (
          <div className="card space-y-2">
            <div className="font-bold">Texto extraído</div>
            {lido.avisos.map((a, i) => <p key={i} className="text-xs text-duvida-texto" role="alert">{a}</p>)}
            <textarea className="input min-h-32 text-sm" value={textoLido} onChange={(e) => setTextoLido(e.target.value)} aria-label="Texto extraído (pode editar)" />
            {lido.opcoes && <ul className="space-y-0.5 text-xs text-suave">{lido.opcoes.map((o) => <li key={o.letra}><b>{o.letra}</b> {o.texto}</li>)}</ul>}
            <p className="text-xs text-suave">Confira com a página ao lado e corrija se precisar.{lido.opcoes ? " As 4 alternativas também serão gravadas." : ""}</p>
            <div className="flex gap-2">
              <button className="btn btn-primary flex-1" disabled={ocupado || (!textoLido.trim() && !lido.opcoes)} onClick={usarTexto}>Usar como texto da questão</button>
              <button className="btn" disabled={ocupado} onClick={() => setLido(null)}>Descartar</button>
            </div>
          </div>
        )}

        <div className="card space-y-2">
          <button className="btn w-full" disabled={!caixas.length || ocupado} onClick={verPrevia}>Ver prévia do recorte</button>
          {previa && /* eslint-disable-next-line @next/next/no-img-element */ <img src={previa} alt="Prévia do recorte" className="max-h-72 w-full rounded border border-linha object-contain" />}
          <button className="btn btn-primary w-full" disabled={!caixas.length || ocupado || p.bloqueada} onClick={() => salvar("questao")}>Salvar como recorte da questão</button>
          <button className="btn w-full" disabled={!caixas.length || ocupado || p.bloqueada} onClick={() => salvar("figura")}>Adicionar como figura da questão</button>
          {p.bloqueada && <p className="text-xs text-erro">Esta questão já foi importada para o site: não dá mais para editar no lote.</p>}
          {msg && <p className={msg.tipo === "ok" ? "text-acerto-texto" : "text-erro"} role="status">{msg.texto}</p>}
          {salvo && <p className="text-xs text-suave">Salvo em <code>{salvo.arquivo}</code>. {p.proximoId ? "Pode seguir para a próxima questão." : ""}</p>}
        </div>

        {p.manual && !p.bloqueada && (
          <div className="card space-y-2">
            <div className="font-bold">Recortou errado?</div>
            <p className="text-xs text-suave">Esta questão foi criada por você, então dá para apagá-la de vez (ela e os recortes). Depois, crie de novo com o número certo.</p>
            <button className="btn w-full !border-erro !text-erro" disabled={ocupado} onClick={apagar}>Apagar esta questão</button>
          </div>
        )}

        {(p.cropAtual || p.figuras.length > 0) && (
          <div className="card space-y-2">
            {p.cropAtual && <><div className="font-bold">Recorte atual da questão</div>{p.cropManual && !p.bloqueada && <button className="btn w-full" disabled={ocupado} onClick={voltarRecorte}>{p.manual ? "Tirar este recorte" : "Voltar ao recorte do extrator"}</button>}{/* eslint-disable-next-line @next/next/no-img-element */}<img src={src(p.loteId, p.cropAtual)} alt="Recorte atual" className="max-h-60 w-full rounded border border-linha object-contain" /></>}
            {p.figuras.length > 0 && <><div className="font-bold">Figuras da questão ({p.figuras.length})</div>
              <div className="flex flex-wrap gap-2">{p.figuras.map((f) => /* eslint-disable-next-line @next/next/no-img-element */ <img key={f} src={src(p.loteId, f)} alt="" className="h-16 rounded border border-linha" />)}</div>
              <p className="text-xs text-suave">Para tirar uma figura, use “Editar” na lista do lote.</p></>}
          </div>
        )}
      </aside>
    </div>
  );
}
