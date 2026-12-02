# PROGRESSO — PAS·Questões (reforma do extrator e do site)

## Regras do jogo (combinadas com o Tobias)
- PDFs originais são a fonte da verdade; o banco atual será apagado e refeito.
- Extrator/gabarito funcionam SEM IA e SEM internet. IA = botão opcional, 1 questão por vez, desligada por padrão (LLM_REFINAR=0).
- Nada entra no site público sem preview + aprovação. Editor manual de recorte é o plano B.
- Trabalhar por etapas; parar ao fim de cada uma e esperar "pode seguir". Respostas curtas, em português simples.
- Discursivas (tipo D) sem resposta fixa: `gabarito_obs = "sem gabarito (discursiva)"`, não contam como falta.

## Etapas
- [x] 0 — chaves expostas (REVOGAR!), .gitignore, plano, diagnóstico confirmado
- [x] 1 — extrator por geometria + classificação v1 + CLI + testes (este arquivo descreve)
- [x] 2 — gabarito integrado (`gabarito_geo.py`; testado em 2008/2015/2023: 140/140 lidos, 0 conflitos)
- [x] 3 — preview e aprovação no admin: /admin/lotes (lotes em tabelas de rascunho; só vira público no "importar aprovadas")
- [x] 4 — editor manual de recorte: /admin/lotes/[id]/recorte/[item] (desenhar áreas sobre a página do PDF → recorte da questão ou figura)
- [ ] 5 — banco/infra, em partes:
  - [x] 5a — imagens fora do Postgres (Cloudflare R2) + correção do formato das figuras importadas por lote
  - [~] 5b — busca por texto (código pronto; falta colar `drizzle/0002_busca.sql` no Neon e testar em /questoes)  ·  [~] 5c — importação em lote (código pronto; falta testar com várias provas de verdade)  ·  [~] 5d — endpoint protegido do extrator (código pronto; falta testar o serviço com o FastAPI de verdade)  ·  [~] 5e — faxina e manutenção (código pronto; falta rodar a análise no seu banco e no R2 de verdade)
- [ ] 6 — site (filtros, páginas públicas, celular, acessibilidade, estudo)
- [ ] 7 — modelo local de disciplinas treinável + login/segurança + IA por botão + docs

## Comandos úteis (pasta extrator/)
- `python processar_pasta.py PASTA_PDFS SAIDA [--sem-imagens]` → prova.json, imagens/, recortes/, relatorio.md/json; sai com código 1 se as metas falharem
- `python -m unittest discover -s tests -v` → 9 testes (sem rede, sem IA)
- `pip install -r requirements.txt` (pdfplumber, Pillow, ...)

## Arquivos principais (Etapa 1)
- `extrair_geo.py` — extrator novo (colunas → blocos por linhas finas → itens por número sequencial → texto-base, figuras, recortes, tipo)
- `ids.py` — ÚNICO padrão de ids/nomes: `pas3-2023-q042`, `pas3-2023-ing-q003` (ano = ano de APLICAÇÃO)
- `classificar_v2.py` + `disciplinas.json` (léxico editável) — disciplina com confiança/motivo/sugestões
- `relatorio.py`, `processar_pasta.py`; testes em `tests/` (golden de 3 provas + disciplinas)
- Antigos ainda no repo (não mais usados pelo fluxo novo): `extrair.py` (só helpers), `classificar.py`, `corrigir_json.py`, `refinar.py` (remover instrução de misturar texto-base: Etapa 7)

