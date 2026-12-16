# Welly · Design

Visual suave, inspirado numa referência de app de Pilates escolhida pelo utilizador (novembro de 2026):
fundo lilás muito claro, cartões brancos muito redondos, blocos pastel e botões em pílula.
Há dois temas, Lima e Lima escuro, escolhidos no menu de tema do cabeçalho; a escolha fica guardada em `welly-theme-v3`. **O tema por omissão é o Lima.** Os temas Claro, Escuro e Azul-noite foram removidos a pedido do utilizador (28 de novembro de 2026); quem os tinha escolhido passa para o Lima (Claro) ou o Lima escuro (Escuro, Azul-noite). Os tokens de `:root` e `.dark` ficam só como base. As secções abaixo sobre o visual lilás descrevem o design antigo, guardado em `design-versions/2026-11-27-suave-lilas/`.
- **Lima escuro**: o Lima sobre fundo quase preto (pedido do utilizador, 28 de novembro de 2026). Ativa-se com `.dark.theme-lima` e herda as regras do Lima.
  - Cores: fundo `#0A0B0C`, painéis `#18191B`, texto `#F0F1EC`. Blocos das metas, botões e barras de progresso em lima `#D0FF71`; dentro dos blocos lima, o texto continua preto.
  - Links e ícones de destaque passam a lima. Anéis: lima por fora, cinzento no meio e branco por dentro. As bolas do gráfico de faturação mantêm o contorno escuro (`--dot-ring`).
  - O site público (/site) continua sempre claro.
- **Lima**: estilo de estúdio de design, a partir de uma referência fornecida pelo utilizador.
  - Cores: fundo branco, texto quase preto `#0E0F11` e cinzentos.
  - Botões sempre verde-lima `#D0FF71` com texto preto.
  - Links e ícones de destaque a preto (`.theme-lima .text-accent`), porque o lima não se lê sobre branco.
  - Painéis cinzento-claro `#F7F7F7`, sem contorno nem sombra, como os cartões dos planos.
  - Gráficos a preto e cinzento (`--chart`). Em todas as barras de progresso horizontais (classe `progress-fill`), a parte preenchida é preta e não há riscos verticais de meta ou ritmo.
  - Blocos das metas a verde-lima `#D0FF71` (o verde dos botões), com ícone, texto e barra a preto.
  - Anéis do mês, de fora para dentro: verde-lima `#D0FF71` (faturação), cinzento `#96979A` (novos clientes) e preto (ocupação).
  - Letra: Oldschool Grotesk (Light, Book e Regular). São fontes com licença comercial fornecidas pelo utilizador e estão em `client/src/assets/fonts/`.
  - Ativa-se com a classe `.theme-lima`.

A letra e os raios também são variáveis por tema (`--font-sans`, `--r-xl`, `--r-2xl`, `--r-3xl`).
Uma cópia do design Claro (lilás e pastel), como estava antes do Azul-noite, está em `design-versions/2026-11-27-suave-lilas/`.

## Paleta (tokens RGB em `client/src/index.css`)

| Token | Claro | Escuro |
| --- | --- | --- |
| bg | `#FAF9FF` (roxo quase branco, com halo lilás suave no topo) | `#15131F` |
| surface | `#FFFFFF` | `#1F1C2C` |
| raised | `#F3F1FC` | `#292539` |
| line | `#E6E3F1` | `#342F48` |
| ink / muted | `#1B1A22` / `#706D83` | `#F1EFF8` / `#A39FB8` |
| accent (ações) | `#7C68EE` | `#A797FF` |
| accent-soft | `#E6E1FF` | `#38305E` |
| goal-revenue / clients / occupancy / active | `#34D399` / `#6980FD` / `#F472B6` / `#38BDF8` (as cores das modalidades) | `#34D399` / `#7D91FF` / `#F472B6` / `#38BDF8` |
| ok / warn / danger | `#228B50` / `#BE780A` / `#D6336C` | `#5ED68C` / `#F6BE50` / `#FF78A5` |

## Forma

