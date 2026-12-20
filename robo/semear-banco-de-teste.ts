/**
 * Cria algumas provas/questões de EXEMPLO em um banco NOVO e vazio (ex.: uma branch de testes do Neon).
 *   npx tsx robo/semear-banco-de-teste.ts --sim
 * Recusa rodar se o banco já tem questões (para nunca misturar com o seu banco de verdade).
 */
import sharp from "sharp";
import { count } from "drizzle-orm";
import { db, schema as s } from "../src/db";
import { hostBanco, temFlag } from "./config";

(async () => {
  const [{ n }] = await db.select({ n: count() }).from(s.questions);
  if (n > 0) { console.log(`O banco (${hostBanco()}) já tem ${n} questões. Nada foi feito.`); process.exit(0); }
  if (!temFlag("--sim")) { console.log(`Vai criar questões de exemplo em ${hostBanco()}. Rode de novo com --sim para confirmar.`); process.exit(0); }
  const png = await sharp({ create: { width: 360, height: 200, channels: 3, background: "#2f6f5e" } }).png().toBuffer();
  await db.insert(s.storedImages).values({ name: "robo-fig.png", data: png.toString("base64"), mime: "image/png" });
  const [mat, fis] = await db.insert(s.subjects).values([{ name: "Matemática", slug: "matematica" }, { name: "Física", slug: "fisica" }]).returning();
  for (const [ano, etapa] of [[2005, "PAS1"], [2006, "PAS2"]] as const) {
    const nome = `${etapa.replace("PAS", "PAS ")} – Edital ${ano}`;
    const [ex] = await db.insert(s.exams).values({ name: nome, year: ano, stage: etapa }).returning();
    await db.insert(s.contexts).values({ id: `ROBO-${ano}-c1`, text: `Texto de apoio de exemplo ${ano}: a energia cinética depende da massa e da velocidade.`, images: ["api/img/robo-fig.png"] });
    const base = { year: ano, stage: etapa, examLabel: nome, examId: ex.id, source: "manual" as const, gabaritoStatus: "definitivo" };
    const rows = [
      { number: 1, itemType: "A" as const, text: "A energia cinética de um corpo depende apenas da massa dele.", correctAnswer: "E", contextId: `ROBO-${ano}-c1` },
      { number: 2, itemType: "A" as const, text: "A unidade de energia no SI é o joule.", correctAnswer: "C", contextId: `ROBO-${ano}-c1` },
      { number: 3, itemType: "B" as const, text: "Calcule 12 + 30 e informe o resultado com três algarismos.", correctAnswer: "042" },
      { number: 4, itemType: "C" as const, text: "Qual é a raiz quadrada de 81?", options: [{ letter: "A", text: "7" }, { letter: "B", text: "8" }, { letter: "C", text: "9" }, { letter: "D", text: "10" }], correctAnswer: "C", images: ["api/img/robo-fig.png"] },
      { number: 5, itemType: "C" as const, text: "Qual grandeza mede a rapidez com que a velocidade muda?", options: [{ letter: "A", text: "Aceleração" }, { letter: "B", text: "Força" }, { letter: "C", text: "Potência" }], correctAnswer: "A" },
      { number: 6, itemType: "D" as const, text: "Explique, com suas palavras, o que é a conservação da energia mecânica.", correctAnswer: "Espelho: a energia mecânica total se conserva na ausência de forças dissipativas." },
    ];
    for (const r of rows) {
      const id = `ROBO-${etapa}-${ano}-q${r.number}`;
      await db.insert(s.questions).values({ id, ...base, ...r });
      await db.insert(s.questionSubjects).values({ questionId: id, subjectId: r.itemType === "B" || r.number === 4 ? mat.id : fis.id });
    }
  }
  console.log("Pronto: 2 provas de exemplo (12 questões) criadas.");
  process.exit(0);
})();
