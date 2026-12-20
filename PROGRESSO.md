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
- [ ] 6 — site do aluno (plano completo mais abaixo: 6.0 provas reais · 6a filtros · 6b páginas públicas · 6c celular/acessibilidade · 6d estudo · 6e diferenciais PAS · 6f professor/turmas · 6g resolução comentada · 6h publicar)
- [ ] 7 — modelo local de disciplinas treinável + login/segurança + IA por botão + docs
- [ ] 8 — TESTES de todas as partes de todas as etapas (a etapa mais importante; roda antes de entregar; plano detalhado mais abaixo)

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
- Botão com `formAction` de função NÃO pode ter `name`/`value` (o React sobrescreve e o valor se perde); para levar um valor use `acao.bind(null, valor)` (foi o bug dos botões "Criar/Atualizar" por prova na 5c).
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
- Ajustes depois do primeiro uso (3/12/2026): a lista mostra os CONFLITOS do gabarito de cada lote ali mesmo ("Ver os N conflito(s)"); texto de status sem repetição; e a importação em massa agora PULA lotes sem gabarito aprovado (antes importava e as questões entravam sem resposta: foi o que aconteceu com as 15 questões do PAS 1 – 2005). Para importar assim mesmo, marcar "Importar também os lotes sem gabarito aprovado".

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

## AGORA (antes da Etapa 6): importar as provas de verdade (6.0)
- [ ] pas1-2005: o gabarito é PRELIMINAR. Decidir: procurar o definitivo ou aprovar o preliminar sabendo que itens podem mudar.
- [ ] pas1-2006: 4 conflitos no gabarito. Abrir o lote, ver a lista em vermelho e corrigir.
- [ ] Aprovar sem alerta + aprovar gabarito → importar esses 2 lotes → conferir no site. As 15 questões de teste que já estão no site estão SEM gabarito: reimportar com "Atualizar também as questões que já existem".
- [ ] Depois os demais lotes completos (36 provas com gabarito ≥ 90%). Pendentes conhecidos: 2011 (0–1 itens), 2017, PAS2 2009, PAS1 2005, PAS2 2014 (gabarito 84%), provas _p1/_p2 de 2020/2021/2025.
- [ ] Rodar "Analisar agora" em /admin/manutencao: 0 figuras quebradas. Só apagar as "imagens sem uso" depois de importar tudo.
- [ ] Pendências do usuário: REVOGAR as chaves NVIDIA/Groq/Ollama; conferir os rótulos provisórios de tests/golden_disciplinas.json; checar se as provas de 2005–2010 são escaneadas (não há OCR no projeto).

## Etapa 6 — site do aluno (plano completo; ideias combinadas em 3/12/2026)
Princípio: as plataformas pagas vendem CONTEÚDO produzido (simulados inéditos, resoluções, videoaulas). Nossa vantagem é o ACERVO OFICIAL ESTRUTURADO (disciplina, obra, tipo de item, gabarito): a aposta é APRENDER COM OS DADOS e personalizar, não competir produzindo conteúdo.
Ordem combinada: 6.0 dados reais → 6a → 6b → 6c → 6d → 6e → 6f → 6g → 6h. Cada sub-etapa nasce com seus testes (regra de ouro) e termina com "pode seguir".
- [~] **6a — Filtros e busca** (código pronto; falta você testar em /questoes com dados reais). Feito: chips dos filtros ativos (× tira um), ordenar (mais recentes / mais antigas / mais parecidas com a busca), filtro de situação para quem está logado (ainda não resolvi / que errei e ainda não acertei depois / que acertei), destaque do termo buscado (sem ligar para acento), tópicos só da disciplina escolhida, mensagem útil quando não há resultado, "Anterior/Próxima" e "página X de Y". Código: `src/lib/filtros.ts`, `src/lib/destaque.ts`, `src/components/Destacado.tsx`, `src/lib/queries.ts`. Fica para depois: contagem ao lado de cada opção do filtro e salvar filtros favoritos.
- [~] **6b — Páginas públicas e SEO** (código pronto; falta você testar). Feito: `/provas` (todas as provas por etapa) e `/provas/<id>-<nome>` (disciplinas da prova, todos os itens, paginação, dados estruturados, endereço antigo redireciona para o atual); `/obras/[id]` agora tem título, descrição e dados estruturados PRÓPRIOS (antes todas saíam como "Obras obrigatórias do PAS"); "Provas" no menu e no sitemap; imagem de compartilhamento gerada pelo site (`src/app/opengraph-image.tsx`; o `/og.png` que o código citava não existia); `/questoes` com qualquer filtro/busca/ordem/página vira "não indexar" e aponta para `/questoes` (canonical). Código: `src/lib/provaslug.ts`, `src/lib/seo.ts`, `src/components/JsonLd.tsx`. Já existiam: título/descrição/JSON-LD da questão e da home, robots, 404.
  - Para conferir no navegador: /provas, uma prova, uma obra (título da aba), /sitemap.xml (tem as provas), /opengraph-image (mostra a imagem), "ver código-fonte" de uma prova (procure `application/ld+json`). Depois do site publicado: Google Search Console e teste de rich results.
  - Atenção: o endereço da prova usa o id da tabela `exams`; se a tabela for recriada os ids mudam. Fica para depois: página própria por disciplina e por tópico.
