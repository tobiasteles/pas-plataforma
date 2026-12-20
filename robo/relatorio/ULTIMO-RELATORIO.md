# Relatório do robô de testes

- **Rodada:** 261220201509 · **Data:** 20/12/2026, 17:19:48 · **Duração:** 278 s
- **Site testado:** http://127.0.0.1:3000 · **Banco:** ep-sweet-band-b6mqdcu9-pooler.c-2.sa-east-1.aws.neon.tech

## ✅ Sem falhas, mas há 8 aviso(s) para olhar

| Camada | ✅ passou | ❌ falhou | ⚠️ aviso | ⏭️ pulado |
|---|---|---|---|---|
| Código (tipos e testes) | 5 | 0 | 1 | 0 |
| Dados (qualidade das questões) | 4 | 0 | 5 | 0 |
| Rotas (quem entra e quem é barrado) | 28 | 0 | 2 | 0 |
| Navegador (fluxos clicando) | 19 | 0 | 0 | 0 |
| Limpeza | 1 | 0 | 0 | 0 |

## ⚠️ Avisos (não reprovam, mas vale olhar)

### ⚠️ [A15] Aluno não abre lista de outra pessoa

- Camada: rotas · No checklist: “Abrir uma lista de outra pessoa pelo número (/listas/1, /listas/2...): não pode mostrar conteúdo alheio.”
- O que aconteceu:
  ```
  Bloqueou certo e não vazou nada, mas respondeu 200 ("soft 404") em vez de 404, por causa do loading.tsx da raiz. Não é falha de segurança; só afeta quem lê o código HTTP.
  ```

### ⚠️ [P14] Outro professor não acessa avaliação alheia (nem Word nem PDF)

- Camada: rotas · No checklist: “Isolamento: logado como professor2, abra /professor/ID-DO-PROFESSOR1, /docx e /imprimir desse ID: deve dar "nã”
- O que aconteceu:
  ```
  Bloqueou certo e não vazou nada, mas respondeu 200 ("soft 404") em vez de 404, por causa do loading.tsx da raiz. Não é falha de segurança; só afeta quem lê o código HTTP.
  ```

### ⚠️ [K5] Pacotes com vulnerabilidade conhecida (npm audit)

- Camada: codigo
- O que aconteceu:
  ```
  0 crítica(s) e 2 alta(s): drizzle-orm (high; corrige com drizzle-orm@0.45.4), postcss (high) — rode "npm audit" para ver o detalhe
  ```

### ⚠️ [Q1] Questões sem gabarito

- Camada: dados
- O que aconteceu:
  ```
  81 de 81 questões (100.0%). Provas mais afetadas: PAS 1 – 2006 (46); PAS 1 – 2007 (20); PAS 1 – 2005 (15). Exemplos para abrir em /admin/questoes/ID: pas1-2006-esp-q002, pas1-2005-q014, pas1-2007-esp-q007, pas1-2007-ing-q001. No exportar, o gabarito sai como “—”. Importe/aprove o gabarito da prova em /admin/lotes.
  ```

### ⚠️ [Q2] Lixo de PDF no texto, como (cid:82)

- Camada: dados
- O que aconteceu:
  ```
  3 de 81 questões (3.7%). Provas mais afetadas: PAS 1 – 2007 (3). Exemplos para abrir em /admin/questoes/ID: pas1-2007-ing-q003, pas1-2007-esp-q003, pas1-2007-ing-q004. Um símbolo especial do PDF não foi convertido. Corrija o texto na edição da questão ou melhore o extrator.
  ```

### ⚠️ [Q3] Cabeçalho ou rodapé da prova dentro do enunciado

- Camada: dados
- O que aconteceu:
  ```
  6 de 81 questões (7.4%). Provas mais afetadas: PAS 1 – 2006 (3); PAS 1 – 2007 (3). Exemplos para abrir em /admin/questoes/ID: pas1-2007-fra-q004, pas1-2006-q019, pas1-2007-ing-q004, pas1-2006-q048. Texto do cabeçalho da página colou no fim da questão.
  ```

### ⚠️ [Q4] Enunciado muito longo (possível texto de apoio colado no item)

