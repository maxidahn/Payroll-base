import { STATUS_LABEL, type EventStatus } from '@/lib/calendarPending';

export const STATUS_CLASS: Record<EventStatus, string> = {
  pendiente: 'bg-muted text-muted-foreground border-border',
  coordinado: 'bg-warm/15 text-warm border-warm/40',
  realizado: 'bg-primary/15 text-primary border-primary/40',
  no_realizado: 'bg-destructive/15 text-destructive border-destructive/40',
};

export const StatusBadge = ({ estado }: { estado: EventStatus }) => (
  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_CLASS[estado]}`}>{STATUS_LABEL[estado]}</span>
);

/** Selector de estado: Pendiente (gris), Coordinado (amarillo), Realizado (verde), No realizado (rojo). */
export default function EventStatusControl({ value, onChange, disabled }: { value: EventStatus; onChange: (s: EventStatus) => void; disabled?: boolean }) {
  return (
    <div role="radiogroup" aria-label="Estado del evento" className="flex flex-wrap gap-1.5">
      {(Object.keys(STATUS_LABEL) as EventStatus[]).map((s) => (
        <button key={s} type="button" role="radio" aria-checked={value === s} disabled={disabled} onClick={() => value !== s && onChange(s)}
          className={`rounded-full border px-3 h-8 text-xs font-medium transition-colors disabled:opacity-60 ${value === s ? `${STATUS_CLASS[s]} ring-2 ring-offset-1 ring-current` : 'bg-background text-muted-foreground border-border hover:bg-muted'}`}>
          {STATUS_LABEL[s]}
        </button>
      ))}
    </div>
  );
}