- [~] **6c — Celular e acessibilidade** (código pronto; falta você testar no celular e com teclado). Já era bom: fonte Atkinson Hyperlegible, tema escuro automático, foco visível, menu de celular com aria-expanded, grupos de resposta com papéis ARIA, regiões aria-live. Feito agora:
  - **Contraste medido, não suposto:** `npm run a11y:contraste` (`scripts/contraste.ts` + `src/lib/contraste.ts`) lê os tokens do `globals.css` e confere 21 pares nos temas claro e escuro pela WCAG AA; falha se alguém piorar uma cor. Achou e corrigiu: dica dos campos (3,2:1 → 6,3:1), contorno dos campos de texto (novo token `--controle`, 3:1) e ~35 cores fixas (`text-stone-500`, `text-blue-600`, verdes/vermelhos) que não acompanhavam o tema escuro, trocadas pelos tokens (`text-suave`, `text-azul`, `text-acerto-texto`, `text-erro`...). Decisão: o anel de foco tem 2 px de folga, então é medido contra o fundo da página.
  - **Teclado e leitor de tela:** link "Pular para o conteúdo" e `<main id="conteudo">`.
  - **Toque:** em telas de toque, botões e campos com no mínimo 44 px e campos com 16 px (abaixo disso o iPhone dá zoom ao tocar).
  - **Movimento:** "reduzir movimento" do sistema desliga animações e transições em todo o site.
  - **Texto maior:** controle "Tamanho do texto: A A A" no rodapé (100%, 112,5%, 125%), guardado no navegador e aplicado antes de pintar a página.
  - Correção da 6b: o `layout.tsx` ainda citava o `/og.png` que não existe (a imagem de compartilhamento é a gerada em `opengraph-image.tsx`).
  - Fica para a Etapa 8.8 (precisa de navegador/pessoas): axe-core em todas as páginas, leitor de tela NVDA, zoom 200%, aparelhos reais. Em especial: os grupos `role="radio"` do cartão de questão não têm navegação por setas (cada alternativa é um botão tabulável); avaliar se vale ajustar.