- Camada: dados
- O que aconteceu:
  ```
  2 de 81 questões (2.5%). Provas mais afetadas: PAS 1 – 2006 (1); PAS 1 – 2007 (1). Exemplos para abrir em /admin/questoes/ID: pas1-2006-q040, pas1-2007-esp-q002. Em itens de prova de língua, o texto base do grupo seguinte às vezes vira parte do item anterior.
  ```

### ⚠️ [Q7] O texto fala de mapa/figura/gráfico, mas a questão não tem imagem

- Camada: dados
- O que aconteceu:
  ```
  2 de 81 questões (2.5%). Provas mais afetadas: PAS 1 – 2007 (2). Exemplos para abrir em /admin/questoes/ID: pas1-2007-esp-q001, pas1-2007-esp-q002. Pode ser uma figura que o extrator não pegou (ou só uma menção solta ao texto). Confira os exemplos.
  ```

## ✅ O que passou

| Código | O que foi conferido | Detalhe |
|---|---|---|
| A1 | Responder questões de cada tipo (C/E, numérica, múltipla escolha, discursiva) grava a resposta |  |
| A5 | Lista de estudo: criar, adicionar questão, remover e excluir |  |
| A13 | Aluno barrado no /admin (volta para a inicial) |  |
| A14 | Aluno barrado no /professor, Word e PDF |  |
| C1 | Cadastro com dados válidos cria a conta e entra logado |  |
| C2 | Cadastro com e-mail repetido mostra mensagem clara |  |
| C5 | Sair volta ao visitante e o Voltar não mostra páginas privadas |  |
| C6 | Senha errada dá erro genérico; senha certa entra |  |
| I2 | Importação por API: chave errada e caminhos perigosos |  |
| I3 | Importação por API: recusa sem chave |  |
| K1 | TypeScript sem erros (tsc) |  |
| K2 | Testes da importação pela API (teste:importar) |  |
| K3 | Testes do painel do professor (teste:professor) |  |
| K4 | Testes da exportação Word/PDF (teste:exportar) |  |
| L0 | Contas de teste apagadas e nada sobrou | 6 conta(s) apagadas |
| P1 | Professor: painel abre, link no menu, /admin barrado |  |
| P2 | Criar uma prova pelo painel |  |
| P3 | Salvar o cabeçalho e as opções; tudo continua ao recarregar |  |
| P5 | Buscar no banco e adicionar questões |  |
| P6 | Reordenar (↑ ↓) e remover; a ordem fica salva |  |
| P7 | Baixar o Word (.docx) pelo botão |  |
| P7a | Word (.docx) baixa e é um arquivo válido com marca d'água | 1484 KB, 6 imagens |
| P8 | Abrir a página de impressão (PDF) e gerar o PDF |  |
| P8a | Página de impressão (PDF) completa e com marca d'água |  |
| S1 | Texto malicioso aparece como texto, nunca como código |  |
| S1b | Nome de lista malicioso não executa código na tela |  |
| S2 | Busca com texto estranho não dá erro 500 |  |
| V1 | Página inicial abre sem erro |  |
| V2 | Questões: lista, filtros, busca e páginas |  |
| V6 | Páginas privadas mandam o visitante para /entrar |  |
| V7 | /revisao sem login manda para /entrar |  |
| V8 | Admin e professor barram o visitante (inclusive Word e PDF) |  |
| V10 | Menu do visitante: sem Admin nem Professor |  |
| V10b | Menu do aluno: sem Admin nem Professor |  |
| A0 | Aluno abre as páginas dele |  |
| A16 | Listas do aluno e do professor não se misturam |  |
| AD1 | Admin abre todas as páginas do painel (e os links dele) | 9 páginas |
| AD1b | Páginas de detalhe do admin (prova, questão, lote) | 6 páginas |
| C3 | Senha curta e e-mail inválido não criam conta |  |
| C4 | Nome com HTML aparece como texto, sem virar formatação |  |
| C7 | E-mail em maiúsculas entra normalmente |  |
| K6 | NEXT_PUBLIC_SITE_URL não é um endereço de exemplo | https://pas-plataforma.vercel.app/ |
| L1 | Rastreador de links: nenhum link quebrado (visitante, aluno, professor, admin) | 156 páginas visitadas |
| M1 | Páginas principais sem rolagem lateral e menu abre no celular |  |
| P9 | Desligar as opções tira gabarito, fonte e campo do aluno dos dois formatos |  |
| P10 | Avaliação sem questões exporta sem quebrar |  |
| P12 | Todas as figuras da avaliação abrem (nenhuma imagem quebrada) | 5 figuras conferidas |
| P15 | Excluir a avaliação pede confirmação e a remove |  |
| Q0 | Banco de questões lido | 81 questões em 3 provas |
| Q5 | Gabarito incompatível com o tipo do item | nenhuma |
| Q6 | Múltipla escolha sem alternativas | nenhuma |
| Q8 | Figuras citadas pelas questões abrem | 86 figuras sorteadas conferidas |
| S7 | API: figura inexistente e rotas de lote sem permissão |  |
| V3 | Página de uma questão |  |
| V4 | Provas e obras |  |
| V5 | Contato, termos e privacidade |  |
| V9 | Endereço inexistente dá 404 amigável |  |

