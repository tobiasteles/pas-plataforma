"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { formatarBytes } from "@/lib/faxina";
import { faxinaImagens, faxinaLotesVazios, faxinaManuais, faxinaTextosBase, recalcularProvas } from "@/lib/manutencao";

/** Roda uma faxina, volta para a página de manutenção com o resultado (ou o motivo de não ter apagado nada). */
async function rodar(fn: () => Promise<string>) {
  await requireAdmin();
  let msg = "", erro = "";
  try { msg = await fn(); } catch (e) { erro = e instanceof Error ? e.message : "Falhou."; }
  revalidatePath("/admin/manutencao");
  const q = new URLSearchParams();
  if (msg) q.set("msg", msg);
  if (erro) q.set("erro", erro);
  redirect(`/admin/manutencao?${q}`);
}

export async function apagarImagensOrfas() {
  await rodar(async () => { const r = await faxinaImagens(); return `Apaguei ${r.r2} imagem(ns) do R2 e ${r.pg} do Postgres (${formatarBytes(r.bytes)}).`; });
}
export async function apagarManuaisOrfaos() {
  await rodar(async () => { const r = await faxinaManuais(); return `Apaguei ${r.arquivos} recorte(s) soltos das pastas manuais/ (${formatarBytes(r.bytes)}).`; });
}
export async function apagarTextosBaseOrfaos() {
  await rodar(async () => { const r = await faxinaTextosBase(); return `Apaguei ${r.n} texto(s)-base que nenhuma questão usava.`; });
}
export async function apagarLotesVazios() {
  await rodar(async () => { const r = await faxinaLotesVazios(); return `Apaguei ${r.n} lote(s) sem nenhuma questão.`; });
}
export async function atualizarListaDeProvas() {
  await rodar(async () => { await recalcularProvas(); return "Lista de provas recalculada."; });
}
