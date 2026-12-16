import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Check, Plus, Minus } from 'lucide-react';
import { RingsChart, type Ring } from '@/components/charts';
import { cx } from '@/components/ui';

/*
 * Landing page de venda do Welly, no estilo do tema Lima (estúdio de design): fundo branco, letra Oldschool
 * Grotesk em pesos leves, verde-lima como destaque, blocos de cor arredondados e um rodapé preto.
 * Os preços e o conteúdo dos planos são uma proposta, fáceis de mudar em PLANS.
 */

const DEMO = '/demo';

const PLANS: Array<{ name: string; price: number; pitch: string; features: string[]; featured?: boolean }> = [
  {
    name: 'Essencial', price: 29, pitch: 'Para espaços a começar, com uma equipa pequena.',
    features: ['1 espaço', 'Até 3 pessoas na equipa', 'Agenda com aulas e sessões semanais', 'Presenças e alertas de faltas', 'Clientes com consentimentos RGPD'],
  },
  {
    name: 'Estúdio', price: 59, pitch: 'Para quem quer ver o mês e crescer com metas.', featured: true,
    features: ['Tudo do Essencial', 'Equipa sem limite', 'Metas do mês e anéis de saúde do negócio', 'Faturação, descontos e recibos internos', 'Vagas, lista de espera e saídas marcadas', 'Campanhas de email', 'Despesas e lucro real'],
  },
  {
    name: 'Multi-espaço', price: 99, pitch: 'Para quem gere mais do que um espaço.',
    features: ['Tudo do Estúdio', 'Vários espaços na mesma conta', 'Papéis por espaço (admin ou equipa)', 'Ficha da empresa e dados SEPA', 'Apoio prioritário'],
  },
];

/** Áreas de saúde e bem-estar. Cada linha só promete o que o Welly já faz. */
const AREAS: Array<{ name: string; text: string }> = [
  { name: 'Pilates e Reformer', text: 'Turmas pequenas com a lotação certa, lista de espera agrupada por procura e os lugares que vão ficar livres à vista.' },
  { name: 'Yoga e meditação', text: 'Aulas por nível, alunos avulsos registados na hora e packs de aulas na faturação.' },
  { name: 'Fisioterapia e reabilitação', text: 'Sessões individuais todas as semanas, notas de saúde só para administradores e consentimento próprio para dados de saúde.' },
  { name: 'Treino funcional e personal training', text: 'Grupos pequenos ou sessões a dois, presenças em segundos e um alerta quando alguém começa a faltar.' },
  { name: 'Pré e pós-parto', text: 'Turmas próprias, notas de saúde protegidas e um contacto marcado depois de cada aula experimental.' },
  { name: 'Massagem e terapias corporais', text: 'Horários fixos por cliente, pagamentos por MB WAY ou cartão e o recibo emitido no momento.' },
];

const FEATURES: Array<{ title: string; text: string }> = [
  { title: 'Agenda que se escreve sozinha', text: 'Crias as aulas e sessões uma vez por semana. Cancelamentos e substituições ficam só no dia em causa.' },
  { title: 'Presenças em segundos', text: 'Presente, falta ou justificada. À terceira falta seguida, a tarefa de contacto aparece sozinha.' },
  { title: 'A vaga certa, à primeira', text: 'Vagas por dia e período, choques de horário, lista de espera e os lugares que ficam livres quando alguém sai.' },
  { title: 'O mês num olhar', text: 'Metas de faturação, novos clientes e ocupação, e anéis de assiduidade, cobrança e retenção.' },
  { title: 'Faturação sem folhas de cálculo', text: 'Faturas numeradas com descontos na mensalidade, pagamentos por MB WAY, Multibanco ou cartão e recibos internos.' },
  { title: 'O lucro real do mês', text: 'Renda, anúncios, material e professores descontados ao que entrou. Sabes quanto fica no fim do mês.' },
  { title: 'Campanhas para todos os clientes', text: 'Uma novidade ou um aviso enviado a todos de uma vez. As promoções só vão para quem aceitou recebê-las.' },
  { title: 'Dados de saúde protegidos', text: 'Notas de saúde só para administradores, exportação e anonimização RGPD num clique.' },
];

