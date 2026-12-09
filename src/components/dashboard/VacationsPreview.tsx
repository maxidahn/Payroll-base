import { Plane, CalendarOff, ChevronRight } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';
import { format, differenceInCalendarDays } from 'date-fns';
import { es } from 'date-fns/locale';

interface VacationItem {
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias: number;
}

interface PermisoItem {
  nombre: string;
  fecha_inicio: string;
  fecha_fin: string;
  tipo: string;
}

interface VacationsPreviewProps {
  vacations: VacationItem[];
  permisos?: PermisoItem[];
}

const VacationsPreview = ({ vacations, permisos = [] }: VacationsPreviewProps) => {
  if (vacations.length === 0 && permisos.length === 0) return null;

  return (
    <Card className="h-full rounded-xl border-border/50 shadow-elev-sm">
      <CardContent className="p-5 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-blue-500/10 flex items-center justify-center">
              <Plane className="h-4 w-4 text-blue-600" />
            </div>
            <h3 className="text-sm font-bold">Vacaciones y Permisos</h3>
          </div>
          <Link to="/vacations">
            <Button variant="ghost" size="sm" className="gap-1 text-xs h-7">
              Ver todo <ChevronRight className="h-3 w-3" />
            </Button>
          </Link>
        </div>
        <div className="grid gap-1.5 sm:grid-cols-2">
          {vacations.map((v, i) => {
            const daysUntil = differenceInCalendarDays(new Date(v.fecha_inicio + 'T12:00:00'), new Date());
            return (
              <div key={i} className="flex items-center justify-between py-2 px-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                <div>
                  <p className="text-sm font-medium text-foreground">{v.nombre}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {format(new Date(v.fecha_inicio + 'T12:00:00'), "d MMM", { locale: es })} — {format(new Date(v.fecha_fin + 'T12:00:00'), "d MMM", { locale: es })} · {v.dias}d
                  </p>
                </div>
                <Badge variant="outline" className="text-[10px] border-blue-500/20 text-blue-600">
                  {daysUntil === 0 ? 'Hoy' : daysUntil === 1 ? 'Mañana' : `en ${daysUntil}d`}
                </Badge>
              </div>
            );
          })}
        </div>
        {permisos.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="flex items-center gap-2 px-1">
              <CalendarOff className="h-3.5 w-3.5 text-warm" />
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Permisos vigentes</p>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              {permisos.map((p, i) => (
                <div key={i} className="flex items-center justify-between py-2 px-3 rounded-xl bg-warm/5 border border-warm/10">
                  <div>
                    <p className="text-sm font-medium text-foreground">{p.nombre}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {p.tipo} · termina el {format(new Date(p.fecha_fin + 'T12:00:00'), "d 'de' MMM", { locale: es })}
                    </p>
                  </div>
                  <Badge variant="outline" className="text-[10px] border-warm/20 text-warm">
                    {differenceInCalendarDays(new Date(p.fecha_fin + 'T12:00:00'), new Date()) === 0 ? 'Último día' : `quedan ${differenceInCalendarDays(new Date(p.fecha_fin + 'T12:00:00'), new Date()) + 1}d`}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default VacationsPreview;
