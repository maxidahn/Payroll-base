import { Card, CardContent } from '@/components/ui/card';
import { CalendarDays } from 'lucide-react';

interface Props {
  fechaInicio: string; // YYYY-MM-DD
  fechaFin: string; // YYYY-MM-DD
  periodo?: string;
}

const QuincenaProgress = ({ fechaInicio, fechaFin, periodo }: Props) => {
  const start = new Date(fechaInicio + 'T12:00:00');
  const end = new Date(fechaFin + 'T12:00:00');
  const today = new Date();

  const totalDays = Math.max(1, Math.round((end.getTime() - start.getTime()) / 86400000) + 1);
  const elapsedRaw = Math.round((today.getTime() - start.getTime()) / 86400000) + 1;
  const elapsed = Math.max(0, Math.min(totalDays, elapsedRaw));
  const remaining = Math.max(0, totalDays - elapsed);
  const pct = (elapsed / totalDays) * 100;

  return (
    <Card className="border-border/60 overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-2.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-primary" />
            <span className="text-sm font-semibold text-foreground">
              Quincena en curso{periodo ? ` · ${periodo}` : ''}
            </span>
          </div>
          <span className="text-xs text-muted-foreground font-medium">
            {remaining === 0 ? 'Último día' : `${remaining} día${remaining === 1 ? '' : 's'} restante${remaining === 1 ? '' : 's'}`}
          </span>
        </div>
        <div className="relative h-2 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-primary/80 to-primary transition-all duration-700"
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="flex items-center justify-between mt-2 text-[11px] text-muted-foreground">
          <span>Día {elapsed} de {totalDays}</span>
          <span>{Math.round(pct)}%</span>
        </div>
      </CardContent>
    </Card>
  );
};

export default QuincenaProgress;
