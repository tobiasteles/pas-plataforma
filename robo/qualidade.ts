/**
 * Camada "dados": só LÊ o banco e procura problemas nas próprias questões (o que o extrator pode ter deixado errado).
 * Nunca reprova o site: cada achado vira um aviso com quantas questões, quais provas e exemplos para abrir no admin.
 */
import { sql, type SQL } from "drizzle-orm";
import { db } from "../src/db";
import { BASE } from "./config";
import { tentar } from "./banco";
import { registrar } from "./resultados";

type Linha = Record<string, unknown>;
const consultar = async (c: SQL) => ((await tentar(() => db.execute(c))) as unknown as { rows: Linha[] }).rows;
const DE = sql`from questions q left join contexts c on c.id = q.context_id`;
const FIGURA = "(mapa|figura|gr[áa]fico|charge|tirinha|ilustra[cç][ãa]o|fotografia|imagem)";

const CHECAGENS: { codigo: string; titulo: string; onde: SQL; dica: string }[] = [
  { codigo: "Q1", titulo: "Questões sem gabarito", onde: sql`(q.correct_answer is null or btrim(q.correct_answer) = '')`, dica: "O gabarito só é gravado se, no lote, você clicar em “Aprovar gabarito” antes de importar. Em /admin/lotes abra o lote da prova, aprove o gabarito e importe de novo marcando “Atualizar também as questões que já existem” (isso sobrescreve edições feitas depois no admin, então faça antes de corrigir textos)." },
  { codigo: "Q2", titulo: "Lixo de PDF no texto, como (cid:82)", onde: sql`(q.text like '%(cid:%' or q.options::text like '%(cid:%' or c.text like '%(cid:%')`, dica: "Um símbolo especial do PDF não foi convertido. Corrija o texto na edição da questão ou melhore o extrator." },
  { codigo: "Q3", titulo: "Cabeçalho ou rodapé da prova dentro do enunciado", onde: sql`(q.text ~ 'Subprograma [0-9]{4}' or q.text ~* '(primeira|segunda|terceira) etapa\s*$')`, dica: "Texto do cabeçalho da página colou no fim da questão." },
  { codigo: "Q4", titulo: "Enunciado muito longo (possível texto de apoio colado no item)", onde: sql`(length(q.text) > 1500 and q.item_type <> 'D')`, dica: "Em itens de prova de língua, o texto base do grupo seguinte às vezes vira parte do item anterior." },
  { codigo: "Q5", titulo: "Gabarito incompatível com o tipo do item", onde: sql`(
      (q.item_type = 'A' and q.correct_answer is not null and btrim(q.correct_answer) not in ('C','E'))
   or (q.item_type = 'B' and q.correct_answer is not null and btrim(q.correct_answer) !~ '^[0-9]{3}$')
   or (q.item_type = 'C' and q.correct_answer is not null and q.options is not null and not exists (select 1 from jsonb_array_elements(q.options) o where o->>'letter' = btrim(q.correct_answer))))`, dica: "C/E aceita só C ou E; numérico, três dígitos; múltipla escolha, uma letra que exista nas alternativas." },
  { codigo: "Q6", titulo: "Múltipla escolha sem alternativas", onde: sql`(q.item_type = 'C' and (q.options is null or jsonb_array_length(q.options) < 2))`, dica: "As alternativas não foram extraídas; o aluno não consegue responder." },
  { codigo: "Q7", titulo: "O texto fala de mapa/figura/gráfico, mas a questão não tem imagem", onde: sql`((q.text ~* ${FIGURA} or coalesce(c.text, '') ~* ${FIGURA})
      and jsonb_array_length(q.images) = 0 and q.crop_image is null and coalesce(jsonb_array_length(c.images), 0) = 0)`, dica: "Pode ser uma figura que o extrator não pegou (ou só uma menção solta ao texto). Confira os exemplos." },
];

