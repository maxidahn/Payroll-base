import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { CalendarDays } from 'lucide-react';
import EventStatusControl, { StatusBadge } from '@/components/calendar/EventStatusControl';
import { STATUS_LABEL, type EventStatus } from '@/lib/calendarPending';
import { toast } from 'sonner';
import { useCalendarPending } from '@/lib/useCalendarPending';
import { eventWhen, fechaLarga } from '@/components/calendar/eventWhen';

/**
 * Pop-up para líderes y administradores: eventos con alerta desde una semana antes
 * hasta que se marquen como realizados. Reaparece cada vez que se entra a la app.
 */
const CalendarLeaderAlerts = () => {
  const { user, isAdmin } = useAuth();
  const [allowed, setAllowed] = useState(false);
  const storeKey = `calendar-alerts-dismissed:${user?.id ?? ''}:${new Date().toISOString().slice(0, 10)}`;
  const [dismissed, setDismissed] = useState<string[]>(() => {
    try { return JSON.parse(sessionStorage.getItem(storeKey) || '[]'); } catch { return []; }
  });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    if (isAdmin) { setAllowed(true); return; }
    supabase.from('employees').select('es_lider_sucursal, activo, portal_blocked').eq('auth_user_id', user.id).maybeSingle()
      .then(({ data }) => setAllowed(!!data?.es_lider_sucursal && !!data.activo && !data.portal_blocked));
  }, [user?.id, isAdmin]);

  const { items, today, setEstado } = useCalendarPending(7, allowed);
  const current = items.find((i) => !i.done && i.event.alerta_lideres && !dismissed.includes(i.key));
  if (!allowed || !current) return null;

  const close = () => setDismissed((d) => {
    const next = [...d, current.key];
    try { sessionStorage.setItem(storeKey, JSON.stringify(next)); } catch { /* ignore */ }
    return next;
  });
  const change = async (estado: EventStatus) => {
    setBusy(true);
    try { await setEstado(current.event.id, current.fecha, estado); toast.success(`Estado: ${STATUS_LABEL[estado]}`); close(); }
    catch { toast.error('No se pudo cambiar el estado'); }
    finally { setBusy(false); }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-xl flex items-center gap-2">
            <CalendarDays className="h-6 w-6 text-primary" aria-hidden />
            <span>{current.event.titulo}</span>
          </DialogTitle>
          <DialogDescription className="text-base text-foreground pt-2 space-y-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-warm"><StatusBadge estado={current.estado} />{eventWhen(today, current.fecha)}</span>
            <span className="block capitalize text-muted-foreground text-sm">
              {fechaLarga(current.fecha)}{current.event.hora ? ` · ${current.event.hora.slice(0, 5)}` : ''}
            </span>
            {current.event.descripcion && <span className="block whitespace-pre-wrap">{current.event.descripcion}</span>}
          </DialogDescription>
        </DialogHeader>
        <EventStatusControl value={current.estado} onChange={change} disabled={busy} />
        <DialogFooter>
          <Button variant="outline" onClick={close}>Recordar después</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CalendarLeaderAlerts;
