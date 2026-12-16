# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Direção do estúdio** (dona, diretora, coordenadora): gere o negócio de um ou mais estúdios de Pilates e Movimento. Acompanha o mês (faturação, novos clientes, ocupação), define metas, gere equipa, faturação e a ficha da empresa. Usa sobretudo o computador.
- **Receção e professores**: trabalham ao balcão e na sala, no dia a dia: aulas de hoje, presenças, inscrições em turmas, lista de espera, pagamentos, tarefas e chat. Alternam entre computador e telemóvel.
- A home (Visão geral) serve as duas audiências, com o negócio do mês em primeiro plano e o dia logo a seguir.

## Product Purpose
Ferramenta interna de gestão para estúdios de Pilates e Movimento em Portugal. Não tem landing page nem checkout público: é o sítio onde a equipa trabalha. Sucesso é a equipa saber, num olhar, como está o mês e o que precisa de atenção hoje, e conseguir agir (inscrever, registar presença, cobrar) em poucos cliques.

## Positioning
Pensada para o funcionamento real de um estúdio boutique português: turmas semanais com lotação pequena, aulas experimentais, lista de espera agrupada por procura, alertas de faltas seguidas, faturação em euros com MB WAY e Multibanco, RGPD com notas de saúde protegidas, e vários estúdios na mesma conta, cada um com a sua equipa e papéis.

## Operating Context
- Agenda feita de séries semanais (as aulas são projetadas a partir das séries), exceções por dia (cancelar, substituir professor).
- Presenças registadas por aula; automações criam tarefas (follow-up pós-visita, 3 faltas seguidas).
- Lista de espera: quando um grupo (modalidade, dia, período) tem pessoas sem lugar nas turmas atuais em número igual ou acima do mínimo dessa modalidade (definido em Modalidades, por omissão 3), aparece «Criar turma». A janela cria a série semanal na agenda (dia, hora sugerida pelo período, professor dessa modalidade, lotação, sala, primeira aula) e inscreve quem esperar há mais tempo, até à lotação; o professor não pode ter outra turma à mesma hora.
- Acompanhamento de clientes (/acompanhamento): lista diária de quem contactar (acompanhamento marcado, pagamento em atraso, faltas seguidas, aula experimental, mais de 21 dias sem vir, aniversário). A equipa envia por WhatsApp, SMS ou email a partir do próprio dispositivo (ligações wa.me, sms: e mailto: com a mensagem já escrita), ou regista chamadas e conversas no estúdio. Cada contacto fica no histórico do cliente, com a próxima data de acompanhamento. Envio automático a partir do servidor fica para quando houver prestador escolhido.
- Faturação manual com recibos internos; ligação futura a um programa certificado e a cobranças SEPA (prestadores ainda por escolher).
- Vários estúdios por conta; cada pessoa tem um papel (admin ou equipa) por estúdio.
- Modo Demo que corre só no browser, usado para mostrar o produto.

## Capabilities and Constraints
- Stack: React 18 + TypeScript + Vite + Tailwind, Express + SQLite; a mesma camada de serviços corre no servidor e no Modo Demo.
- Texto em português de Portugal, tratamento por "tu", valores em euros.
- Tema Lima por omissão (branco, cinzentos, verde-lima, Oldschool Grotesk), com Claro, Escuro e Azul-noite como alternativas (decisão do utilizador, novembro de 2026). Ícones Lucide.
- Objetivos do mês (a construir): faturação recebida (€), novos clientes e ocupação das turmas (%). As metas são sugeridas a partir dos meses anteriores e o admin de cada estúdio pode ajustá-las.
- Por decidir: programa de faturação certificado e prestador de pagamentos.

## Brand Commitments
- Nome: Welly.
- Identidade visual escolhida pelo utilizador a partir de uma referência de app de Pilates: fundo lilás claro, cartões brancos muito redondos, blocos das metas nas cores das modalidades, pílulas e acento lilás-violeta. Já foram rejeitadas uma identidade neutra com laranja e a identidade azul (#6980FD sobre #041830).
- Mantêm-se: ícones Lucide, Figtree, português de Portugal informal, tema claro por omissão com escuro alternativo.

## Evidence on Hand
- Dados de demonstração gerados (dois estúdios, Porto e Lisboa); são sintéticos e marcados como Modo Demo.
- Não há logótipo oficial, fotografias, testemunhos nem clientes reais: não inventar.

## Product Principles
1. O mês e o dia num olhar: números que importam, com contexto (meta, tendência), antes de detalhe.
2. Agir onde se vê: cada alerta ou número leva à ação que o resolve.
3. Proteger dados sensíveis por omissão: permissões no servidor, não só na interface.
4. Cada estúdio é seu: dados, equipa, numeração e metas não se misturam.
5. Familiar antes de engenhoso: a equipa usa isto o dia todo.

## Accessibility & Inclusion
- Contraste legível nos dois temas, navegação por teclado, sem depender só da cor para estados (presente/falta, vagas).
- Funcionar a 375 px de largura sem scroll horizontal.
