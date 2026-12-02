/**
 * Fala com o serviço HTTP do extrator (extrator/app.py). Regras:
 * - EXTRATOR_URL no próprio computador (127.0.0.1/localhost): a chave é opcional.
 * - EXTRATOR_URL em outro endereço: EXTRATOR_KEY é OBRIGATÓRIA e o endereço precisa ser https (a chave viaja no cabeçalho).
 */
export type ConfigExtrator = { base: string; chave: string | null } | { erro: string };

const LOCAL = /^https?:\/\/(localhost|127(\.\d{1,3}){3}|\[::1\])(:\d+)?(\/|$)/i;

export function avaliarExtrator(url: string | undefined, chave: string | undefined): ConfigExtrator {
  const base = url?.trim().replace(/\/+$/, "");
  if (!base) return { erro: "EXTRATOR_URL não configurada no .env.local (veja o README: serviço do extrator)." };
  if (!/^https?:\/\//i.test(base)) return { erro: "EXTRATOR_URL precisa começar com http:// ou https://." };
  const k = chave?.trim() || null;
  if (!LOCAL.test(base)) {
    if (!k) return { erro: "O extrator está em outro endereço, mas falta a EXTRATOR_KEY no .env.local (e a mesma no serviço). Sem chave ele recusa pedidos de fora." };
    if (!/^https:\/\//i.test(base)) return { erro: "Para um extrator fora do seu computador use https:// na EXTRATOR_URL: a chave viaja no cabeçalho e não pode ir em texto aberto." };
  }
  return { base, chave: k };
}

/** Texto amigável para o que o extrator respondeu. */
export function mensagemDoStatus(status: number, detalhe: string | null): string {
  if (status === 401) return "O extrator recusou a chave: a EXTRATOR_KEY do site é diferente da do serviço.";
  if (status === 403) return detalhe ?? "O extrator recusou o pedido (403). Defina a mesma EXTRATOR_KEY no site e no serviço.";
  if (status === 413) return detalhe ?? "O arquivo é grande demais para o extrator.";
  if (status === 503) return detalhe ?? "O extrator está ocupado. Tente de novo em instantes.";
  return detalhe ?? `O extrator respondeu erro ${status}.`;
}

export type RespostaExtrator = { ok: true; dados: unknown } | { ok: false; erro: string };

export async function chamarExtrator(caminho: "/extrair" | "/gabarito", body: FormData, timeoutMs: number): Promise<RespostaExtrator> {
  const cfg = avaliarExtrator(process.env.EXTRATOR_URL, process.env.EXTRATOR_KEY);
  if ("erro" in cfg) return { ok: false, erro: cfg.erro };
  try {
    const r = await fetch(`${cfg.base}${caminho}`, { method: "POST", body, headers: cfg.chave ? { "x-api-key": cfg.chave } : {}, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) {
      const det = (await r.json().catch(() => null))?.detail;
      return { ok: false, erro: mensagemDoStatus(r.status, typeof det === "string" ? det : null) };
    }
    return { ok: true, dados: await r.json() };
  } catch (e) {
    const m = e instanceof Error ? e.message : "";
    const causa = e instanceof Error ? (e.cause as { code?: string } | undefined)?.code : undefined;
    if (e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError")) return { ok: false, erro: "O extrator demorou demais para responder." };
    if (m === "fetch failed" || causa === "ECONNREFUSED" || causa === "ECONNRESET")
      return { ok: false, erro: `Não consegui falar com o extrator em ${cfg.base}. Ele está rodando (python -m uvicorn app:app --host 127.0.0.1 --port 8001)? No Windows, use http://127.0.0.1:8001 no .env.local em vez de localhost.` };
    return { ok: false, erro: m || "Falha ao falar com o extrator." };
  }
}
