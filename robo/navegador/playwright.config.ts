import path from "node:path";
import { defineConfig } from "@playwright/test";
import { BASE, PASTA_RELATORIO, RUN } from "../config";

// ROBO_CHROMIUM: caminho de um Chrome já instalado (opcional). Sem ele, usa o que `npx playwright install chromium` baixou.
const exe = process.env.ROBO_CHROMIUM;
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts/,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 30_000 }, // o modo dev compila cada página na primeira visita; com o site publicado tudo é bem mais rápido
  outputDir: path.join(PASTA_RELATORIO, `capturas-${RUN}`),
  reporter: [["list"], [path.join(__dirname, "reporter.ts")]],
  use: {
    baseURL: BASE,
    screenshot: "only-on-failure",
    locale: "pt-BR",
    acceptDownloads: true,
    launchOptions: exe ? { executablePath: exe, args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage"] } : {},
  },
});