export async function rodarQualidade() {
  console.log("\nDados — procurando problemas nas questões (só leitura)");
  const [{ n: total }] = (await consultar(sql`select count(*)::int as n from questions`)) as { n: number }[];
  const [{ n: provas }] = (await consultar(sql`select count(distinct exam_label)::int as n from questions`)) as { n: number }[];
  if (!total) { registrar({ codigo: "Q0", camada: "dados", titulo: "Banco de questões", estado: "pulado", detalhe: "o banco não tem questões" }); return; }
  registrar({ codigo: "Q0", camada: "dados", titulo: "Banco de questões lido", estado: "ok", detalhe: `${total} questões em ${provas} provas` });

  for (const ch of CHECAGENS) {
    try {
      const [{ n }] = (await consultar(sql`select count(*)::int as n ${DE} where ${ch.onde}`)) as { n: number }[];
      if (!n) { registrar({ codigo: ch.codigo, camada: "dados", titulo: ch.titulo, estado: "ok", detalhe: "nenhuma" }); continue; }
      const porProva = (await consultar(sql`select q.exam_label as prova, count(*)::int as n ${DE} where ${ch.onde} group by 1 order by n desc, 1 limit 6`)) as { prova: string; n: number }[];
      const ex = (await consultar(sql`select q.id as id ${DE} where ${ch.onde} order by random() limit 4`)) as { id: string }[];
      registrar({
        codigo: ch.codigo, camada: "dados", titulo: ch.titulo, estado: "aviso",
        detalhe: `${n} de ${total} questões (${((100 * n) / total).toFixed(1)}%). Provas mais afetadas: ${porProva.map((p) => `${p.prova} (${p.n})`).join("; ")}. Exemplos para abrir em /admin/questoes/ID: ${ex.map((e) => e.id).join(", ")}. ${ch.dica}`,
      });
    } catch (e) { registrar({ codigo: ch.codigo, camada: "dados", titulo: ch.titulo, estado: "pulado", detalhe: `a consulta falhou: ${e instanceof Error ? e.message : e}` }); }
  }

  // Q8: as figuras citadas pelas questões realmente abrem? (amostra de até 150 nomes)
  try {
    const nomes = (await consultar(sql`
      select nome from (
        select jsonb_array_elements_text(images) as nome from questions
        union select jsonb_array_elements_text(images) from contexts
        union select crop_image from questions where crop_image is not null
      ) t where nome is not null order by random() limit 150`)) as { nome: string }[];
    if (!nomes.length) { registrar({ codigo: "Q8", camada: "dados", titulo: "Figuras citadas pelas questões abrem", estado: "pulado", detalhe: "nenhuma questão tem figura" }); return; }
    const quebradas: string[] = [];
    for (let i = 0; i < nomes.length; i += 6) {
      await Promise.all(nomes.slice(i, i + 6).map(async ({ nome }) => {
        const n = nome.replace(/^\/+/, "").replace(/^api\/img\//, "");
        try { const r = await fetch(`${BASE}/api/img/${encodeURIComponent(n)}`, { signal: AbortSignal.timeout(30_000) }); await r.arrayBuffer(); if (r.status !== 200 || !/image/.test(r.headers.get("content-type") ?? "")) quebradas.push(`${n} (${r.status})`); }
        catch { quebradas.push(`${n} (sem resposta)`); }
      }));
    }
    registrar({ codigo: "Q8", camada: "dados", titulo: "Figuras citadas pelas questões abrem", estado: quebradas.length ? "aviso" : "ok",
      detalhe: quebradas.length ? `${quebradas.length} de ${nomes.length} figuras sorteadas não abrem: ${quebradas.slice(0, 5).join(", ")}. A figura citada não existe no armazenamento (R2/banco).` : `${nomes.length} figuras sorteadas conferidas` });
  } catch (e) { registrar({ codigo: "Q8", camada: "dados", titulo: "Figuras citadas pelas questões abrem", estado: "pulado", detalhe: `a consulta falhou: ${e instanceof Error ? e.message : e}` }); }
}
