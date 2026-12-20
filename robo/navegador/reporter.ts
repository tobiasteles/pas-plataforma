import type { Reporter, TestCase, TestResult } from "@playwright/test/reporter";
import { registrar } from "../resultados";

/** Converte cada teste do navegador em um resultado do relatório. O código vem do título: "[C1] ...". */
export default class ReporterRobo implements Reporter {
  onTestEnd(test: TestCase, result: TestResult) {
    const m = /^\[([A-Z]+\d+[a-z]?)\]\s*(.*)$/.exec(test.title);
    const prints = result.attachments.filter((a) => a.name === "screenshot" && a.path).map((a) => a.path).join(" ");
    registrar({
      codigo: m?.[1] ?? "N?", camada: "navegador", titulo: m?.[2] ?? test.title,
      estado: result.status === "passed" ? "ok" : result.status === "skipped" ? "pulado" : "falhou",
      detalhe: result.status === "passed" ? undefined : `${(result.error?.message ?? result.status).replace(/\u001b\[[0-9;]*m/g, "").split("Browser logs:")[0].trim()}${prints ? `\nprint: ${prints}` : ""}`,
      ms: result.duration,
    });
  }
}
