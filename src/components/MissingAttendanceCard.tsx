import { useState, useEffect, useCallback, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { supabase } from '@/integrations/supabase/client';
import { UserX, Plus, Palmtree, ShieldCheck } from 'lucide-react';
import { format } from 'date-fns';

interface MissingAttendanceCardProps {
  selectedDate: Date;
  selectedSucursal: string;
  employeeIdsWithRecords: Set<string>;
  onRegisterManual: (empId: string, empName: string, sucursal: string) => void;
}

interface EmployeeBasic {
  id: string;
  nombre: string;
  apellido: string | null;
  sucursal: string;
  horarios_por_dia: Record<string, { entrada?: string; salida?: string; activo?: boolean }> | null;
  hora_entrada: string | null;
  fecha_ingreso: string | null;
}

const MissingAttendanceCard = ({
  selectedDate,
  selectedSucursal,
  employeeIdsWithRecords,
  onRegisterManual,
}: MissingAttendanceCardProps) => {
  const [requiredEmployees, setRequiredEmployees] = useState<EmployeeBasic[]>([]);
  const [vacationEmpIds, setVacationEmpIds] = useState<Set<string>>(new Set());
  const [absenceEmpIds, setAbsenceEmpIds] = useState<Set<string>>(new Set());

  const fetchData = useCallback(async () => {
    const dateStr = format(selectedDate, 'yyyy-MM-dd');

    let empQuery = supabase
      .from('employees')
      .select('id, nombre, apellido, sucursal, horarios_por_dia, hora_entrada, fecha_ingreso')
      .eq('activo', true)
      .eq('asistencia_requerida', true)
      .lte('fecha_ingreso', dateStr);

    if (selectedSucursal !== 'all') {
      const { data: sucData } = await supabase
        .from('sucursales')
        .select('nombre')
        .eq('id', selectedSucursal)
        .single();
      if (sucData) {
        empQuery = empQuery.eq('sucursal', sucData.nombre);
      }
    }

    const [empRes, vacRes, absRes] = await Promise.all([
      empQuery.order('nombre'),
      supabase
        .from('vacations')
        .select('employee_id')
        .eq('estado', 'aprobado')
        .lte('fecha_inicio', dateStr)
        .gte('fecha_fin', dateStr),
      supabase
        .from('employee_requests')
        .select('employee_id, details, type')
        .in('type', ['absence', 'justified_absence', 'permission', 'license'])
        .eq('status', 'aprobado'),
    ]);

    setRequiredEmployees((empRes.data || []) as unknown as EmployeeBasic[]);
    setVacationEmpIds(new Set((vacRes.data || []).map((v) => v.employee_id)));

    // Filter absence requests that cover the selected date
    const absIds = new Set<string>();
    (absRes.data || []).forEach((r) => {
      const details = r.details as any;
      if (details?.fecha_inicio && details?.fecha_fin) {
        if (dateStr >= details.fecha_inicio && dateStr <= details.fecha_fin) {
          absIds.add(r.employee_id);
        }
      } else if (details?.fecha) {
        if (dateStr === details.fecha) {
          absIds.add(r.employee_id);
        }
      }
    });
    setAbsenceEmpIds(absIds);
  }, [selectedDate, selectedSucursal]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const missingEmployees = useMemo(() => {
    const DAY_MAP = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
    const dayKey = DAY_MAP[selectedDate.getDay()];

    return requiredEmployees.filter((emp) => {
      if (employeeIdsWithRecords.has(emp.id)) return false;

      // Check if the employee works on this day
      const perDay = emp.horarios_por_dia;
      if (perDay) {
        const daySchedule = perDay[dayKey];
        if (!daySchedule || daySchedule.activo === false) return false;
      } else {
        // No per-day schedule: default to Mon-Sat (skip Sun)
        if (selectedDate.getDay() === 0) return false;
      }
      return true;
    });
  }, [requiredEmployees, employeeIdsWithRecords, selectedDate]);

  const { noRecord, onVacation, onLeave } = useMemo(() => {
    const noRecord: EmployeeBasic[] = [];
    const onVacation: EmployeeBasic[] = [];
    const onLeave: EmployeeBasic[] = [];

    missingEmployees.forEach((emp) => {
      if (vacationEmpIds.has(emp.id)) {
        onVacation.push(emp);
      } else if (absenceEmpIds.has(emp.id)) {
        onLeave.push(emp);
      } else {
        noRecord.push(emp);
      }
    });

    return { noRecord, onVacation, onLeave };
  }, [missingEmployees, vacationEmpIds, absenceEmpIds]);

  if (missingEmployees.length === 0) return null;

  const empName = (emp: EmployeeBasic) =>
    `${emp.nombre} ${emp.apellido || ''}`.trim();

  return (
    <Card className="rounded-xl shadow-elev-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-lg flex items-center gap-2">
          <UserX className="h-5 w-5 text-destructive" />
          Sin registro hoy
        </CardTitle>
        <CardDescription>
          {noRecord.length} sin registro
          {onVacation.length > 0 && ` · ${onVacation.length} en vacaciones`}
          {onLeave.length > 0 && ` · ${onLeave.length} con permiso`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {noRecord.map((emp) => (
            <div
              key={emp.id}
              className="flex items-center justify-between gap-2 py-2.5 px-4 rounded-lg border border-l-4 border-l-destructive border-border bg-destructive/5"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm text-foreground">{empName(emp)}</span>
                <Badge variant="outline" className="text-[10px] text-muted-foreground">{emp.sucursal}</Badge>
                <Badge variant="destructive" className="text-[10px]">Sin registro</Badge>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="h-7 gap-1.5 text-xs text-primary hover:text-primary"
                onClick={() => onRegisterManual(emp.id, empName(emp), emp.sucursal)}
              >
                <Plus className="h-3.5 w-3.5" />
                Registrar
              </Button>
            </div>
          ))}

          {onVacation.map((emp) => (
            <div
              key={emp.id}
              className="flex items-center justify-between gap-2 py-2.5 px-4 rounded-lg border border-border bg-muted/30"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm text-muted-foreground">{empName(emp)}</span>
                <Badge variant="outline" className="text-[10px] text-muted-foreground">{emp.sucursal}</Badge>
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <Palmtree className="h-3 w-3" />
                  Vacaciones
                </Badge>
              </div>
            </div>
          ))}

          {onLeave.map((emp) => (
            <div
              key={emp.id}
              className="flex items-center justify-between gap-2 py-2.5 px-4 rounded-lg border border-border bg-muted/30"
            >
              <div className="flex items-center gap-2">
                <span className="font-medium text-sm text-muted-foreground">{empName(emp)}</span>
                <Badge variant="outline" className="text-[10px] text-muted-foreground">{emp.sucursal}</Badge>
                <Badge variant="secondary" className="text-[10px] gap-1">
                  <ShieldCheck className="h-3 w-3" />
                  Permiso
                </Badge>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default MissingAttendanceCard;
