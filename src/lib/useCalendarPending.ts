import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { pendingOccurrences, todayMx, type EventStatus } from './calendarPending';

export type PendingEvent = {
  id: string; titulo: string; descripcion: string | null; fecha: string; hora: string | null;
  recurrencia: string; fecha_fin_recurrencia: string | null; recurrence_interval: number;
  sucursales: string[] | null; sucursal: string | null; alerta_lideres: boolean;
  provider: { nombre: string; profesion: string; celular: string | null } | null;
};

export function useCalendarPending(aheadDays: number, enabled = true) {
  const qc = useQueryClient();
  const query = useQuery({
    queryKey: ['calendar-pending'],
    enabled,
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const [ev, done] = await Promise.all([
        supabase.from('calendar_events').select('id, titulo, descripcion, fecha, hora, recurrencia, fecha_fin_recurrencia, recurrence_interval, sucursales, sucursal, alerta_lideres, provider:service_providers(nombre, profesion, celular)'),
        supabase.from('calendar_event_completions').select('event_id, fecha_evento, estado'),
      ]);
      if (ev.error) throw ev.error;
      if (done.error) throw done.error;
      return { events: (ev.data || []) as unknown as PendingEvent[], statuses: new Map((done.data || []).map((c) => [`${c.event_id}:${c.fecha_evento}`, c.estado as EventStatus])) };
    },
  });
  const today = todayMx();
  const items = query.data ? pendingOccurrences(query.data.events, query.data.statuses, today, aheadDays) : [];

  const setEstado = async (eventId: string, fecha: string, estado: EventStatus) => {
    if (estado === 'pendiente') {
      const { error } = await supabase.from('calendar_event_completions').delete().eq('event_id', eventId).eq('fecha_evento', fecha);
      if (error) throw error;
    } else {
      const { data: u } = await supabase.auth.getUser();
      const { error } = await supabase.from('calendar_event_completions').upsert(
        { event_id: eventId, fecha_evento: fecha, estado, completado_por: u.user?.id, completado_en: new Date().toISOString() },
        { onConflict: 'event_id,fecha_evento' });
      if (error) throw error;
    }
    await qc.invalidateQueries({ queryKey: ['calendar-pending'] });
  };
  const markDone = (eventId: string, fecha: string) => setEstado(eventId, fecha, 'realizado');
  return { ...query, items, today, setEstado, markDone };
}
