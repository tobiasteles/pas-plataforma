# Checklist de testes — PAS·Questões (Triênio)

Marque `[x]` ao passar. Itens com ★ são **críticos**: se falharem, o site não deve ir ao ar.
Cada item tem um código (V1, A3, P5...). Use o mesmo código ao anotar um problema e quando o robô de testes apontar um erro.

## Como usar (leia primeiro)

**Onde começar:** Parte 0. **Onde parar:** quando todos os ★ das partes 1 a 9 estiverem marcados e a tabela de problemas não tiver nenhum "crítico" aberto. Os itens sem ★ são o polimento: faça se der tempo, em qualquer ordem.

**Ordem e tempo:** a ordem abaixo é a melhor (cada parte prepara a seguinte). Calcule 3 a 4 horas para tudo; só os ★ levam cerca de 1h30.

**Regras de ouro**
1. Teste em um **banco de testes**, não no banco do site publicado (veja 0.1). A parte 6 (Admin > Manutenção) apaga dados.
2. Use **duas janelas**: uma normal e uma anônima (Ctrl+Shift+N). Assim você fica logado como pessoas diferentes ao mesmo tempo.
3. Quando algo parecer estranho, anote na hora (tabela no fim): código do item, o que fez, o que esperava, o que aconteceu, print.
4. Teste também o **errado**: campo vazio, texto enorme, acento, e-mail repetido. Quase todo bug mora aí.

---

## Parte 0 — Preparação

- [x] **0.1 ★** Banco de testes: crie uma *branch* no Neon (botão Branches) e coloque a URL dela em `DATABASE_URL` no `.env.local`. Rode o SQL de `drizzle/0003_professor.sql` nela. Se não criar, **pule a Parte 6.8** e tenha um backup.
- [x] **0.2** `npm run dev` abre sem erro no terminal e `http://127.0.0.1:3000` carrega.
- [x] **0.3 ★** Tenha pelo menos **2 provas importadas** (ex.: `pas1-2005`, `pas1-2006`) com questões dos tipos C/E, numérico, múltipla escolha e discursiva (veja 6.2).
- [x] **0.4** Crie 3 e-mails de teste que você consiga abrir: `aluno`, `professor`, `professor2`. (Dica Gmail: `seunome+aluno@gmail.com`, `seunome+prof@gmail.com`, `seunome+prof2@gmail.com`.) - Na parte de criação de contas, não tem um lance de esqueci a senha. 
- [x] **0.5** Rode os testes automáticos: `npm run teste:importar`, `npm run teste:professor`, `npm run teste:exportar` (todos "tudo certo") e `npx tsc --noEmit` (sem erro).

---

## Parte 1 — Visitante (sem login, janela anônima)

- [x] **V1 ★** A página inicial abre, sem erro e sem texto quebrado. (O menu hamburgue do celular precisa aparecer mais suave)
- [x] **V2 ★** `/questoes`: aparece a lista, os filtros funcionam (etapa, disciplina, ano, tipo) e a busca por palavra acha questões. Paginação: próxima e anterior.
- [ ] **V3** Abra uma questão (`/questao/...`): texto, figuras e (se houver) texto de apoio aparecem. Voltar do navegador funciona.
- [ ] **V4** `/provas` e uma prova (`/provas/...`); `/obras` e uma obra.
- [ ] **V5** `/contato`, `/termos`, `/privacidade` abrem e têm texto.
- [ ] **V6 ★** Entrar direto pelo endereço em cada uma destas deve mandar para `/entrar`: `/listas`, `/simulados`, `/desempenho`, `/cursos`, `/bem-vindo`.
- [ ] **V7 ★** `/revisao` sem login: deve mandar para `/entrar` (ou mostrar aviso claro). *Atenção: o middleware não lista `/revisao`, então a própria página precisa proteger.*
- [ ] **V8 ★** `/admin` e `/professor` (e `/professor/1`, `/professor/1/docx`, `/professor/1/imprimir`) sem login: mandam para `/entrar`. Nunca mostram conteúdo.
- [ ] **V9** Endereço inexistente (`/qualquer-coisa`) mostra página de "não encontrado" amigável, sem erro técnico.
- [ ] **V10 ★** Menu: sem login só aparecem "Entrar" e "Cadastrar" (nada de Admin/Professor).

---

## Parte 2 — Conta (cadastro, login, sair)

Na janela anônima, em `/cadastrar`:

- [ ] **C1 ★** Cadastro com dados válidos (e-mail `aluno`): cria a conta, entra logado e vai para `/bem-vindo` (ou página seguinte esperada).
- [ ] **C2 ★** Cadastro com o **mesmo e-mail** de novo: mensagem clara, sem erro técnico.
- [ ] **C3** E-mail inválido (`abc`), senha muito curta, nome vazio: mensagens claras e nada é criado.
- [ ] **C4** Nome com acento e caracteres especiais (`José D'Ávila <b>`): salva e aparece certo (sem virar HTML).
- [ ] **C5 ★** Sair: volta ao estado de visitante; o botão Voltar do navegador **não** mostra páginas privadas.
- [ ] **C6 ★** Entrar com a senha certa funciona; com senha errada mostra erro genérico ("e-mail ou senha incorretos"), sem dizer qual dos dois errou.
- [ ] **C7** E-mail em maiúsculas (`ALUNO@...`) entra normalmente.
- [ ] **C8** Já logado, abrir `/entrar` ou `/cadastrar` não quebra (redireciona ou avisa).
- [ ] **C9** Fechar e reabrir o navegador: continua logado (ou pede login, conforme o esperado). Anote o que acontece.

---

## Parte 3 — Aluno (logado como `aluno`)

**Questões e respostas**
- [ ] **A1 ★** Modo treino: responda uma questão **C/E**, uma **numérica** (000–999), uma **múltipla escolha** e uma **discursiva**. O feedback (certo/errado/gabarito/explicação) aparece em cada uma.
- [ ] **A2** Responder em branco ("Ver gabarito"), marcar "tenho certeza/dúvida", e tentar responder duas vezes seguidas (duplo clique): não duplica nem quebra.
- [ ] **A3** Questão sem gabarito: aparece "ainda não tem gabarito", sem erro.
- [ ] **A4** Filtros "nunca resolvidas / erradas / certas / revisar" (quando logado) funcionam e batem com o que você respondeu.

**Listas de estudo (`/listas`)**
- [ ] **A5 ★** Criar lista, adicionar questões (pela página de Questões), ver a lista, remover uma questão, excluir a lista.
- [ ] **A6** Nome de lista vazio ou gigante (300 letras): trata sem quebrar.
- [ ] **A7** Adicionar a mesma questão duas vezes: não duplica.

**Simulados (`/simulados`)**
- [ ] **A8 ★** Criar simulado, responder algumas questões, salvar rascunho, sair, voltar e continuar, finalizar. O resultado/nota aparece e faz sentido (certo soma, errado desconta, em branco = 0).
- [ ] **A9** Finalizar um simulado já finalizado (voltar do navegador e enviar de novo): não duplica a nota.

**Revisão, desempenho e cursos**
- [ ] **A10 ★** `/revisao` (caderno de erros): mostra as erradas; ao acertar de novo, sai da lista conforme a regra.
- [ ] **A11** `/desempenho`: gráficos/números batem com o que você respondeu. Conta nova (sem respostas) mostra estado vazio, não erro.
- [ ] **A12** `/cursos`: abre e mostra o conteúdo.

**O que o aluno NÃO pode**
- [ ] **A13 ★** `/admin` (e subpáginas) como aluno: volta para a página inicial. Menu **não** mostra Admin nem Professor.
- [ ] **A14 ★** `/professor`, `/professor/1`, `/professor/1/docx` e `/professor/1/imprimir` como aluno: volta para a página inicial, nada é baixado.
- [ ] **A15 ★** Abrir uma lista de **outra pessoa** pelo número (`/listas/1`, `/listas/2`...): não pode mostrar conteúdo alheio.
- [ ] **A16** As listas/provas do professor **não** aparecem em `/listas` do aluno.

---

## Parte 4 — Professor

Promova a conta (no terminal, na pasta `trienio`):
`npx tsx scripts/definir-papel.ts SEU-EMAIL-PROF professor` e depois **saia e entre de novo**. Faça o mesmo com `professor2`.