- [~] **6d — Estudo** (em partes; aqui o plano e o que já está pronto):
  - [~] **6d-1 Caderno de erros com revisão espaçada** (código pronto; falta você testar). Página `/revisao` (menu "Revisão"): para revisar hoje / agendadas / dominadas, próximos 7 dias, meta diária de 10 respostas e botão "Revisar agora" (`/questoes?situacao=revisar`). Regra em `src/lib/revisao.ts` (testada com ~20 cenários): entra no caderno ao errar ou acertar na dúvida; volta em 1, 3, 7 e 21 dias contados do início do dia (fuso de Brasília); acerto com certeza avança um degrau, errar volta ao primeiro, acerto na dúvida repete o degrau; 4 degraus = dominada; branco/discursiva não mudam nada. NÃO usa tabela nova: tudo vem de `user_answers`. Hoje o que "vence" não avisa o aluno fora do site (sem e-mail/notificação).
  - [~] **6d-2 Simulado de verdade** (código pronto; ORDEM: primeiro colar `drizzle/0003_simulado_tempo.sql` no Neon, DEPOIS aplicar o patch; falta você testar). Feito: **prova inteira** (escolher uma prova em /simulados: todos os itens, na ordem aplicada) ou sorteio por filtros; **tempo limite opcional** com contagem regressiva, avisos em 10 min e 1 min e envio automático ao zerar; a hora oficial é a do servidor (`startedAt`), então **recarregar não zera nem pausa**; **rascunho salvo sozinho** (1,5 s depois da última mudança) em `simulados.draft`; se o tempo acabar com o aluno fora, a prova é corrigida com o rascunho; **cartão-resposta** (✓ respondido, ? dúvida, – branco; clica e vai ao item); **relatório** depois da prova (tempo total e médio, itens que mais demoraram, acertos por disciplina); o que errou/duvidou entra no caderno de erros (6d-1) porque `user_answers` já recebe as respostas do simulado; finalizar é atômico (duas abas não duplicam). Código: `src/lib/simulado.ts` (testado), `SimuladoRunner`, `RelatorioSimulado`, `actions/simulados.ts`.
    - CORREÇÃO de um erro antigo: o "tempo por item" gravado era o tempo desde que a página abriu até a última mudança daquele item (inflava tudo, inclusive o "tempo" de /desempenho). Agora o tempo entre uma resposta e a anterior vai para o item mexido, e a soma dá o tempo total real. Simulados feitos ANTES desta mudança continuam com os números antigos.
    - Fica de fora: comparação com outros alunos (percentil), duração oficial de cada prova (não vou inventar: o aluno escolhe o limite).
  - [~] **6d-3 Desempenho** (código pronto; sem SQL; falta você testar em /desempenho). Feito: resumo (respostas, % de acerto nas corrigidas, dias seguidos, tempo médio); **gráfico de evolução** semanal dos últimos 12 semanas (SVG feito no servidor, sem biblioteca; linha = % de acerto, barras = quantas respostas; semana sem resposta fica sem ponto, não vira 0%; tabela "Ver os números" para leitor de tela); **"Onde vale treinar mais"** (top 3 entre disciplinas e tópicos com ≥ 5 respostas corrigidas e < 75% de acerto, com botão Treinar); tabelas por disciplina, tópico, obra, etapa, ano e tipo de item com % de acerto, tendência dos últimos 30 dias (↑ ↓ →, precisa de ≥ 3 corrigidas em cada período) e tempo médio, cada uma com link "Treinar". Código: `src/lib/desempenho.ts` e `src/lib/graficos.ts` (testados), `GraficoEvolucao`, `TabelaGrupos`, `linhasDeDesempenho` em `queries.ts`.
    - Regras: "corrigida" = resposta com gabarito (branco e discursiva não entram no %); todas as tentativas contam (refazer no caderno de erros também aparece); semana começa na segunda (Brasília). O tempo só é confiável nos simulados feitos depois da 6d-2.
    - Fica para depois: filtrar por período, comparar com outros alunos (percentil), meta de acerto por disciplina.
  - [ ] 6d-4 Metas e nota prevista por curso (calculadora de escore e simulação de cursos; liga com "Vale arriscar?" da 6e).
  - Listas: já existem (/listas); revisar o uso depois dos itens acima.
- [ ] **6e — Diferenciais do PAS** (as ideias fortes):
  1. Treino de Certo/Errado: depois de responder, destacar as palavras-armadilha ("sempre", "nunca", "apenas", "todos", "somente") e mostrar em QUAIS tipos de armadilha o aluno mais cai (começa com lista de palavras; não precisa de IA).
  2. Radar "o que mais cai": frequência por disciplina, tema e obra, ano a ano, filtrável e ligada ao ponto fraco do aluno (depende das disciplinas bem classificadas: Etapa 7).
  3. Página de cada obra: em que anos/etapas caiu, como é cobrada, as questões e o progresso do aluno nela (toda questão do PAS nasce de uma obra de referência).
  4. "Vale arriscar?": pontuação real do Cebraspe, efeito de deixar em branco ou chutar, nota prevista por curso.
  5. Semáforo da língua estrangeira: na 3ª etapa, zerar ou negativar a língua estrangeira desclassifica; avisar o risco do aluno.
  6. Rota do triênio: metas por curso e plano por etapa (PAS 1, 2 e 3), com "faltam X pontos".
