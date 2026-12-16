import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, BellRing, Check, Plus, Users } from 'lucide-react';
import { RingsChart } from '@/components/charts';
import { cx } from '@/components/ui';
import { Photo, type PhotoKey } from '@/components/Luz';
import { AREAS, FAQ, MORE, PLANS, SAMPLE_RINGS } from './Landing';

gsap.registerPlugin(ScrollTrigger);

/*
 * Landing da versão «Luz»: o mesmo conteúdo e as mesmas promessas da landing da Lima Viva, contado com fotos de
 * saúde e bem-estar (assets/luz), um creme quente, títulos numa serifada editorial e o pêssego-argila como destaque.
 * As fotos são do Unsplash; ver assets/luz/CREDITOS.md.
 */

const DEMO = '/demo';
const EASE = 'power3.out';
const CLEAR = 'transform,opacity,visibility';
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Uma foto por área de trabalho, pela mesma ordem de AREAS. */
const AREA_PHOTOS: PhotoKey[] = ['turmaMat', 'casaPlantas', 'massagem', 'treinoPt', 'tapete', 'terapiaOleo'];

function Pill({ to, children, tone = 'clay', className }: { to: string; children: ReactNode; tone?: 'clay' | 'cafe' | 'light'; className?: string }) {
  const tones = {
    clay: 'bg-lime text-ink hover:brightness-[0.97]',
    cafe: 'bg-[rgb(52_40_33)] text-[#F4ECE2] hover:bg-[rgb(66_52_43)]',
    light: 'bg-[#F4ECE2] text-[rgb(38_30_25)] hover:bg-white',
  };
  return (
    <Link to={to} className={cx('viva-press group inline-flex h-12 items-center gap-2 rounded-full pl-5 pr-1.5 text-[15px]', tones[tone], className)}>
      {children}
      <span className={cx('flex size-9 items-center justify-center rounded-full transition-transform duration-300 ease-[cubic-bezier(0.23,1,0.32,1)] group-hover:rotate-45', tone === 'clay' ? 'bg-[rgb(52_40_33)] text-[#F4ECE2]' : 'bg-lime text-[rgb(38_30_25)]')}>
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return <p data-reveal className={cx('text-sm', light ? 'text-[#F4ECE2]/75' : 'text-muted')}>{children}</p>;
}

function Title({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 data-reveal className={cx('luz-serif mt-4 text-[40px] font-light leading-[1.04] tracking-[-0.025em] sm:text-[56px]', className)}>{children}</h2>;
}

export function LandingLuz() {
  const root = useRef<HTMLDivElement>(null);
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
      const tl = gsap.timeline({ defaults: { ease: EASE } });
      tl.fromTo('[data-hero-photo]', { clipPath: 'inset(12% 8% 12% 8% round 40px)', scale: 1.06 }, { clipPath: 'inset(0% 0% 0% 0% round 40px)', scale: 1, duration: 1.2, ease: 'power3.inOut', clearProps: 'clipPath,transform' }, 0)
        .fromTo('[data-hero] [data-in]', { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.08, clearProps: CLEAR }, 0.15)
        .fromTo('[data-chip]', { y: 16, autoAlpha: 0, scale: 0.96 }, { y: 0, autoAlpha: 1, scale: 1, duration: 0.6, stagger: 0.12, ease: 'back.out(1.5)', clearProps: CLEAR }, 0.9);
      el.querySelectorAll<HTMLElement>('section[data-sec]').forEach((sec) => {
        gsap.fromTo(sec.querySelectorAll('[data-reveal]'), { y: 24, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.07, ease: EASE, clearProps: CLEAR, scrollTrigger: { trigger: sec, start: 'top 80%', once: true } });
      });
      ScrollTrigger.batch('[data-item]', {
        start: 'top 88%', once: true,
        onEnter: (b) => gsap.fromTo(b, { y: 30, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.75, stagger: 0.08, ease: EASE, overwrite: true, clearProps: CLEAR }),
      });
      // As fotos grandes deslizam um pouco mais devagar do que a página (paralaxe leve).
      el.querySelectorAll<HTMLElement>('[data-parallax] img').forEach((img) => {
        gsap.fromTo(img, { yPercent: -6, scale: 1.12 }, { yPercent: 6, scale: 1.12, ease: 'none', scrollTrigger: { trigger: img.parentElement, start: 'top bottom', end: 'bottom top', scrub: true } });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} className="min-h-dvh bg-bg font-sans text-ink antialiased">
      <header className={cx('sticky top-0 z-30 transition-[background-color,box-shadow] duration-200', scrolled ? 'bg-bg/85 shadow-[0_1px_0_rgb(var(--line))] backdrop-blur-md' : 'bg-bg')}>
        <div className="mx-auto flex max-w-[1320px] items-center justify-between gap-4 px-5 py-4 sm:px-8">
          <Link to="/site" className="luz-serif text-[28px] font-normal tracking-[-0.03em]">welly<span className="text-[rgb(var(--clay))]">.</span></Link>
          <nav aria-label="Secções" className="hidden items-center gap-1 text-[15px] md:flex">
            {[['#para-quem', 'Para quem'], ['#funcionalidades', 'Funcionalidades'], ['#precos', 'Preços'], ['#perguntas', 'Perguntas']].map(([h, l]) => (
              <a key={h} href={h} className="rounded-full px-4 py-2.5 transition-colors hover:bg-raised">{l}</a>
            ))}
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/" className="hidden h-12 items-center rounded-full px-4 text-[15px] transition-colors hover:bg-raised sm:inline-flex">Entrar</Link>
            <Pill to={DEMO}>Experimentar a demo</Pill>
          </div>
        </div>
      </header>

      <main>
        {/* Abertura: a promessa e uma foto grande com dois apontamentos da app por cima. */}
        <section data-hero className="mx-auto grid max-w-[1320px] grid-cols-1 items-center gap-12 px-5 pb-24 pt-8 sm:px-8 lg:grid-cols-[1fr_1.05fr] lg:pt-14">
          <div>
            <p data-in className="text-sm text-muted">Gestão para espaços de saúde e bem-estar</p>
            <h1 data-in className="luz-serif mt-6 text-[52px] font-light leading-[0.98] tracking-[-0.035em] sm:text-[76px] lg:text-[92px]">
              Mais tempo para <em className="font-light italic text-[rgb(var(--clay))]">cuidar</em> de pessoas.
            </h1>
            <p data-in className="mt-7 max-w-[38ch] text-lg leading-relaxed text-muted sm:text-xl">
              Agenda, presenças, clientes, faturação e metas do mês num só sítio. Para Pilates, yoga, fisioterapia, treino e terapias. Feito em português.
            </p>
            <div data-in className="mt-9 flex flex-wrap items-center gap-3">
              <Pill to={DEMO}>Experimentar a demo</Pill>
              <a href="#precos" className="viva-press inline-flex h-12 items-center rounded-full border border-line px-5 text-[15px] transition-colors hover:bg-raised">Ver preços</a>
            </div>
            <p data-in className="mt-6 text-sm text-muted">Sem conta e sem cartão: a demo abre com dois estúdios de exemplo.</p>
          </div>
          <div className="relative">
            <div data-hero-photo className="overflow-hidden rounded-[40px]">
              <Photo k="heroEstudio" eager className="aspect-[4/5] sm:aspect-square lg:aspect-[4/5]" position="55% 50%" />
            </div>
            <div data-chip className="absolute -left-3 top-8 flex items-center gap-3 rounded-2xl bg-surface p-3 pr-5 shadow-[0_18px_40px_-14px_rgba(38,30,25,0.35)] sm:-left-8">
              <span className="flex size-10 items-center justify-center rounded-full bg-[rgb(52_40_33)] text-lime"><Users className="size-[18px]" aria-hidden /></span>
              <span><span className="luz-serif block text-[28px] font-light leading-none">30</span><span className="text-xs text-muted">clientes ativos</span></span>
            </div>
            <div data-chip role="status" className="absolute -bottom-6 right-4 flex max-w-[320px] items-center gap-3 rounded-2xl bg-surface p-3 pr-4 shadow-[0_18px_40px_-14px_rgba(38,30,25,0.35)] sm:right-8">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-lime"><BellRing className="size-4" aria-hidden /></span>
              <span className="text-sm leading-snug"><span className="block font-medium">Rita faltou 3 vezes seguidas</span><span className="block text-muted">Criámos a tarefa de contacto.</span></span>
            </div>
          </div>
        </section>

        {/* Para quem: seis áreas, cada uma com a sua foto. */}
        <section data-sec id="para-quem" className="mx-auto max-w-[1320px] scroll-mt-20 px-5 py-20 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow>Para quem</Eyebrow>
              <Title>Para quem cuida do corpo e da cabeça.</Title>
            </div>
            <p data-reveal className="max-w-[38ch] text-muted">Estúdios, clínicas, ginásios boutique e terapeutas. Turmas ou sessões individuais: horários, pessoas e pagamentos.</p>
          </div>
          <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AREAS.map((a, i) => (
              <li key={a.name} data-item className="group flex flex-col overflow-hidden rounded-[28px] bg-panel">
                <Photo k={AREA_PHOTOS[i]} className="aspect-[4/3] transition-transform duration-700 ease-[cubic-bezier(0.23,1,0.32,1)] [&>img]:transition-transform [&>img]:duration-700 group-hover:[&>img]:scale-[1.04]" />
                <div className="flex flex-1 flex-col gap-2 p-6">
                  <h3 className="luz-serif text-[26px] font-light leading-[1.1] tracking-[-0.015em]">{a.name}</h3>
                  <p className="text-[15px] leading-relaxed text-muted">{a.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Funcionalidades: foto grande à esquerda, a lista ao lado, e o mês num olhar. */}
        <section data-sec id="funcionalidades" className="mx-auto max-w-[1320px] scroll-mt-20 px-5 py-20 sm:px-8">
          <Eyebrow>Funcionalidades</Eyebrow>
          <Title>Tudo o que acontece ao balcão.</Title>
          <div className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div data-item data-parallax className="luz-photo min-h-[360px] rounded-[32px] lg:col-span-5 lg:min-h-0">
              <Photo k="aulaGrupo" className="absolute inset-0" />
            </div>
            <div data-item className="flex flex-col rounded-[32px] bg-[rgb(52_40_33)] p-6 text-[#F4ECE2] sm:p-8 lg:col-span-7">
              <h3 className="luz-serif text-[34px] font-light leading-[1.05] tracking-[-0.02em] sm:text-[42px]">O mês num olhar.</h3>
              <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-[#F4ECE2]/70">Metas de faturação, novos clientes e ocupação, e anéis de assiduidade, cobrança e retenção. Abres a app e sabes como vai o mês.</p>
              <div className="mt-8 flex flex-col items-center gap-6 rounded-[22px] bg-white/[0.06] p-5 sm:flex-row">
                <div className="shrink-0"><RingsChart rings={SAMPLE_RINGS} size={170} /></div>
                <ul className="w-full min-w-0 flex-1 space-y-4">
                  {SAMPLE_RINGS.map((r) => (
                    <li key={r.key} className="flex items-center gap-3">
                      <span className="size-4 shrink-0 rounded-full border-[3.5px]" style={{ borderColor: `rgb(var(${r.color}))` }} aria-hidden />
                      <span className="min-w-0 flex-1"><span className="block text-sm">{r.label}</span><span className="block truncate text-xs text-[#F4ECE2]/55">{r.display}</span></span>
                      <span className="luz-serif text-2xl font-light tabular-nums">{Math.round((r.value / r.target) * 100)} %</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map((f, i) => (
              <li key={f.title} data-item className="viva-card flex h-full flex-col rounded-[28px] border border-line bg-surface p-6 sm:p-7">
                <span className="luz-serif text-[22px] font-light text-[rgb(var(--clay))] tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-6 min-h-[2.2em] text-[22px] font-medium leading-[1.15] tracking-[-0.015em]">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Faixa de foto a toda a largura, com uma frase. */}
        <section data-sec aria-label="Respira" className="mx-auto max-w-[1320px] px-5 py-8 sm:px-8">
          <div data-parallax className="luz-photo relative h-[420px] rounded-[36px] sm:h-[520px]">
            <Photo k="porDoSol" decorative className="absolute inset-0" />
            <div className="absolute inset-0 bg-[linear-gradient(120deg,rgb(38_30_25/0.75)_0%,rgb(38_30_25/0.1)_55%)]" aria-hidden />
            <p data-reveal className="luz-serif absolute left-8 top-10 max-w-[13ch] text-[40px] font-light leading-[1.05] text-[#F4ECE2] sm:left-14 sm:text-[60px]">A papelada fica connosco. O resto é teu.</p>
          </div>
        </section>

        {/* Preços */}
        <section data-sec id="precos" className="mx-auto max-w-[1320px] scroll-mt-20 px-5 py-20 sm:px-8">
          <Eyebrow>Preços</Eyebrow>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Title>Um plano para cada espaço.</Title>
            <p data-reveal className="max-w-[36ch] text-muted">Pagamento mensal, sem fidelização. Mudas de plano quando o negócio crescer.</p>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLANS.map((p) => (
              <article key={p.name} data-item className={cx('viva-card flex h-full flex-col rounded-[28px] p-7', p.featured ? 'bg-[rgb(52_40_33)] text-[#F4ECE2]' : 'bg-panel')}>
                <div className="flex min-h-7 items-center justify-between gap-3">
                  <h3 className="text-[22px] font-medium tracking-tight">{p.name}</h3>
                  {p.featured && <span className="rounded-full bg-lime px-3 py-1 text-xs text-[rgb(38_30_25)]">Recomendado</span>}
                </div>
                <p className={cx('mt-2 min-h-[3em] text-[15px] leading-[1.5]', p.featured ? 'text-[#F4ECE2]/65' : 'text-muted')}>{p.pitch}</p>
                <p className="mt-10 flex items-baseline gap-1">
                  <span className={cx('luz-serif text-[72px] font-light leading-none tracking-[-0.04em] tabular-nums', p.featured && 'text-lime')}>{p.price}€</span>
                  <span className={cx('text-sm', p.featured ? 'text-[#F4ECE2]/65' : 'text-muted')}>/mês</span>
                </p>
                <ul className={cx('mt-8 flex-1 space-y-3 border-t pt-6 text-[15px]', p.featured ? 'border-white/15' : 'border-line')}>
                  {p.features.map((f) => (
                    <li key={f} className="flex items-start gap-2.5"><Check className={cx('mt-0.5 size-4 shrink-0', p.featured ? 'text-lime' : 'text-[rgb(var(--clay))]')} aria-hidden />{f}</li>
                  ))}
                </ul>
                <Pill to={DEMO} tone={p.featured ? 'clay' : 'cafe'} className="mt-8 self-start">Começar com {p.name}</Pill>
              </article>
            ))}
          </div>
        </section>

        {/* Perguntas, com uma foto ao lado. */}
        <section data-sec id="perguntas" className="mx-auto grid max-w-[1320px] scroll-mt-20 grid-cols-1 gap-10 px-5 py-20 sm:px-8 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <Eyebrow>Perguntas</Eyebrow>
            <Title>Antes de começares.</Title>
            <Photo k="tapete" className="mt-8 hidden aspect-[4/5] rounded-[28px] lg:block" position="45% 50%" />
          </div>
          <ul className="divide-y divide-line border-y border-line self-start">
            {FAQ.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.q} data-item>
                  <button className="flex w-full items-center justify-between gap-4 py-6 text-left text-[20px] tracking-tight sm:text-[23px]" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                    {f.q}
                    <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-300', isOpen ? 'rotate-45 bg-lime' : 'bg-raised')}><Plus className="size-4" aria-hidden /></span>
                  </button>
                  <div className={cx('grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.23,1,0.32,1)]', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                    <p className="overflow-hidden max-w-[62ch] text-[16px] leading-relaxed text-muted" aria-hidden={!isOpen}><span className="block pb-6">{f.a}</span></p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </main>

      {/* Fecho sobre foto */}
      <footer className="mx-auto max-w-[1320px] px-5 pb-8 pt-8 sm:px-8">
        <div className="relative overflow-hidden rounded-[36px] text-[#F4ECE2]">
          <Photo k="praiaGrupo" decorative className="absolute inset-0" position="50% 60%" />
          <div className="absolute inset-0 bg-[rgb(38_30_25/0.72)]" aria-hidden />
          <div className="relative px-6 pb-6 pt-14 sm:px-10 sm:pt-20">
            <div className="flex flex-wrap items-start justify-between gap-8">
              <div>
                <p className="luz-serif max-w-[16ch] text-[36px] font-light leading-[1.05] tracking-[-0.02em] sm:text-[48px]">Pronto para ver o teu espaço assim?</p>
                <Pill to={DEMO} className="mt-8">Experimentar a demo</Pill>
              </div>
              <nav aria-label="Rodapé" className="grid grid-cols-2 gap-x-12 gap-y-2 text-[15px] text-[#F4ECE2]/70">
                <a href="#para-quem" className="transition-colors hover:text-white">Para quem</a>
                <a href="#funcionalidades" className="transition-colors hover:text-white">Funcionalidades</a>
                <a href="#precos" className="transition-colors hover:text-white">Preços</a>
                <a href="#perguntas" className="transition-colors hover:text-white">Perguntas</a>
                <Link to="/" className="transition-colors hover:text-white">Entrar</Link>
              </nav>
            </div>
            <p className="luz-serif mt-16 text-[22vw] font-light leading-[0.85] tracking-[-0.05em] sm:text-[14vw] lg:text-[190px]">welly<span className="text-lime">.</span></p>
            <p className="mt-6 border-t border-white/15 pt-4 text-xs text-[#F4ECE2]/55">Gestão para espaços de saúde e bem-estar · Portugal · Fotos: Unsplash</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