- [ ] **P1 ★** Aparece o link **Professor** no menu; `/professor` abre; `/admin` continua barrado (volta para `/`).
- [ ] **P2 ★** Criar uma **Prova** e uma **Lista de exercícios**; ficam na lista de `/professor` com o tipo certo.
- [ ] **P3 ★** Em `/professor/[id]`: preencher escola, turma, disciplina, data, instruções, marcar/desmarcar as 3 opções e **Salvar**; recarregar a página e tudo continua igual.
- [ ] **P4** Data inválida e campos gigantes: tratados sem quebrar.
- [ ] **P5 ★** Buscar questões por etapa/disciplina/ano/tipo/palavra; "+ Adicionar" funciona; a questão passa a mostrar "✓ já na avaliação".
- [ ] **P6 ★** Subir (↑), descer (↓) e remover; ↑ na primeira e ↓ na última não fazem nada estranho; a ordem fica salva ao recarregar.
- [ ] **P7 ★** **Word:** baixar e abrir no Word. Confira: cabeçalho com instituição/título/turma, campo de nome e matrícula (se marcado), instruções, questões numeradas **1..n**, figuras visíveis, marca d'água em todas as páginas, rodapé "página X de Y", gabarito no fim (se marcado), discursiva com linhas.
- [ ] **P8 ★** **PDF:** abrir "PDF (imprimir)", imprimir > Salvar como PDF. Confira marca d'água em **todas** as páginas, figuras visíveis, nenhuma questão cortada no meio de forma ilegível, gabarito em página própria.
- [ ] **P9** Desmarcar gabarito / nome e matrícula / fonte, salvar e exportar de novo: some do documento nos **dois** formatos.
- [ ] **P10** Avaliação **vazia**: os botões de exportar não aparecem (ou avisam).
- [ ] **P11** Título com acento, `<b>` e `&` (ex.: `Prova <b>1º</b> & Cia`): sai certo no site, no Word e no PDF (sem virar negrito).
- [ ] **P12** Questão com figura que sumiu/sem imagem: a exportação não quebra (aparece "[figura indisponível]").
- [ ] **P13** Avaliação grande (40+ questões): exporta em tempo razoável (menos de ~30 s).
- [ ] **P14 ★** **Isolamento:** logado como `professor2`, abra `/professor/ID-DO-PROFESSOR1`, `/docx` e `/imprimir` desse ID: deve dar "não encontrada". Não aparece na lista dele.
- [ ] **P15** Excluir avaliação: pede confirmação, some da lista; as questões continuam no banco.
- [ ] **P16** As listas de estudo do professor (criadas em `/listas`) não aparecem em `/professor`.
- [ ] **P17** Professor adicionando questão pela página de Questões a uma avaliação: entra no **fim** da ordem.

---

## Parte 5 — Papéis (promover, rebaixar)

- [ ] **R1 ★** Promover `aluno` a professor e **entrar de novo**: ganha o painel. Rebaixar para `student`: perde o acesso (`/professor` volta para `/`) após novo login.
- [ ] **R2 ★** Conta **admin** acessa `/professor` e `/admin`.
- [ ] **R3** Papel inválido no script (`npx tsx scripts/definir-papel.ts x@x.com chefe`) mostra o uso correto e não altera nada.

---

## Parte 6 — Admin (logado como admin)

**6.1 Painel**
- [ ] **AD1 ★** `/admin` abre; todos os links levam a páginas que carregam.

**6.2 Lotes (importar provas do extrator)**
- [ ] **AD2 ★** `/admin/lotes`: lista as provas da pasta `SAIDA`; criar lote de **uma** prova; abrir o lote.
- [ ] **AD3 ★** Revisar: editar uma questão, mudar status, aprovar uma, aprovar todas sem alerta; aprovar gabarito.
- [ ] **AD4** Editor de recorte (`/admin/lotes/[id]/recorte/[item]`): desenhar um recorte, salvar, voltar ao do extrator.
- [ ] **AD5 ★** "Importar aprovadas": as questões aparecem em `/questoes` e no painel do professor. Importar de novo **não duplica**.
- [ ] **AD6** Criar vários lotes de uma vez; descartar um lote; criar item manual e apagá-lo.

**6.3 Questões**
- [ ] **AD7 ★** `/admin/questoes`: listar, buscar, abrir uma, **editar** e salvar, ver a mudança no site.
- [ ] **AD8** Nova questão (`/admin/questoes/nova`) de cada tipo (C/E, numérica, múltipla, discursiva); campo obrigatório vazio mostra erro claro.
- [ ] **AD9** Excluir uma questão: some das listas e avaliações sem quebrar a página (teste: ela estava em uma avaliação de professor).

**6.4 Provas, obras, cursos**
- [ ] **AD10** Provas: criar, editar, excluir, "sincronizar lista de provas".
- [ ] **AD11** Obras e Cursos: criar, editar, excluir.

**6.5 Importar JSON / gabaritos**
- [ ] **AD12** Importar JSON e importar gabaritos: com arquivo certo funciona; com arquivo errado (texto qualquer, JSON quebrado) mostra erro claro, sem quebrar.