const FAQ: Array<{ q: string; a: string }> = [
  { q: 'Preciso de instalar alguma coisa?', a: 'Não. O Welly funciona no browser, no computador ao balcão e no telemóvel.' },
  { q: 'Serve para fisioterapia ou terapias individuais?', a: 'Sim, para a agenda, os clientes, os pagamentos e as notas de saúde, que só os administradores veem. Cada cliente com sessão fixa ocupa um horário semanal só seu. O Welly não substitui um software clínico com relatórios ou faturação a seguradoras.' },
  { q: 'Posso experimentar antes de decidir?', a: 'Sim. A demonstração abre com dados de exemplo de dois estúdios e não precisa de conta.' },
  { q: 'Dá para gerir vários espaços?', a: 'Sim, no plano Multi-espaço. Cada espaço tem os seus clientes, agenda, faturação e equipa, e cada pessoa tem um papel em cada espaço.' },
  { q: 'As faturas são certificadas pela AT?', a: 'Ainda não. Hoje o Welly emite faturas e recibos internos; a ligação a um programa de faturação certificado está em preparação.' },
];

/** Os mesmos anéis da Visão geral, com números de exemplo. */
const SAMPLE_RINGS: Ring[] = [
  { key: 'a', label: 'Assiduidade', value: 0.86, target: 1, color: '--goal-revenue', display: '43 de 50 inscritos vieram', targetDisplay: '' },
  { key: 'c', label: 'Cobrança', value: 0.92, target: 1, color: '--goal-clients', display: '240 € por receber', targetDisplay: '' },
  { key: 'r', label: 'Retenção', value: 0.81, target: 1, color: '--goal-occupancy', display: '34 de 42 voltaram este mês', targetDisplay: '' },
];

