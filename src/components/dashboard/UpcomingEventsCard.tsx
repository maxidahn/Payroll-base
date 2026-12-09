import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import { StatusBadge } from '@/components/calendar/EventStatusControl';
import { useCalendarPending } from '@/lib/useCalendarPending';
import { eventWhen } from '@/components/calendar/eventWhen';
import { calendarBranches } from '@/lib/calendarBranches';

/** Tarjeta del dashboard: eventos de las próximas dos semanas. */
export default function UpcomingEventsCard() {
  const { items, today } = useCalendarPending(14);
  const list = items.filter((i) => i.fecha >= today || !i.done);
  if (!list.length) return null;
  return (
    <div className="h-full min-w-0 rounded-xl border border-border bg-card p-5 shadow-elev-sm">
      <div className="flex items-center justify-between mb-3">
        <h3 className="font-semibold flex items-center gap-2"><CalendarDays className="h-4 w-4 text-primary" />Próximos eventos</h3>
        <Link to="/tasks?seccion=calendario" className="text-xs text-primary hover:underline">Ver tareas</Link>
      </div>
      <p className="text-xs text-muted-foreground mb-3">Próximas 2 semanas</p>
      <ul className="space-y-2">
        {list.slice(0, 8).map(({ event, fecha, key, done, estado }) => (
          <li key={key} className="rounded-xl border p-2.5">
            <div className="flex items-start justify-between gap-2">
              <span className="text-sm font-medium break-words">{event.titulo}</span>
              <StatusBadge estado={estado} />
            </div>
            <p className="text-[11px] text-muted-foreground">{(calendarBranches(event).length ? calendarBranches(event) : ['Todas']).join(', ')}{event.hora ? ` · ${event.hora.slice(0, 5)}` : ''}{!done ? ` · ${eventWhen(today, fecha)}` : ''}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