- [ ] **6f — Modo professor e turmas**: criar listas e simulados para uma turma, ver quais itens a turma mais errou, exportar para PDF. É o diferencial mais difícil de copiar; fica depois do site no ar.
- [ ] **6g — Resolução comentada**: comentários de professores por questão; botão de IA opcional, uma questão por vez, desligado por padrão (junta com a 7c).
- [ ] **6h — Publicar**: Vercel + Neon + R2 + extrator protegido; variáveis R2_* e EXTRATOR_* cadastradas lá; domínio; backup do banco e dos recortes manuais (hoje só existem no computador).
- Ideias para depois: redação (critérios do Cebraspe + autoavaliação), calendário/datas do PAS, ranking anônimo e percentil, conquistas leves.

## Etapa 7 — plano
- [ ] **7a — Modelo local de disciplinas treinável**: classifica as questões por disciplina sem IA e sem internet, aprendendo com as correções do admin (léxico em `disciplinas.json` + treino); métrica por disciplina num conjunto de referência; todo treino é reproduzível e versionado.
- [ ] **7b — Login e segurança**: contas de aluno/professor/admin, sessões, proteção contra abuso, cabeçalhos de segurança, LGPD (termos, privacidade, exclusão de conta).
- [ ] **7c — IA por botão**: opcional, uma questão por vez, desligada por padrão (LLM_REFINAR=0), com limite de custo e falha elegante sem chave.
- [ ] **7d — Documentação**: README testado do zero numa máquina limpa; guia do admin (fluxo prova → lote → aprovar → importar → manutenção); guia de manutenção e backup.

## Etapa 8 — TESTES (a etapa mais importante; fecha o projeto antes da entrega)
Ideia central: testar TUDO, de ponta a ponta, num ambiente separado, e só entregar com os critérios da seção 8.13 cumpridos. Os resultados vão numa tabela `TESTES.md` (teste · etapa · como · resultado · data · commit).
Regra de ouro que vale já: cada etapa nova nasce com seus testes; a Etapa 8 é a passada COMPLETA, e todo bug achado vira um teste que não deixa ele voltar.

### 8.0 Dívida de testes (o que até aqui foi verificado só EM PARTE)
- [ ] Nenhuma tela React foi renderizada por quem escreveu o código (só tipos e sintaxe); o que existe de teste visual é o seu uso à mão. → cobrir com E2E (8.1).
- [ ] Vários testes de lógica (recorte, faxina, massa, imagem, extrator.ts, storage) foram rodados só em pastas temporárias e NÃO estão no repositório. → portar para o repositório (Vitest).
- [ ] 5b busca: o SQL (`drizzle/0002_busca.sql` e `src/lib/busca.ts`) nunca foi executado por quem escreveu; só o seu teste manual. Falta registrar os 5 casos (acento, pedaço de palavra, "frase exata", -excluir, filtro de ano).
- [ ] 5c: aprovar e importar EM MASSA nunca rodou em lote real (só criar). O núcleo de importação foi refatorado (`importarLote`) e precisa de teste de integração com banco.
- [ ] 5d: confirmar que os 4 testes com FastAPI de verdade rodaram (e não ficaram "skipped") na sua máquina; o build do Docker nunca foi executado; falta testar o serviço remoto com https e chave.
- [ ] 5e: só a ANÁLISE foi rodada; as faxinas que apagam nunca foram executadas (testar num bucket e banco de teste).
- [ ] 4e: "Extrair texto da área" nunca foi testado em PDF escaneado (2005–2010) nem em provas fora das 3 de amostra.
- [ ] Publicação (Vercel) e variáveis de ambiente de produção: nunca testadas.

