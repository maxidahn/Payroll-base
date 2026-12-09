import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { ChevronLeft, ChevronRight, CalendarRange } from 'lucide-react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isSameMonth, isWeekend, isWithinInterval, parseISO, isBefore, addMonths, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';

interface VacationRecord {
  id: string;
  employee_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias: number;
  estado: string;
  employees: {
    nombre: string;
    apellido: string;
    sucursal: string;
  };
}

interface VacationGanttChartProps {
  vacations: VacationRecord[];
  selectedSucursal: string;
}

export const VacationGanttChart = ({ vacations, selectedSucursal }: VacationGanttChartProps) => {
  const [currentMonth, setCurrentMonth] = useState(startOfMonth(new Date()));

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const days = useMemo(() => {
    return eachDayOfInterval({
      start: startOfMonth(currentMonth),
      end: endOfMonth(currentMonth),
    });
  }, [currentMonth]);

  // Filter vacations: approved, overlapping with current month, and not fully past
  const relevantVacations = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);

    return vacations.filter((v) => {
      if (v.estado !== 'aprobado') return false;

      const vStart = parseISO(v.fecha_inicio);
      const vEnd = parseISO(v.fecha_fin);

      // Must not be fully in the past
      if (isBefore(vEnd, today)) return false;

      // Must overlap with the displayed month
      if (isBefore(vEnd, monthStart) || isBefore(monthEnd, vStart)) return false;

      // Filter by sucursal
      if (selectedSucursal !== 'all' && v.employees?.sucursal !== selectedSucursal) return false;

      return true;
    });
  }, [vacations, currentMonth, selectedSucursal, today]);

  // Group by employee
  const employeeVacations = useMemo(() => {
    const map = new Map<string, { nombre: string; sucursal: string; vacations: VacationRecord[] }>();

    relevantVacations.forEach((v) => {
      const key = v.employee_id;
      if (!map.has(key)) {
        map.set(key, {
          nombre: `${v.employees?.nombre || ''} ${v.employees?.apellido || ''}`.trim(),
          sucursal: v.employees?.sucursal || '',
          vacations: [],
        });
      }
      map.get(key)!.vacations.push(v);
    });

    return Array.from(map.entries()).sort((a, b) => a[1].nombre.localeCompare(b[1].nombre));
  }, [relevantVacations]);

  // Detect overlaps: for each day, count how many employees are on vacation
  const overlapDays = useMemo(() => {
    const counts = new Map<string, number>();
    days.forEach((day) => {
      let count = 0;
      relevantVacations.forEach((v) => {
        const vStart = parseISO(v.fecha_inicio);
        const vEnd = parseISO(v.fecha_fin);
        if (isWithinInterval(day, { start: vStart, end: vEnd })) {
          count++;
        }
      });
      if (count > 1) {
        counts.set(format(day, 'yyyy-MM-dd'), count);
      }
    });
    return counts;
  }, [days, relevantVacations]);

  const canGoBack = !isBefore(startOfMonth(currentMonth), startOfMonth(new Date()));

  // Color palette for employees
  const colors = [
    'bg-blue-500', 'bg-primary', 'bg-violet-500', 'bg-warm',
    'bg-destructive', 'bg-cyan-500', 'bg-warm', 'bg-teal-500',
    'bg-indigo-500', 'bg-destructive',
  ];

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <CalendarRange className="h-5 w-5 text-primary" />
            Calendario de Vacaciones
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}
              disabled={!canGoBack}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium min-w-[140px] text-center capitalize">
              {format(currentMonth, 'MMMM yyyy', { locale: es })}
            </span>
            <Button
              variant="outline"
              size="icon"
              className="h-8 w-8"
              onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {employeeVacations.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No hay vacaciones programadas o en curso para este mes
          </p>
        ) : (
          <div className="overflow-x-auto -mx-6 px-6">
            <div className="min-w-[700px]">
              {/* Day headers */}
              <div className="flex border-b border-border pb-1 mb-1">
                <div className="w-[160px] shrink-0 text-xs font-medium text-muted-foreground pr-2">
                  Empleado
                </div>
                <div className="flex-1 flex">
                  {days.map((day) => {
                    const dayStr = format(day, 'yyyy-MM-dd');
                    const isToday = dayStr === format(new Date(), 'yyyy-MM-dd');
                    const weekend = isWeekend(day);
                    const overlap = overlapDays.get(dayStr);

                    return (
                      <div
                        key={dayStr}
                        className={cn(
                          "flex-1 text-center text-[10px] leading-tight py-1 relative",
                          weekend && "text-muted-foreground/50",
                          isToday && "font-bold text-primary"
                        )}
                      >
                        <div>{format(day, 'EEE', { locale: es }).charAt(0).toUpperCase()}</div>
                        <div className={cn(
                          "mx-auto",
                          isToday && "bg-primary text-primary-foreground rounded-full w-5 h-5 flex items-center justify-center text-[10px]"
                        )}>
                          {day.getDate()}
                        </div>
                        {overlap && (
                          <div className="absolute -bottom-0.5 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-destructive" />
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Employee rows */}
              {employeeVacations.map(([empId, emp], empIndex) => (
                <div key={empId} className="flex items-center border-b border-border/50 last:border-0 hover:bg-muted/30 transition-colors">
                  <div className="w-[160px] shrink-0 py-2 pr-2">
                    <p className="text-xs font-medium text-foreground truncate">{emp.nombre}</p>
                    <p className="text-[10px] text-muted-foreground truncate">{emp.sucursal}</p>
                  </div>
                  <div className="flex-1 flex relative py-2">
                    {days.map((day) => {
                      const dayStr = format(day, 'yyyy-MM-dd');
                      const weekend = isWeekend(day);

                      // Check if this day falls within any of this employee's vacations
                      const matchingVac = emp.vacations.find((v) => {
                        const vStart = parseISO(v.fecha_inicio);
                        const vEnd = parseISO(v.fecha_fin);
                        return isWithinInterval(day, { start: vStart, end: vEnd });
                      });

                      if (!matchingVac) {
                        return (
                          <div
                            key={dayStr}
                            className={cn("flex-1 h-7", weekend && "bg-muted/30")}
                          />
                        );
                      }

                      const vStart = parseISO(matchingVac.fecha_inicio);
                      const vEnd = parseISO(matchingVac.fecha_fin);
                      const isFirst = dayStr === format(vStart, 'yyyy-MM-dd') || day.getDate() === 1;
                      const isLast = dayStr === format(vEnd, 'yyyy-MM-dd') || day.getDate() === days.length;
                      const color = colors[empIndex % colors.length];

                      return (
                        <Tooltip key={dayStr}>
                          <TooltipTrigger asChild>
                            <div
                              className={cn(
                                "flex-1 h-7 cursor-pointer",
                                color,
                                weekend ? "opacity-40" : "opacity-80 hover:opacity-100",
                                isFirst && "rounded-l-md",
                                isLast && "rounded-r-md"
                              )}
                            />
                          </TooltipTrigger>
                          <TooltipContent side="top" className="text-xs">
                            <p className="font-medium">{emp.nombre}</p>
                            <p>
                              {format(vStart, 'dd/MM')} — {format(vEnd, 'dd/MM')} ({matchingVac.dias} días)
                            </p>
                          </TooltipContent>
                        </Tooltip>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Overlap indicator legend */}
              {overlapDays.size > 0 && (
                <div className="flex items-center gap-2 mt-3 pt-2 border-t border-border">
                  <div className="w-2 h-2 rounded-full bg-destructive" />
                  <span className="text-[11px] text-muted-foreground">
                    Indica días con solapamiento de vacaciones entre empleados
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