- Raios: `rounded-xl` 14 px, `rounded-2xl` 20 px, `rounded-3xl` 28 px.
- Botões, filtros, navegação e etiquetas usam `rounded-full`.
- Painéis (`.panel`): brancos, `rounded-3xl`, contorno ténue e sombra difusa lilás (`shadow-soft`). Menus e diálogos usam `shadow-pop`.
- Campos: `rounded-2xl`, sobre branco.

## Componentes e padrões

- **Botão principal:** pílula lilás preenchida, com sombra colorida. Os secundários são pílulas brancas com contorno.
- **Filtros (`Segmented`):** pílulas separadas; a escolhida fica lilás preenchida.
- **Navegação:**
  - Barra lateral com itens em pílula; o item ativo fica em pílula branca elevada, com o ícone lilás.
  - No telemóvel há uma barra inferior flutuante em pílula (Início, Agenda, Presenças, Clientes); o item ativo mostra o nome.
- **Home:**
  - Cumprimento com avatar e um sino de tarefas com contador.
  - Título grande, com os atalhos «Rever/Editar metas» e «Registar presenças» (pílula lilás). O cartão do dia e os gráficos de recebido acumulado e de assiduidade foram retirados da home a pedido do utilizador; os componentes continuam em `charts.tsx`.
  - Metas em blocos com fundo suave (15 %) na cor da meta: verde para a faturação, azul para os novos clientes, rosa para a ocupação. Há um quarto bloco, azul-céu, com os clientes ativos (sem barra, porque não é meta; leva à lista de clientes). Cada bloco tem o ícone na mesma cor, sem fundo, o número grande, o nome e uma barra de progresso até à meta na cor cheia. O valor da meta vê-se em «Editar metas» e na descrição acessível da barra.
- **Anéis do mês** (`RingsChart`): três anéis concêntricos, ao estilo dos anéis de atividade. De fora para dentro: faturação (verde), novos clientes (azul) e ocupação (rosa). Cada anel tem um fundo da mesma cor a 18 % e fecha a volta aos 100 % da meta; acima disso continua por cima, com uma sombra na ponta. Desenham-se a crescer ao abrir a página, exceto com movimento reduzido. Ao lado, a legenda mostra «valor / meta» e a percentagem.
- **Faturação por mês** (`TrendChart`): linha suave verde-lima (`--lime`) com área degradê dos últimos 6 meses, ao lado dos «Anéis do mês». Os painéis da home vivem numa só grelha de duas colunas iguais (`xl:grid-cols-2`, cada painel `h-full`), em pares por linha (Anéis|Faturação, Atenção|Hoje, Ocupação|Tarefas) e Atividade a toda a largura, para topos e bases alinharem; grelha tracejada, ponto no mês atual, valor do mês em grande com variação face ao mês anterior até ao mesmo dia, legenda «Receita recebida» e rodapé com «Ver faturação».
- **Gráficos** (`components/charts.tsx`): séries no acento lilás e tons mais claros, faltas em `danger`, desenhados à largura real do contentor.
- **Bolas de iniciais (`Avatar`):** fundo preto `#0E0F11` e letras verde-lima `#D0FF71`, iguais em toda a app e em todos os temas (clientes, equipa, presenças, utilizadores, chat).
- **Cartões de resumo (`SummaryCards`):** no topo de cada página, com 3 ou 4 números principais. O primeiro está em destaque (verde-lima no tema Lima) e os restantes são painéis cinzentos. Têm ícone sem fundo, número grande e etiqueta, e o valor fica a vermelho quando sinaliza um problema (ex.: em atraso). Aparecem em Agenda, Vagas, Presenças, Lista de espera, Clientes, Professores, Modalidades, Equipa, Faturação e Tarefas.
- **Tipografia:** Figtree Variable; títulos em semibold; algarismos tabulares (`.num`) em colunas.
- **Imagens:** sem fotografias. Não há imagens reais do estúdio, e não se usam imagens de banco de pessoas.

- **Acompanhamento** (`FollowUp.tsx`, `ContactModal.tsx`): cada linha tem avatar, nome, etiquetas dos motivos com o detalhe («Pagamento em atraso · 129,00 € desde 10/11») e o último contacto. À direita ficam três botões redondos com contorno (WhatsApp, SMS, Email), que ficam a lima ao passar o rato, e «Registar». A janela de contacto tem uma grelha de cinco canais (o escolhido fica a lima), modelo de mensagem (os do motivo do cliente aparecem primeiro, como «sugerido»), texto editável, nota interna e pílulas para o próximo acompanhamento (a escolhida fica preta). Na ficha do cliente, os mesmos três botões ficam no cabeçalho e o histórico aparece na secção «Acompanhamento».