### 8.1 Base de testes (montar primeiro)
- [ ] Ambiente de teste separado: branch do Neon (nunca o banco real), bucket R2 de teste, pasta SAIDA de teste com 3 provas pequenas, usuários de teste (aluno, professor, admin).
- [ ] Scripts: `npm test` (Vitest: unitários e integração), `npm run test:e2e` (Playwright: o navegador de verdade), `python -m unittest discover -s tests` (extrator).
- [ ] CI no GitHub Actions rodando tudo a cada envio; `npm run build` e `tsc --noEmit` sem erro; lint sem erro.
- [ ] Portar para o repositório os testes que hoje estão só fora dele (lista na 8.0).

### 8.2 Extrator e gabarito (Etapas 0–2)
- [ ] Unitários e golden das 3 provas de amostra continuam passando (já existem; ~49 testes Python).
- [ ] Rodada em TODA a biblioteca (66 PDFs de prova): metas do relatório por prova (itens esperados da edição, lacunas 0, gabarito ≥ 99% casado, conflitos 0 ou resolvidos). Lista final de provas aprovadas × pendentes.
- [ ] Casos difíceis: PDF escaneado (2005–2010), gabarito preliminar × definitivo, itens anulados, discursivas (tipo D), provas _p1/_p2, texto-base compartilhado, itens de língua estrangeira (esp/fra/ing).
- [ ] Idempotência: processar duas vezes dá o mesmo resultado; sem chave de IA e sem internet funciona igual.
- [ ] Amostragem humana: sortear 30 questões por etapa (PAS 1, 2, 3) e comparar texto, alternativas, figura e gabarito com o PDF. Meta: ≥ 98% corretas; cada erro vira regra ou teste.

### 8.3 Lote, aprovação e editor de recorte (Etapas 3–4)
- [ ] Criar lote; reenviar NÃO apaga o que foi editado, aprovado ou excluído; lote só com pasta válida; erro claro quando falta prova.json.
- [ ] Aprovar/excluir/desfazer; "aprovar sem alerta" nunca aprova item com alerta; importar não duplica; gabarito só entra se aprovado; "atualizar existentes" sobrescreve só quando marcado.
- [ ] Editor de recorte: várias áreas empilhadas na ordem; página lembrada; rascunho recuperado ao reabrir; salvar como recorte e como figura; apagar questão criada à mão; "voltar ao recorte do extrator"; questão criada à mão entra na posição certa e com o gabarito.
- [ ] "Extrair texto da área": igual ao extrator (418 de 420 na amostra); aviso em (cid:N); erro claro sem Python ou sem PDF; alternativas A–D.
- [ ] Regra do aluno: texto vazio + recorte → imagem no lugar do texto; texto + recorte → botão "Ver na prova original".

### 8.4 Infra (Etapa 5)
- [ ] 5a R2: gravar, ler, apagar, listar paginado; sem chaves cai no Postgres; imagem antiga corrompida (data URL) sai certa; migração do Postgres para o R2 conferida (contagem e bytes).
- [ ] 5b busca: acento, pedaço de palavra, frase exata, exclusão, relevância, filtro combinado, caracteres especiais e tentativa de injeção SQL; SQL de `0002_busca.sql` repetível sem erro; desempenho (8.9).
- [ ] 5c massa: criar, aprovar e importar vários lotes; um lote com erro não derruba os outros; repetir é seguro; aviso de gabarito não aprovado; tempo para 40 lotes.
- [ ] 5d extrator HTTP: sem chave só aceita 127.0.0.1; com chave exige o cabeçalho; PDF grande recusado (413); não-PDF recusado (422); excesso de pedidos (503); /docs fechado; site recusa extrator remoto sem chave ou sem https; build real do Docker e execução como usuário comum.
- [ ] 5e faxina: análise confere com a realidade; as faxinas que apagam respeitam a carência de 2 dias, nunca apagam o que está em uso e bloqueiam quando algo parece erro de leitura; R2 sem permissão de listar/apagar mostra mensagem clara.