**6.8 Manutenção (⚠ só em banco de teste)**
- [ ] **AD13** `/admin/manutencao`: cada botão (apagar imagens órfãs, manuais órfãos, textos base órfãos, lotes vazios) pede confirmação, informa o que fez e **não apaga nada que esteja em uso** (confira que as figuras das questões continuam abrindo).

---

## Parte 7 — Importação pela API do extrator

Com `IMPORTAR_KEY` no `.env.local` (site reiniciado) e no terminal do extrator:

- [ ] **I1 ★** `python processar_pasta.py PDFS SAIDA --enviar http://127.0.0.1:3000` envia e cria o lote; abre em `/admin/lotes`.
- [ ] **I2 ★** Com chave **errada**: mensagem clara de chave inválida, nada é gravado.
- [ ] **I3 ★** Sem `IMPORTAR_KEY` no site: o endpoint responde "desligada" (503), e o extrator avisa.
- [ ] **I4** Com o site desligado: o extrator avisa que não conseguiu falar com o site.
- [ ] **I5** Enviar a mesma prova duas vezes: atualiza o lote, não duplica questões já revisadas.

---

## Parte 8 — Segurança e robustez (o "teste do mau")

- [ ] **S1 ★** Digitar `<script>alert(1)</script>` em: nome da conta, nome de lista, título de avaliação, instruções, busca. **Nunca** deve aparecer um alerta nem formatação (tem que aparecer o texto literal).
- [ ] **S2 ★** Texto de busca estranho (`"`, `'`, `%`, `\`, `-`, 300 letras): a busca não dá erro 500.
- [ ] **S3** Mudar o número na URL de itens que são de outra pessoa (`/listas/N`, `/simulados/N`, `/professor/N`, `/admin/lotes/N`): nunca mostra dado alheio.
- [ ] **S4** Duas janelas: logado como aluno em uma e admin em outra, as ações de cada uma respeitam o papel dela.
- [ ] **S5** Sessão: apagar os cookies do site e clicar em qualquer ação: vai para `/entrar` sem erro técnico.
- [ ] **S6** Botão Voltar/Avançar do navegador e atualizar (F5) no meio de um formulário não duplicam registros.
- [ ] **S7** Chamar `/api/img/nome-que-nao-existe` e `/api/lote/1/img` sem ser admin: 404/negado, sem erro técnico.
- [ ] **S8** Nenhuma página mostra senha, chave, endereço do banco ou erro técnico (stack) para o usuário.

---

## Parte 9 — Celular, teclado e leitura de tela

- [ ] **M1 ★** No celular (ou janela estreita): menu abre/fecha, questões, responder, lista e painel do professor usáveis, sem scroll lateral.
- [ ] **M2** Só com o teclado (Tab, Enter, Espaço): consegue entrar, buscar, responder e usar o painel do professor.
- [ ] **M3** Zoom 200%: nada se sobrepõe nem some.
- [ ] **M4** Contraste: `npm run a11y:contraste` sem falhas.

---

## Parte 10 — Antes de publicar

- [ ] **D1 ★** `npm run build` passa sem erro.
- [ ] **D2 ★** Variáveis na hospedagem (Vercel): `DATABASE_URL` (produção), `AUTH_SECRET`, as do R2, `NEXT_PUBLIC_SITE_URL`, contatos. **Sem** `IMPORTAR_KEY` (o endpoint grava em disco e não funciona na Vercel).
- [ ] **D3 ★** O SQL `drizzle/0003_professor.sql` foi rodado no banco de **produção** *antes* do deploy. Não use `npm run db:push`.
- [ ] **D4 ★** Faça backup do banco de produção (ou uma branch do Neon) antes de subir.
- [ ] **D5** No site publicado: refaça V1, V6, V8, C1, C6, A1, P1 e P7 (Word) com contas reais.
- [ ] **D6** Promova a sua conta real a professor/admin no banco de produção (`definir-papel`) e confira.

---

## Registro de problemas

| Código | O que fiz | O que esperava | O que aconteceu | Gravidade (crítico / médio / leve) | Corrigido? |
|---|---|---|---|---|---|
| | | | | | |
| | | | | | |

**Gravidade:** *crítico* = dado vazado, perda de dado, ninguém consegue usar. *médio* = recurso não funciona, mas há contorno. *leve* = visual/texto.

## Quando posso dizer que acabou?

1. Todos os itens ★ marcados.
2. Nenhum problema **crítico** aberto na tabela.
3. O robô de testes (próxima etapa) rodou sem falhas ★ no banco de testes.
4. Backup feito e SQL de produção aplicado (D3, D4).
