import { useId, useMemo, useState } from 'react';
import { Photo, modalityPhoto } from '@/components/Luz';
import { useVersion } from '@/lib/app';
import { SummaryCards } from '@/components/SummaryCards';
import { CalendarDays } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Armchair, CalendarClock, Check, Hourglass, MapPin, Search, Sparkles, TriangleAlert, UserPlus, UserRound, X } from 'lucide-react';
import type { ClientView, DayPart } from '@shared/types';
import type { OpOutput } from '@shared/services';
import { useMutation, useOp } from '@/lib/hooks';
import { useLookups } from '@/lib/lookups';
import { WEEKDAYS, WEEKDAYS_SHORT, dateShort, plural } from '@/lib/format';
import { Avatar, Badge, Button, Checkbox, Dot, Empty, ErrorBox, IconButton, Modal, PageHeader, Segmented, Spinner, cx } from '@/components/ui';
import { ClientForm, STATUS_LABEL } from '@/components/ClientForm';
import { useToast } from '@/components/toast';
import { STATUS_TONE } from './Clients';

type Slot = OpOutput<'agenda.openings'>['slots'][number];
type Action = 'enroll' | 'wait' | 'later';

const DAY_PARTS: DayPart[] = ['manhã', 'almoço', 'tarde', 'noite'];
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
const first = (name: string) => name.split(' ')[0];

/* ───────────── Escolher cliente (pesquisa com teclado) ───────────── */

