import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, Check, Plus, Users, Wallet, CalendarCheck2, BellRing, CircleCheck, CircleX } from 'lucide-react';
import { RingsChart, type Ring } from '@/components/charts';
import { cx } from '@/components/ui';
import { useVersion } from '@/lib/app';

gsap.registerPlugin(ScrollTrigger);

/*
 * Landing page de venda do Welly, na linguagem «Lima Viva»: hierarquia de cor (tinta, um lima, o resto neutro),
 * números grandes em Light, painéis num cinzento quente e movimento com GSAP. O movimento só confirma o que já
 * está na página: títulos que sobem da linha, números que contam, secções que entram ao chegar ao ecrã e um
 * aviso que aparece como na app. Com «movimento reduzido» tudo aparece no sítio final, sem animar.
 */

const DEMO = '/demo';
const EASE = 'power3.out';
/** No fim de cada entrada o elemento volta ao CSS (sem transform inline): nada fica desalinhado a meio. */
const CLEAR = 'transform,transformOrigin,opacity,visibility,translate,rotate,scale';

export const PLANS: Array<{ name: string; price: number; pitch: string; features: string[]; featured?: boolean }> = [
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

export const AREAS: Array<{ name: string; text: string }> = [
  { name: 'Clínicas e consultórios médicos', text: 'Consultas por médico e por gabinete, fichas de pacientes com notas de saúde só para quem as pode ver e pagamentos registados no momento.' },
  { name: 'Pilates e Reformer', text: 'Turmas pequenas com a lotação certa, lista de espera agrupada por procura e os lugares que vão ficar livres à vista.' },
  { name: 'Yoga e meditação', text: 'Aulas por nível, alunos avulsos registados na hora e packs de aulas na faturação.' },
  { name: 'Fisioterapia e reabilitação', text: 'Sessões individuais todas as semanas, notas de saúde só para administradores e consentimento próprio para dados de saúde.' },
  { name: 'Treino funcional e personal training', text: 'Grupos pequenos ou sessões a dois, presenças em segundos e um alerta quando alguém começa a faltar.' },
  { name: 'Pré e pós-parto', text: 'Turmas próprias, notas de saúde protegidas e um contacto marcado depois de cada aula experimental.' },
  { name: 'Massagem e terapias corporais', text: 'Horários fixos por cliente, pagamentos por MB WAY ou cartão e o recibo emitido no momento.' },
];

/** As seis funcionalidades que não têm cartão próprio na grelha (o mês e as presenças têm). */
export const MORE: Array<{ title: string; text: string }> = [
  { title: 'Agenda que se escreve sozinha', text: 'Crias as aulas e sessões uma vez por semana. Cancelamentos e substituições ficam só no dia em causa.' },
  { title: 'A vaga certa, à primeira', text: 'Vagas por dia e período, choques de horário, lista de espera e os lugares que ficam livres quando alguém sai.' },
  { title: 'Faturação sem folhas de cálculo', text: 'Faturas numeradas com descontos na mensalidade, pagamentos por MB WAY, Multibanco ou cartão e recibos internos.' },
  { title: 'O lucro real do mês', text: 'Renda, anúncios, material e professores descontados ao que entrou. Sabes quanto fica no fim do mês.' },
  { title: 'Campanhas para todos os clientes', text: 'Uma novidade ou um aviso enviado a todos de uma vez. As promoções só vão para quem aceitou recebê-las.' },
  { title: 'Dados de saúde protegidos', text: 'Notas de saúde só para administradores, exportação e anonimização RGPD num clique.' },
];

export const FAQ: Array<{ q: string; a: string }> = [
  { q: 'Preciso de instalar alguma coisa?', a: 'Não. O Welly funciona no browser, no computador ao balcão e no telemóvel.' },
  { q: 'Serve para clínicas, médicos e terapias individuais?', a: 'Sim, para a agenda de consultas e sessões, os pacientes, os pagamentos e as notas de saúde, que só os administradores veem. Cada paciente com horário fixo ocupa um lugar semanal só seu. O Welly não substitui o processo clínico eletrónico nem a faturação a seguradoras e subsistemas.' },
  { q: 'Posso experimentar antes de decidir?', a: 'Sim. A demonstração abre com dados de exemplo de dois estúdios e não precisa de conta.' },
  { q: 'Dá para gerir vários espaços?', a: 'Sim, no plano Multi-espaço. Cada espaço tem os seus clientes, agenda, faturação e equipa, e cada pessoa tem um papel em cada espaço.' },
  { q: 'As faturas são certificadas pela AT?', a: 'Ainda não. Hoje o Welly emite faturas e recibos internos; a ligação a um programa de faturação certificado está em preparação.' },
];

export const SAMPLE_RINGS: Ring[] = [
  { key: 'a', label: 'Assiduidade', value: 0.86, target: 1, color: '--goal-revenue', display: '43 de 50 inscritos vieram', targetDisplay: '' },
  { key: 'c', label: 'Cobrança', value: 0.92, target: 1, color: '--goal-clients', display: '240 € por receber', targetDisplay: '' },
  { key: 'r', label: 'Retenção', value: 0.81, target: 1, color: '--goal-occupancy', display: '34 de 42 voltaram este mês', targetDisplay: '' },
];

const TODAY: Array<{ time: string; name: string; who: string; seats: number; cap: number }> = [
  { time: '08:00', name: 'Reformer Iniciação', who: 'Inês Carvalho · Sala Reformer', seats: 6, cap: 6 },
  { time: '12:30', name: 'Mobilidade & Core', who: 'Tiago Ferreira · Sala 1', seats: 4, cap: 10 },
  { time: '18:00', name: 'Pilates Mat', who: 'Inês Carvalho · Sala 1', seats: 9, cap: 12 },
];

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const group = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

function Kicker({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return (
    <p data-reveal className={cx('text-sm', dark ? 'text-white/70' : 'text-muted')}>
      {children}
    </p>
  );
}

/** Título de secção: cada linha sobe de trás de uma máscara. */
function Title({ lines, className }: { lines: string[]; className?: string }) {
  return (
    <h2 className={cx('mt-4 text-[40px] font-light leading-[1.02] tracking-[-0.04em] sm:text-[56px]', className)}>
      {lines.map((l) => <span key={l} className="block overflow-hidden pb-[0.06em]"><span data-line className="block">{l}</span></span>)}
    </h2>
  );
}

function Pill({ to, children, tone = 'lime', className }: { to: string; children: ReactNode; tone?: 'lime' | 'ink' | 'line'; className?: string }) {
  const tones = {
    lime: 'bg-lime text-ink hover:bg-[#BBEA4C]',
    ink: 'bg-ink text-white hover:bg-ink/85',
    line: 'border border-line bg-white text-ink hover:bg-raised',
  };
  return (
    <Link to={to} className={cx('viva-press group inline-flex h-12 items-center gap-2 rounded-full pl-5 pr-1.5 text-[15px]', tones[tone], className)}>
      {children}
      <span className={cx('flex size-9 items-center justify-center rounded-full transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:rotate-45', tone === 'lime' ? 'bg-ink text-lime' : 'bg-lime text-ink')}>
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

/** A abertura mostra o produto a trabalhar: os dois blocos do mês, o dia de hoje e um aviso de faltas. */
function HeroProduct() {
  return (
    <div className="relative min-w-0" data-hero-product>
      <div className="grid grid-cols-2 gap-3">
        <div data-tile className="flex min-h-[188px] flex-col gap-4 rounded-[28px] bg-ink p-5 text-[#F2F3EE] sm:p-6">
          <Users className="size-[22px] text-lime" strokeWidth={1.6} aria-hidden />
          <div>
            <p data-count className="text-[40px] font-light leading-none tracking-[-0.045em] text-lime sm:text-[56px]">30</p>
            <p className="mt-2 text-[15px] opacity-80">Clientes ativos</p>
          </div>
          <p className="mt-auto text-xs text-white/60">+ 3 em aula experimental</p>
        </div>
        <div data-tile className="flex min-h-[188px] flex-col gap-4 rounded-[28px] bg-lime p-5 text-ink sm:p-6">
          <Wallet className="size-[22px]" strokeWidth={1.6} aria-hidden />
          <div>
            <p data-count className="whitespace-nowrap text-[40px] font-light leading-none tracking-[-0.045em] sm:text-[56px]">3 516 €</p>
            <p className="mt-2 text-[15px] opacity-80">Faturação recebida</p>
          </div>
          <div className="mt-auto h-2 overflow-hidden rounded-full bg-ink/10" role="img" aria-label="82 % da meta do mês">
            <div data-bar className="h-full w-[82%] origin-left rounded-full bg-ink" />
          </div>
        </div>
        <div data-tile className="col-span-2 rounded-[28px] bg-[rgb(var(--panel))] p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-[17px] font-medium tracking-tight">Hoje no estúdio</p>
            <span className="text-xs text-muted">Dados de exemplo</span>
          </div>
          <ul className="mt-4 divide-y divide-line">
            {TODAY.map((c) => (
              <li key={c.time} className="grid grid-cols-[3.25rem_minmax(0,1fr)_5.5rem] items-center gap-3 py-3">
                <span className="text-sm tabular-nums text-muted">{c.time}</span>
                <span className="min-w-0"><span className="block truncate text-[15px]">{c.name}</span><span className="block truncate text-xs text-muted">{c.who}</span></span>
                <span className="flex items-center gap-2">
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10"><span data-bar className="block h-full origin-left rounded-full bg-ink" style={{ width: `${(c.seats / c.cap) * 100}%` }} /></span>
                  <span className="w-9 text-right text-xs tabular-nums">{c.seats}/{c.cap}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      {/* O aviso que a app mostra quando alguém começa a faltar. */}
      <div data-toast role="status" className="absolute -bottom-10 left-4 right-4 flex items-center gap-3 rounded-2xl bg-white p-3 pr-4 shadow-[0_18px_40px_-12px_rgba(14,15,17,0.28),0_0_0_1px_rgba(14,15,17,0.06)] sm:-left-10 sm:right-auto sm:max-w-[340px]">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lime"><BellRing className="size-4" aria-hidden /></span>
        <span className="min-w-0 text-sm leading-snug"><span className="block font-medium">Rita faltou 3 vezes seguidas</span><span className="block text-muted">Criámos a tarefa de contacto.</span></span>
      </div>
    </div>
  );
}

/** Cartão das presenças: dá para marcar, e à terceira falta aparece a tarefa, como na app. */
function AttendanceDemo() {
  const [marks, setMarks] = useState<Record<string, 'p' | 'f' | undefined>>({ Ana: 'p', Bruno: 'p' });
  const people = [{ n: 'Ana Teixeira', k: 'Ana', prev: 0 }, { n: 'Bruno Correia', k: 'Bruno', prev: 0 }, { n: 'Rita Monteiro', k: 'Rita', prev: 2 }];
  const third = marks.Rita === 'f';
  return (
    <div className="mt-6 space-y-2">
      {people.map((p) => (
        <div key={p.k} className="flex items-center justify-between gap-3 rounded-2xl bg-white/70 py-2 pl-4 pr-2">
          <span className="min-w-0 truncate text-[15px]">{p.n}{p.prev ? <span className="ml-2 text-xs text-ink/60">{p.prev} faltas seguidas</span> : null}</span>
          <span className="flex shrink-0 gap-1">
            {(['p', 'f'] as const).map((m) => (
              <button key={m} type="button" aria-pressed={marks[p.k] === m} onClick={() => setMarks((s) => ({ ...s, [p.k]: m }))}
                className={cx('viva-press flex h-9 items-center gap-1.5 rounded-full px-3 text-sm', marks[p.k] === m ? 'bg-ink text-white' : 'bg-ink/[0.06] text-ink hover:bg-ink/10')}>
                {m === 'p' ? <CircleCheck className="size-4" aria-hidden /> : <CircleX className="size-4" aria-hidden />}{m === 'p' ? 'Presente' : 'Falta'}
              </button>
            ))}
          </span>
        </div>
      ))}
      <p aria-live="polite" className={cx('flex min-h-10 items-center gap-2 rounded-2xl px-4 text-sm transition-[opacity,transform] duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]', third ? 'translate-y-0 bg-ink text-white opacity-100' : 'translate-y-1 opacity-0')}>
        {third && <><BellRing className="size-4 text-lime" aria-hidden />Terceira falta da Rita: a tarefa de contacto já está na lista.</>}
      </p>
    </div>
  );
}

export function Landing() {
  // A versão Lilás usa esta mesma landing, só com as cores da Lavanda.
  const lilas = useVersion() === 'lilas';
  const root = useRef<HTMLDivElement>(null);
  const pill = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState<number | null>(0);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      // Abertura: uma só timeline.
      const tl = gsap.timeline({ defaults: { ease: EASE } });
      tl.fromTo('[data-hero] [data-line]', { yPercent: 110 }, { yPercent: 0, duration: 0.9, stagger: 0.08, clearProps: CLEAR })
        .fromTo('[data-mark]', { scaleX: 0 }, { scaleX: 1, duration: 0.7, ease: 'power2.inOut', clearProps: CLEAR }, 0.55)
        .fromTo('[data-hero] [data-fade]', { y: 14, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.06, clearProps: CLEAR }, 0.35)
        .fromTo('[data-tile]', { y: 26, autoAlpha: 0, scale: 0.98, transformOrigin: '50% 100%' }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.7, stagger: 0.08, clearProps: CLEAR }, 0.3)
        .fromTo('[data-hero-product] [data-bar]', { scaleX: 0 }, { scaleX: 1, duration: 0.9, stagger: 0.05, ease: 'power2.out', clearProps: CLEAR }, 0.7)
        .fromTo('[data-toast]', { y: 18, autoAlpha: 0, scale: 0.96 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.5, ease: 'back.out(1.6)', clearProps: CLEAR }, 1.5);
      el.querySelectorAll<HTMLElement>('[data-hero-product] [data-count]').forEach((n, i) => {
        const final = n.textContent ?? '';
        const m = final.match(/^(\D*)([\d\s]+)(\D*)$/);
        if (!m) return;
        const target = Number(m[2].replace(/\s/g, ''));
        const o = { v: 0 };
        tl.to(o, { v: target, duration: 1.1, ease: 'power2.out', onUpdate: () => { n.textContent = `${m[1]}${group(o.v)}${m[3]}`; }, onComplete: () => { n.textContent = final; } }, 0.45 + i * 0.08);
      });

      // Secções: entram quando chegam ao ecrã, uma vez.
      el.querySelectorAll<HTMLElement>('section[data-sec]').forEach((sec) => {
        const st = { trigger: sec, start: 'top 78%', once: true };
        gsap.fromTo(sec.querySelectorAll('[data-line]'), { yPercent: 110 }, { yPercent: 0, duration: 0.85, stagger: 0.07, ease: EASE, scrollTrigger: st, clearProps: CLEAR });
        gsap.fromTo(sec.querySelectorAll('[data-reveal]'), { y: 22, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.06, ease: EASE, scrollTrigger: st, clearProps: CLEAR });
      });
      ScrollTrigger.batch('[data-item]', {
        start: 'top 88%', once: true,
        onEnter: (b) => gsap.fromTo(b, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, stagger: 0.07, ease: EASE, overwrite: true, clearProps: CLEAR }),
      });
      const word = el.querySelectorAll('[data-letter]');
      gsap.fromTo(word, { yPercent: 105 }, { yPercent: 0, duration: 0.9, stagger: 0.05, ease: EASE, clearProps: CLEAR, scrollTrigger: { trigger: '[data-word]', start: 'top 92%', once: true } });
      gsap.fromTo('[data-rings]', { rotate: -90, autoAlpha: 0 }, { rotate: 0, autoAlpha: 1, duration: 1.1, ease: 'power3.out', clearProps: CLEAR, scrollTrigger: { trigger: '[data-rings]', start: 'top 85%', once: true } });
    }, el);
    return () => ctx.revert();
  }, []);

  // A pílula do menu segue o rato entre as ligações e volta a esconder-se ao sair.
  const moveTo = (t: HTMLElement | null) => {
    const p = pill.current;
    if (!p) return;
    if (!t) { gsap.to(p, { autoAlpha: 0, duration: 0.18 }); return; }
    const to = { x: t.offsetLeft, width: t.offsetWidth, autoAlpha: 1 };
    if (reduced() || gsap.getProperty(p, 'opacity') === 0) gsap.set(p, to);
    else gsap.to(p, { ...to, duration: 0.3, ease: 'power3.out' });
  };

  return (
    <div ref={root} className={cx('theme-lima theme-viva min-h-dvh bg-[rgb(var(--bg))] font-sans text-ink antialiased', lilas && 'theme-lilas')} style={{ fontWeight: 400 }}>
      <header className={cx('sticky top-0 z-30 transition-[background-color,box-shadow] duration-200', scrolled ? 'bg-[rgb(var(--bg)/0.85)] shadow-[0_1px_0_rgb(var(--line))] backdrop-blur-md' : 'bg-[rgb(var(--bg))]')}>
        <div className="mx-auto flex max-w-none items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
          <Link to="/site" className="text-[26px] font-medium tracking-[-0.04em]">welly<span className="text-[#8DC22A]">.</span></Link>
          <nav aria-label="Secções" className="relative hidden items-center text-[15px] md:flex" onMouseLeave={() => moveTo(null)}>
            <span ref={pill} className="pointer-events-none absolute left-0 top-0 h-full rounded-full bg-[rgb(var(--panel))] opacity-0" aria-hidden />
            {[['#para-quem', 'Para quem'], ['#funcionalidades', 'Funcionalidades'], ['#precos', 'Preços'], ['#perguntas', 'Perguntas']].map(([h, l]) => (
              <a key={h} href={h} onMouseEnter={(e) => moveTo(e.currentTarget)} onFocus={(e) => moveTo(e.currentTarget)} onBlur={() => moveTo(null)} className="relative z-[1] rounded-full px-4 py-2.5">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/" className="hidden h-12 items-center rounded-full px-4 text-[15px] transition-colors hover:bg-raised sm:inline-flex">Entrar</Link>
            <Pill to={DEMO}>Experimentar a demo</Pill>
          </div>
        </div>
      </header>

      <main>
        {/* Abertura */}
        <section data-hero className="mx-auto grid max-w-none grid-cols-1 items-center gap-14 px-5 pb-24 pt-10 sm:px-8 lg:px-12 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:pt-16">
          <div>
            <p data-fade className="text-sm text-muted">Gestão para clínicas, médicos e espaços de bem-estar</p>
            <h1 className="mt-6 text-[52px] font-light leading-[0.96] tracking-[-0.05em] sm:text-[76px] lg:text-[96px]">
              <span className="block overflow-hidden pb-[0.05em]"><span data-line className="block">O teu espaço,</span></span>
              <span className="block overflow-hidden pb-[0.05em]"><span data-line className="block whitespace-nowrap">
                <span className="relative inline-block">
                  <span data-mark className="absolute inset-x-[-0.06em] bottom-[0.08em] top-[0.42em] -z-0 origin-left rounded-[0.12em] bg-lime" aria-hidden />
                  <span className="relative">sem papelada.</span>
                </span>
              </span></span>
            </h1>
            <p data-fade className="mt-7 max-w-[36ch] text-lg leading-relaxed text-muted sm:text-xl">
              Agenda, consultas, presenças, clientes, faturação e metas do mês num só sítio. Para clínicas, médicos, fisioterapia, Pilates, yoga, treino e terapias. Feito em português, para quem cuida de pessoas.
            </p>
            <div data-fade className="mt-9 flex flex-wrap items-center gap-3">
              <Pill to={DEMO}>Experimentar a demo</Pill>
              <a href="#precos" className="viva-press inline-flex h-12 items-center rounded-full border border-line px-5 text-[15px] transition-colors hover:bg-raised">Ver preços</a>
            </div>
            <p data-fade className="mt-6 text-sm text-muted">Sem conta e sem cartão: a demo abre com dois estúdios de exemplo.</p>
          </div>
          <HeroProduct />
        </section>

        {/* Para quem */}
        <section data-sec id="para-quem" className="mx-auto max-w-none scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:px-12">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_2fr]">
            <div>
              <Kicker>Para quem</Kicker>
              <Title lines={['Para quem cuida', 'da saúde e do bem-estar.']} />
              <p data-reveal className="mt-5 max-w-[36ch] text-muted">Clínicas, consultórios médicos, estúdios, ginásios boutique e terapeutas. Turmas ou sessões individuais, o dia a dia é o mesmo: horários, pessoas e pagamentos.</p>
            </div>
            <ul className="border-t border-line">
              {AREAS.map((a, i) => (
                <li key={a.name} data-item className="viva-row group relative grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 border-b border-line px-2 py-6 sm:grid-cols-[3rem_minmax(0,1fr)_minmax(0,1.2fr)] sm:items-baseline sm:gap-x-8">
                  <span className="relative text-sm tabular-nums text-muted">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="relative text-[24px] font-light leading-[1.1] tracking-[-0.03em] sm:text-[28px]">{a.name}</h3>
                  <p className="relative col-start-2 text-[15px] leading-relaxed text-muted sm:col-start-auto">{a.text}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Funcionalidades: dois cartões que mostram o produto e seis em texto */}
        <section data-sec id="funcionalidades" className="mx-auto max-w-none scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Kicker>Funcionalidades</Kicker>
              <Title lines={['Tudo o que acontece', 'ao balcão.']} />
            </div>
            <p data-reveal className="max-w-[38ch] text-muted">Do primeiro horário da semana ao lucro do mês. Cada cartão é uma coisa que o Welly já faz hoje.</p>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <article data-item className="flex flex-col rounded-[28px] bg-ink p-6 text-[#F2F3EE] sm:p-8 lg:col-span-7">
              <CalendarCheck2 className="size-[22px] text-lime" strokeWidth={1.6} aria-hidden />
              <h3 className="mt-6 text-[32px] font-light leading-[1.05] tracking-[-0.035em] sm:text-[40px]">O mês num olhar.</h3>
              <p className="mt-3 max-w-[44ch] text-[15px] leading-relaxed text-white/65">Metas de faturação, novos clientes e ocupação, e anéis de assiduidade, cobrança e retenção. Abres a app e sabes como vai o mês.</p>
              <div className="mt-8 flex flex-col items-center gap-6 rounded-[20px] bg-white/[0.06] p-5 sm:flex-row">
                <div data-rings className="shrink-0"><RingsChart rings={SAMPLE_RINGS} size={170} /></div>
                <ul className="w-full min-w-0 flex-1 space-y-4">
                  {SAMPLE_RINGS.map((r) => (
                    <li key={r.key} className="flex items-center gap-3">
                      <span className="size-4 shrink-0 rounded-full border-[3.5px]" style={{ borderColor: `rgb(var(${r.color}))` }} aria-hidden />
                      <span className="min-w-0 flex-1"><span className="block text-sm">{r.label}</span><span className="block truncate text-xs text-white/55">{r.display}</span></span>
                      <span className="text-xl font-light tabular-nums">{Math.round((r.value / r.target) * 100)} %</span>
                    </li>
                  ))}
                </ul>
              </div>
            </article>
            <article data-item className="flex flex-col rounded-[28px] bg-lime p-6 text-ink sm:p-8 lg:col-span-5">
              <CircleCheck className="size-[22px]" strokeWidth={1.6} aria-hidden />
              <h3 className="mt-6 text-[32px] font-light leading-[1.05] tracking-[-0.035em] sm:text-[40px]">Presenças em segundos.</h3>
              <p className="mt-3 max-w-[40ch] text-[15px] leading-relaxed text-ink/70">Presente, falta ou justificada. À terceira falta seguida, a tarefa de contacto aparece sozinha. Experimenta: marca falta à Rita.</p>
              <AttendanceDemo />
            </article>
            {MORE.map((f, i) => (
              <article key={f.title} data-item className="viva-card flex h-full flex-col rounded-[28px] bg-[rgb(var(--panel))] p-6 sm:p-7 lg:col-span-4">
                <span className="text-sm tabular-nums text-muted">{String(i + 3).padStart(2, '0')}</span>
                <div className="mt-8">
                  <h3 className="min-h-[2.2em] text-[24px] font-light leading-[1.1] tracking-[-0.03em]">{f.title}</h3>
                  <p className="mt-3 text-[15px] leading-relaxed text-muted">{f.text}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Preços */}
        <section data-sec id="precos" className="mx-auto max-w-none scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12 lg:px-12">
          <Kicker>Preços</Kicker>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Title lines={['Um plano para', 'cada espaço.']} />
            <p data-reveal className="max-w-[36ch] text-muted">Pagamento mensal, sem fidelização. Mudas de plano quando o negócio crescer.</p>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLANS.map((p) => (
              <article key={p.name} data-item className={cx('viva-card flex h-full flex-col rounded-[28px] p-7', p.featured ? 'bg-ink text-[#F2F3EE]' : 'bg-[rgb(var(--panel))]')}>
                <div className="flex min-h-7 items-center justify-between gap-3">
                  <h3 className="text-[22px] font-medium tracking-tight">{p.name}</h3>
                  {p.featured && <span className="rounded-full bg-lime px-3 py-1 text-xs text-ink">Recomendado</span>}
                </div>
                <p className={cx('mt-2 min-h-[3em] text-[15px] leading-[1.5]', p.featured ? 'text-white/65' : 'text-muted')}>{p.pitch}</p>
                <p className="mt-10 flex items-baseline gap-1">
                  <span className={cx('text-[72px] font-light leading-none tracking-[-0.055em] tabular-nums', p.featured && 'text-lime')}>{p.price}€</span>
                  <span className={cx('text-sm', p.featured ? 'text-white/65' : 'text-muted')}>/mês</span>
                </p>
                <ul className={cx('mt-8 flex-1 space-y-3 border-t pt-6 text-[15px]', p.featured ? 'border-white/15' : 'border-line')}>
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5">
                      <Check className={cx('mt-0.5 size-4 shrink-0', p.featured ? 'text-lime' : 'text-ink')} aria-hidden />{f}
                    </li>
                  ))}
                </ul>
                <Pill to={DEMO} tone={p.featured ? 'lime' : 'ink'} className="mt-8 self-start">Começar com {p.name}</Pill>
              </article>
            ))}
          </div>
        </section>

        {/* Perguntas */}
        <section data-sec id="perguntas" className="mx-auto grid max-w-none scroll-mt-20 grid-cols-1 gap-8 px-5 py-20 sm:px-8 lg:px-12 lg:grid-cols-[1fr_2fr]">
          <div>
            <Kicker>Perguntas</Kicker>
            <Title lines={['Antes de', 'começares.']} />
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {FAQ.map((f, i) => <FaqItem key={f.q} q={f.q} a={f.a} open={open === i} onToggle={() => setOpen(open === i ? null : i)} />)}
          </ul>
        </section>
      </main>

      <footer className="mx-auto max-w-none px-5 pb-8 pt-8 sm:px-8 lg:px-12">
        <div className="overflow-hidden rounded-[32px] bg-ink px-6 pb-6 pt-12 text-[#F2F3EE] sm:px-10 sm:pt-16">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div>
              <p className="text-[32px] font-light leading-tight tracking-[-0.035em] sm:text-[40px]">Pronto para ver<br />o teu espaço assim?</p>
              <Pill to={DEMO} className="mt-7">Experimentar a demo</Pill>
            </div>
            <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-12 gap-y-2 text-[15px] text-white/65">
              <a href="#para-quem" className="transition-colors hover:text-white">Para quem</a>
              <a href="#funcionalidades" className="transition-colors hover:text-white">Funcionalidades</a>
              <a href="#precos" className="transition-colors hover:text-white">Preços</a>
              <a href="#perguntas" className="transition-colors hover:text-white">Perguntas</a>
              <Link to="/" className="transition-colors hover:text-white">Entrar</Link>
            </nav>
          </div>
          <p data-word aria-label="welly." className="mt-16 flex overflow-hidden text-[22vw] font-light leading-[0.85] tracking-[-0.06em] sm:text-[14vw] lg:text-[200px]">
            {'welly'.split('').map((c, i) => <span key={i} data-letter aria-hidden className="block">{c}</span>)}
            <span data-letter aria-hidden className="block text-lime">.</span>
          </p>
          <p className="mt-6 border-t border-white/15 pt-4 text-xs text-white/50">Gestão para clínicas, médicos e espaços de bem-estar · Portugal</p>
        </div>
      </footer>
    </div>
  );
}

/** Pergunta que abre com a altura animada (GSAP mede a altura real), sem saltos. */
function FaqItem({ q, a, open, onToggle }: { q: string; a: string; open: boolean; onToggle: () => void }) {
  const body = useRef<HTMLDivElement>(null);
  const icon = useRef<HTMLSpanElement>(null);
  const first = useRef(true);
  useLayoutEffect(() => {
    const el = body.current;
    if (!el) return;
    if (first.current || reduced()) {
      first.current = false;
      gsap.set(el, { height: open ? 'auto' : 0 });
      gsap.set(icon.current, { rotate: open ? 45 : 0 });
      return;
    }
    gsap.to(el, { height: open ? 'auto' : 0, duration: 0.42, ease: 'power3.inOut' });
    gsap.to(icon.current, { rotate: open ? 45 : 0, duration: 0.3, ease: 'power3.out' });
  }, [open]);
  return (
    <li data-item>
      <button className="flex w-full items-center justify-between gap-4 py-6 text-left text-[20px] tracking-tight sm:text-[24px]" aria-expanded={open} onClick={onToggle}>
        {q}
        <span ref={icon} className={cx('flex size-10 shrink-0 items-center justify-center rounded-full transition-colors duration-200', open ? 'bg-lime' : 'bg-raised')}><Plus className="size-4" aria-hidden /></span>
      </button>
      <div ref={body} className="overflow-hidden" aria-hidden={!open}>
        <p className="max-w-[62ch] pb-6 text-[16px] leading-relaxed text-muted">{a}</p>
      </div>
    </li>
  );
}