function Kicker({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return <p className={cx('text-sm', dark ? 'text-white/70' : 'text-muted')}>{children}</p>;
}

function Pill({ to, children, tone = 'lime', className }: { to: string; children: ReactNode; tone?: 'lime' | 'ink' | 'line'; className?: string }) {
  const tones = {
    lime: 'bg-lime text-ink hover:brightness-95',
    ink: 'bg-ink text-white hover:bg-ink/85',
    line: 'border border-line bg-white text-ink hover:bg-raised',
  };
  return (
    <Link to={to} className={cx('group inline-flex h-11 items-center gap-2 rounded-full pl-5 pr-1.5 text-[15px] transition', tones[tone], className)}>
      {children}
      <span className={cx('flex size-8 items-center justify-center rounded-full transition-transform group-hover:rotate-45', tone === 'lime' ? 'bg-ink text-lime' : tone === 'ink' ? 'bg-lime text-ink' : 'bg-ink text-white')}>
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

export function Landing() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="theme-lima min-h-dvh bg-white font-sans text-ink antialiased" style={{ fontWeight: 400 }}>
      {/* Navegação */}
      <header className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-5 py-5 sm:px-8">
        <Link to="/site" className="text-[26px] font-medium tracking-[-0.04em]">welly<span className="text-[#9fd63a]">.</span></Link>
        <nav aria-label="Secções" className="hidden items-center gap-8 text-[15px] md:flex">
          <a href="#para-quem" className="hover:underline hover:underline-offset-4">Para quem</a>
          <a href="#funcionalidades" className="hover:underline hover:underline-offset-4">Funcionalidades</a>
          <a href="#precos" className="hover:underline hover:underline-offset-4">Preços</a>
          <a href="#perguntas" className="hover:underline hover:underline-offset-4">Perguntas</a>
        </nav>
        <div className="flex items-center gap-2">
          <Link to="/" className="hidden h-11 items-center rounded-full px-4 text-[15px] hover:bg-raised sm:inline-flex">Entrar</Link>
          <Pill to={DEMO}>Experimentar a demo</Pill>
        </div>
      </header>

      <main>
        {/* Abertura: promessa à esquerda, o produto a trabalhar à direita */}
        <section className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-10 px-5 pb-20 pt-10 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <Kicker>Gestão para espaços de saúde e bem-estar</Kicker>
            <h1 className="mt-6 text-[48px] font-light leading-[0.98] tracking-[-0.045em] sm:text-[72px] lg:text-[88px]">
              O teu espaço, <span className="whitespace-nowrap">sem papelada.</span>
            </h1>
            <p className="mt-6 max-w-[34ch] text-lg leading-relaxed text-muted sm:text-xl">
              Agenda, presenças, clientes, faturação e metas do mês num só sítio. Para Pilates, yoga, fisioterapia, treino e terapias. Feito em português, para quem cuida de pessoas.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Pill to={DEMO}>Experimentar a demo</Pill>
              <a href="#precos" className="inline-flex h-11 items-center rounded-full border border-line px-5 text-[15px] hover:bg-raised">Ver preços</a>
            </div>
          </div>

          <div className="relative min-w-0">
            <div className="rounded-[28px] bg-ink p-4 sm:p-6">
              <div className="rounded-[20px] bg-white p-5 sm:p-6">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="text-[19px] font-medium tracking-tight">Anéis do mês</p>
                  <span className="rounded-full bg-raised px-2.5 py-1 text-xs text-muted">Dados de exemplo</span>
                </div>
                <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row lg:flex-col xl:flex-row">
                  <RingsChart rings={SAMPLE_RINGS} size={190} />
                  <ul className="w-full min-w-0 flex-1 space-y-4">
                    {SAMPLE_RINGS.map((r) => (
                      <li key={r.key} className="flex items-center gap-3">
                        <span className="size-4 shrink-0 rounded-full border-[3.5px]" style={{ borderColor: `rgb(var(${r.color}))` }} aria-hidden />
                        <span className="min-w-0 flex-1"><span className="block text-sm">{r.label}</span><span className="block truncate text-xs text-muted">{r.display}</span></span>
                        <span className="text-lg font-medium">{Math.round((r.value / r.target) * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-3">
                {[['9', 'clientes novos', '#D0FF71'], ['74 %', 'ocupação', '#D0FF71'], ['17:30', 'próxima aula', '#D0FF71']].map(([v, l, c]) => (
                  <div key={l} className="rounded-2xl p-3 sm:p-4" style={{ background: c, color: '#0E0F11' }}>
                    <p className="text-xl font-medium tracking-tight sm:text-2xl">{v}</p>
                    <p className="text-xs opacity-80">{l}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Para quem: as áreas de saúde e bem-estar, em linhas (diferente da grelha de funcionalidades) */}
        <section id="para-quem" className="mx-auto max-w-[1320px] scroll-mt-6 px-5 py-16 sm:px-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_2fr]">
            <div>
              <Kicker>Para quem</Kicker>
              <h2 className="mt-4 text-[40px] font-light leading-[1.02] tracking-[-0.04em] sm:text-[56px]">Para quem cuida do corpo e da cabeça.</h2>
              <p className="mt-5 max-w-[36ch] text-muted">Estúdios, clínicas, ginásios boutique e terapeutas. Turmas ou sessões individuais, o dia a dia é o mesmo: horários, pessoas e pagamentos.</p>
            </div>
            <ul className="border-t border-line">
              {AREAS.map((a, i) => (
                <li key={a.name} className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-b border-line py-6 sm:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1.2fr)] sm:items-baseline sm:gap-x-8">
                  <span className="text-sm text-muted tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="text-[24px] font-light leading-[1.1] tracking-[-0.03em] sm:text-[28px]">{a.name}</h3>
                  <p className="col-start-2 text-[15px] leading-relaxed text-muted sm:col-start-auto">{a.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Funcionalidades em blocos de cor */}
        <section id="funcionalidades" className="mx-auto max-w-[1320px] scroll-mt-6 px-5 py-16 sm:px-8">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_2fr]">
            <div>
              <Kicker>Funcionalidades</Kicker>
              <h2 className="mt-4 text-[40px] font-light leading-[1.02] tracking-[-0.04em] sm:text-[56px]">Tudo o que acontece ao balcão.</h2>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {FEATURES.map((f) => (
                <article key={f.title} className="flex min-h-[220px] flex-col justify-between rounded-3xl border border-line bg-white p-6 text-ink sm:p-7">
                  <h3 className="text-[28px] font-light leading-[1.05] tracking-[-0.03em]">{f.title}</h3>
                  <p className="mt-6 text-[15px] leading-relaxed text-muted">{f.text}</p>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* Preços: três subscrições */}
        <section id="precos" className="mx-auto max-w-[1320px] scroll-mt-6 px-5 py-16 sm:px-8">
          <Kicker>Preços</Kicker>
          <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
            <h2 className="max-w-[16ch] text-[40px] font-light leading-[1.02] tracking-[-0.04em] sm:text-[56px]">Um plano para cada espaço.</h2>
            <p className="max-w-[36ch] text-muted">Pagamento mensal, sem fidelização. Mudas de plano quando o negócio crescer.</p>
          </div>
          <div className="mt-10 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLANS.map((p) => (
              <article key={p.name} className={cx('flex flex-col rounded-3xl p-7', p.featured ? 'bg-ink text-white' : 'bg-[rgb(var(--panel))]')}>
                <div className="flex items-center justify-between gap-3">
                  <h3 className="text-[22px] font-medium tracking-tight">{p.name}</h3>
                  {p.featured && <span className="rounded-full bg-lime px-3 py-1 text-xs text-ink">Recomendado</span>}
                </div>
                <p className={cx('mt-2 text-[15px]', p.featured ? 'text-white/70' : 'text-muted')}>{p.pitch}</p>
                <p className="mt-8 flex items-baseline gap-1">
                  <span className="text-[64px] font-light leading-none tracking-[-0.05em]">{p.price}€</span>
                  <span className={cx('text-sm', p.featured ? 'text-white/70' : 'text-muted')}>/mês</span>
                </p>
                <ul className="mt-8 flex-1 space-y-3 text-[15px]">
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Check className={cx('mt-0.5 size-4 shrink-0', p.featured ? 'text-lime' : 'text-ink')} aria-hidden />{f}
                    </li>
                  ))}
                </ul>
                <Pill to={DEMO} className="mt-8 self-start">Começar com {p.name}</Pill>
              </article>
            ))}
          </div>
        </section>

        {/* Perguntas */}
        <section id="perguntas" className="mx-auto grid max-w-[1320px] scroll-mt-6 grid-cols-1 gap-8 px-5 py-16 sm:px-8 lg:grid-cols-[1fr_2fr]">
          <div>
            <Kicker>Perguntas</Kicker>
            <h2 className="mt-4 text-[40px] font-light leading-[1.02] tracking-[-0.04em] sm:text-[56px]">Antes de começares.</h2>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {FAQ.map((f, i) => (
              <li key={f.q}>
                <button className="flex w-full items-center justify-between gap-4 py-6 text-left text-[20px] tracking-tight sm:text-[24px]" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                  {f.q}
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-raised">{open === i ? <Minus className="size-4" aria-hidden /> : <Plus className="size-4" aria-hidden />}</span>
                </button>
                {open === i && <p className="anim-fade max-w-[62ch] pb-6 text-[16px] leading-relaxed text-muted">{f.a}</p>}
              </li>
            ))}
          </ul>
        </section>
      </main>

      {/* Rodapé preto com o fecho */}
      <footer className="mx-auto max-w-[1320px] px-5 pb-8 pt-8 sm:px-8">
        <div className="rounded-[28px] bg-ink px-6 pb-6 pt-12 text-white sm:px-10 sm:pt-16">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div>
              <p className="text-[28px] font-light leading-tight tracking-[-0.03em]">Pronto para ver<br />o teu espaço assim?</p>
              <Pill to={DEMO} className="mt-6">Experimentar a demo</Pill>
            </div>
            <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-12 gap-y-2 text-[15px] text-white/70">
              <a href="#para-quem" className="hover:text-white">Para quem</a>
              <a href="#funcionalidades" className="hover:text-white">Funcionalidades</a>
              <a href="#precos" className="hover:text-white">Preços</a>
              <a href="#perguntas" className="hover:text-white">Perguntas</a>
              <Link to="/" className="hover:text-white">Entrar</Link>
            </nav>
          </div>
          <p className="mt-16 text-[18vw] font-light leading-[0.85] tracking-[-0.06em] sm:text-[12vw] lg:text-[160px]">welly<span className="text-lime">.</span></p>
          <p className="mt-6 border-t border-white/15 pt-4 text-xs text-white/50">Gestão para espaços de saúde e bem-estar · Portugal</p>
        </div>
      </footer>
    </div>
  );
}