## Decisões / aprendizados
- PAS3 tem 140 itens: 3 línguas × 10 + itens 11–120. Os 3 PDFs de amostra (2008, 2015, 2023): 140/140 em todos.
- Item número só vale se for o próximo da sequência, estiver na margem da coluna e não for "106 e 107 ..." (continuação de frase).
- Blocos = separados por linhas finas ≥ 225 pt; no topo de coluna sem linha, decide por pontuação/figura.
- Símbolos matemáticos saem como "(cid:N)" no texto → questão marcada `revisar`; o recorte em imagem é a rede de segurança.
- Gabaritos 2015 são PRELIMINARES (caderno Salgado); 2008 e 2023 definitivos; X/"anular" = anulado; B vira número (ex.: 742); D = discursiva.
- PDFs sem texto (capas) só geram aviso; OCR de verdade ainda NÃO implementado (Tesseract sem idioma `por` no ambiente).

## Etapa 1b (provas reais do Tobias, 10 PDFs: PAS3 2008/09/10/13/14/15/16/19(=Subprograma 2017)/23 + PAS1 2013)
- Todas dão o nº certo de itens: PAS3 = 140 (2009 e 2010 = 150, parte II vai até o 130); PAS1 2013 = 120.
- Corrigido: nº de item como (cid:N) (1–9 = cid 2–10, 0 = cid 11); calha entre colunas calculada por página; faixa de língua em IMAGEM
  (língua detectada pelo texto); item 10 de língua que vem antes dos itens 6–9; imagem fatiada em tiras de 1 pt; capa de instruções;
  ids com variante `-p1/-p2`; recorte limitado a 16000 px; diagnosticar.py.
- Ainda sem provas escaneadas de verdade para testar OCR; PAS1/PAS2 antigos (2005–2011) não foram reenviados.

## Etapa 2 (gabarito)
- `gabarito_geo.py` lê a grade PELA POSIÇÃO (cada caractere vai para a célula do item mais próxima em x). Casa por (língua, número); idiomas pela ordem da legenda/rótulos.
- Guarda status (preliminar/definitivo), caderno, anulado (X/"anular"), discursiva ("tipo D" → `gabarito_obs`), numérico em 3 dígitos ("054").
- Confere o tipo da questão com o gabarito (numérico ⇒ tipo B, letra A/B/D ⇒ tipo C, "tipo D" ⇒ discursiva) e corrige quando inequívoco.
- `processar_pasta.py` procura `...-gabarito-...pdf` ao lado de cada `...-prova-...pdf`; gera `gabarito.json` e `gabarito_preview.md`; falha se < 90% com gabarito.

## Rodada com a biblioteca inteira do Tobias (66 PDFs de prova)
- 36 provas completas + gabarito >= 90% (~4.770 questões, ~83% do total extraído); 11 conflitos nelas.
- Pendentes: 2011 (0–1 itens nas 3 etapas), 2017 (PAS1 54, PAS2 29, PAS3 86 itens, tudo marcado revisar), PAS2 2009 (28), PAS1 2005 (15),
  PAS2 2014 (gabarito 84%), provas _p1/_p2 de 2020/2021/2025 (p2 agora começa no item 11; falta conferir com os PDFs reais).
- Para diagnosticar: `python diagnosticar.py ARQUIVO.pdf` (prova) e `python gabarito_geo.py ARQUIVO.pdf` (gabarito).

## Etapa 3 (preview e aprovação)
- Tabelas `import_batches`, `import_items`, `import_contexts` (rascunho, jsonb) + colunas novas em `questions` (source, confidence, gabarito_status, crop_image, batch_id, reviewed_at/by). Aplicar com `npm run db:push` (ou `drizzle/0001_lotes_importacao.sql`).
- Fluxo: extrator grava `extrator/SAIDA/<prova>/` → admin cria o lote lendo essa pasta → revisa (filtros, edição, disciplina em lote, atalhos) → aprova → "Importar aprovadas".
- Reenviar um lote NÃO sobrescreve o que foi editado/aprovado/excluído; importar NÃO duplica (pula as que já existem, a menos que marque "atualizar").
- Gabarito só é gravado se for aprovado no lote. Recortes originais só vão ao banco das marcadas para revisar (ou todos, se marcar); Etapa 5 move imagens para Blob/R2.
- Imagens do preview vêm do disco local via /api/lote/[id]/img (só admin): o preview funciona rodando `npm run dev` na máquina onde está a pasta SAIDA.
- Verificado: tsc sem erros novos; SQL e consultas testados em Postgres local (PGlite); NÃO visto no navegador nem testado contra o Neon.

