"use client";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import QuestionCard, { type Answer } from "./QuestionCard";
import { finalizarSimulado, salvarRascunho } from "@/actions/simulados";
import type { QuestionView } from "@/lib/queries";
import { decorridoSegundos, estadoDoCartao, relogio, restanteSegundos, resumoCartao, somarTempo, type EstadoCartao, type Rascunho } from "@/lib/simulado";

type Props = {
  simuladoId: number; questions: QuestionView[];
  iniciadoEm: string;      // hora OFICIAL de início (do servidor)
  agoraServidor: string;   // hora do servidor ao abrir a página (corrige relógio errado no aparelho)
  limiteMin: number | null; rascunho: Rascunho | null;
};

const ROTULO: Record<EstadoCartao, string> = { respondida: "respondido", duvida: "respondido com dúvida", branco: "em branco" };
const SIMBOLO: Record<EstadoCartao, string> = { respondida: "✓", duvida: "?", branco: "–" };
const COR: Record<EstadoCartao, string> = { respondida: "btn-primary", duvida: "!bg-duvida-fundo !text-duvida-texto", branco: "" };

/** O relógio fica num componente à parte: se ficasse no corredor, as 120 questões seriam redesenhadas a cada segundo. */
function Relogio({ iniciadoEm, agoraServidor, limiteMin, aoEsgotar }: { iniciadoEm: string; agoraServidor: string; limiteMin: number | null; aoEsgotar: () => void }) {
  const deslocamento = useRef(Date.parse(agoraServidor) - Date.now());
  const [agora, setAgora] = useState(() => Date.parse(agoraServidor));
  const [aviso, setAviso] = useState("");
  const avisados = useRef(new Set<number>());
  const esgotou = useRef(aoEsgotar);
  esgotou.current = aoEsgotar;
  useEffect(() => { const i = setInterval(() => setAgora(Date.now() + deslocamento.current), 1000); return () => clearInterval(i); }, []);
  const restante = restanteSegundos(iniciadoEm, limiteMin, agora);
  useEffect(() => {
    if (restante === null) return;
    if (restante <= 600 && restante > 60 && !avisados.current.has(600)) { avisados.current.add(600); setAviso("Faltam 10 minutos."); }
    if (restante <= 60 && restante > 0 && !avisados.current.has(60)) { avisados.current.add(60); setAviso("Falta 1 minuto."); }
    if (restante === 0 && !avisados.current.has(0)) { avisados.current.add(0); setAviso("O tempo acabou. Enviando suas respostas."); esgotou.current(); }
  }, [restante]);
  const urgente = restante !== null && restante <= 600;
  return (
    <div className="flex items-baseline gap-2">
      <span className="text-xs text-suave">{restante === null ? "Tempo" : "Restam"}</span>
      <span role="timer" aria-live="off" className={`font-mono text-lg font-bold ${urgente ? "text-erro" : ""}`}>{relogio(restante ?? decorridoSegundos(iniciadoEm, agora))}</span>
      <span role="status" className={`text-sm font-bold ${restante === 0 ? "text-erro" : "text-duvida-texto"}`}>{aviso}</span>
    </div>
  );
}

