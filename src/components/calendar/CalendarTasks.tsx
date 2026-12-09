import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { CalendarDays } from 'lucide-react';
import EventStatusControl, { StatusBadge } from './EventStatusControl';
import { STATUS_LABEL } from '@/lib/calendarPending';
import { toast } from 'sonner';
import { useCalendarPending } from '@/lib/useCalendarPending';
import { calendarBranches } from '@/lib/calendarBranches';
import { eventWhen, fechaLarga } from './eventWhen';

/** Pestaña Calendario en Tareas: eventos de los próximos 7 días y vencidos pendientes. */
export default function CalendarTasks() {
  const { items, today, isLoading, error, refetch, setEstado } = useCalendarPending(7);
  const run = async (fn: () => Promise<void>, ok: string) => {
    try { await fn(); toast.success(ok); } catch { toast.error('No se pudo actualizar'); }
  };
  if (error) return <Card className="p-6 text-center space-y-3 rounded-xl shadow-elev-sm"><p className="text-sm text-muted-foreground">No se pudieron cargar los eventos.</p><Button className="admin-touch rounded-lg" variant="outline" onClick={() => refetch()}>Reintentar</Button></Card>;
  if (isLoading) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  if (!items.length) return <Card className="p-6 text-center text-sm text-muted-foreground rounded-xl shadow-elev-sm">Sin eventos en los próximos 7 días.</Card>;
  return (
    <div className="space-y-3">
      {items.map(({ event, fecha, key, done, estado }) => {
        const late = fecha < today && !done;
        return (
          <Card key={key} className={"rounded-xl shadow-elev-sm " + (`p-4 rounded-xl ${done ? 'opacity-70' : ''}`)}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CalendarDays className="h-4 w-4 text-primary" aria-hidden />
                  <span className="font-semibold break-words">{event.titulo}</span>
                  <StatusBadge estado={estado} />
                  {!done && <span className={`text-xs ${late ? 'text-destructive font-semibold' : 'text-muted-foreground'}`}>{eventWhen(today, fecha)}</span>}
                </div>
                <p className="text-xs text-muted-foreground capitalize">{fechaLarga(fecha)}{event.hora ? ` · ${event.hora.slice(0, 5)}` : ''}</p>
                {event.descripcion && <p className="text-sm whitespace-pre-wrap">{event.descripcion}</p>}
                {event.provider && <p className="text-xs text-muted-foreground">{event.provider.profesion} · {event.provider.nombre}{event.provider.celular ? ` · ${event.provider.celular}` : ''}</p>}
                <div className="flex flex-wrap gap-1">
                  {(calendarBranches(event).length ? calendarBranches(event) : ['Todas las sucursales']).map((b) => <Badge key={b} variant="outline" className="text-[10px]">{b}</Badge>)}
                </div>
              </div>
              <EventStatusControl value={estado} onChange={(v) => run(() => setEstado(event.id, fecha, v), `Estado: ${STATUS_LABEL[v]}`)} />
            </div>
          </Card>
        );
      })}
    </div>
  );
}
