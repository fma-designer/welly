import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import {
  Activity, ArrowLeft, ArrowRight, ArrowUpRight, Baby, CalendarDays, Check, Flower2, Hand, HeartPulse, LayoutGrid,
  LogIn, MessageCircleQuestion, Plus, Sparkles, Stethoscope, Target, Wallet,
} from 'lucide-react';
import { RingsChart } from '@/components/charts';
import { cx } from '@/components/ui';
import { InlineBadge, Mascot } from '@/components/Lavanda';
import { AREAS, FAQ, MORE, PLANS, SAMPLE_RINGS } from './Landing';

gsap.registerPlugin(ScrollTrigger);

/*
 * Landing da versão «Lavanda»: o conteúdo de sempre do Welly, contado com títulos centrados com um selo a meio,
 * carrosséis de cartões suaves, pílulas e a mascote. Branco-casca, tinta roxo-escura e lavanda.
 */

const DEMO = '/demo';
const EASE = 'power3.out';
const CLEAR = 'transform,opacity,visibility';
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Um ícone, um tom pastel e duas etiquetas por área, pela mesma ordem de AREAS. */
const AREA_LOOK: Array<{ icon: ReactNode; bg: string; fg: string; tags: string[] }> = [
  { icon: <Stethoscope />, bg: '#D3EFEC', fg: '#174744', tags: ['Consultas', 'Pacientes'] },
  { icon: <Activity />, bg: '#E2DFFE', fg: '#3C315B', tags: ['Turmas', 'Lista de espera'] },
  { icon: <Flower2 />, bg: '#D7F1E3', fg: '#1F4D38', tags: ['Turmas', 'Packs'] },
  { icon: <HeartPulse />, bg: '#FFE1CF', fg: '#5B3320', tags: ['Individual', 'Saúde'] },
  { icon: <Sparkles />, bg: '#DCEBFC', fg: '#1E3A5F', tags: ['Grupos', 'Alertas'] },
  { icon: <Baby />, bg: '#FBEFC4', fg: '#5A4512', tags: ['Turmas', 'Saúde'] },
  { icon: <Hand />, bg: '#F8DCEA', fg: '#5E2340', tags: ['Individual', 'MB WAY'] },
];
const MORE_TAGS = [['Agenda'], ['Vagas', 'Espera'], ['Faturação'], ['Despesas'], ['Campanhas'], ['RGPD']];

function Pill({ to, children, tone = 'lav', className }: { to: string; children: ReactNode; tone?: 'lav' | 'soft' | 'ink'; className?: string }) {
  const tones = {
    lav: 'bg-[#AB9FF2] text-[#3C315B] hover:bg-[#9F92EE]',
    soft: 'bg-[#E2DFFE] text-[#3C315B] hover:bg-[#D6D1FD]',
    ink: 'bg-[#3C315B] text-white hover:bg-[#4A3E6D]',
  };
  return (
    <Link to={to} className={cx('viva-press group inline-flex h-12 items-center gap-2 rounded-full px-6 text-[15px] font-medium transition-colors', tones[tone], className)}>
      {children}
      <ArrowUpRight className="size-4 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
    </Link>
  );
}

function Tag({ children, dark }: { children: ReactNode; dark?: boolean }) {
  return <span className={cx('inline-flex h-8 items-center rounded-lg px-3 text-[13px] font-medium', dark ? 'bg-white/10 text-white' : 'bg-white text-[#3C315B]')}>{children}</span>;
}

/** Cabeçalho de secção ao centro: título com selo a meio, uma linha e uma pílula. */
function SectionHead({ before, badge, after, text, link }: { before: string; badge: ReactNode; after: string; text: string; link?: { href: string; label: string } }) {
  return (
    <div className="mx-auto flex max-w-[52rem] flex-col items-center text-center">
      <h2 data-reveal className="lav-title text-[40px] leading-[1.05] sm:text-[60px]">{before}{badge}{after}</h2>
      <p data-reveal className="mt-5 max-w-[36rem] text-lg text-muted">{text}</p>
      {link && (
        <a data-reveal href={link.href} className="viva-press group mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-[#E2DFFE] px-6 text-[15px] font-medium text-[#3C315B] transition-colors hover:bg-[#D6D1FD]">
          {link.label}<ArrowUpRight className="size-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden />
        </a>
      )}
    </div>
  );
}

