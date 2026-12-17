import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { ArrowUpRight, Check, Plus } from 'lucide-react';
import { RingsChart } from '@/components/charts';
import { cx } from '@/components/ui';
import { Photo, type PhotoKey } from '@/components/Luz';
import heroRecorte from '@/assets/luz/hero-recorte.webp';
import { AREAS, FAQ, MORE, PLANS, SAMPLE_RINGS } from './Landing';

gsap.registerPlugin(ScrollTrigger);

/*
 * Landing da versão «Luz»: o mesmo conteúdo e as mesmas promessas da landing da Lima Viva, contado com fotos de
 * saúde e bem-estar (assets/luz), um creme quente, títulos numa serifada editorial e o pêssego-argila como destaque.
 * As fotos são do Unsplash; ver assets/luz/CREDITOS.md.
 */

const DEMO = '/demo';
/** Uma só curva para tudo (ease-out), sem ressalto. */
const EASE = 'power3.out';
const CLEAR = 'transform,opacity,visibility';
const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Uma foto por área de trabalho, pela mesma ordem de AREAS. */
const AREA_PHOTOS: PhotoKey[] = ['consulta', 'turmaMat', 'casaPlantas', 'massagem', 'treinoPt', 'tapete', 'terapiaOleo'];

function Pill({ to, children, tone = 'clay', className }: { to: string; children: ReactNode; tone?: 'clay' | 'cafe' | 'light'; className?: string }) {
  const tones = {
    clay: 'bg-lime text-ink hover:brightness-[0.97]',
    cafe: 'bg-[rgb(52_40_33)] text-[#F4ECE2] hover:bg-[rgb(66_52_43)]',
    light: 'bg-[#F4ECE2] text-[rgb(38_30_25)] hover:bg-white',
  };
  return (
    <Link to={to} className={cx('viva-press group inline-flex h-12 items-center gap-2 rounded-full pl-5 pr-1.5 text-[15px]', tones[tone], className)}>
      {children}
      <span className={cx('flex size-9 items-center justify-center rounded-full transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5', tone === 'clay' ? 'bg-[rgb(52_40_33)] text-[#F4ECE2]' : 'bg-lime text-[rgb(38_30_25)]')}>
        <ArrowUpRight className="size-4" aria-hidden />
      </span>
    </Link>
  );
}

function Eyebrow({ children, light }: { children: ReactNode; light?: boolean }) {
  return <p data-reveal className={cx('text-sm', light ? 'text-[#F4ECE2]/75' : 'text-muted')}>{children}</p>;
}