## Etapa 4 (editor manual de recorte)
- Como usar: no lote, botão **Editor de recorte** na questão → arraste áreas sobre a imagem da página (várias áreas = empilhadas na ordem da lista; ↑/↓ reordena) → **Ver prévia** → **Salvar como recorte da questão** ou **Adicionar como figura da questão**. A linha azul tracejada é a caixa que o extrator achou; "Usar as caixas do extrator" copia ela como ponto de partida.
- `extrator/renderizar_paginas.py PROVA.pdf SAIDA/<prova>` grava `paginas/pNNN.webp` + `paginas.json` (150 dpi, a mesma escala dos recortes: pixel = pt × DPI/72). `processar_pasta.py` já chama isso sozinho (exceto com `--sem-imagens`); lotes antigos precisam rodar o comando uma vez.
- O recorte é feito NO NAVEGADOR (canvas, resolução cheia da página, largura máx. 1000 px, WebP) e enviado para `POST /api/lote/[id]/recorte`, que valida (admin, formato pelos bytes, ≤ 6 MB, pasta do lote) e grava em `SAIDA/<prova>/manuais/`.
- A questão vira "editada" (reenviar o lote não sobrescreve), ganha `crop_manual: true` e `recortes_manuais[]` (alvo, arquivo, caixas em pt). Recorte da questão tira o alerta "recorte gigante"; figura tira "cita figura". O importador SEMPRE leva o recorte manual para o banco (`crop_manual` entra em `precisaCrop`).
- "Desfazer edições" volta ao que o extrator leu (o arquivo em `manuais/` fica no disco, sem uso).
- Limites conhecidos: só questão e figura da questão (figura do TEXTO-BASE ainda não); remover figura = "Editar" na lista do lote; desenho com mouse (tela de toque não rola dentro da página).
- Verificado: 14 testes Python (2 novos em `tests/test_paginas.py`); geometria (`src/lib/recorte.ts`) em Node, batendo com o recorte do extrator; canvas → WebP em Chromium. NÃO visto no Next rodando (sem node_modules no ambiente de desenvolvimento desta etapa): rode `npm run dev` e teste uma questão.
- Etapa 4b (depois do primeiro uso): (1) quadro "Faltou alguma questão?" no editor cria uma questão que o extrator não achou (`criarItemManual` em `actions/lotes.ts`): id no padrão do extrator, entra na posição certa (mesma língua, por número), tipo discursivo/anulada e gabarito lidos do `gabarito.json` da pasta; nasce vazia, "editada" e com alerta, então "aprovar sem alerta" nunca a aprova sozinha. (2) painel "Progresso do lote" (feitas / com alerta / total, faixa clicável com todas as questões, "próxima com alerta") e rascunho automático das áreas ainda não salvas (localStorage deste navegador, por questão).
- COMO FUNCIONA (recorte e imagens): ao salvar, o arquivo vai para `extrator/SAIDA/<prova>/manuais/` (NO SEU COMPUTADOR; a pasta SAIDA não vai para o git, então faça backup dela) e a questão do lote (`import_items.data`) passa a apontar para ele (`crop_image` ou `imagens`). Nada vai para o site nem para o R2 até "Importar aprovadas": aí os arquivos são copiados para o R2 e a questão é gravada em `questions`.
- PONTO EM ABERTO: o site do aluno ainda NÃO mostra `questions.crop_image` (só `images` e as figuras do texto-base). Hoje o recorte da questão só serve de conferência no lote. Falta decidir como o aluno vê o recorte (no lugar do texto? botão "ver na prova"?). Enquanto isso, questões criadas só com recorte e sem texto NÃO devem ser importadas.
- Etapa 4d: o editor lembra a última página vista (`?pagina=` ao criar questão + localStorage por lote), então questões criadas à mão não voltam para a página 1. "Apagar esta questão" (também na lista do lote): SÓ para as criadas à mão (`apagarItemManual`; apaga também os arquivos de `manuais/` que nenhuma outra questão usa). "Voltar ao recorte do extrator" / "Tirar este recorte" (`voltarRecorteDoExtrator`). As questões do extrator não se apagam de vez: rejeitar (R) ou "Desfazer edições".
- (resolvido na 4e) O texto de uma questão criada à mão não saía do recorte; antes se escrevia em Editar. Ideia que virou o botão: "Extrair texto da área" lendo a camada de texto do PDF (mesma qualidade do extrator; não serve para PDF escaneado; OCR de verdade continua não implementado).
- Etapa 4e: botão "Extrair texto da área" no editor (marque a área, clique, confira o texto na caixa e "Usar como texto da questão"). `extrator/extrair_regiao.py` usa as MESMAS funções do extrator (montar_linhas, limpar, separar_opcoes; tira o número do item e o "Rascunho"; lê coluna por coluna se a área atravessa a calha). Nas de múltipla escolha também grava as alternativas A-D. O site chama o Python por `src/lib/pdftexto.ts` (`PYTHON_BIN` e `PDF_DIR` no .env.local, se precisar); só funciona NO SEU COMPUTADOR. Só lê a camada de texto do PDF: PDF escaneado não tem texto (OCR continua não implementado); símbolos `(cid:N)` vêm como estão e o botão avisa. `renderizar_paginas.py` agora grava o caminho do PDF em `paginas.json` (lotes antigos: o site procura o PDF pelo nome em PDF_DIR).
- Verificado: nas 3 provas de amostra, 418 de 420 questões saem IDÊNTICAS às do extrator quando se manda a caixa delas (as 2 diferentes são caixas que incluíam a legenda de uma figura); Node chamando o Python de verdade; 19 testes Python.

