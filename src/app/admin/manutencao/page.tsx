import Link from "next/link";
import { requireAdmin } from "@/lib/auth";
import { CARENCIA_DIAS, formatarBytes } from "@/lib/faxina";
import { diagnosticar, type Diagnostico } from "@/lib/manutencao";
import { apagarImagensOrfas, apagarLotesVazios, apagarManuaisOrfaos, apagarTextosBaseOrfaos, atualizarListaDeProvas } from "@/actions/manutencao";
import { AvisoTrabalhando, BotaoEnvio } from "@/components/BotaoEnvio";

export const dynamic = "force-dynamic";

const soma = (l: { tamanho: number }[]) => l.reduce((t, x) => t + x.tamanho, 0);

function Faxina({ titulo, texto, acao, rotulo, confirmar, vazio }: { titulo: string; texto: React.ReactNode; acao: () => Promise<void>; rotulo: string; confirmar: string; vazio: boolean }) {
  return (
    <form action={acao} className="card space-y-2 text-sm">
      <div className="font-bold">{titulo}</div>
      <div className="text-suave">{texto}</div>
      <div className="flex flex-wrap items-center gap-3">
        <BotaoEnvio className="btn !border-red-300 !text-red-800" disabled={vazio} confirmar={confirmar}>{rotulo}</BotaoEnvio>
        <AvisoTrabalhando />
      </div>
    </form>
  );
}

