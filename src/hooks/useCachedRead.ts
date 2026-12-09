import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/** Clave de React Query de una lectura de Configuración. */
export const settingsKey = (name: string) => ['admin', 'settings', name] as const;

/**
 * Lectura de una sección con caché de React Query, conservando el estado local del formulario:
 * al abrir muestra lo último leído al instante, vuelve a leer en segundo plano y solo reemplaza
 * lo mostrado si el servidor trae algo distinto. La función devuelta vuelve a leer y actualiza
 * la caché: se llama tras cada guardado. `read` hace la misma consulta de siempre.
 */
export function useCachedRead<T>(name: string, read: () => Promise<T>, apply: (data: T) => void, onError?: (error: unknown) => void) {
  const queryClient = useQueryClient();
  const refs = useRef({ read, apply, onError });
  refs.current = { read, apply, onError };
  const key = useMemo(() => settingsKey(name), [name]);

  const fetchFresh = useCallback(
    () => queryClient.fetchQuery({ queryKey: key, queryFn: () => refs.current.read(), staleTime: 0 }),
    [queryClient, key],
  );

  const reload = useCallback(async () => {
    const data = await fetchFresh();
    refs.current.apply(data);
  }, [fetchFresh]);

  useEffect(() => {
    let alive = true;
    const cached = queryClient.getQueryData<T>(key);
    if (cached !== undefined) refs.current.apply(cached);
    fetchFresh()
      .then((data) => {
        if (alive && (cached === undefined || JSON.stringify(data) !== JSON.stringify(cached))) refs.current.apply(data);
      })
      .catch((error) => { if (alive) refs.current.onError?.(error); });
    return () => { alive = false; };
  }, [queryClient, key, fetchFresh]);

  return reload;
}