/** Modo prova Cebraspe: Certo/Errado/Branco, relógio oficial, cartão-resposta, rascunho salvo sozinho; correção só no servidor. */
export default function SimuladoRunner({ simuladoId, questions, iniciadoEm, agoraServidor, limiteMin, rascunho }: Props) {
  const ids = useMemo(() => questions.map((q) => q.id), [questions]);
  const [ans, setAns] = useState<Record<string, Answer>>(() => Object.fromEntries(Object.entries(rascunho?.respostas ?? {}).map(([k, v]) => [k, { answer: v.answer, status: v.status }])));
  const [tempos, setTempos] = useState<Record<string, number>>(() => rascunho?.tempos ?? {});
  const [salvo, setSalvo] = useState<"nada" | "salvando" | "ok" | "erro">("nada");
  const [pending, go] = useTransition();
  const ultimo = useRef(rascunho?.ultimo ?? 0);
  const deslocamento = useRef(Date.parse(agoraServidor) - Date.now());
  const inicio = Date.parse(iniciadoEm);
  const enviado = useRef(false);
  const ultimoEstado = useRef({ ans, tempos });
  ultimoEstado.current = { ans, tempos };

  const resumo = resumoCartao(ids, ans);
  const feitas = resumo.respondida + resumo.duvida;

  function mudar(id: string, a: Answer) {
    const seg = Math.max(0, Math.floor((Date.now() + deslocamento.current - inicio) / 1000));
    const antes = ultimo.current;
    ultimo.current = Math.max(antes, seg);
    setTempos((p) => somarTempo(p, antes, id, seg).tempos);
    setAns((p) => ({ ...p, [id]: a }));
  }

  // rascunho: guarda as respostas 1,5 s depois da última mudança
  const primeira = useRef(true);
  useEffect(() => {
    if (primeira.current) { primeira.current = false; return; }
    setSalvo("salvando");
    const t = setTimeout(async () => {
      try { const r = await salvarRascunho(simuladoId, { respostas: ans, tempos, ultimo: ultimo.current }); setSalvo(r.ok ? "ok" : "erro"); } catch { setSalvo("erro"); }
    }, 1500);
    return () => clearTimeout(t);
  }, [ans, tempos, simuladoId]);

  function enviar(automatico: boolean) {
    if (enviado.current) return;
    if (!automatico && !confirm(`Finalizar? ${feitas} de ${questions.length} respondidas; o restante conta como branco.`)) return;
    enviado.current = true;
    const { ans: a, tempos: t } = ultimoEstado.current;
    go(() => finalizarSimulado({ simuladoId, answers: questions.map((q) => ({ questionId: q.id, answer: a[q.id]?.answer ?? null, status: a[q.id]?.status ?? "branco", timeSpentSec: t[q.id] ?? 0 })) }));
  }

  function irPara(id: string) {
    const el = document.getElementById(`item-${id}`);
    el?.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    el?.focus({ preventScroll: true });
  }

  return (
    <div className="space-y-4">
      <div className="sticky top-0 z-10 space-y-2 rounded-xl border border-linha bg-papel/95 p-3 backdrop-blur">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Relogio iniciadoEm={iniciadoEm} agoraServidor={agoraServidor} limiteMin={limiteMin} aoEsgotar={() => enviar(true)} />
          <span className="text-sm text-suave">{feitas}/{questions.length} respondidas</span>
          <span className="text-xs text-suave" role="status">
            {salvo === "salvando" ? "Salvando…" : salvo === "ok" ? "Respostas salvas" : salvo === "erro" ? "Não consegui salvar (sem internet?). Suas respostas continuam aqui." : ""}
          </span>
          <button className="btn btn-primary ml-auto" disabled={pending} onClick={() => enviar(false)}>{pending ? "Corrigindo…" : "Finalizar e ver escore"}</button>
        </div>
        <details>
          <summary className="cursor-pointer text-sm font-bold">Cartão-resposta <span className="font-normal text-suave">({resumo.respondida} respondidas · {resumo.duvida} com dúvida · {resumo.branco} em branco)</span></summary>
          <ol className="mt-2 flex flex-wrap gap-1.5" aria-label="Itens da prova">
            {questions.map((q) => {
              const e = estadoDoCartao(ans[q.id]);
              return (
                <li key={q.id}>
                  <button type="button" onClick={() => irPara(q.id)} aria-label={`Item ${q.number}${q.language ? ` ${q.language}` : ""}: ${ROTULO[e]}`} className={`btn !min-w-[2.75rem] ${COR[e]}`}>
                    {q.number}<span aria-hidden="true" className="ml-0.5 text-xs">{SIMBOLO[e]}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="mt-2 text-xs text-suave">✓ respondido · ? com dúvida · – em branco</p>
        </details>
      </div>
      {questions.map((q) => (
        <div key={q.id} id={`item-${q.id}`} tabIndex={-1} className="scroll-mt-40 focus:outline-none">
          <QuestionCard q={q} mode="prova" value={ans[q.id] ?? { answer: null, status: "certeza" }} onChange={(a) => mudar(q.id, a)} />
        </div>
      ))}
    </div>
  );
}
