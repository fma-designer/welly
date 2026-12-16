import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { Button, Field, Input, Modal } from './ui';

// Confirmação dentro da página (os diálogos nativos confirm/prompt nem sempre estão disponíveis).
interface Ask { title: string; message?: string; confirmLabel?: string; danger?: boolean; input?: { label: string; placeholder?: string } }
type Answer = { ok: boolean; value: string };

const Ctx = createContext<(a: Ask) => Promise<Answer>>(async () => ({ ok: false, value: '' }));
export const useConfirm = () => useContext(Ctx);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [ask, setAsk] = useState<Ask | null>(null);
  const [value, setValue] = useState('');
  const resolver = useRef<(a: Answer) => void>();
  const open = useCallback((a: Ask) => {
    setAsk(a);
    setValue('');
    return new Promise<Answer>((res) => { resolver.current = res; });
  }, []);
  const close = (ok: boolean) => { resolver.current?.({ ok, value }); setAsk(null); };
  return (
    <Ctx.Provider value={open}>
      {children}
      <Modal open={!!ask} onClose={() => close(false)} title={ask?.title ?? ''} description={ask?.message}
        footer={<><Button onClick={() => close(false)}>Cancelar</Button><Button variant={ask?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{ask?.confirmLabel ?? 'Confirmar'}</Button></>}>
        {ask?.input ? (
          <form onSubmit={(e) => { e.preventDefault(); close(true); }}>
            <Field label={ask.input.label}>{(id) => <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} placeholder={ask.input?.placeholder} />}</Field>
          </form>
        ) : null}
      </Modal>
    </Ctx.Provider>
  );
}