## Etapa 5a (imagens no R2)
- Todas as gravações de imagem passam por `src/lib/storage.ts` (`guardarImagem`/`lerImagem`). Endereço continua `api/img/<nome>`: nada no banco precisa mudar.
- COM `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` no `.env.local` (e na Vercel): imagem nova vai para `<bucket>/img/<nome>`. SEM elas: Postgres, como antes.
- `/api/img/[name]` lê do R2 e, se não achar (ou o R2 cair), do Postgres. Só serve png/jpeg/webp.
- BUG corrigido: o importador de lotes gravava data URL (`data:image/webp;base64,...`) e a rota esperava base64 puro com tipo png, então a figura saía corrompida. Agora `lerBase64` entende os dois formatos, inclusive as linhas que já estavam assim no banco.
- Mover o que já está no Postgres: `npm run imagens:migrar` (só copia) e, depois de conferir o site, `npm run imagens:migrar -- --apagar` (copia, confere no R2 e só então apaga do Postgres). Pode interromper e repetir.
- Criar o R2: Cloudflare > R2 > criar bucket (privado, sem domínio público: o site serve as imagens) > "Gerenciar tokens de API do R2" > token com "Leitura e gravação de objetos" só nesse bucket > copiar Account ID, Access Key ID e Secret.
- Verificado: `lib/storage.ts` contra um R2 falso e um banco falso, e DE VERDADE em 28/11/2026: 51 imagens migradas para o bucket `pas-questoes` e apagadas do Postgres; o site lê do R2.
- ATENÇÃO (PowerShell): o `--` do npm é engolido. Para passar opção a um script use `npx tsx scripts/migrar-imagens-r2.ts --apagar` (e não `npm run ... -- --apagar`).
- Ao publicar na Vercel: cadastrar as 4 variáveis `R2_*` lá também (o `.env.local` só vale no computador).

