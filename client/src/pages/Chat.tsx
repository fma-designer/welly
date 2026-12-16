import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Hash, MessagesSquare, SendHorizontal } from 'lucide-react';
import { useApp } from '@/lib/app';
import { useMutation, useOp } from '@/lib/hooks';
import { dateLong, relative, time } from '@/lib/format';
import { Avatar, Empty, Spinner, cx } from '@/components/ui';
import { useToast } from '@/components/toast';

export function Chat() {
  const { user, mode } = useApp();
  const [channel, setChannel] = useState('geral');
  const channels = useOp('chat.channels', undefined, { poll: mode === 'server' ? 5000 : undefined });
  const messages = useOp('chat.messages', { channel }, { poll: mode === 'server' ? 4000 : undefined });
  const staff = useOp('staff.list');
  const byId = new Map((staff.data ?? []).map((s) => [s.id, s]));
  const { run, pending } = useMutation();
  const toast = useToast();
  const [body, setBody] = useState('');
  const endRef = useRef<HTMLDivElement>(null);
  const count = messages.data?.length ?? 0;
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end' }); }, [count, channel]);

  async function send() {
    const text = body.trim();
    if (!text) return;
    try { await run('chat.send', { channel, body: text }); setBody(''); } catch (e) { toast((e as Error).message, 'error'); }
  }
  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } };
  const current = channels.data?.find((c) => c.id === channel);
  let lastDay = '';

  return (
    <div className="grid h-[calc(100dvh-8.5rem)] min-h-[480px] gap-4 md:grid-cols-[260px_1fr]">
      <aside className="panel flex flex-col p-2 max-md:h-auto">
        <h1 className="px-3 pb-2 pt-2 text-lg font-semibold">Chat da equipa</h1>
        <ul className="flex gap-1 overflow-x-auto md:flex-col">
          {(channels.data ?? []).map((c) => (
            <li key={c.id}>
              <button onClick={() => setChannel(c.id)} aria-current={c.id === channel}
                className={cx('flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors', c.id === channel ? 'bg-accent/15' : 'hover:bg-raised')}>
                <Hash className={cx('mt-0.5 size-4 shrink-0', c.id === channel ? 'text-accent' : 'text-muted')} aria-hidden />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{c.name}</span>
                  <span className="hidden truncate text-xs text-muted md:block">{c.last ? `${byId.get(c.last.authorId)?.name.split(' ')[0] ?? ''}: ${c.last.body}` : c.description}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </aside>
      <section className="panel flex min-h-0 flex-col">
        <header className="border-b border-line/60 px-5 py-3.5">
          <h2 className="flex items-center gap-1.5 font-semibold"><Hash className="size-4 text-muted" aria-hidden />{current?.name ?? channel}</h2>
          <p className="text-xs text-muted">{current?.description}</p>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4" aria-live="polite">
          {messages.loading && !messages.data ? <Spinner /> : count ? (
            <ul className="space-y-4">
              {messages.data!.map((m) => {
                const day = m.createdAt.slice(0, 10);
                const showDay = day !== lastDay;
                lastDay = day;
                const author = byId.get(m.authorId);
                const mine = m.authorId === user?.id;
                return (
                  <li key={m.id}>
                    {showDay && <p className="my-4 text-center text-xs text-muted first-letter:uppercase">{dateLong(m.createdAt)}</p>}
                    <div className={cx('flex gap-3', mine && 'flex-row-reverse')}>
                      <Avatar name={author?.name ?? '?'} color={author?.color} size="sm" />
                      <div className={cx('max-w-[78%]', mine && 'text-right')}>
                        <p className="text-xs text-muted"><span className="font-medium text-ink">{mine ? 'Tu' : author?.name ?? 'Alguém'}</span> · <span className="num" title={relative(m.createdAt)}>{time(m.createdAt)}</span></p>
                        <p className={cx('mt-1 inline-block whitespace-pre-wrap rounded-2xl px-3.5 py-2 text-left text-sm leading-relaxed', mine ? 'rounded-tr-md bg-accent text-accent-ink' : 'rounded-tl-md bg-raised')}>{m.body}</p>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : <Empty icon={<MessagesSquare className="size-5" />} title="Ainda não há mensagens">Escreve a primeira para a equipa.</Empty>}
          <div ref={endRef} />
        </div>
        <form className="flex items-end gap-2 border-t border-line/60 p-3" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <label htmlFor="chat-input" className="sr-only">Mensagem</label>
          <textarea id="chat-input" rows={1} value={body} onChange={(e) => setBody(e.target.value)} onKeyDown={onKey} placeholder={`Escreve para #${current?.name ?? channel}…`}
            className="field max-h-40 min-h-[42px] flex-1 resize-none" />
          <button type="submit" disabled={pending || !body.trim()} aria-label="Enviar mensagem"
            className="inline-flex size-[42px] shrink-0 items-center justify-center rounded-xl bg-accent text-accent-ink transition active:scale-95 disabled:opacity-40">
            <SendHorizontal className="size-4" />
          </button>
        </form>
      </section>
    </div>
  );
}