function Title({ children, className }: { children: ReactNode; className?: string }) {
  return <h2 data-reveal className={cx('luz-serif mt-4 text-[40px] font-normal leading-[1.04] tracking-[-0.02em] sm:text-[56px]', className)}>{children}</h2>;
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
      tl.fromTo('[data-hero-photo]', { autoAlpha: 0, y: 12 }, { autoAlpha: 1, y: 0, duration: 0.6, clearProps: CLEAR }, 0)
        .fromTo('[data-hero] [data-in]', { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.05, clearProps: CLEAR }, 0.1);
      el.querySelectorAll<HTMLElement>('section[data-sec]').forEach((sec) => {
        gsap.fromTo(sec.querySelectorAll('[data-reveal]'), { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.05, ease: EASE, clearProps: CLEAR, scrollTrigger: { trigger: sec, start: 'top 80%', once: true } });
      });
      ScrollTrigger.batch('[data-item]', {
        start: 'top 88%', once: true,
        onEnter: (b) => gsap.fromTo(b, { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.05, ease: EASE, overwrite: true, clearProps: CLEAR }),
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} className="min-h-dvh bg-bg font-sans text-ink antialiased">
      <header className={cx('sticky top-0 z-30 transition-[background-color,box-shadow] duration-200', scrolled ? 'bg-bg/85 shadow-[0_1px_0_rgb(var(--line))] backdrop-blur-md' : 'bg-bg')}>
        <div className="mx-auto flex max-w-none items-center justify-between gap-4 px-5 py-4 sm:px-8 lg:px-12">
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
        {/* Abertura: ecrã inteiro, a promessa à esquerda e a praticante recortada sobre um sol pêssego. */}
        <section data-hero aria-label="Apresentação" className="relative isolate flex min-h-[calc(100svh-80px)] flex-col overflow-hidden bg-[linear-gradient(180deg,rgb(var(--bg))_0%,rgb(var(--panel))_100%)]">
          <div className="relative z-10 mx-auto w-full max-w-none px-5 pt-10 sm:px-8 lg:px-12 lg:flex lg:flex-1 lg:items-center lg:pb-24 lg:pt-0">
            <div className="lg:max-w-[560px]">
              <p data-in className="text-sm text-muted">Gestão para clínicas, médicos e espaços de bem-estar</p>
              <h1 data-in className="luz-serif mt-6 text-[44px] font-normal leading-[1.02] tracking-[-0.03em] sm:text-[64px] lg:text-[80px]">
                Mais tempo para cuidar de pessoas
              </h1>
              <p data-in className="mt-6 max-w-[30rem] text-lg leading-relaxed text-muted sm:text-xl">
                Agenda, consultas, presenças, clientes, faturação e metas do mês num só sítio. Para clínicas, médicos, fisioterapia, Pilates, yoga, treino e terapias. Feito em português.
              </p>
              <div data-in className="mt-8 flex flex-wrap items-center gap-3">
                <Pill to={DEMO}>Experimentar a demo</Pill>
                <a href="#precos" className="viva-press inline-flex h-12 items-center rounded-full border border-line px-5 text-[15px] transition-colors hover:bg-raised">Ver preços</a>
              </div>
            </div>
          </div>
          <div data-hero-photo aria-hidden className="pointer-events-none relative mt-6 flex flex-1 items-end justify-center lg:absolute lg:inset-y-0 lg:right-0 lg:mt-0 lg:w-[54%]">
            <div className="absolute bottom-[-18%] left-1/2 aspect-square w-[118%] max-w-[880px] -translate-x-1/2 rounded-full bg-[radial-gradient(circle_at_50%_40%,rgb(var(--accent-soft))_0%,rgb(var(--accent)/0.55)_60%,rgb(var(--accent)/0)_71%)] lg:bottom-[-12%] lg:w-[96%]" />
            <div className="absolute bottom-[2%] left-1/2 h-6 w-[70%] -translate-x-1/2 rounded-[50%] bg-[rgb(38_30_25/0.22)] blur-xl" />
            <img src={heroRecorte} alt="" fetchPriority="high" decoding="async" className="relative max-h-[40svh] w-auto max-w-[92%] object-contain object-bottom lg:max-h-[86%] lg:max-w-[94%]" />
          </div>
        </section>

        {/* Para quem: seis áreas, cada uma com a sua foto. */}
        <section data-sec id="para-quem" className="mx-auto max-w-none scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <Eyebrow>Para quem</Eyebrow>
              <Title>Para quem cuida da saúde e do bem-estar</Title>
            </div>
            <p data-reveal className="max-w-[38ch] text-muted">Clínicas, consultórios médicos, estúdios, ginásios boutique e terapeutas. Turmas ou sessões individuais: horários, pessoas e pagamentos.</p>
          </div>
          <ul className="mt-12 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {AREAS.map((a, i) => (
              <li key={a.name} data-item className={cx('flex flex-col overflow-hidden rounded-[24px] bg-panel', i === 0 && 'sm:col-span-2 lg:col-span-3 lg:flex-row')}>
                <Photo k={AREA_PHOTOS[i]} className={cx('aspect-[4/3]', i === 0 && 'lg:aspect-[16/9] lg:w-1/2 lg:shrink-0')} position={i === 0 ? '30% 40%' : undefined} />
                <div className={cx('flex flex-1 flex-col gap-2 p-6', i === 0 && 'lg:justify-center lg:p-12')}>
                  <h3 className="luz-serif text-[24px] font-normal leading-[1.15] tracking-[-0.01em]">{a.name}</h3>
                  <p className="text-[15px] leading-relaxed text-muted">{a.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Funcionalidades: foto grande à esquerda, a lista ao lado, e o mês num olhar. */}
        <section data-sec id="funcionalidades" className="mx-auto max-w-none scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12">
          <Eyebrow>Funcionalidades</Eyebrow>
          <Title>Tudo o que acontece ao balcão</Title>
          <div className="mt-12 grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div data-item className="luz-photo min-h-[360px] rounded-[32px] lg:col-span-5 lg:min-h-0">
              <Photo k="aulaGrupo" className="absolute inset-0" />
            </div>
            <div data-item className="flex flex-col rounded-[32px] bg-[rgb(52_40_33)] p-6 text-[#F4ECE2] sm:p-8 lg:col-span-7">
              <h3 className="luz-serif text-[32px] font-normal leading-[1.05] tracking-[-0.02em] sm:text-[40px]">O mês num olhar</h3>
              <p className="mt-3 max-w-[46ch] text-[15px] leading-relaxed text-[#F4ECE2]/70">Metas de faturação, novos clientes e ocupação, e anéis de assiduidade, cobrança e retenção. Abres a app e sabes como vai o mês.</p>
              <div className="mt-8 flex flex-col items-center gap-6 rounded-[24px] bg-white/[0.06] p-6 sm:flex-row">
                <div className="shrink-0"><RingsChart rings={SAMPLE_RINGS} size={170} /></div>
                <ul className="w-full min-w-0 flex-1 space-y-4">
                  {SAMPLE_RINGS.map((r) => (
                    <li key={r.key} className="flex items-center gap-3">
                      <span className="size-4 shrink-0 rounded-full border-[3.5px]" style={{ borderColor: `rgb(var(${r.color}))` }} aria-hidden />
                      <span className="min-w-0 flex-1"><span className="block text-sm">{r.label}</span><span className="block truncate text-xs text-[#F4ECE2]/55">{r.display}</span></span>
                      <span className="text-xl tabular-nums">{Math.round((r.value / r.target) * 100)} %</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <ul className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {MORE.map((f, i) => (
              <li key={f.title} data-item className="viva-card flex h-full flex-col rounded-[24px] bg-panel p-6 sm:p-8">
                <span className="text-sm text-muted tabular-nums">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-4 min-h-[2.3em] text-[20px] font-medium leading-[1.15] tracking-[-0.01em]">{f.title}</h3>
                <p className="mt-2 text-[15px] leading-relaxed text-muted">{f.text}</p>
              </li>
            ))}
          </ul>
        </section>

        {/* Faixa de foto a toda a largura, com uma frase. */}
        <section data-sec aria-label="Respira" className="mx-auto max-w-none px-5 py-8 sm:px-8 lg:px-12">
          <div className="luz-photo relative h-[420px] rounded-[32px] sm:h-[520px]">
            <Photo k="porDoSol" decorative className="absolute inset-0" />
            <div className="absolute inset-0 bg-[linear-gradient(120deg,rgb(38_30_25/0.75)_0%,rgb(38_30_25/0.1)_55%)]" aria-hidden />
            <p data-reveal className="luz-serif absolute left-8 top-10 max-w-[13ch] text-[40px] font-normal leading-[1.05] tracking-[-0.02em] text-[#F4ECE2] sm:left-16 sm:top-16 sm:text-[56px]">A papelada fica connosco. O resto é teu.</p>
          </div>
        </section>

        {/* Preços */}
        <section data-sec id="precos" className="mx-auto max-w-none scroll-mt-20 px-5 py-20 sm:px-8 lg:px-12">
          <Eyebrow>Preços</Eyebrow>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Title>Um plano para cada espaço</Title>
            <p data-reveal className="max-w-[36ch] text-muted">Pagamento mensal, sem fidelização. Mudas de plano quando o negócio crescer.</p>
          </div>
          <div className="mt-12 grid grid-cols-1 gap-4 md:grid-cols-3">
            {PLANS.map((p) => (
              <article key={p.name} data-item className={cx('viva-card flex h-full flex-col rounded-[24px] p-8', p.featured ? 'bg-[rgb(52_40_33)] text-[#F4ECE2]' : 'bg-panel')}>
                <div className="flex min-h-7 items-center justify-between gap-3">
                  <h3 className="text-[22px] font-medium tracking-tight">{p.name}</h3>
                  {p.featured && <span className="text-sm text-[#F4ECE2]/65">Recomendado</span>}
                </div>
                <p className={cx('mt-2 min-h-[3em] text-[15px] leading-[1.5]', p.featured ? 'text-[#F4ECE2]/65' : 'text-muted')}>{p.pitch}</p>
                <p className="mt-10 flex items-baseline gap-1">
                  <span className="luz-serif text-[64px] font-normal leading-none tracking-[-0.03em] tabular-nums">{p.price} €</span>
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
        <section data-sec id="perguntas" className="mx-auto grid max-w-none scroll-mt-20 grid-cols-1 gap-10 px-5 py-20 sm:px-8 lg:px-12 lg:grid-cols-[1fr_1.6fr]">
          <div>
            <Eyebrow>Perguntas</Eyebrow>
            <Title>Antes de começares</Title>
            <Photo k="tapete" className="mt-8 hidden aspect-[4/5] rounded-[24px] lg:block" position="45% 50%" />
          </div>
          <ul className="divide-y divide-line border-y border-line self-start">
            {FAQ.map((f, i) => {
              const isOpen = open === i;
              return (
                <li key={f.q} data-item>
                  <button className="flex w-full items-center justify-between gap-4 py-6 text-left text-[20px] tracking-[-0.01em] sm:text-[22px]" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : i)}>
                    {f.q}
                    <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-full transition-[background-color,transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]', isOpen ? 'rotate-45 bg-[rgb(52_40_33)] text-[#F4ECE2]' : 'bg-raised')}><Plus className="size-4" aria-hidden /></span>
                  </button>
                  <div className={cx('grid transition-[grid-template-rows] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]', isOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]')}>
                    <p className="overflow-hidden max-w-[62ch] text-[16px] leading-relaxed text-muted" aria-hidden={!isOpen}><span className="block pb-6">{f.a}</span></p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      </main>

      {/* Fecho sobre foto */}
      <footer className="mx-auto max-w-none px-5 pb-8 pt-8 sm:px-8 lg:px-12">
        <div className="relative overflow-hidden rounded-[32px] text-[#F4ECE2]">
          <Photo k="praiaGrupo" decorative className="absolute inset-0" position="50% 60%" />
          <div className="absolute inset-0 bg-[rgb(38_30_25/0.72)]" aria-hidden />
          <div className="relative px-6 pb-6 pt-14 sm:px-10 sm:pt-20">
            <div className="flex flex-wrap items-start justify-between gap-8">
              <div>
                <p className="luz-serif max-w-[16ch] text-[36px] font-normal leading-[1.05] tracking-[-0.02em] sm:text-[48px]">Pronto para ver o teu espaço assim?</p>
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
            <p className="luz-serif mt-16 text-[22vw] font-normal leading-[0.85] tracking-[-0.04em] sm:text-[14vw] lg:text-[192px]">welly<span className="text-lime">.</span></p>
            <p className="mt-6 border-t border-white/15 pt-4 text-xs text-[#F4ECE2]/55">Gestão para clínicas, médicos e espaços de bem-estar · Portugal · Fotos: Unsplash</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
