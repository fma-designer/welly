import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { OpInput, OpName, OpOutput } from '@shared/services';
import { call } from './api';

// Versão global dos dados: qualquer escrita incrementa-a e todas as leituras visíveis recarregam.
let version = 0;
const listeners = new Set<() => void>();
export function invalidate() {
  version++;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useDataVersion = () => useSyncExternalStore(subscribe, () => version);

export function useOp<K extends OpName>(op: K, input?: OpInput<K>, opts: { poll?: number; enabled?: boolean } = {}) {
  const v = useDataVersion();
  const key = JSON.stringify(input ?? {});
  const [state, setState] = useState<{ data?: OpOutput<K>; error?: string; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  const enabled = opts.enabled ?? true;

  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    call(op, JSON.parse(key))
      .then((data) => alive && setState({ data, loading: false }))
      .catch((e: Error) => alive && setState((s) => ({ ...s, error: e.message, loading: false })));
    return () => { alive = false; };
  }, [op, key, v, tick, enabled]);

  useEffect(() => {
    if (!opts.poll) return;
    const id = setInterval(() => setTick((t) => t + 1), opts.poll);
    return () => clearInterval(id);
  }, [opts.poll]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/** Executa uma escrita, invalida as leituras e devolve o resultado. */
export function useMutation() {
  const [pending, setPending] = useState(false);
  const mounted = useRef(true);
  // Volta a marcar como montado no efeito: o StrictMode (e o HMR) desmontam e remontam, e o botão ficava preso em «a guardar».
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback(async <K extends OpName>(op: K, input: OpInput<K>): Promise<OpOutput<K>> => {
    setPending(true);
    try {
      const out = await call(op, input);
      invalidate();
      return out;
    } finally {
      if (mounted.current) setPending(false);
    }
  }, []);
  return { run, pending };
}