## Etapa 5b (busca)
- SQL (colar no Neon > SQL Editor, uma vez; só adiciona): `drizzle/0002_busca.sql`. Cria as extensões `unaccent` e `pg_trgm`, as funções `public.imm_unaccent` e `public.opcoes_texto`, a coluna gerada `search_tsv` em `questions` (enunciado + alternativas + nome da prova) e em `contexts`, e 4 índices GIN. A coluna `search_tsv` NÃO está no `schema.ts` de propósito (ver `src/lib/busca.ts`).
- Código: `src/lib/busca.ts` (condição + relevância), usado por `queries.ts` (/questoes) e por /admin/questoes. Aceita várias palavras, "frase exata", `-excluir`; ignora acento; acha pedaço de palavra; com texto de busca ordena por relevância.
- O filtro de Ano em /questoes agora vem do banco (`listYears`), não mais fixo em 2021-2025.
- ORDEM DE APLICAÇÃO: primeiro o SQL no Neon, DEPOIS o patch (sem a coluna, /questoes dá erro quando há texto de busca).
- Verificado: helpers e o SQL montado (texto do usuário sempre vai como parâmetro). NÃO executado em Postgres de verdade por quem escreveu: a conferência é no Neon (consulta de teste na conversa).

## Etapa 5c (várias provas de uma vez)
- /admin/lotes agora tem marcação (caixinhas) nas duas listas. **Criar:** "só as sem lote" / "todas" / "nenhuma" e o botão "Criar / atualizar as marcadas" (o botão por prova continua). **Operar:** em vários lotes ao mesmo tempo: "Aprovar as questões sem alerta", "Aprovar gabarito (só os limpos)" e "Importar aprovadas dos marcados".
- Regra do gabarito em massa (`gabaritoLimpo` em `src/lib/massa.ts`): só aprova se o relatório do extrator disser "definitivo", sem conflitos, sem avisos e ≥ 95% casado. Os outros ficam listados na mensagem para conferir à mão no lote.
- Fluxo sugerido: criar todas → aprovar sem alerta → aprovar gabarito limpo → importar; depois revisar só os lotes com alerta.
- Um lote que falha não impede os outros (a mensagem lista os que falharam); repetir é seguro: o que já foi importado é pulado. A página mostra "Trabalhando…" e o botão fica travado enquanto roda.
- Ficou mais rápido: `criarLoteDe` grava 8 por vez e `importarLote` copia as imagens 8 por vez e grava as questões 6 por vez (`emParalelo`). As operações no banco são as mesmas de antes; `criarLote`/`importarAprovadas` (uma prova) viraram "cascas" dos mesmos núcleos.
- Verificado: `src/lib/massa.ts` (paralelismo, regra do gabarito, mensagens, ids do formulário). NÃO testado contra o banco de verdade: a conferência é rodar com 2-3 provas e olhar as contagens.

## Etapa 5d (serviço HTTP do extrator protegido)
- `extrator/seguranca.py` (só biblioteca padrão, testado): chave comparada em tempo constante; SEM `EXTRATOR_KEY` o serviço só aceita 127.0.0.1/::1 (antes ficava ABERTO para todo mundo; `EXTRATOR_PERMITIR_SEM_CHAVE=1` libera de propósito); leitura do arquivo em pedaços com limite (`EXTRATOR_MAX_MB`, padrão 25); `Portao` limita pedidos simultâneos (`EXTRATOR_MAX_SIMULTANEOS`, padrão 3; o resto recebe 503).
- `extrator/app.py`: um middleware barra quem não pode ANTES de ler o arquivo (e recusa Content-Length gigante); só `/saude` é aberto; `/docs` e `/openapi.json` desligados (`EXTRATOR_DOCS=1` liga). `Dockerfile` roda como usuário comum.
- Site: `src/lib/extrator.ts` (`avaliarExtrator` + `chamarExtrator`) substitui os dois `fetch` de `admin.ts` e `gabarito.ts`. Extrator fora do computador exige `EXTRATOR_KEY` e `https://`; erros 401/403/413/503 têm mensagem clara.
- Atenção: isto protege o serviço `app.py` (envio de PDF pelo /admin, caminho antigo). O fluxo novo (pasta SAIDA + lotes) roda local e não passa por ele.
- Verificado: 30 testes Python (12 de segurança, 14 do app com FastAPI de mentira; 4 com o FastAPI REAL ficam para rodar na sua máquina) e as regras de `extrator.ts` em Node. NÃO subi o serviço de verdade.