## Landing page (`/site`)

Página pública de venda (`client/src/pages/Landing.tsx`), sempre no tema Lima. É a primeira página da versão online.
- **Secções:**
  - Navegação.
  - Abertura: título grande em Light e o produto a trabalhar (anéis do mês com dados de exemplo identificados como tal).
  - Funcionalidades: seis cartões brancos com contorno fino.
  - Preços: três planos — Essencial 29 €, Estúdio 59 € (recomendado), Multi-estúdio 99 € por mês. Os preços são uma proposta, editáveis em `PLANS`.
  - Perguntas frequentes.
  - Rodapé preto com a marca em grande.
- **Botões:** são todos verde-lima com texto preto. «Experimentar a demo» leva a `/demo`, que entra no Modo Demo.
- **Limitação:** não há checkout nem pagamento; os planos ainda não limitam funcionalidades na app.

## Versão 2 · «Aveia» (dezembro de 2026)

Segunda versão de design, ao lado da Lima, com as mesmas páginas e ferramentas (pedido do utilizador: poder alternar e escolher mais tarde). A Lima não mudou.
É a terceira tentativa. As anteriores foram rejeitadas: «Pinho» (pedra e verde-pinho com serifa, parecia feita por IA) e «Cobalto» (blocos saturados e Archivo condensado). Os screenshots delas estão em `redesign-v2/arquivo-pinho/` e `redesign-v2/arquivo-cobalto/`, nos ficheiros do projeto. O código fica nos commits do PR 2 (`2c7fb3b` Pinho, `df4da87` Cobalto).

- **Referência:** o site da Mem, na coleção da 21st.dev. Tem fundo de aveia, tinta índigo, títulos grandes de peso médio e círculos de cor como forma, além de balões de mensagem, cartões calmos, uma secção escura para o assistente e botões em pílula escura ou de contorno.
- **Trocar de versão:** seletor «Lima / Aveia» no topo da versão 2, secção «Versão do design» no menu de tema da versão 1, ou `?v=1` / `?v=2` no endereço. Fica em `welly-version`; claro/escuro continua em `welly-theme-v3`.
- **Cores (`.theme-v2`):** fundo aveia `#F8F4EC`, cartões brancos de 28 px, areia `#E9DDC4` para destaques e para o cartão do dia, texto índigo `#11132E`, pervinca `#6E8EF7` (gráficos, faixa do Modo Demo), tomate `#F24A3D` (marca, ponto final dos títulos, próxima aula). O escuro usa fundo `#131428` e cartões `#1D1F38`.
- **Letra:** Figtree. Os títulos são grandes, de peso 500 e com o espaçamento apertado, e terminam com um ponto tomate.
- **Moldura (`LayoutV2.tsx`):** a navegação fica no topo, como num site. Cada menu (Estúdio, Pessoas, Gestão) abre um cartão com as páginas e uma linha sobre cada uma. À direita ficam Procurar (⌘K), a versão, o tema, o estúdio, a conta e a pílula «Registar presenças». No telemóvel há uma barra de atalhos e o menu completo numa folha de aveia, com letras grandes.
- **Visão geral (`DashboardV2.tsx`):**
  - Abre com «Boa tarde, Marta.» e a frase do mês.
  - Seguem-se quatro círculos: faturação, novos clientes, a próxima aula (círculo tomate com seta) e a ocupação. Por cima deles fica um balão com o que precisa de atenção.
  - Depois vêm o dia num cartão de areia e os alertas num cartão escuro, em balões, cada um com a sua ação.
  - No fim: faturação, saúde do mês em anéis, ocupação, tarefas e atividade.
- **Resto das páginas:** usam os mesmos ficheiros. Mudam pelos tokens e pelas variantes v2 de `ui.tsx` e `SummaryCards.tsx` (cartões com um círculo de cor por número).
- A landing page (`/site`) continua igual nas duas versões.