## 👤 Só uma pessoa testa (o robô não cobre)

Itens do `TESTES.md` que continuam com você. Os ★ são os que bloqueiam a publicação.

- [ ] **0.1 ★** Banco de testes: crie uma *branch* no Neon (botão Branches) e coloque a URL dela em DATABASE_URL no .env.local
- [ ] **0.2** npm run dev abre sem erro no terminal e http://127.0.0.1:3000 carrega.
- [ ] **0.3 ★** Tenha pelo menos 2 provas importadas (ex.: pas1-2005, pas1-2006) com questões dos tipos C/E, numérico, múltipl
- [ ] **0.4** Crie 3 e-mails de teste que você consiga abrir: aluno, professor, professor2. (Dica Gmail: seunome+aluno@gmail
- [ ] **0.5** Rode os testes automáticos: npm run teste:importar, npm run teste:professor, npm run teste:exportar (todos "tu
- [ ] **C8** Já logado, abrir /entrar ou /cadastrar não quebra (redireciona ou avisa).
- [ ] **C9** Fechar e reabrir o navegador: continua logado (ou pede login, conforme o esperado). Anote o que acontece.
- [ ] **A2** Responder em branco ("Ver gabarito"), marcar "tenho certeza/dúvida", e tentar responder duas vezes seguidas (d
- [ ] **A3** Questão sem gabarito: aparece "ainda não tem gabarito", sem erro.
- [ ] **A4** Filtros "nunca resolvidas / erradas / certas / revisar" (quando logado) funcionam e batem com o que você respo
- [ ] **A6** Nome de lista vazio ou gigante (300 letras): trata sem quebrar.
- [ ] **A7** Adicionar a mesma questão duas vezes: não duplica.
- [ ] **A8 ★** Criar simulado, responder algumas questões, salvar rascunho, sair, voltar e continuar, finalizar. O resultado/
- [ ] **A9** Finalizar um simulado já finalizado (voltar do navegador e enviar de novo): não duplica a nota.
- [ ] **A10 ★** /revisao (caderno de erros): mostra as erradas; ao acertar de novo, sai da lista conforme a regra.
- [ ] **A11** /desempenho: gráficos/números batem com o que você respondeu. Conta nova (sem respostas) mostra estado vazio, 
- [ ] **A12** /cursos: abre e mostra o conteúdo.
- [ ] **P4** Data inválida e campos gigantes: tratados sem quebrar.
- [ ] **P11** Título com acento, <b> e & (ex.: Prova <b>1º</b> & Cia): sai certo no site, no Word e no PDF (sem virar negrit
- [ ] **P13** Avaliação grande (40+ questões): exporta em tempo razoável (menos de ~30 s).
- [ ] **P16** As listas de estudo do professor (criadas em /listas) não aparecem em /professor.
- [ ] **P17** Professor adicionando questão pela página de Questões a uma avaliação: entra no fim da ordem.
- [ ] **R1 ★** Promover aluno a professor e entrar de novo: ganha o painel. Rebaixar para student: perde o acesso (/professor
- [ ] **R2 ★** Conta admin acessa /professor e /admin.
- [ ] **R3** Papel inválido no script (npx tsx scripts/definir-papel.ts x@x.com chefe) mostra o uso correto e não altera na
- [ ] **AD2 ★** /admin/lotes: lista as provas da pasta SAIDA; criar lote de uma prova; abrir o lote.
- [ ] **AD3 ★** Revisar: editar uma questão, mudar status, aprovar uma, aprovar todas sem alerta; aprovar gabarito.
- [ ] **AD4** Editor de recorte (/admin/lotes/[id]/recorte/[item]): desenhar um recorte, salvar, voltar ao do extrator.
- [ ] **AD5 ★** "Importar aprovadas": as questões aparecem em /questoes e no painel do professor. Importar de novo não duplica
- [ ] **AD6** Criar vários lotes de uma vez; descartar um lote; criar item manual e apagá-lo.
- [ ] **AD7 ★** /admin/questoes: listar, buscar, abrir uma, editar e salvar, ver a mudança no site.
- [ ] **AD8** Nova questão (/admin/questoes/nova) de cada tipo (C/E, numérica, múltipla, discursiva); campo obrigatório vazi
- [ ] **AD9** Excluir uma questão: some das listas e avaliações sem quebrar a página (teste: ela estava em uma avaliação de 
- [ ] **AD10** Provas: criar, editar, excluir, "sincronizar lista de provas".
- [ ] **AD11** Obras e Cursos: criar, editar, excluir.
- [ ] **AD12** Importar JSON e importar gabaritos: com arquivo certo funciona; com arquivo errado (texto qualquer, JSON quebr
- [ ] **AD13** /admin/manutencao: cada botão (apagar imagens órfãs, manuais órfãos, textos base órfãos, lotes vazios) pede co
- [ ] **I1 ★** python processar_pasta.py PDFS SAIDA --enviar http://127.0.0.1:3000 envia e cria o lote; abre em /admin/lotes.
- [ ] **I4** Com o site desligado: o extrator avisa que não conseguiu falar com o site.
- [ ] **I5** Enviar a mesma prova duas vezes: atualiza o lote, não duplica questões já revisadas.
- [ ] **S3** Mudar o número na URL de itens que são de outra pessoa (/listas/N, /simulados/N, /professor/N, /admin/lotes/N)
- [ ] **S4** Duas janelas: logado como aluno em uma e admin em outra, as ações de cada uma respeitam o papel dela.
- [ ] **S5** Sessão: apagar os cookies do site e clicar em qualquer ação: vai para /entrar sem erro técnico.
- [ ] **S6** Botão Voltar/Avançar do navegador e atualizar (F5) no meio de um formulário não duplicam registros.
- [ ] **S8** Nenhuma página mostra senha, chave, endereço do banco ou erro técnico (stack) para o usuário.
- [ ] **M2** Só com o teclado (Tab, Enter, Espaço): consegue entrar, buscar, responder e usar o painel do professor.
- [ ] **M3** Zoom 200%: nada se sobrepõe nem some.
- [ ] **M4** Contraste: npm run a11y:contraste sem falhas.
- [ ] **D1 ★** npm run build passa sem erro.
- [ ] **D2 ★** Variáveis na hospedagem (Vercel): DATABASE_URL (produção), AUTH_SECRET, as do R2, NEXT_PUBLIC_SITE_URL, contat
- [ ] **D3 ★** O SQL drizzle/0003_professor.sql foi rodado no banco de produção *antes* do deploy. Não use npm run db:push.
- [ ] **D4 ★** Faça backup do banco de produção (ou uma branch do Neon) antes de subir.
- [ ] **D5** No site publicado: refaça V1, V6, V8, C1, C6, A1, P1 e P7 (Word) com contas reais.
- [ ] **D6** Promova a sua conta real a professor/admin no banco de produção (definir-papel) e confira.

## Arquivos desta rodada

Pasta: `robo/relatorio/`
- avaliacao-261220201509.docx
- avaliacao-261220201509.pdf
- capturas-261220201509

_Para repetir: `npm run robo`. Todas as contas de teste (robo.…@example.com) são apagadas no fim._
