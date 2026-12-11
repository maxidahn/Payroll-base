import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { EVENTO_PLATAFORMA, leerEstado, type EstadoInstalacion } from '@/lib/plataforma';

const CLAVE = ['estado-instalacion'];

/** Estado de la suscripción de esta instalación. Se vuelve a leer cuando la base rechaza algo por ese motivo. */
export function useEstadoInstalacion(usuarioId: string | null): EstadoInstalacion {
  const cola = useQueryClient();
  const { data } = useQuery({
    queryKey: [...CLAVE, usuarioId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('estado_instalacion');
      if (error) throw error;
      return leerEstado(data);
    },
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
    refetchOnWindowFocus: true,
    retry: 1,
  });

  useEffect(() => {
    const releer = () => cola.invalidateQueries({ queryKey: CLAVE });
    window.addEventListener(EVENTO_PLATAFORMA, releer);
    return () => window.removeEventListener(EVENTO_PLATAFORMA, releer);
  }, [cola]);

  return data ?? leerEstado(null);
}
