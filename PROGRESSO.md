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
  - [ ] 5b — busca  ·  [ ] 5c — importação em lote (várias provas de uma vez)  ·  [ ] 5d — endpoint protegido do extrator  ·  [ ] 5e — jobs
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

## Etapa 5a (imagens no R2)
- Todas as gravações de imagem passam por `src/lib/storage.ts` (`guardarImagem`/`lerImagem`). Endereço continua `api/img/<nome>`: nada no banco precisa mudar.
- COM `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` no `.env.local` (e na Vercel): imagem nova vai para `<bucket>/img/<nome>`. SEM elas: Postgres, como antes.
- `/api/img/[name]` lê do R2 e, se não achar (ou o R2 cair), do Postgres. Só serve png/jpeg/webp.
- BUG corrigido: o importador de lotes gravava data URL (`data:image/webp;base64,...`) e a rota esperava base64 puro com tipo png, então a figura saía corrompida. Agora `lerBase64` entende os dois formatos, inclusive as linhas que já estavam assim no banco.
- Mover o que já está no Postgres: `npm run imagens:migrar` (só copia) e, depois de conferir o site, `npm run imagens:migrar -- --apagar` (copia, confere no R2 e só então apaga do Postgres). Pode interromper e repetir.
- Criar o R2: Cloudflare > R2 > criar bucket (privado, sem domínio público: o site serve as imagens) > "Gerenciar tokens de API do R2" > token com "Leitura e gravação de objetos" só nesse bucket > copiar Account ID, Access Key ID e Secret.
- Verificado: `lib/storage.ts` contra um R2 falso e um banco falso (R2 ligado/desligado, imagem antiga, data URL corrompida, R2 fora do ar, nome perigoso, tipo não-imagem). NÃO testado contra o R2 de verdade.

## Próximo passo (Etapa 5b: busca)
Depois: 5c lote de provas, 5d endpoint protegido do extrator, 5e jobs. Etapas 6 (site) e 7 (modelo de disciplinas, login/segurança, IA por botão, docs) seguem como estavam.

Etapa 2: `gabarito.py` lê a GRADE por posição (texto corrido sai embaralhado), casa por etapa/ano/língua/número, guarda `status_gabarito`.
Pendências do usuário: revogar chaves NVIDIA/Groq/Ollama; conferir rótulos provisórios em tests/golden_disciplinas.json; checar OCR para provas 2005–2010 escaneadas.
