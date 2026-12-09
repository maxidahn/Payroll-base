import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { supabase } from '@/integrations/supabase/client';
import { getSucursalesActivas } from '@/lib/appCache';
import { ChevronLeft, ChevronRight, Clock } from 'lucide-react';
import { format, addDays, subDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';

const START_HOUR = 5;
const END_HOUR = 18; // 6 PM
const TOTAL_HOURS = END_HOUR - START_HOUR; // 13 hours

interface EmployeeSchedule {
  id: string;
  nombre: string;
  apellido: string;
  puesto: string;
  sucursal: string;
  hora_entrada: string | null;
  hora_salida: string | null;
  horarios_por_dia: Record<string, { activo: boolean; entrada: string; salida: string }> | null;
}

const DAY_KEYS: Record<number, string> = {
  0: 'domingo',
  1: 'lunes',
  2: 'martes',
  3: 'miercoles',
  4: 'jueves',
  5: 'viernes',
  6: 'sabado',
};

function getNextWeekday(date: Date, direction: 1 | -1): Date {
  return direction === 1 ? addDays(date, 1) : subDays(date, 1);
}

function timeToDecimal(time: string): number {
  const [h, m] = time.split(':').map(Number);
  return h + m / 60;
}

function getScheduleForDay(emp: EmployeeSchedule, dayKey: string): { entrada: number; salida: number } | null {
  const porDia = emp.horarios_por_dia as Record<string, { activo: boolean; entrada: string; salida: string }> | null;
  if (porDia && porDia[dayKey] && porDia[dayKey].activo) {
    return {
      entrada: timeToDecimal(porDia[dayKey].entrada),
      salida: timeToDecimal(porDia[dayKey].salida),
    };
  }
  if (emp.hora_entrada && emp.hora_salida) {
    return {
      entrada: timeToDecimal(emp.hora_entrada),
      salida: timeToDecimal(emp.hora_salida),
    };
  }
  return null;
}

const ScheduleChart = () => {
  const [employees, setEmployees] = useState<EmployeeSchedule[]>([]);
  const [sucursales, setSucursales] = useState<{ id: string; nombre: string }[]>([]);
  const [selectedSucursal, setSelectedSucursal] = useState<string>('all');
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());


  const dayKey = DAY_KEYS[currentDate.getDay()] || 'lunes';

  const fetchData = useCallback(async () => {
    const [empRes, sucRes] = await Promise.all([
      supabase
        .from('employees')
        .select('id, nombre, apellido, puesto, sucursal, hora_entrada, hora_salida, horarios_por_dia')
        .eq('activo', true)
        .order('nombre'),
      getSucursalesActivas(),
    ]);
    setEmployees((empRes.data as EmployeeSchedule[]) || []);
    setSucursales(sucRes || []);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const scheduledEmployees = useMemo(() => {
    return employees
      .filter(emp => selectedSucursal === 'all' || emp.sucursal === selectedSucursal)
      .map(emp => {
        const schedule = getScheduleForDay(emp, dayKey);
        if (!schedule) return null;
        return { ...emp, ...schedule };
      })
      .filter(Boolean) as (EmployeeSchedule & { entrada: number; salida: number })[];
  }, [employees, dayKey, selectedSucursal]);

  const sinHorario = useMemo(() => {
    const total = employees.filter(emp => selectedSucursal === 'all' || emp.sucursal === selectedSucursal).length;
    return Math.max(0, total - scheduledEmployees.length);
  }, [employees, selectedSucursal, scheduledEmployees.length]);

  const hours = Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => START_HOUR + i);


  return (
    <Card className="min-w-0 overflow-hidden rounded-xl shadow-elev-sm">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <Clock className="h-5 w-5" />
            Horarios del día
          </CardTitle>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentDate(getNextWeekday(currentDate, -1))}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm font-medium min-w-[180px] text-center capitalize">
              {format(currentDate, "EEEE d 'de' MMMM", { locale: es })}
            </span>
            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setCurrentDate(getNextWeekday(currentDate, 1))}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-xs">
              {scheduledEmployees.length} empleados
            </Badge>
            {sinHorario > 0 && (
              <Badge variant="outline" className="text-xs">
                {sinHorario} sin horario
              </Badge>
            )}
          </div>
          <Select value={selectedSucursal} onValueChange={setSelectedSucursal}>
            <SelectTrigger className="w-[160px] h-8 text-xs">
              <SelectValue placeholder="Sucursal" />
            </SelectTrigger>
            <SelectContent className="rounded-xl shadow-elev-lg">
              <SelectItem value="all">Todas las sucursales</SelectItem>
              {sucursales.map((s) => (
                <SelectItem key={s.id} value={s.nombre}>{s.nombre}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {scheduledEmployees.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">
            No hay empleados con horario configurado para este día
          </p>
        ) : (
          <div className="max-w-full overflow-x-auto">
            <div className="min-w-[700px]">
              {/* Header with hours */}
              <div className="flex border-b border-border">
                <div className="w-[160px] shrink-0 py-2 px-2 text-xs font-medium text-muted-foreground">
                  Empleado
                </div>
                <div className="flex-1 flex relative">
                  {hours.map((h) => (
                    <div
                      key={h}
                      className="text-[10px] text-muted-foreground text-center border-l border-border/50"
                      style={{ width: `${100 / TOTAL_HOURS}%` }}
                    >
                      {h <= 12 ? `${h} AM` : `${h - 12} PM`}
                    </div>
                  ))}
                </div>
              </div>

              {/* Rows */}
              {scheduledEmployees.map((emp) => {
                const startPct = Math.max(((emp.entrada - START_HOUR) / TOTAL_HOURS) * 100, 0);
                const endPct = Math.min(((emp.salida - START_HOUR) / TOTAL_HOURS) * 100, 100);
                const widthPct = endPct - startPct;
                const durationHrs = emp.salida - emp.entrada;
                const hrs = Math.floor(durationHrs);
                const mins = Math.round((durationHrs - hrs) * 60);

                return (
                  <div key={emp.id} className="flex items-center border-b border-border/30 group hover:bg-muted/20 transition-colors">
                    <div className="w-[160px] shrink-0 py-2.5 px-2">
                      <p className="text-xs font-medium text-foreground truncate">
                        {emp.nombre} {emp.apellido || ''}
                      </p>
                      <p className="text-[10px] text-muted-foreground truncate">{emp.puesto}</p>
                    </div>
                    <div className="flex-1 relative h-10">
                      {/* Grid lines */}
                      {hours.map((h) => (
                        <div
                          key={h}
                          className="absolute top-0 bottom-0 border-l border-border/20"
                          style={{ left: `${((h - START_HOUR) / TOTAL_HOURS) * 100}%` }}
                        />
                      ))}
                      {/* Schedule bar */}
                      <div
                        className={cn(
                          "absolute top-1.5 bottom-1.5 rounded-lg flex items-center justify-center",
                          "bg-primary/80 hover:bg-primary transition-colors cursor-default",
                          "shadow-elev-sm"
                        )}
                        style={{ left: `${startPct}%`, width: `${widthPct}%` }}
                        title={`${emp.nombre}: ${emp.hora_entrada || ''} - ${emp.hora_salida || ''}`}
                      >
                        <span className="text-[10px] font-medium text-primary-foreground whitespace-nowrap px-1">
                          {widthPct > 12 ? `${hrs}h${mins > 0 ? `${mins}m` : ''}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default ScheduleChart;