/** Carrossel com etiqueta à esquerda e setas à direita; desliza com o dedo, o rato ou as setas. */
function Carousel({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }) {
  const track = useRef<HTMLUListElement>(null);
  const [edge, setEdge] = useState<'start' | 'mid' | 'end'>('start');
  const onScroll = () => {
    const t = track.current; if (!t) return;
    setEdge(t.scrollLeft < 8 ? 'start' : t.scrollLeft + t.clientWidth >= t.scrollWidth - 8 ? 'end' : 'mid');
  };
  const go = (dir: 1 | -1) => {
    const t = track.current; if (!t) return;
    const card = t.firstElementChild as HTMLElement | null;
    t.scrollBy({ left: dir * ((card?.offsetWidth ?? 320) + 16), behavior: reduced() ? 'auto' : 'smooth' });
  };
  const btn = 'flex size-11 items-center justify-center rounded-full bg-panel text-[#3C315B] transition-colors hover:bg-raised disabled:opacity-35 disabled:hover:bg-panel';
  return (
    <div data-reveal className="mt-14">
      <div className="mb-5 flex items-center justify-between gap-4 px-5 sm:px-8 lg:px-12">
        <h3 className="flex items-center gap-2.5 text-[17px] font-semibold"><span className="flex size-8 items-center justify-center rounded-lg bg-[#E2DFFE] [&>svg]:size-4">{icon}</span>{label}</h3>
        <div className="flex gap-2">
          <button type="button" aria-label="Anterior" className={btn} disabled={edge === 'start'} onClick={() => go(-1)}><ArrowLeft className="size-4" /></button>
          <button type="button" aria-label="Seguinte" className={btn} disabled={edge === 'end'} onClick={() => go(1)}><ArrowRight className="size-4" /></button>
        </div>
      </div>
      <ul ref={track} onScroll={onScroll} className="lav-track flex gap-4 overflow-x-auto scroll-px-5 px-5 pb-2 sm:scroll-px-8 sm:px-8 lg:scroll-px-12 lg:px-12">
        {children}
      </ul>
    </div>
  );
}