export default async function Manutencao({ searchParams }: { searchParams: Promise<{ analisar?: string; msg?: string; erro?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  let d: Diagnostico | null = null, falha: string | null = null;
  if (sp.analisar) { try { d = await diagnosticar(); } catch (e) { falha = e instanceof Error ? e.message : "Não consegui analisar."; } }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h1 className="text-2xl font-bold">Manutenção</h1>
        <Link href="/admin" className="text-sm text-suave underline">voltar ao admin</Link>
      </div>
      {sp.msg && <p className="card text-sm text-green-800">{sp.msg}</p>}
      {sp.erro && <p className="card text-sm text-red-700">{sp.erro}</p>}
      {falha && <p className="card text-sm text-red-700">{falha}</p>}

      <form className="card flex flex-wrap items-center gap-3 text-sm">
        <input type="hidden" name="analisar" value="1" />
        <p className="flex-1 text-suave">Primeiro a análise: ela só <b>olha</b>, não apaga nada. Cada faxina abaixo pede a sua confirmação, refaz a conta na hora de apagar e nunca mexe no que ainda é usado nem no que tem menos de {CARENCIA_DIAS} dias.</p>
        <BotaoEnvio className="btn btn-primary">{d ? "Analisar de novo" : "Analisar agora"}</BotaoEnvio>
        <AvisoTrabalhando />
      </form>

      {d && (
        <>
          <div className="card space-y-1 text-sm">
            <div className="font-bold">Saúde do banco</div>
            <p>{d.saude.questoes} questões · <b>{d.saude.semGabarito}</b> sem gabarito (fora as discursivas) · <b>{d.saude.semDisciplina}</b> sem disciplina · <b>{d.saude.paraRevisar}</b> marcadas para revisar</p>
            <p className="text-suave">Imagens: {d.figuras.referenciadas} em uso · {d.figuras.r2} no R2{d.r2Ativo ? "" : " (R2 não configurado)"} · {d.figuras.postgres} no Postgres</p>
          </div>

          <div className="card space-y-2 text-sm">
            <div className="font-bold">Figuras quebradas</div>
            {d.quebradas === null && <p className="text-orange-800">Não deu para conferir: {d.r2Erro}</p>}
            {d.quebradas?.length === 0 && <p className="text-green-800">Nenhuma. Toda figura usada por uma questão existe.</p>}
            {d.quebradas && d.quebradas.length > 0 && (
              <>
                <p className="text-red-700">{d.quebradas.length} figura(s) são usadas por questões, mas o arquivo não existe (nem no R2 nem no Postgres). A questão aparece com a figura quebrada. Reimporte a prova com “Atualizar também as questões que já existem”.</p>
                <ul className="max-h-60 space-y-0.5 overflow-auto text-xs">
                  {d.quebradas.slice(0, 30).map((q) => <li key={q.nome}><code>{q.nome}</code> <span className="text-suave">← {q.onde.slice(0, 3).join(", ")}{q.onde.length > 3 ? ` e mais ${q.onde.length - 3}` : ""}</span></li>)}
                </ul>
                {d.quebradas.length > 30 && <p className="text-xs text-suave">…e mais {d.quebradas.length - 30}.</p>}
              </>
            )}
          </div>

          {d.suspeito && <p className="card text-sm text-red-700">Nenhuma questão aparece usando imagens, mas há imagens guardadas. Isso parece um erro de leitura, então a faxina de imagens está bloqueada.</p>}
          <Faxina titulo="Imagens que ninguém usa" vazio={d.suspeito || (d.orfasR2.length + d.orfasPg.length === 0)}
            texto={<>R2: <b>{d.orfasR2.length}</b> ({formatarBytes(soma(d.orfasR2))}) · Postgres: <b>{d.orfasPg.length}</b> ({formatarBytes(soma(d.orfasPg))}). Sobras de questões apagadas ou de importações refeitas. Só entram as com mais de {CARENCIA_DIAS} dias.{d.r2Erro ? <span className="text-orange-800"> O R2 não respondeu: {d.r2Erro}</span> : null}</>}
            acao={apagarImagensOrfas} rotulo="Apagar imagens sem uso" confirmar={`Apagar ${d.orfasR2.length + d.orfasPg.length} imagem(ns) que nenhuma questão usa? Não dá para desfazer.`} />

          <Faxina titulo="Textos-base sem questão" vazio={d.contextosOrfaos === 0}
            texto={<><b>{d.contextosOrfaos}</b> texto(s)-base que nenhuma questão usa mais.</>}
            acao={apagarTextosBaseOrfaos} rotulo="Apagar textos-base sem questão" confirmar={`Apagar ${d.contextosOrfaos} texto(s)-base sem questão?`} />

          <Faxina titulo="Lotes vazios" vazio={d.lotesVazios === 0}
            texto={<><b>{d.lotesVazios}</b> lote(s) sem nenhuma questão (sobras de um envio que não deu certo).</>}
            acao={apagarLotesVazios} rotulo="Apagar lotes vazios" confirmar={`Apagar ${d.lotesVazios} lote(s) vazio(s)?`} />

          <Faxina titulo="Recortes soltos nas pastas manuais/" vazio={d.manuais.length === 0}
            texto={!d.manuaisDisponivel ? <>Não achei as pastas dos lotes neste computador (isso só funciona onde está a pasta SAIDA do extrator).</>
              : d.manuais.length === 0 ? <>Nenhum. Todo recorte manual em disco ainda é usado por uma questão.</>
              : <>{d.manuais.reduce((t, m) => t + m.arquivos, 0)} arquivo(s), {formatarBytes(d.manuais.reduce((t, m) => t + m.bytes, 0))}, em {d.manuais.length} lote(s): {d.manuais.map((m) => `${m.lote} (${m.arquivos})`).join(", ")}. São recortes que você refez, trocou ou de questões que apagou.</>}
            acao={apagarManuaisOrfaos} rotulo="Apagar recortes soltos" confirmar="Apagar os recortes manuais que nenhuma questão do lote usa mais? Esses arquivos ficam só no seu computador e não dá para desfazer." />
        </>
      )}

      <form action={atualizarListaDeProvas} className="card flex flex-wrap items-center gap-3 text-sm">
        <div className="min-w-0 flex-1"><div className="font-bold">Recalcular a lista de provas</div><div className="text-suave">Refaz a lista de provas e as contagens do site a partir das questões. Seguro; use se alguma prova aparecer errada.</div></div>
        <BotaoEnvio>Recalcular</BotaoEnvio>
      </form>
    </div>
  );
}
