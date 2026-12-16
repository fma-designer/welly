import { useMemo } from 'react';
import { useOp } from './hooks';

/** Mapas de modalidades e professores usados para mostrar nomes e cores. */
export function useLookups() {
  const mods = useOp('modalities.list');
  const tchs = useOp('teachers.list');
  return useMemo(() => {
    const modalities = new Map((mods.data ?? []).map((m) => [m.id, m]));
    const teachers = new Map((tchs.data ?? []).map((t) => [t.id, t]));
    return {
      ready: !!mods.data && !!tchs.data,
      modalities,
      teachers,
      modalityList: mods.data ?? [],
      teacherList: tchs.data ?? [],
      modName: (id: string) => modalities.get(id)?.name ?? '—',
      modColor: (id: string) => modalities.get(id)?.color ?? '#6980FD',
      tchName: (id: string) => teachers.get(id)?.name ?? '—',
    };
  }, [mods.data, tchs.data]);
}
