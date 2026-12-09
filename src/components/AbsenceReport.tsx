import { useEffect, useMemo, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { EmployeeSearchSelect, EmployeeOption } from '@/components/EmployeeSearchSelect';
import { supabase } from '@/integrations/supabase/client';
import { format, startOfMonth, endOfMonth, addMonths, subMonths } from 'date-fns';
import { es } from 'date-fns/locale';
import { ChevronLeft, ChevronRight, FileWarning, CheckCircle2, XCircle } from 'lucide-react';

interface AbsenceRow {
  employee_id: string;
  empleado: string;
  fecha: string; // YYYY-MM-DD
  justificada: boolean;
  motivo: string | null;
  tipo: string | null; // 'falta justificada' | 'licencia' | 'vacaciones'
}

const parseLocalDate = (s: string) => new Date(`${s}T12:00:00`);

const AbsenceReport = () => {
  const [month, setMonth] = useState(new Date());
  const [employees, setEmployees] = useState<EmployeeOption[]>([]);
  const [selectedEmp, setSelectedEmp] = useState<string>('all');
  const [rows, setRows] = useState<AbsenceRow[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    supabase
      .from('employees')
      .select('id, nombre, apellido, employee_number, puesto, sucursal')
      .eq('activo', true)
      .order('nombre')
      .then(({ data }) => setEmployees(data || []));
  }, []);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const monthStart = startOfMonth(month);
      const monthEnd = endOfMonth(month);
      const startStr = format(monthStart, 'yyyy-MM-dd');
      const endStr = format(monthEnd, 'yyyy-MM-dd');

      // 1) Faltas (attendance_records type='ausencia')
      let absQ = supabase
        .from('attendance_records')
        .select('id, employee_id, recorded_at, employees(nombre, apellido, activo)')
        .eq('type', 'ausencia')
        .gte('recorded_at', `${startStr}T00:00:00-06:00`)
        .lte('recorded_at', `${endStr}T23:59:59-06:00`);
      if (selectedEmp && selectedEmp !== 'all') absQ = absQ.eq('employee_id', selectedEmp);
      const { data: ausencias } = await absQ;

      // 2) Solicitudes de ausencia justificada aprobadas
      let reqQ = supabase
        .from('employee_requests')
        .select('id, employee_id, details, status, type')
        .eq('type', 'justified_absence')
        .eq('status', 'aprobado');
      if (selectedEmp && selectedEmp !== 'all') reqQ = reqQ.eq('employee_id', selectedEmp);
      const { data: justifs } = await reqQ;

      // 3) Vacaciones aprobadas
      let vacQ = supabase
        .from('vacations')
        .select('id, employee_id, fecha_inicio, fecha_fin')
        .eq('estado', 'aprobado');
      if (selectedEmp && selectedEmp !== 'all') vacQ = vacQ.eq('employee_id', selectedEmp);
      const { data: vacaciones } = await vacQ;

      const isJustified = (empId: string, dateStr: string) => {
        const d = parseLocalDate(dateStr).getTime();
        // Vacaciones
        for (const v of vacaciones || []) {
          if (v.employee_id !== empId) continue;
          const ini = parseLocalDate(v.fecha_inicio).getTime();
          const fin = parseLocalDate(v.fecha_fin).getTime();
          if (d >= ini && d <= fin) {
            return { tipo: 'Vacaciones', motivo: 'Vacaciones aprobadas' };
          }
        }
        // Solicitudes justificadas
        for (const r of justifs || []) {
          if (r.employee_id !== empId) continue;
          const det: any = r.details || {};
          if (det.fecha_inicio && det.fecha_fin) {
            const ini = parseLocalDate(det.fecha_inicio).getTime();
            const fin = parseLocalDate(det.fecha_fin).getTime();
            if (d >= ini && d <= fin) {
              return {
                tipo: det.subtipo === 'licencia' ? 'Licencia' : 'Falta justificada',
                motivo: det.motivo || null,
              };
            }
          } else if (det.fecha) {
            if (parseLocalDate(det.fecha).getTime() === d) {
              return {
                tipo: det.subtipo === 'licencia' ? 'Licencia' : 'Falta justificada',
                motivo: det.motivo || null,
              };
            }
          }
        }
        return null;
      };

      const result: AbsenceRow[] = (ausencias || [])
        .filter((a: any) => a.employees?.activo !== false)
        .map((a: any) => {
          const fecha = format(new Date(a.recorded_at), 'yyyy-MM-dd');
          const empleado = `${a.employees?.nombre || ''} ${a.employees?.apellido || ''}`.trim();
          const j = isJustified(a.employee_id, fecha);
          return {
            employee_id: a.employee_id,
            empleado,
            fecha,
            justificada: !!j,
            motivo: j?.motivo ?? null,
            tipo: j?.tipo ?? 'Falta',
          };
        })
        .sort((a, b) => a.empleado.localeCompare(b.empleado) || a.fecha.localeCompare(b.fecha));

      setRows(result);
      setLoading(false);
    };
    load();
  }, [month, selectedEmp]);

  const stats = useMemo(() => {
    const total = rows.length;
    const justified = rows.filter((r) => r.justificada).length;
    return { total, justified, unjustified: total - justified };
  }, [rows]);

  type SortKey = 'empleado' | 'fecha' | 'justificada' | 'tipo';
  const [sort, setSort] = useState<SortState<SortKey>>({ key: 'empleado', direction: 'asc' });
  const onSort = (k: SortKey) => setSort(s => toggleSort(s, k));
  const sortedRows = useMemo(() => {
    const dir = sort.direction === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => dir * (compareValues(String(a[sort.key]), String(b[sort.key])) || a.fecha.localeCompare(b.fecha)));
  }, [rows, sort]);

  return (
    <div className="min-w-0 space-y-4">
      <Card className="rounded-xl shadow-elev-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <FileWarning className="h-5 w-5" />
            Reporte de Faltas
          </CardTitle>
          <CardDescription>
            Lista de faltas registradas en el mes seleccionado, indicando si están justificadas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end">
            <div className="flex min-w-0 items-center justify-between gap-2">
              <Button variant="outline" size="icon" aria-label="Mes anterior" className="h-11 w-11 shrink-0 rounded-lg lg:h-9 lg:w-9" onClick={() => setMonth((m) => subMonths(m, 1))}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="min-w-0 flex-1 text-center lg:w-[180px] lg:flex-none">
                <Label className="text-xs text-muted-foreground">Mes</Label>
                <div className="text-sm font-medium capitalize">
                  {format(month, "MMMM 'de' yyyy", { locale: es })}
                </div>
              </div>
              <Button variant="outline" size="icon" aria-label="Mes siguiente" className="h-11 w-11 shrink-0 rounded-lg lg:h-9 lg:w-9" onClick={() => setMonth((m) => addMonths(m, 1))}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            <div className="min-w-0 flex-1">
              <EmployeeSearchSelect
                employees={employees}
                value={selectedEmp}
                onValueChange={setSelectedEmp}
                label="Empleado"
                placeholder="Filtrar por empleado..."
                showAllOption
                allOptionLabel="Todos los empleados"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 lg:gap-3">
            <div className="rounded-xl border p-3">
              <p className="text-xs text-muted-foreground">Total faltas</p>
              <p className="text-2xl font-bold tabular-nums">{stats.total}</p>
            </div>
            <div className="rounded-xl border p-3 bg-primary/10">
              <p className="text-xs text-muted-foreground">Justificadas</p>
              <p className="text-2xl font-bold tabular-nums text-primary">{stats.justified}</p>
            </div>
            <div className="rounded-xl border p-3 bg-destructive/5">
              <p className="text-xs text-muted-foreground">No justificadas</p>
              <p className="text-2xl font-bold tabular-nums text-destructive">{stats.unjustified}</p>
            </div>
          </div>

          {loading ? (
            <PageSkeleton rows={4} />
          ) : rows.length === 0 ? (
            <EmptyState icon={FileWarning} text="Sin faltas en este período" />
          ) : <>
            <ul className="divide-y divide-border rounded-xl border border-border lg:hidden">
              {sortedRows.map((r, i) => {
                const d = parseLocalDate(r.fecha);
                return (
                  <li key={i} className="flex min-h-16 min-w-0 items-center gap-3 px-4 py-3">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{r.empleado}</span>
                      <span className="block text-xs capitalize text-muted-foreground tabular-nums">{format(d, "EEE dd/MM/yyyy", { locale: es })} · {r.tipo}</span>
                      {r.motivo && <span className="block truncate text-xs text-muted-foreground">{r.motivo}</span>}
                    </span>
                    <StatusIndicator tone={r.justificada ? 'primary' : 'destructive'}>{r.justificada ? 'Justificada' : 'No justificada'}</StatusIndicator>
                  </li>
                );
              })}
            </ul>
            <div className="hidden overflow-x-auto rounded-xl border border-border lg:block">
              <table className="w-full text-sm">
                <thead className="border-b border-border">
                  <tr>
                    <SortHeader sort={sort} sortKey="empleado" onSort={onSort}>Empleado</SortHeader>
                    <SortHeader sort={sort} sortKey="fecha" onSort={onSort}>Fecha</SortHeader>
                    <th scope="col" className="h-11 px-3 text-left text-xs font-medium text-muted-foreground">Día</th>
                    <SortHeader sort={sort} sortKey="justificada" onSort={onSort}>Estado</SortHeader>
                    <SortHeader sort={sort} sortKey="tipo" onSort={onSort}>Tipo / Motivo</SortHeader>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((r, i) => {
                    const d = parseLocalDate(r.fecha);
                    return (
                      <tr key={i} className="border-b border-border last:border-0">
                        <td className="px-3 py-3 font-medium">{r.empleado}</td>
                        <td className="px-3 py-3 tabular-nums">{format(d, 'dd/MM/yyyy')}</td>
                        <td className="px-3 py-3 capitalize">{format(d, 'EEEE', { locale: es })}</td>
                        <td className="px-3 py-3"><StatusIndicator tone={r.justificada ? 'primary' : 'destructive'}>{r.justificada ? 'Justificada' : 'No justificada'}</StatusIndicator></td>
                        <td className="px-3 py-3">
                          <div className="font-medium">{r.tipo}</div>
                          {r.motivo && <div className="text-xs text-muted-foreground">{r.motivo}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>}
        </CardContent>
      </Card>
    </div>
  );
};

export default AbsenceReport;
