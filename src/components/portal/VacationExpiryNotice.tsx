import { AlertCircle } from 'lucide-react';
import type { VacationCycle } from '@/lib/vacationBalance';
import { expiredVacationCycles } from '@/lib/vacationExpiryNotice';

const dateLabel = (value: string) => new Date(`${value}T12:00:00`).toLocaleDateString('es-MX');

export default function VacationExpiryNotice({ cycles }: { cycles: VacationCycle[] }) {
  const expired = expiredVacationCycles(cycles);
  if (expired.length === 0) return null;
  const days = expired.reduce((sum, cycle) => sum + cycle.available, 0);

  return (
    <section role="alert" className="rounded-lg border border-warm/30 bg-warm/10 p-4 text-sm space-y-2">
      <div className="flex items-start gap-2">
        <AlertCircle className="h-5 w-5 shrink-0 text-warm" aria-hidden="true" />
        <h3 className="font-semibold text-foreground">Vacaciones sin gozar: plazo vencido</h3>
      </div>
      <p className="text-foreground">Tienes {days} {days === 1 ? 'día pendiente' : 'días pendientes'} de vacaciones cuyo plazo ordinario de 18 meses venció.</p>
      <ul className="space-y-1 text-muted-foreground">
        {expired.map(cycle => (
          <li key={cycle.earnedOn}>Periodo iniciado el {dateLabel(cycle.earnedOn)}: {cycle.available} {cycle.available === 1 ? 'día sin gozar' : 'días sin gozar'}. Plazo vencido el {dateLabel(cycle.expiresOn)}.</li>
        ))}
      </ul>
      <p className="text-muted-foreground">Contacta a Recursos Humanos para revisar tu caso. Estos días se conservan en tu historial y no se liquidan automáticamente.</p>
    </section>
  );
}