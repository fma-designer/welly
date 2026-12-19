# Welly

> **Origem:** este é o código-fonte da app publicada no artefacto [Welly](https://claude.ai/artifact/Syk6ivbMqVHNSJMnPxFtxk).
> `npm run build:static` gera `dist-static/index.html`, publicado no artefacto (com `welly.svg` ao lado) na versão `1797596385-ab30`.

Gestão para estúdios e espaços de saúde e bem-estar: Pilates, yoga, fisioterapia, treino e terapias. A app é a ferramenta da equipa; a landing de venda está em `/site` (sem checkout público).

**Stack:** React 18, TypeScript, Vite, Tailwind CSS, Lucide, Node.js (Express) e SQLite (better-sqlite3).
Interface em português de Portugal, valores em euros, tema claro por omissão com alternador para escuro.

## Arranque rápido

```bash
npm install
npm run dev          # API (http://localhost:3001) + frontend (http://localhost:5173)
```

Na primeira execução é criada a base de dados `data/welly.db` com dados de demonstração.

| Script | O que faz |
| --- | --- |
| `npm run dev` | API Express + frontend Vite em paralelo |
| `npm run dev:server` | Só a API (recarrega ao editar) |
| `npm run dev:client` / `npm run demo` | Só o frontend. Sem API, usa o Modo Demo |
| `npm run build` | Type-check (cliente e servidor) + build de produção para `dist/` |
| `npm run typecheck` | Só o type-check |
| `npm start` | Produção: a API serve também o frontend de `dist/` em http://localhost:3001 |
| `npm run preview` | Serve `dist/` com o Vite (útil para testar o Modo Demo compilado) |
| `npm test` | Corre os testes automáticos (marcações, packs, pagamentos, lembretes, base de dados) |
| `npm run db:reset` | Repõe a base de dados com os dados de demonstração |

Envio de emails das campanhas (opcional): `WELLY_SMTP_URL` (ex.: `smtps://utilizador:senha@smtp.exemplo.pt:465`)
e `WELLY_MAIL_FROM` (endereço remetente, ex.: `ola@welly.pt`). Sem elas, as campanhas são enviadas à mão pelo
email do estúdio, e os lembretes automáticos ficam desligados. `WELLY_PUBLIC_URL` (ex.: `https://app.estudio.pt`)
põe o link de marcações de cada cliente no lembrete da aula.

**Pagamentos de cada estúdio.** O dinheiro vai sempre para a conta do próprio estúdio, nunca para uma conta
da Welly. Tudo se configura na ficha do estúdio, na secção «Pagamentos» (só administradores):

- **MB WAY e Multibanco (ifthenpay):** o estúdio cria a sua conta na ifthenpay e cola a chave MB WAY e a chave
  anti-phishing. As chaves ficam só no servidor (a app só mostra os 4 últimos caracteres). O endereço dos avisos
  de pagamento de cada estúdio aparece no painel, pronto a copiar, e é este:
  `<endereço>/api/ifthenpay/callback/<id do estúdio>?key=[ANTI_PHISHING_KEY]&entity=[ENTITY]&reference=[REFERENCE]&amount=[AMOUNT]&payment_datetime=[PAYMENT_DATETIME]&requestId=[REQUEST_ID]`.
  Quando um cliente paga, a fatura fica paga e o recibo é emitido. Se a mesma referência servir a duas faturas
  em aberto, o Welly não escolhe e cria uma tarefa para a equipa confirmar.
- **Cartão (Stripe Connect):** o servidor precisa de `WELLY_STRIPE_SECRET_KEY` (chave secreta da plataforma
  Welly, com o Connect ativo) e de `WELLY_STRIPE_WEBHOOK_SECRET`. O webhook aponta para
  `<endereço>/api/stripe/webhook`, com os eventos `checkout.session.completed`,
  `checkout.session.async_payment_succeeded` e `account.updated`, e com «Listen to events on Connected accounts»
  ligado. Em «Ligar pagamentos», o estúdio cria a sua conta Express na página da Stripe (dados da empresa e
  IBAN). Depois disso, o link de marcações mostra «Pagar com cartão» nas faturas em aberto. A comissão da Welly
  é `WELLY_STRIPE_FEE_PERCENT` (%, 0 por omissão).
- `WELLY_IFTHENPAY_KEY` e `WELLY_MBWAY_KEY` (uma conta para o servidor todo) continuam a funcionar, mas só para
  estúdios sem chaves próprias, e só no endereço antigo `/api/ifthenpay/callback`.

### Contas de exemplo (base de dados local)

Palavra-passe de todas: `welly2026`

| Email | Perfil |
| --- | --- |
| `marta@welly.pt` | Admin (diretora): vê notas de saúde e remunerações |
| `rui@welly.pt` | Equipa (receção) |
| `ines@welly.pt` | Equipa (professora) |
| `sofia@welly.pt` | Equipa (receção), só Lisboa |

O papel é definido por estúdio. A Marta é admin no Porto e em Lisboa. A Inês é equipa no Porto e admin
(coordenadora) em Lisboa. O Rui só tem acesso ao Porto e a Sofia só a Lisboa.

## Modo Demo

No ecrã de entrada escolhe um perfil em **Modo Demo**. Toda a base de dados passa a viver em
`localStorage`, na chave **`welly-demo-v6`**, e **não é feito nenhum pedido de rede**: podes parar a API
(ou nunca a arrancar, com `npm run demo`) e navegar, registar presenças, faturar, criar tarefas e
conversar no chat. O menu do utilizador (canto inferior esquerdo) permite trocar de perfil (admin ou equipa)
e **repor os dados demo**.

O Modo Demo corre exatamente a mesma camada de serviços do servidor (`shared/services.ts`) sobre uma
base de dados em memória, por isso as regras (permissões, projeção da agenda, automações) são iguais.

Atalho de partilha: `?demo=stf_marta` (ou outro id de perfil) abre logo o Modo Demo com esse perfil.

## Design

Visual suave e claro por omissão: fundo lilás, cartões brancos muito redondos, metas em blocos pastel e
navegação em pílula (com barra inferior no telemóvel). Tem tema escuro alternativo. Está descrito em `DESIGN.md`; o contexto
do produto está em `PRODUCT.md`.

## Módulos

- **Visão geral:** o mês face às **metas** (faturação recebida, novos clientes, ocupação), cada uma com a
  barra de progresso, o risco do ritmo esperado e a comparação com o mês anterior. Há também o gráfico do
  recebido acumulado contra o ritmo da meta, com uma faixa por dia, as aulas de hoje com estado, os alertas
  (cada um com a sua ação), a ocupação por modalidade, a faturação dos últimos 6 meses, a assiduidade, as
  tarefas e a atividade. Dá para navegar entre meses. As metas são sugeridas a partir dos últimos três
  meses, e o admin de cada estúdio ajusta-as em "Rever/Editar metas" (`goals.month`, `goals.set`).
  Os **anéis do mês** mostram a saúde do estúdio: **assiduidade** (inscritos que vieram ÷ inscritos, nas aulas
  com presenças registadas), **cobrança** (pago ÷ faturado no mês) e **retenção** (clientes do mês
  anterior que já voltaram); cada um leva à página onde se resolve (`goals.month` → `health`).
- **Clientes:** ficha completa com consentimentos RGPD (dados, saúde, marketing, com data),
  exportação dos dados (art. 15.º/20.º) e anonimização (art. 17.º, só admin, mantém a faturação).
  As **notas de saúde** só são devolvidas pela API a administradores; membros veem-nas como protegidas e
  não as podem alterar (403).
- **Professores:** remuneração **fixa mensal** ou **por sessão** (aulas efetivamente dadas × tarifa).
  Substituições contam para quem deu a aula; cancelamentos não contam. Mostra o valor a pagar até hoje e a
  previsão do mês. Valores visíveis só para admin. Cada professor tem o **mês aula a aula** (dadas, previstas,
  canceladas, horas dadas, substituições que cobriu e que entregou) e há exportação para Excel do mês de um
  professor ou de todos. O ícone de calendário dá o link para subscrever as aulas no telemóvel (`.ics`).
- **Modalidades:** duração, lotação, preço avulso, nível, ocupação e procura em espera.
- **Agenda e séries semanais:** as aulas nunca são gravadas uma a uma. São **projetadas em leitura**
  a partir das séries (`shared/projection.ts`): função pura, ordenada e determinística. Cancelar uma aula
  ou substituir o professor num dia cria uma *exceção* só para essa ocorrência. Terminar uma série mantém o
  histórico.
- **Saída de clientes:** na ficha, o último dia de uma cliente que avisou que vai sair (e o motivo). Até
  esse dia continua a ocupar o lugar; a partir do dia seguinte deixa de contar nas aulas (`shared/projection.ts`)
  e o lugar fica livre. As **Vagas disponíveis** mostram em cada turma "1 lugar livre a partir de …" e
  quem sai, mesmo nas turmas completas, e o cartão "Vagas em breve" (`agenda.openings` → `freeing`, `soon`).
  Numa turma completa dá para **inscrever já alguém a partir dessa data** ("Inscrever a partir de …"):
  a inscrição fica guardada com data de início (`series.clientStarts`, `agenda.enroll` com `from`) e a pessoa
  só conta nas aulas a partir desse dia. O Welly não deixa reservar o mesmo lugar duas vezes.
- **Vagas disponíveis:** escolhe o cliente (pesquisa por nome, email ou telemóvel, ou cria um novo ali
  mesmo), filtra por modalidade, dia e período e inscreve-o com um clique. Cada turma mostra os lugares
  livres, o professor, a sala e a próxima aula. Avisa se o horário choca com outra turma do cliente,
  destaca as turmas que batem com os pedidos dele na lista de espera e, nas turmas completas, põe-no em
  lista de espera. Também se pode começar pela turma. A ficha do cliente tem o atalho "Inscrever numa turma".
- **Presenças:** presente, falta ou justificada, alunos avulsos e "todos presentes". Automações:
  - **Follow-up pós-visita:** na primeira presença de sempre ou numa aula experimental, cria uma tarefa
    para o dia seguinte.
  - **3 faltas seguidas:** à 3.ª falta não justificada consecutiva, cria uma tarefa de contacto (alta
    prioridade). Se a pessoa voltar, o alerta fecha sozinho. Ambas são idempotentes.
- **Lista de espera:** pedidos agrupados por procura (modalidade + dia + período), ordenados pelo número de
  pessoas, com vagas livres nas turmas compatíveis e inscrição direta.
- **Faturação:** faturas manuais numeradas (`FI 2026/0001`), pagamento por MB WAY, Multibanco, numerário,
  transferência ou cartão, com emissão de **recibo interno** numerado (`RI 2026/0001`) imprimível.
  Os recibos são documentos internos e não substituem faturação certificada pela AT.
- **Faturar o mês:** com o preço de cada mensalidade na ficha do estúdio, o botão «Faturar o mês» na
  Faturação lista quem ainda não tem a mensalidade do mês (com o desconto da ficha) e emite as faturas todas
  de uma vez. A partir do dia 20 propõe o mês seguinte.
- **Descontos na mensalidade:** na ficha do cliente (só admin) dá para pôr um desconto em **percentagem** ou
  **valor fixo**, com motivo (família, estudante, protocolo, …) e data de fim opcional. É aplicado sozinho a
  todas as faturas desse cliente enquanto for válido; o admin pode mudar ou tirar o desconto numa fatura
  concreta. A fatura guarda subtotal, desconto e motivo, e o recibo mostra-os.
- **Campanhas de email** (só admin): a mesma mensagem para vários clientes de uma vez, por grupo (ativos,
  experimentais, pausados, inativos), com modelos, `{nome}` personalizado e pré-visualização. Uma
  **promoção ou novidade** só vai para quem deu consentimento de marketing (RGPD) e leva uma linha para deixar
  de receber; um **aviso do estúdio** (horários, fecho) vai para todos os do grupo com email. Com SMTP
  configurado (`WELLY_SMTP_URL`, `WELLY_MAIL_FROM`), o servidor envia um email a cada cliente, com resposta
  para o email do estúdio. Sem SMTP (e no Modo Demo) a campanha fica **preparada**: abre o email do estúdio
  com os clientes em Bcc (em grupos de 40), ou copia endereços e texto, e depois marca-se como enviada
  (`campaigns.list`, `campaigns.audience`, `campaigns.send`, `campaigns.get`, `campaigns.markSent`,
  `campaigns.remove`).
- **Despesas e lucro** (só admin): regista os gastos do estúdio (renda, anúncios nas redes sociais, limpeza,
  água/luz/internet, equipamento, software, contabilidade e seguros, outros), pontuais ou **mensais** (contam
  todos os meses até serem terminadas, sem apagar o histórico). Mostra o **lucro real** do mês: recebido −
  despesas − professores (calculados pela agenda, como na página Professores), a margem, o que falta receber,
  para onde vai o dinheiro e o lucro dos últimos seis meses (`expenses.month`, `expenses.create`,
  `expenses.update`, `expenses.stop`, `expenses.remove`). Num mês em curso, recebido e professores contam até
  hoje e as despesas contam o mês inteiro.
- **Packs de aulas:** o saldo conta a partir da fatura de pack mais recente («Pack 10 aulas»): presenças e
  faltas sem aviso gastam aulas, as justificadas não. Aparece na ficha, na lista de clientes e na chamada; com 2
  ou menos aulas entra em «Precisa de atenção» e no Acompanhamento («Pack a acabar», com modelo de mensagem), e
  quando acaba é criada uma tarefa para renovar.
- **Marcações pelos clientes:** na ficha, «Link de marcações» cria um link pessoal e secreto
  (`/marcar/<segredo>`) para enviar por WhatsApp. Sem conta nem palavra-passe, o cliente vê as suas aulas dos
  próximos 14 dias, desmarca até 2 horas antes (o lugar fica livre só nesse dia), marca aulas com vaga e vê os
  pagamentos em aberto com a referência Multibanco. As marcações ficam na tabela `bookings` (`extra` ocupa um
  lugar, `ausencia` liberta-o) e aparecem na chamada. O link pode ser trocado, e o antigo deixa de funcionar.
  API pública: `GET /api/portal/:token`, `POST /api/portal/:token/book` e `/cancel`.
  «Pôr no calendário» subscreve as aulas no calendário do telemóvel (`GET /api/portal/:token/aulas.ics`);
  os professores têm o seu feed em `GET /api/calendario/:segredo`. Atualizam sozinhos.
- **Lembretes automáticos** (Ficha do estúdio): por email, a aula de amanhã (às 17h) e as faturas em atraso
  (a partir das 10h, de 7 em 7 dias, até 3 vezes). O servidor corre-os de meia em meia hora quando há SMTP;
  cada lembrete fica registado na tabela `reminders` para não repetir. Também os **parabéns no dia de anos**
  (às 9h, com a data de nascimento da ficha; quem nasceu a 29 de fevereiro recebe a 28 nos anos comuns), com
  uma oferta opcional que só vai para quem aceitou comunicações do estúdio.
- **Relatório mensal** (Ficha do estúdio, só admin): no dia 1, a partir das 8h, cada administrador do estúdio
  recebe por email o relatório do mês anterior (recebido, despesas, professores, resultado, clientes novos e
  saídas, aulas dadas, ocupação, assiduidade, metas e o que pede atenção), em HTML e em texto. A ficha mostra a
  pré-visualização de qualquer mês e tem «Enviar agora». Precisa de SMTP; `lastReportMonth` evita repetições.
- **Multibanco e MB WAY:** com a entidade e a subentidade da ifthenpay na ficha do estúdio, cada fatura em
  aberto tem uma referência Multibanco gerada localmente (algoritmo offline da ifthenpay, `shared/multibanco.ts`).
  Na Faturação, o botão de envio mostra a referência, o MB WAY e o IBAN, prontos a mandar por WhatsApp ou email;
  os mesmos dados vão no lembrete de pagamento e no link de marcações. O pagamento continua a ser registado à mão.
- **App no telemóvel:** com a API ativa, o Welly instala-se no ecrã principal (menu do utilizador,
  «Instalar no telemóvel»; no iPhone, Partilhar → Adicionar ao ecrã principal). Abre sem rede com a sessão
  guardada; os dados e as ações precisam de ligação. A versão de demonstração online não instala.
- **Tarefas:** quadro Por fazer / Em curso / Feito, filtros para as minhas e as criadas por automação.
- **Ficha do estúdio:** dados da empresa (denominação social, NIF/NIPC, CAE, morada fiscal, regime e
  taxa de IVA), dados bancários (titular, IBAN, BIC) e identificador de credor SEPA, com validação dos
  dígitos de controlo (`shared/validation.ts`). Escolhe o programa de faturação (Moloni, InvoiceXpress,
  TOConline) e o prestador de débito direto SEPA (GoCardless, Stripe, easypay, ifthenpay). Uma lista mostra
  o que falta para cada ligação. Só admin edita. Os recibos usam estes dados. As chaves de API dos
  prestadores ficam no servidor, nunca na ficha.
- **Vários estúdios:** clientes, professores, modalidades, agenda, presenças, lista de espera, faturação
  (com numeração própria), tarefas, chat e atividade pertencem a um estúdio. Quem tem acesso a mais do que um
  troca no seletor da barra lateral; os administradores criam estúdios novos (começam vazios).
  **Todos os estúdios** (no seletor) mostra os números de cada um lado a lado: clientes, ocupação,
  assiduidade, recebido e por receber (só onde a pessoa é admin) e o que precisa de atenção.
- **Equipa:** quem tem acesso ao estúdio ativo, com papel (Admin ou Equipa) e função **por estúdio**.
  Os administradores adicionam pessoas pelo email: se a conta já existir noutro estúdio, é ligada; se não,
  é criada com uma palavra-passe temporária mostrada uma só vez (no Modo Demo não há palavras-passe).
  Também mudam o papel e a função, repõem a palavra-passe de quem se esqueceu e retiram o acesso. Regras aplicadas no servidor: há sempre pelo menos
  um administrador por estúdio, ninguém retira o próprio acesso, e quem fica sem estúdios deixa de conseguir
  entrar.
- **Palavras-passe:** cada pessoa muda a sua no menu do utilizador ("Mudar palavra-passe"). Tem de indicar a
  atual, e as outras sessões abertas são terminadas. Quem entra com uma palavra-passe temporária vê primeiro
  um ecrã para escolher a sua, e a API recusa qualquer outra operação até isso estar feito. Regras: pelo menos
  10 caracteres, diferente da atual e da temporária, sem o email e sem as mais óbvias (`passwordProblem` em
  `shared/services.ts`, usada no servidor e na interface). No Modo Demo não há palavras-passe.
- **Chat de equipa:** canais Geral, Receção e Professores (atualiza a cada 4 s com a API ativa).

## Planos de subscrição

Cada estúdio tem um plano (`subscription`): **Essencial** (29 €), **Estúdio** (59 €) ou **Multi-espaço** (99 €). O que fica em cada plano decide-se só em `shared/plans.ts`:

- **Essencial**: agenda, presenças, clientes, professores, modalidades, uma visão geral simples e equipa até 3 pessoas.
- **Estúdio**: tudo do Essencial mais vagas e lista de espera, acompanhamento, faturação, despesas, campanhas, tarefas, chat, link de marcações, calendário no telemóvel, lembretes e parabéns, metas e anéis, equipa sem limite.
- **Multi-espaço**: tudo, mais vários estúdios, «Todos os estúdios», relatório mensal e pagamentos Multibanco confirmados pela ifthenpay.

O servidor recusa (402) as operações fora do plano, desliga os envios automáticos, o link de marcações e o calendário. Na app, as páginas fora do plano ficam no menu com um cadeado e abrem o ecrã de mudar de plano. O administrador muda de plano na ficha do estúdio (`studio.setPlan`). Estúdios sem plano gravado ficam com o Multi-espaço, para nada deixar de funcionar.

## Arquitetura

```
shared/      Tipos, esquema, projeção da agenda, serviços (regras de negócio) e seed determinístico
server/      Express + better-sqlite3 (tabelas reais por entidade), autenticação por token
client/      React + Vite + Tailwind. lib/api.ts escolhe HTTP ou Modo Demo (lib/demo.ts)
data/        Base de dados SQLite (ignorada pelo git)
```

- API: `GET /api/rpc/<operação>?input=<JSON>` para leituras e `POST /api/rpc/<operação>` para escritas,
  ambas com `Authorization: Bearer <token>`. Autenticação em `/api/auth/login`, `/api/auth/me`,
  `/api/auth/logout`. Palavras-passe com scrypt.
- As permissões são aplicadas na camada de serviços, nunca só na interface.
- **Isolamento por estúdio:** cada pedido leva o estúdio ativo (cabeçalho `x-welly-studio`), validado contra
  os acessos da pessoa (`staff.memberships`: estúdio, papel e função). Em cada pedido a pessoa age com o
  papel que tem nesse estúdio. Os serviços recebem uma vista da base de dados limitada a esse
  estúdio (`scopedDb` em `shared/db.ts`): só lê os registos dele, carimba `studioId` nas inserções e recusa
  alterar registos de outro estúdio. Bases de dados e demos antigas são migradas no arranque (os registos
  sem dono passam para o primeiro estúdio). Para veres o estúdio de Lisboa numa base local antiga, corre
  `npm run db:reset`, ou "Repor dados demo" no Modo Demo.

## Requisitos

Node 20 ou superior. O `better-sqlite3` compila código nativo: se `npm install` falhar no macOS, instala as
Xcode Command Line Tools (`xcode-select --install`).