### 8.5 Site do aluno (Etapa 6): critérios por funcionalidade
- [ ] Filtros e busca: cada filtro sozinho e combinado; link compartilhado reproduz o resultado; paginação; resultado vazio com mensagem amigável.
- [ ] Páginas públicas: abrem sem login; título e descrição por página; sitemap lista só o que existe; figuras com texto alternativo; página inexistente mostra 404 útil.
- [ ] Estudo: responder grava; revisão espaçada reapresenta no dia certo; simulado conta o tempo, salva o progresso e fecha corretamente se o aluno sair; pontuação do Cebraspe conferida à mão em 5 casos (com e sem erros nos itens A).
- [ ] Diferenciais: as palavras-armadilha são conferidas à mão em 50 itens (precisão); o radar bate com contagem direta no banco; a página da obra lista todas as questões marcadas com a obra; o semáforo da língua estrangeira acende nos casos certos.
- [ ] Professor/turmas: o aluno de uma turma não vê dados de outra; relatório da turma bate com as respostas gravadas.

### 8.6 Segurança e login (Etapa 7b)
- [ ] Autorização: aluno não entra em /admin nem consegue chamar nenhuma ação de admin (auditar TODAS as server actions: cada uma começa com `requireAdmin` ou checagem equivalente) nem as rotas /api/lote/*.
- [ ] Dados de outros: aluno A não vê listas, respostas, desempenho nem turmas do aluno B (teste de acesso por id).
- [ ] Sessão e senha: hash forte, cookie httpOnly/secure/sameSite, bloqueio contra tentativas repetidas, recuperação de senha segura.
- [ ] Entradas: upload do recorte só aceita WebP/PNG pelos bytes e até 6 MB; nomes de arquivo e pastas sem "..".
- [ ] Segredos: nenhuma chave no repositório nem no histórico do git (rodar gitleaks); `.env*` ignorado; chaves antigas revogadas.
- [ ] Dependências: `npm audit` e `pip-audit` sem alta/crítica em produção; cabeçalhos de segurança (CSP, X-Content-Type-Options, etc.).
- [ ] LGPD: termos e privacidade conferidos; exclusão de conta e dos dados funciona.

### 8.7 Modelo de disciplinas e IA (Etapa 7a/7c)
- [ ] Modelo: acurácia por disciplina num conjunto de referência corrigido à mão; depois de treinar, nenhuma disciplina piora mais de 2 pontos; treino reproduzível; funciona sem internet.
- [ ] IA: desligada por padrão; um botão = uma questão; sem chave mostra mensagem clara; a chave nunca vai para o navegador; limite de custo; nenhum dado pessoal do aluno é enviado.

### 8.8 Acessibilidade e celular
- [ ] axe-core automático em todas as páginas (0 violações sérias); só teclado (ordem do Tab, foco visível, nada que prenda o foco); leitor de tela NVDA nos 3 fluxos principais (achar uma questão, responder, ver o desempenho); contraste AA; zoom 200%; respeita "reduzir movimento".
- [ ] Celular: larguras 360, 390 e 768; pelo menos 2 aparelhos reais (um Android simples); botões de toque ≥ 44 px; rede lenta simulada; nada corta ou rola para o lado.

### 8.9 Desempenho e carga
- [ ] Lighthouse (celular): acessibilidade, boas práticas e SEO ≥ 90; desempenho ≥ 80.
- [ ] Busca: p95 < 300 ms com 5.000 e com 20.000 questões.
- [ ] Importação: 40 lotes de uma vez, medindo tempo e memória; nenhuma falha por limite de conexão.
- [ ] Carga: 50 alunos simultâneos num simulado sem erros e sem lentidão (conferir os limites do plano gratuito do Neon e da Vercel).

### 8.10 Recuperação e operação
- [ ] Montar tudo do ZERO numa máquina limpa seguindo só o README (clonar → variáveis → instalar → banco → rodar); corrigir o README onde travar.
- [ ] Backup e restauração: banco (Neon) e recortes manuais; restaurar num ambiente limpo em menos de 30 minutos.
- [ ] Reprocessar uma prova inteira não duplica nem perde edições; migrações de SQL repetíveis sem erro.
- [ ] Publicação: variáveis na Vercel, deploy de prévia, voltar para a versão anterior (rollback).

### 8.11 Auditoria final dos dados (toda a biblioteca)
- [ ] 0 figuras quebradas (/admin/manutencao); 100% das provas importadas com gabarito aprovado (ou motivo registrado); contagem de questões por prova bate com o esperado da edição.
- [ ] 100 questões sorteadas do banco final conferidas contra o PDF (texto, alternativas, figura, gabarito, disciplina): meta ≥ 98% corretas.

### 8.12 Piloto com pessoas
- [ ] 10 ou mais alunos usam por 1 semana; pelo menos 80% concluem um simulado sem ajuda; formulário de feedback; nenhum bug "bloqueante" aberto.
- [ ] 1 a 2 professores testam o modo professor/turma.

### 8.13 Critérios para ENTREGAR (proposta; ajustar com o Tobias)
- [ ] Todos os testes automáticos verdes 3 vezes seguidas, no CI e na sua máquina.
- [ ] Nenhum erro no console do navegador nos fluxos principais; build e tipos sem erro.
- [ ] Segurança: 0 pendências "alta/crítica"; chaves antigas revogadas; autorização auditada.
- [ ] Dados: auditoria final (8.11) aprovada; provas pendentes listadas com motivo.
- [ ] Acessibilidade e desempenho nas metas da 8.8 e 8.9.
- [ ] Backup restaurado com sucesso e README testado do zero.
- [ ] Piloto concluído sem bug bloqueante.

### 8.14 Relatório final
- [ ] `TESTES.md` preenchido (o que passou, o que falhou, o que foi corrigido), lista de problemas conhecidos que ficam para depois e guia "o que fazer se der problema" para o dia a dia.

Etapa 2: `gabarito.py` lê a GRADE por posição (texto corrido sai embaralhado), casa por etapa/ano/língua/número, guarda `status_gabarito`.
Pendências do usuário: revogar chaves NVIDIA/Groq/Ollama; conferir rótulos provisórios em tests/golden_disciplinas.json; checar OCR para provas 2005–2010 escaneadas.

## Etapa 4c (como o aluno vê o recorte da questão) — resolve o "ponto em aberto" da 4b
- Regra decidida: enunciado VAZIO + recorte → o recorte aparece NO LUGAR do texto; enunciado com texto + recorte → botão "Ver na prova original" (`<details>`) abaixo da questão. Sem recorte: nada muda.
- Componente único: `src/components/RecorteDaQuestao.tsx`. Aplicado em: `ItemCard` (aluno logado em /questao/[id] e o preview do lote), `QuestionCard` (/questoes logado, simulados, obras, listas), /questao/[id] sem login e a lista de /questoes sem login. SEO: sem texto, a descrição vira "Item N de <prova>".
- O botão só existe para questões que TÊM recorte no banco. Na importação, o recorte só é guardado quando há motivo (recorte manual, alerta, texto com (cid:N)) ou se você marcar "guardar recortes de todas" na importação do lote.
- Texto com lixo `(cid:N)` continua aparecendo (com o botão). Se quiser que esse caso também troque o texto pela imagem, é uma linha a mudar em `textoVazio`.

## Etapa 6f-1 (professor: papel + importação direta do extrator)
- Papel novo `professor` no enum `role` (`src/db/schema.ts`; aplicar com `npm run db:push`). `src/lib/papeis.ts` (`Papel`, `ehProfessor`), `requireProfessor()` em `lib/auth.ts` (professor OU admin), `/professor` protegido no `middleware.ts`.
- Promover alguém: `npx tsx scripts/definir-papel.ts email@exemplo.com professor` (a conta precisa existir; voltar com `student`). Quem tem `ADMIN_EMAIL` continua admin.
- `POST /api/importar-extrator` (`src/app/api/importar-extrator/route.ts`, regras puras em `lib/importar.ts`, núcleo em `lib/lote-criar.ts`): chave `IMPORTAR_KEY` no cabeçalho `x-api-key`; sem a variável o endpoint fica desligado (503). Grava em `IMPORT_DIR` e cria o MESMO lote de rascunho de sempre (revisão em /admin/lotes). Só aceita imagens/.json em `imagens/`, `recortes/`, `paginas/` (nunca `manuais/`). Não funciona na Vercel (grava em disco).
- Extrator: `python processar_pasta.py PDFS SAIDA --enviar http://127.0.0.1:3000` (ou `python enviar_para_site.py SAIDA/pas3-2023 URL`). Testes: `npm run teste:importar` e `python -m unittest discover -s tests`.

## Etapa 6f-2 (painel do professor: listas e provas)
- Rodar ANTES do código novo, no Neon > SQL Editor: `drizzle/0003_professor.sql` (só adiciona colunas em `lists` e `list_items`). Não usar `npm run db:push` (ele quer apagar `search_tsv`).
- `/professor` (lista, cria) e `/professor/[id]` (cabeçalho, instruções, opções de exportação, busca com os filtros de /questoes, adicionar, remover e reordenar com ↑/↓). Ações em `src/actions/professor.ts` (sempre conferem que a avaliação é do professor logado); regras puras em `src/lib/avaliacao.ts` (`npm run teste:professor`).
- Usa as mesmas tabelas das listas do aluno: `lists.kind` = `estudo` (aluno, aparece em /listas) | `lista` | `prova` (só em /professor). `list_items.position` guarda a ordem; as ações antigas de /questoes agora também adicionam no fim.
- As opções (`gabarito`, `campoAluno`, `mostrarFonte`) ficam em `lists.options` e serão lidas pela exportação (Fase 3).

## Etapa 6f-3 (professor: exportar PDF e Word com marca d'água)
- Novas dependências: `docx` (gera o .docx) e `sharp` (converte WebP em PNG, que o Word aceita). Depois de aplicar o patch: `npm install`.
- `GabaritoPdf.tsx` NÃO gera PDF (é a tela do admin que lê o PDF de gabarito); por isso o PDF sai de uma página de impressão em HTML/CSS, sem biblioteca de PDF.
- Modelo comum `src/lib/documento.ts` (numeração 1..n, contexto sem repetir, gabarito, nome do arquivo); `lib/exportar-html.ts` (impressão) e `lib/exportar-docx.ts` (Word); carga em `lib/carregar-avaliacao.ts` (só o dono; professor/admin).
- Rotas: `/professor/[id]/imprimir` (botão "Imprimir / Salvar como PDF"; a marca d'água fixa repete em todas as páginas) e `/professor/[id]/docx` (download; marca d'água no cabeçalho, atrás do texto; rodapé com página X de Y). Botões na tela `/professor/[id]`.
- Marca d'água do Word = `public/marca-dagua.png`. Se o nome do site mudar: `python scripts/marca_dagua.py "Novo Nome"` (precisa do Pillow). A do PDF é texto (`SITE_NOME` + domínio de `NEXT_PUBLIC_SITE_URL` quando não for localhost).
- Figura que sumiu ou não abre vira o aviso "[figura indisponível]" (não derruba a exportação). Questão sem gabarito sai com "—".
- Testes: `npm run teste:exportar` (gera um .docx de verdade; com `DOCX_SAIDA=arquivo.docx` grava o arquivo para abrir e conferir).

## Etapa 6f-4 (robô de testes)
- `TESTES.md` = checklist humano (partes 0 a 10, ★ = crítico). `robo/` = o robô: camada código (tsc + `teste:*` + `npm audit`), rotas (cookie assinado por papel: quem entra e quem é barrado, Word/PDF, XSS, API, links) e navegador (Playwright: cadastro, login, responder, listas, painel do professor, exportações, celular). Relatório em `robo/relatorio/ULTIMO-RELATORIO.md`. Veja `robo/LEIA-ME.md`.
- Uso: `npm install` e `npx playwright install chromium` (uma vez); `npm run dev` num terminal e `npm run robo` em outro. Só mexe em contas `robo.…@example.com` e apaga no fim.
- `robo/` fica fora do `tsconfig.json` (não entra no `next build`); tipos próprios em `robo/tsconfig.json` (`npx tsc -p robo/tsconfig.json`).
- Achados: pacote `drizzle-orm` com vulnerabilidade alta (corrige em 0.45.4); páginas de lista/avaliação alheias respondem 200 com a tela "não encontrada" (por causa do `loading.tsx` da raiz); o papel do usuário vem do cookie (30 dias) e não é conferido no banco; `drizzle/0002_busca.sql` não estava no zip.