/** `inline`: a lista fica sempre aberta e faz parte do conteúdo (dentro de um diálogo, nunca é cortada). */
function ClientPicker({ clients, onPick, onCreate, autoFocus, inline }: { clients: ClientView[]; onPick: (c: ClientView) => void; onCreate: () => void; autoFocus?: boolean; inline?: boolean }) {
  const [q, setQ] = useState('');
  const [openState, setOpen] = useState(false);
  const open = inline || openState;
  const [active, setActive] = useState(0);
  const listId = useId();
  const results = useMemo(() => {
    const n = norm(q.trim());
    const digits = q.replace(/\D/g, '');
    const pool = clients.filter((c) => !c.anonymizedAt);
    if (!n) return [...pool].sort((a, b) => b.joinedAt.localeCompare(a.joinedAt)).slice(0, 6);
    return pool
      .filter((c) => norm(c.name).includes(n) || c.email.toLowerCase().includes(n) || (digits.length >= 3 && c.phone.replace(/\D/g, '').includes(digits)))
      .slice(0, 8);
  }, [q, clients]);

  const pick = (c: ClientView) => { onPick(c); setQ(''); setOpen(false); };

  return (
    <div className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-label="Procurar cliente"
          autoFocus={autoFocus}
          className="field pl-9"
          placeholder="Nome, email ou telemóvel"
          value={q}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 120)}
          onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive((i) => Math.min(i + 1, results.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => Math.max(i - 1, 0)); }
            if (e.key === 'Enter' && open && results[active]) { e.preventDefault(); pick(results[active]); }
            if (e.key === 'Escape' && open && !inline) { e.stopPropagation(); setOpen(false); }
          }}
        />
      </div>
      {open && (
        <div className={cx('overflow-hidden rounded-2xl border border-line bg-surface', inline ? 'mt-3' : 'anim-rise absolute inset-x-0 top-full z-30 mt-1.5 shadow-pop')}>
          <p className="px-3.5 pb-1 pt-2.5 text-xs text-muted">{q.trim() ? plural(results.length, 'resultado', 'resultados') : 'Clientes mais recentes'}</p>
          <ul id={listId} role="listbox" aria-label="Clientes" className={cx('overflow-y-auto p-1.5 pt-0', inline ? 'max-h-[min(22rem,calc(100dvh-20rem))]' : 'max-h-72')}>
            {results.map((c, i) => (
              <li key={c.id} role="option" aria-selected={i === active}>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => pick(c)}
                  className={cx('flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left', i === active && 'bg-raised')}
                >
                  <Avatar name={c.name} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-ink">{c.name}</span>
                    <span className="block truncate text-xs text-muted">{c.plan}</span>
                  </span>
                  <Badge tone={STATUS_TONE[c.status]}>{STATUS_LABEL[c.status]}</Badge>
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => { setOpen(false); onCreate(); }}
            className="flex w-full items-center gap-2.5 border-t border-line/70 px-4 py-3 text-left text-sm text-accent hover:bg-raised"
          >
            <UserPlus className="size-4" aria-hidden />
            {q.trim() && !results.length ? `Criar cliente “${q.trim()}”` : 'Criar novo cliente'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ───────────── Cartão de turma ───────────── */

/**
 * Lugares da turma numa barra segmentada: um segmento por lugar, ocupados a tinta e livres a lima, para se ver
 * de relance quantos sobram. Em turmas muito grandes (mais de 24 lugares) passa a uma barra contínua.
 */
function Seats({ taken, capacity }: { taken: number; capacity: number }) {
  const free = Math.max(0, capacity - taken);
  return (
    <div>
      {capacity > 24 ? (
        <div className="h-2 overflow-hidden rounded-full bg-lime" aria-hidden>
          <div className="h-full rounded-full bg-ink" style={{ width: `${(taken / capacity) * 100}%` }} />
        </div>
      ) : (
        <div className="flex h-2 gap-[3px]" aria-hidden>
          {Array.from({ length: capacity }, (_, i) => (
            <span key={i} className={cx('h-full flex-1 rounded-full', i < taken ? 'bg-ink' : 'bg-lime')} />
          ))}
        </div>
      )}
      <p className="num mt-2 flex items-baseline justify-between gap-2 text-xs text-muted">
        <span>{taken} de {capacity} ocupados</span>
        <span className={cx('font-medium', free ? 'text-ink' : 'text-danger')}>{free === 0 ? 'Sem lugares' : free === 1 ? '1 livre' : `${free} livres`}</span>
      </p>
    </div>
  );
}

const shortName = (n: string) => { const p = n.split(' '); return p.length > 1 ? `${p[0]} ${p[p.length - 1]}` : n; };

/** Lugares que vão ficar livres porque alguém avisou que vai sair, e quem já os reservou. */
function Freeing({ slot }: { slot: Slot }) {
  const head = slot.soon
    ? `${slot.soon.seats === 1 ? '1 lugar livre' : `${slot.soon.seats} lugares livres`} a partir de ${dateShort(slot.soon.from)}`
    : 'O lugar que vai ficar livre já está reservado';
  return (
    <div className="border-t border-line pt-3 text-xs text-ink">
      <p className="flex items-center gap-1.5 font-medium">
        <CalendarClock className="size-3.5 shrink-0" aria-hidden />
        <span className="num">{head}</span>
      </p>
      <ul className="mt-1 space-y-0.5 text-muted">
        {slot.freeing.map((f) => <li key={f.clientId} className="num truncate">{shortName(f.name)} sai a {dateShort(f.lastDay)}</li>)}
        {slot.starting.map((f) => <li key={f.clientId} className="num truncate">{shortName(f.name)} começa a {dateShort(f.from)}</li>)}
      </ul>
    </div>
  );
}

function SlotCard({ slot, clientName, busy, onAct, highlight }: { slot: Slot; clientName: string | null; busy: boolean; onAct: (s: Slot, a: Action) => void; highlight?: boolean }) {
  const L = useLookups();
  const mod = L.modalities.get(slot.modalityId);
  const full = slot.free === 0;
  const luz = useVersion() === 'luz';
  return (
    <article
      className={cx('panel relative flex flex-col gap-3 overflow-hidden p-4', highlight && 'ring-1 ring-accent/50')}
      aria-label={`${mod?.name ?? 'Aula'}, ${WEEKDAYS[slot.weekday - 1]} às ${slot.startTime}`}
    >
      {luz && <Photo k={modalityPhoto(mod?.name)} decorative className="-mx-4 -mt-4 mb-1 h-28" />}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="num text-lg font-medium tracking-tight text-ink">{slot.startTime}<span className="text-sm font-normal text-muted">–{slot.endTime}</span></p>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink"><Dot color={L.modColor(slot.modalityId)} /><span className="truncate">{mod?.name ?? '—'}</span></h3>
        </div>
        {full ? <Badge tone="danger">Completa</Badge>
          : <Badge tone={slot.free <= 2 ? 'warn' : 'ok'}>{slot.free === 1 ? 'Última vaga' : `${slot.free} vagas`}</Badge>}
      </div>

      <Seats taken={slot.taken} capacity={slot.capacity} />

      {(slot.freeing.length > 0 || slot.starting.length > 0) && <Freeing slot={slot} />}

      <ul className="space-y-1 text-xs text-muted">
        <li className="flex items-center gap-1.5"><UserRound className="size-3.5 shrink-0" aria-hidden /><span className="truncate">{L.tchName(slot.teacherId)}{mod && mod.level !== 'Todos os níveis' && ` · ${mod.level}`}</span></li>
        <li className="flex items-center gap-1.5"><MapPin className="size-3.5 shrink-0" aria-hidden />{slot.room}</li>
        {slot.nextDate && <li className="flex items-center gap-1.5"><CalendarClock className="size-3.5 shrink-0" aria-hidden /><span className="num">Próxima aula a {dateShort(slot.nextDate)}</span></li>}
      </ul>

      {slot.clash && !slot.enrolled && (
        <p className="flex items-start gap-1.5 rounded-lg bg-warn-soft px-2.5 py-1.5 text-xs text-warn">
          <TriangleAlert className="mt-px size-3.5 shrink-0" aria-hidden />
          Choca com {L.modName(slot.clash.modalityId)} às {slot.clash.startTime}
        </p>
      )}

      <div className="mt-auto pt-1">
        {slot.enrolled ? (
          <p className="flex h-8 items-center gap-1.5 text-[13px] font-medium text-ok"><Check className="size-4" aria-hidden />{clientName ? (slot.startsOn ? `${first(clientName)} começa a ${dateShort(slot.startsOn)}` : `${first(clientName)} já está nesta turma`) : 'Já inscrito/a'}</p>
        ) : full && slot.soon ? (
          <div className="space-y-1.5">
            <Button size="sm" variant="primary" className="w-full" loading={busy} icon={<CalendarClock className="size-3.5" />} onClick={() => onAct(slot, 'later')}>
              {clientName ? `Inscrever ${first(clientName)} a partir de ${dateShort(slot.soon.from)}` : `Inscrever a partir de ${dateShort(slot.soon.from)}`}
            </Button>
            <button type="button" className="w-full text-center text-xs text-muted hover:text-ink hover:underline" disabled={busy} onClick={() => onAct(slot, 'wait')}>ou pôr na lista de espera</button>
          </div>
        ) : full ? (
          <Button size="sm" className="w-full" loading={busy} icon={<Hourglass className="size-3.5" />} onClick={() => onAct(slot, 'wait')}>
            Pôr na lista de espera
          </Button>
        ) : (
          <Button size="sm" variant="primary" className="w-full" loading={busy} icon={<UserPlus className="size-3.5" />} onClick={() => onAct(slot, 'enroll')}>
            {clientName ? `Inscrever ${first(clientName)}` : 'Inscrever…'}
          </Button>
        )}
      </div>
    </article>
  );
}

/* ───────────── Página ───────────── */

export function Openings() {
  const [params, setParams] = useSearchParams();
  const clientId = params.get('cliente') ?? '';
  const L = useLookups();
  const toast = useToast();
  const { run } = useMutation();
  const clients = useOp('clients.list', {});
  const { data, error, loading, reload } = useOp('agenda.openings', clientId ? { clientId } : {});

  const [modalityId, setModalityId] = useState('');
  const [weekday, setWeekday] = useState('0');
  const [dayPart, setDayPart] = useState<'' | DayPart>('');
  const [showFull, setShowFull] = useState(false);
  const [busy, setBusy] = useState('');
  const [creating, setCreating] = useState(false);
  const [pending, setPending] = useState<{ slot: Slot; action: Action } | null>(null);

  const client = data?.client ?? null;
  const clientList = clients.data ?? [];
  const selectClient = (id: string | null) => setParams(id ? { cliente: id } : {}, { replace: true });

  async function act(slot: Slot, action: Action, who: { id: string; name: string }) {
    setBusy(slot.seriesId);
    const label = `${L.modName(slot.modalityId)} · ${WEEKDAYS[slot.weekday - 1]} às ${slot.startTime}`;
    try {
      if (action === 'enroll') {
        await run('agenda.enroll', { seriesId: slot.seriesId, clientId: who.id });
        toast(`${first(who.name)} ficou inscrito/a em ${label}.`);
      } else if (action === 'later' && slot.soon) {
        await run('agenda.enroll', { seriesId: slot.seriesId, clientId: who.id, from: slot.soon.from });
        toast(`${first(who.name)} começa ${label} a ${dateShort(slot.soon.from)}.`);
      } else {
        await run('waitlist.create', { clientId: who.id, modalityId: slot.modalityId, weekday: slot.weekday, dayPart: slot.dayPart });
        toast(`${first(who.name)} está na lista de espera de ${label}.`);
      }
    } catch (e) { toast((e as Error).message, 'error'); }
    setBusy('');
  }

  const onAct = (slot: Slot, action: Action) => {
    if (client) void act(slot, action, client);
    else setPending({ slot, action });
  };

  const slots = data?.slots ?? [];
  const weekdaysWithClasses = [...new Set(slots.map((s) => s.weekday))];
  const visible = slots.filter((s) =>
    (!modalityId || s.modalityId === modalityId) &&
    (weekday === '0' || s.weekday === Number(weekday)) &&
    (!dayPart || s.dayPart === dayPart) &&
    (showFull || s.free > 0 || s.enrolled || s.freeing.length > 0));
  const suggestions = client ? slots.filter((s) => s.wanted && s.free > 0 && !s.enrolled && !s.clash) : [];
  const totalFree = slots.reduce((n, s) => n + s.free, 0);
  const classesWithRoom = slots.filter((s) => s.free > 0).length;
  const freeingSoon = slots.flatMap((s) => s.freeing);
  const nextFree = freeingSoon.map((f) => f.freeFrom).sort()[0];
  const byDay = WEEKDAYS.map((_, i) => ({ weekday: i + 1, slots: visible.filter((s) => s.weekday === i + 1) })).filter((d) => d.slots.length);
  const filtered = !!modalityId || weekday !== '0' || !!dayPart;

  return (
    <div>
      <PageHeader
        title="Vagas disponíveis"
        description="Encontra a turma certa e inscreve a pessoa."
      />

      {data && (
        <SummaryCards items={[
          { label: 'Lugares livres', value: totalFree, hint: 'em todas as turmas ativas', icon: <Armchair />, tone: 'highlight' },
          { label: 'Turmas com vaga', value: `${classesWithRoom}/${slots.length}`, icon: <CalendarDays /> },
          { label: 'Turmas completas', value: slots.filter((s) => s.free === 0).length, hint: 'aceitam lista de espera', icon: <Hourglass /> },
          { label: 'Vagas em breve', value: freeingSoon.length, hint: nextFree ? `a primeira a ${dateShort(nextFree)}` : 'ninguém avisou que vai sair', icon: <CalendarClock /> },
        ]} />
      )}

      {/* Para quem */}
      <section className="panel mb-5 p-5">
        <div className="grid grid-cols-1 items-center gap-4">
          <div className="min-w-0">
            <p className="label">Para quem é a vaga?</p>
            {client ? (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-raised/40 p-3">
                <Avatar name={client.name} />
                <div className="min-w-0 flex-1">
                  <Link to={`/clientes/${client.id}`} className="block truncate text-sm font-medium text-ink hover:underline">{client.name}</Link>
                  <p className="truncate text-xs text-muted">
                    {client.plan} · {client.enrolledCount ? `inscrito/a em ${plural(client.enrolledCount, 'turma', 'turmas')}` : 'ainda sem turma fixa'}
                    {client.waiting > 0 && ` · ${plural(client.waiting, 'pedido', 'pedidos')} na lista de espera`}
                  </p>
                </div>
                <Badge tone={STATUS_TONE[client.status]}>{STATUS_LABEL[client.status]}</Badge>
                <IconButton label="Escolher outro cliente" onClick={() => selectClient(null)}><X className="size-4" /></IconButton>
              </div>
            ) : (
              <ClientPicker clients={clientList} onPick={(c) => selectClient(c.id)} onCreate={() => setCreating(true)} />
            )}
          </div>
        </div>
      </section>

      {/* Sugestões */}
      {suggestions.length > 0 && (
        <section className="mb-6">
          <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-ink">
            <Sparkles className="size-4 text-accent" aria-hidden />Combinam com o que {first(client!.name)} pediu na lista de espera
          </h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {suggestions.slice(0, 4).map((s) => (
              <div key={s.seriesId}>
                <p className="mb-1.5 text-xs font-medium text-muted first-letter:uppercase">{WEEKDAYS[s.weekday - 1]}</p>
                <SlotCard slot={s} clientName={client!.name} busy={busy === s.seriesId} onAct={onAct} highlight />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filtros */}
      <div className="mb-5 space-y-3">
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0" role="group" aria-label="Modalidade">
          <button onClick={() => setModalityId('')} aria-pressed={!modalityId}
            className={cx('shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors', !modalityId ? 'border-accent/60 bg-accent/15 text-accent' : 'border-line text-muted hover:text-ink')}>
            Todas as modalidades
          </button>
          {L.modalityList.map((m) => (
            <button key={m.id} onClick={() => setModalityId(modalityId === m.id ? '' : m.id)} aria-pressed={modalityId === m.id}
              className={cx('inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-1.5 text-[13px] font-medium transition-colors', modalityId === m.id ? 'border-accent/60 bg-accent/15 text-ink' : 'border-line text-muted hover:text-ink')}>
              <Dot color={m.color} />{m.name}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Segmented label="Dia da semana" value={weekday} onChange={setWeekday}
            options={[{ value: '0', label: 'Todos os dias' }, ...weekdaysWithClasses.map((w) => ({ value: String(w), label: WEEKDAYS_SHORT[w - 1] }))]} />
          <Segmented label="Período" value={dayPart} onChange={setDayPart}
            options={[{ value: '' as const, label: 'Qualquer hora' }, ...DAY_PARTS.map((p) => ({ value: p, label: p[0].toUpperCase() + p.slice(1) }))]} />
          <div className="px-2"><Checkbox checked={showFull} onChange={setShowFull} label="Mostrar turmas completas" /></div>
        </div>
      </div>

      {/* Resultados */}
      {error ? <ErrorBox message={error} onRetry={reload} /> : loading && !data ? <Spinner /> : byDay.length ? (
        <div className="space-y-7">
          {byDay.map((d) => (
            <section key={d.weekday} aria-labelledby={`dia-${d.weekday}`}>
              <div className="mb-3 flex items-baseline gap-3">
                <h2 id={`dia-${d.weekday}`} className="font-semibold capitalize text-ink">{WEEKDAYS[d.weekday - 1]}</h2>
                <span className="num text-xs text-muted">{plural(d.slots.reduce((n, s) => n + s.free, 0), 'lugar livre', 'lugares livres')}</span>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {d.slots.map((s) => <SlotCard key={s.seriesId} slot={s} clientName={client?.name ?? null} busy={busy === s.seriesId} onAct={onAct} />)}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="panel">
          <Empty icon={<Armchair className="size-5" />} title={filtered ? 'Sem vagas com estes filtros' : 'Sem vagas de momento'}
            action={filtered ? <Button size="sm" onClick={() => { setModalityId(''); setWeekday('0'); setDayPart(''); }}>Limpar filtros</Button>
              : <Link to="/lista-de-espera" className="text-sm text-accent hover:underline">Ver lista de espera</Link>}>
            {filtered ? 'Experimenta outro dia ou período, ou mostra as turmas completas para pôr a pessoa em lista de espera.' : 'Todas as turmas estão completas. Regista os pedidos na lista de espera para saberes onde abrir turma.'}
          </Empty>
        </div>
      )}

      {/* Escolher cliente quando se começa pela turma */}
      {pending && (
        <Modal open onClose={() => setPending(null)}
          title={pending.action === 'wait' ? 'Quem fica na lista de espera?' : pending.action === 'later' && pending.slot.soon ? `Quem começa a ${dateShort(pending.slot.soon.from)}?` : 'Quem queres inscrever?'}
          description={`${L.modName(pending.slot.modalityId)} · ${WEEKDAYS[pending.slot.weekday - 1]} às ${pending.slot.startTime}`}>
          <div>
            <ClientPicker autoFocus inline clients={clientList}
              onCreate={() => setCreating(true)}
              onPick={(c) => { const p = pending; setPending(null); selectClient(c.id); void act(p.slot, p.action, c); }} />
          </div>
        </Modal>
      )}

      {creating && (
        <ClientForm open onClose={() => setCreating(false)}
          onSaved={(c) => {
            const p = pending;
            setPending(null);
            selectClient(c.id);
            if (p) void act(p.slot, p.action, c);
          }} />
      )}
    </div>
  );
}