export function LandingLavanda() {
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<number | null>(0);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el || reduced()) return;
    const ctx = gsap.context(() => {
      gsap.timeline({ defaults: { ease: EASE } })
        .fromTo('[data-hero] [data-in]', { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.07, clearProps: CLEAR })
        .fromTo('[data-hero-mascot]', { scale: 0.6, rotate: -20, autoAlpha: 0 }, { scale: 1, rotate: 0, autoAlpha: 1, duration: 0.7, ease: 'back.out(1.8)', clearProps: CLEAR }, 0.15);
      el.querySelectorAll<HTMLElement>('section[data-sec]').forEach((sec) => {
        gsap.fromTo(sec.querySelectorAll('[data-reveal]'), { y: 16, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.6, stagger: 0.06, ease: EASE, clearProps: CLEAR, scrollTrigger: { trigger: sec, start: 'top 80%', once: true } });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  const card = 'flex-none w-[82%] sm:w-[46%] lg:w-[31%] xl:w-[23.5%]';

  return (
    <div ref={root} className="min-h-dvh bg-bg font-sans text-ink antialiased">
      <header className="sticky top-0 z-30 bg-bg/85 backdrop-blur-md">
        <div className="flex items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
          <Link to="/site" className="flex items-center gap-1.5 text-[26px] font-bold tracking-[-0.04em] text-[#3C315B]">
            <Mascot still className="h-8 w-9" />welly
          </Link>
          <nav aria-label="Secções" className="absolute left-1/2 hidden -translate-x-1/2 items-center rounded-full bg-panel p-1.5 text-[15px] font-medium lg:flex">
            {[['#para-quem', 'Para quem'], ['#funcionalidades', 'Funcionalidades'], ['#metas', 'Metas'], ['#precos', 'Preços'], ['#perguntas', 'Perguntas']].map(([h, l]) => (
              <a key={h} href={h} className="rounded-full px-4 py-2.5 transition-colors hover:bg-white">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/" aria-label="Entrar" title="Entrar" className="viva-press flex size-12 items-center justify-center rounded-full bg-panel text-[#3C315B] transition-colors hover:bg-raised"><LogIn className="size-[18px]" /></Link>
            <Pill to={DEMO} className="max-sm:px-4"><span>Experimentar<span className="max-sm:hidden"> a demo</span></span></Pill>
          </div>
        </div>
      </header>

      <main>
        {/* Abertura: ao centro, como uma capa, com a mascote a meio do título. */}
        <section data-hero aria-label="Apresentação" className="flex min-h-[72svh] flex-col items-center justify-center px-5 pb-16 pt-10 sm:min-h-[calc(100svh-80px)] sm:pb-20 text-center sm:px-8">
          <p data-in className="inline-flex h-9 items-center gap-2 rounded-full bg-panel px-4 text-sm font-medium text-[#3C315B]">Para clínicas, médicos e bem-estar</p>
          <h1 data-in className="mt-8 max-w-[15ch] text-[52px] leading-[1.02] text-[#3C315B] sm:text-[84px] lg:text-[112px]">
            O teu estúdio <span data-hero-mascot className="inline-block align-middle"><Mascot className="h-[0.86em] w-[0.95em] -translate-y-[0.04em]" title="Mascote do Welly" /></span> em paz
          </h1>
          <p data-in className="mt-7 max-w-[40rem] text-lg leading-relaxed text-muted sm:text-xl">
            Agenda, consultas, presenças, clientes, faturação e metas do mês num só sítio. Para clínicas, médicos, fisioterapia, Pilates, yoga, treino e terapias. Feito em português.
          </p>
          <div data-in className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <Pill to={DEMO}>Experimentar a demo</Pill>
            <a href="#precos" className="viva-press inline-flex h-12 items-center rounded-full bg-panel px-6 text-[15px] font-medium text-[#3C315B] transition-colors hover:bg-raised">Ver preços</a>
          </div>
          <p data-in className="mt-6 text-sm text-muted">Sem conta e sem cartão: a demo abre com dois estúdios de exemplo.</p>
        </section>

        {/* Para quem: carrossel de áreas, cada uma com o seu tom. */}
        <section data-sec id="para-quem" className="scroll-mt-24 py-16">
          <div className="px-5 sm:px-8">
            <SectionHead before="Para quem" badge={<InlineBadge tone="mint"><Flower2 /></InlineBadge>} after="cuida" text="Clínicas, consultórios médicos, estúdios, ginásios boutique e terapeutas. Turmas ou sessões individuais: horários, pessoas e pagamentos." link={{ href: '#funcionalidades', label: 'Ver o que faz' }} />
          </div>
          <Carousel icon={<LayoutGrid />} label="Áreas">
            {AREAS.map((a, i) => {
              const look = AREA_LOOK[i % AREA_LOOK.length];
              return (
                <li key={a.name} className={cx(card, 'group')}>
                  <article className="flex h-full flex-col overflow-hidden rounded-[28px] bg-panel transition-transform duration-200 ease-out group-hover:-translate-y-1">
                    <div className="relative flex h-44 items-center justify-center overflow-hidden" style={{ background: look.bg, color: look.fg }}>
                      <span className="absolute -right-6 -top-6 size-28 rounded-full bg-white/40" aria-hidden />
                      <span className="absolute -bottom-10 left-6 size-24 rounded-full bg-white/30" aria-hidden />
                      <span className="relative flex size-20 -rotate-6 items-center justify-center rounded-[26px] bg-white/70 transition-transform duration-300 group-hover:rotate-3 [&>svg]:size-9" aria-hidden>{look.icon}</span>
                    </div>
                    <div className="flex flex-1 flex-col p-6">
                      <h3 className="text-[22px] font-semibold leading-tight tracking-[-0.01em] text-[#3C315B]">{a.name}</h3>
                      <p className="mt-2 flex-1 text-[15px] leading-relaxed text-muted">{a.text}</p>
                      <div className="mt-5 flex flex-wrap gap-2">{look.tags.map((t) => <Tag key={t}>{t}</Tag>)}</div>
                    </div>
                  </article>
                </li>
              );
            })}
          </Carousel>
        </section>

        {/* Funcionalidades: carrossel de cartões numerados. */}
        <section data-sec id="funcionalidades" className="scroll-mt-24 py-16">
          <div className="px-5 sm:px-8">
            <SectionHead before="Tudo ao" badge={<InlineBadge><CalendarDays /></InlineBadge>} after="balcão" text="O que acontece no estúdio todos os dias, da primeira aula ao fecho do mês." link={{ href: '#metas', label: 'Ver as metas' }} />
          </div>
          <Carousel icon={<Sparkles />} label="Funcionalidades">
            {MORE.map((f, i) => (
              <li key={f.title} className={cx(card, 'group')}>
                <article className={cx('flex h-full min-h-[300px] flex-col rounded-[28px] p-7 transition-transform duration-200 ease-out group-hover:-translate-y-1', i === 0 ? 'bg-[#3C315B] text-white' : 'bg-panel')}>
                  <span className={cx('text-sm font-semibold tabular-nums', i === 0 ? 'text-[#AB9FF2]' : 'text-[#7C6CDE]')}>{String(i + 1).padStart(2, '0')}</span>
                  <h3 className={cx('mt-4 text-[24px] font-semibold leading-tight tracking-[-0.015em]', i === 0 ? 'text-white' : 'text-[#3C315B]')}>{f.title}</h3>
                  <p className={cx('mt-3 flex-1 text-[15px] leading-relaxed', i === 0 ? 'text-white/70' : 'text-muted')}>{f.text}</p>
                  <div className="mt-6 flex flex-wrap gap-2">{MORE_TAGS[i % MORE_TAGS.length].map((t) => <Tag key={t} dark={i === 0}>{t}</Tag>)}</div>
                </article>
              </li>
            ))}
          </Carousel>
        </section>

        {/* Metas: o mês num olhar. */}
        <section data-sec id="metas" className="scroll-mt-24 px-5 py-16 sm:px-8 lg:px-12">
          <SectionHead before="O mês num" badge={<InlineBadge tone="peach"><Target /></InlineBadge>} after="olhar" text="Metas de faturação, novos clientes e ocupação, e anéis de assiduidade, cobrança e retenção." />
          <div data-reveal className="mt-14 grid grid-cols-1 gap-4 lg:grid-cols-[1.25fr_1fr]">
            <div className="flex flex-col items-center gap-8 rounded-[32px] bg-[#3C315B] p-8 text-white sm:flex-row sm:p-10">
              <div className="shrink-0 [--goal-occupancy:245_242_255] [--goal-clients:205_199_232]"><RingsChart rings={SAMPLE_RINGS} size={190} /></div>
              <ul className="w-full min-w-0 flex-1 space-y-5">
                {SAMPLE_RINGS.map((r) => (
                  <li key={r.key} className="flex items-center gap-3">
                    <span className="size-4 shrink-0 rounded-full border-[3.5px]" style={{ borderColor: r.color === '--goal-occupancy' ? '#F5F2FF' : `rgb(var(${r.color}))` }} aria-hidden />
                    <span className="min-w-0 flex-1"><span className="block font-medium">{r.label}</span><span className="block truncate text-sm text-white/60">{r.display}</span></span>
                    <span className="text-2xl font-semibold tabular-nums">{Math.round((r.value / r.target) * 100)} %</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="relative flex flex-col justify-between overflow-hidden rounded-[32px] bg-[#E2DFFE] p-8 sm:p-10">
              <p className="max-w-[18ch] text-[28px] font-semibold leading-tight tracking-[-0.02em] text-[#3C315B]">Abres a app e sabes como vai o mês.</p>
              <div className="mt-8 flex flex-wrap gap-2"><Tag>Faturação</Tag><Tag>Novos clientes</Tag><Tag>Ocupação</Tag></div>
              <Mascot className="absolute -bottom-4 right-4 h-28 w-32 sm:h-36 sm:w-40" />
            </div>
          </div>
        </section>

        {/* Preços. */}
        <section data-sec id="precos" className="scroll-mt-24 px-5 py-16 sm:px-8 lg:px-12">
          <SectionHead before="Um plano" badge={<InlineBadge tone="sky"><Wallet /></InlineBadge>} after="para cada espaço" text="Pagamento mensal, sem fidelização. Mudas de plano quando o negócio crescer." />
          <div className="mt-14 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLANS.map((p) => (
              <article key={p.name} data-reveal className={cx('flex h-full flex-col rounded-[32px] p-8', p.featured ? 'bg-[#3C315B] text-white' : 'bg-panel')}>
                <div className="flex min-h-8 items-center justify-between gap-3">
                  <h3 className={cx('text-[22px] font-semibold', p.featured ? 'text-white' : 'text-[#3C315B]')}>{p.name}</h3>
                  {p.featured && <span className="rounded-full bg-[#AB9FF2] px-3 py-1 text-[13px] font-semibold text-[#3C315B]">Recomendado</span>}
                </div>
                <p className={cx('mt-2 min-h-[3em] text-[15px] leading-[1.5]', p.featured ? 'text-white/65' : 'text-muted')}>{p.pitch}</p>
                <p className="mt-8 flex items-baseline gap-1">
                  <span className="lav-title text-[60px] leading-none tabular-nums">{p.price} €</span>
                  <span className={cx('text-sm', p.featured ? 'text-white/65' : 'text-muted')}>/mês</span>
                </p>
                <ul className="mt-8 flex-1 space-y-3 text-[15px]">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-3">
                      <span className={cx('mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', p.featured ? 'bg-[#AB9FF2] text-[#3C315B]' : 'bg-white text-[#7C6CDE]')}><Check className="size-3" strokeWidth={3} aria-hidden /></span>{f}
                    </li>
                  ))}
                </ul>
                <Pill to={DEMO} tone={p.featured ? 'lav' : 'ink'} className="mt-10 self-start">Começar com {p.name}</Pill>
              </article>
            ))}
          </div>
        </section>

        {/* Perguntas. */}
        <section data-sec id="perguntas" className="scroll-mt-24 px-5 py-16 sm:px-8 lg:px-12">
          <SectionHead before="Antes de" badge={<InlineBadge><MessageCircleQuestion /></InlineBadge>} after="começares" text="As dúvidas que nos chegam mais vezes." />
          <ul className="mt-12 space-y-3">
            {FAQ.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.q} data-reveal className="rounded-[24px] bg-panel">
                  <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)} className="flex w-full items-center justify-between gap-6 px-6 py-5 text-left">
                    <span className="text-[18px] font-semibold text-[#3C315B]">{f.q}</span>
                    <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-full transition-[transform,background-color] duration-200', isOpen ? 'rotate-45 bg-[#3C315B] text-white' : 'bg-white text-[#3C315B]')}><Plus className="size-4" aria-hidden /></span>
                  </button>
                  <div className={cx('grid transition-[grid-template-rows] duration-300 ease-out', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                    <div className="overflow-hidden"><p className="max-w-[60ch] px-6 pb-6 text-[15px] leading-relaxed text-muted">{f.a}</p></div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </main>

      <footer className="px-5 pb-6 pt-10 sm:px-8 lg:px-12">
        <div className="rounded-[32px] bg-panel p-8 sm:p-12">
          <div className="flex flex-wrap items-start justify-between gap-10">
            <div className="max-w-[26rem]">
              <Mascot className="h-16 w-[4.4rem]" />
              <p className="lav-title mt-5 text-[32px] leading-tight text-[#3C315B]">Pronto para ver o teu espaço assim?</p>
              <Pill to={DEMO} className="mt-7">Experimentar a demo</Pill>
            </div>
            <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-14 gap-y-3 text-[15px]">
              <p className="col-span-2 mb-1 text-sm font-semibold text-muted">Welly</p>
              {[['#para-quem', 'Para quem'], ['#funcionalidades', 'Funcionalidades'], ['#metas', 'Metas'], ['#precos', 'Preços'], ['#perguntas', 'Perguntas'], ['/', 'Entrar']].map(([h, l]) => (
                h.startsWith('#') ? <a key={h} href={h} className="text-[#3C315B] hover:text-[#7C6CDE]">{l}</a> : <Link key={h} to={h} className="text-[#3C315B] hover:text-[#7C6CDE]">{l}</Link>
              ))}
            </nav>
          </div>
          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-line pt-6 text-sm text-muted">
            <span>© Welly 2026 · Gestão para clínicas, médicos e espaços de bem-estar · Portugal</span>
            <span className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1.5 font-medium text-[#3C315B]">Tudo a funcionar</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