## Etapa 5e (faxina e manutenção) — era "jobs"; o escopo escolhido foi faxina
- Página `/admin/manutencao` (link no /admin). "Analisar agora" só LÊ: saúde do banco (sem gabarito, sem disciplina, para revisar), **figuras quebradas** (questão usa uma imagem que não existe no R2 nem no Postgres), imagens órfãs (R2 e Postgres), textos-base sem questão, lotes sem itens e recortes soltos em `SAIDA/<prova>/manuais/`.
- Cada faxina tem botão próprio com confirmação e **refaz a conta na hora de apagar** (não confia no que a tela mostrou). Regras de segurança: nunca apaga o que alguma questão/texto-base/obra referencia (inclui `api/img/...` escrito dentro de texto e explicação); carência de 2 dias (`CARENCIA_DIAS`) e sem data conhecida = não apaga; se nenhuma questão aparece usando imagens mas há imagens guardadas, a faxina de imagens BLOQUEIA (parece erro de leitura); se o R2 não responde, não apaga nada.
- Código: regras puras em `src/lib/faxina.ts` (testadas); listar/apagar no R2 em `src/lib/storage.ts` (ListObjectsV2 paginado + DELETE, token precisa de "Object Read & Write"); lógica em `src/lib/manutencao.ts`; ações em `src/actions/manutencao.ts`.
- Verificado: regras puras em Node; listagem paginada/apagar contra um R2 falso (inclui R2 recusando); os 7 cenários antigos do storage continuam passando. NÃO rodado no seu banco/R2 de verdade: comece por "Analisar agora" (só lê).
- Fora do escopo (ideias para depois): importação em segundo plano com barra de progresso, processar PDFs pelo site, backup automático dos recortes manuais no R2.

## Próximo passo (Etapa 6: site)
Depois: Etapa 7 (modelo local de disciplinas, login/segurança, IA por botão, docs).

Etapa 2: `gabarito.py` lê a GRADE por posição (texto corrido sai embaralhado), casa por etapa/ano/língua/número, guarda `status_gabarito`.
Pendências do usuário: revogar chaves NVIDIA/Groq/Ollama; conferir rótulos provisórios em tests/golden_disciplinas.json; checar OCR para provas 2005–2010 escaneadas.

## Etapa 4c (como o aluno vê o recorte da questão) — resolve o "ponto em aberto" da 4b
- Regra decidida: enunciado VAZIO + recorte → o recorte aparece NO LUGAR do texto; enunciado com texto + recorte → botão "Ver na prova original" (`<details>`) abaixo da questão. Sem recorte: nada muda.
- Componente único: `src/components/RecorteDaQuestao.tsx`. Aplicado em: `ItemCard` (aluno logado em /questao/[id] e o preview do lote), `QuestionCard` (/questoes logado, simulados, obras, listas), /questao/[id] sem login e a lista de /questoes sem login. SEO: sem texto, a descrição vira "Item N de <prova>".
- O botão só existe para questões que TÊM recorte no banco. Na importação, o recorte só é guardado quando há motivo (recorte manual, alerta, texto com (cid:N)) ou se você marcar "guardar recortes de todas" na importação do lote.
- Texto com lixo `(cid:N)` continua aparecendo (com o botão). Se quiser que esse caso também troque o texto pela imagem, é uma linha a mudar em `textoVazio`.
