# Robô de testes

Faz sozinho (e rápido) o que o `TESTES.md` pede: confere quem entra e quem é barrado em cada página, clica no site como uma pessoa (cadastro, login, responder questão, listas, painel do professor, Word e PDF), tenta texto malicioso, testa a API, procura links quebrados e roda os testes de código. No fim gera `robo/relatorio/ULTIMO-RELATORIO.md`.

## Uma vez só
1. `npm install`
2. `npx playwright install chromium` (baixa o Chrome do robô, uns 150 MB)

## Toda vez
1. Em um terminal: `npm run dev` e espere aparecer "Ready".
2. Em **outro** terminal: `npm run robo`
3. Ele mostra o site e o banco que vai usar. Digite `SIM`.
4. Abra `robo/relatorio/ULTIMO-RELATORIO.md`. Comece pelo título (✅ ou ❌) e pelas falhas.

## O que ele faz no banco (e o que nunca faz)
- Cria 5 contas de teste (`robo.…@example.com`), uma lista, uma prova e respostas delas, e **apaga tudo no fim**.
- Nunca mexe em contas e dados de verdade, nunca roda a Manutenção do admin, nunca apaga questões ou provas.
- Se ele for interrompido (Ctrl+C, queda de luz), as contas de teste ficam; a próxima rodada apaga as sobras. Para apagar na mão, no SQL Editor do Neon: `delete from users where email like 'robo.%@example.com' and name like 'ROBO %';`
- Só testa `localhost` (para testar o site publicado de propósito, use `--url-externa`).

## Opções
- `npm run robo -- --sim` roda sem perguntar.
- `npm run robo:rotas` só a parte das páginas (sem navegador; mais rápida).
- `--so-codigo`, `--so-dados`, `--so-rotas`, `--so-navegador` (e os `--sem-…` equivalentes): escolhem as partes. `npm run robo -- --so-dados --sim` roda só a auditoria das questões (só lê o banco).
- `--manter`: não apaga as contas de teste no fim (para você olhar).
- No PowerShell o `--` depois de `npm run robo` funciona normalmente; se o npm "engolir" a opção, rode `npx tsx robo/executar.ts --sim`.

## Auditoria dos dados (camada "dados")
O robô também lê as questões do banco e avisa: sem gabarito (Q1), lixo de PDF como `(cid:82)` (Q2), cabeçalho da prova dentro do enunciado (Q3), enunciado muito longo, com texto de apoio colado (Q4), gabarito incompatível com o tipo (Q5), múltipla escolha sem alternativas (Q6), texto que cita mapa/figura sem imagem (Q7) e figuras que não abrem (Q8). Cada aviso diz quantas questões, em quais provas e dá exemplos para abrir em `/admin/questoes/ID`. Nada disso reprova o site; são sinais de que o extrator ou a revisão deixaram algo para corrigir.

## Como ler o relatório
- ❌ Falhas: o robô diz o que esperava e o que viu (e salva um print do navegador). Itens ★ bloqueiam a publicação.
- ⚠️ Avisos: não reprovam, mas vale olhar (ex.: pacotes com vulnerabilidade, páginas lentas).
- 👤 "Só uma pessoa testa": o que continua com você no `TESTES.md`.
- Em `robo/relatorio/` ficam também o Word e o PDF que ele gerou (abra e confira com os seus olhos) e os prints.

## Banco novo e vazio (opcional)
Se um dia você criar uma branch de testes no Neon: aplique o SQL do projeto, rode `robo/sql/busca-banco-de-teste.sql` (cria a busca) e `npx tsx robo/semear-banco-de-teste.ts --sim` (cria 2 provas de exemplo). Só funciona em banco vazio.

## Tempo
No modo `npm run dev` o site compila cada página na primeira visita, então a rodada leva uns 5 a 8 minutos e aparece o aviso de "páginas lentas". Isso é normal.
