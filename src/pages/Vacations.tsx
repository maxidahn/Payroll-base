import { readVacationHistory, sortVacationsNewestFirst } from '@/lib/vacationHistory';
import { vacationBalance, mexicoToday, type VacationCycle } from '@/lib/vacationBalance';
import { visibleVacationCycles } from '@/lib/vacationExpiryNotice';
import { EmptyState } from '@/components/admin/EmptyState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { QuickSheet, QuickDetails, FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { PageHeader } from '@/components/admin/PageHeader';
import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Plus, Plane, Info, Sun, Palmtree, Calendar, Clock, AlertCircle, CheckCircle2 } from 'lucide-react';
import { VacationGanttChart } from '@/components/VacationGanttChart';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

interface Vacation {
  id: string;
  employee_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias: number;
  pagadas: boolean;
  comentarios: string;
  created_at: string | null;
  employees: {
    nombre: string;
    apellido: string;
    puesto: string;
    sucursal: string;
    fecha_ingreso: string;
    salario_mensual: number;
  };
}

// Días feriados oficiales de México (fijos)
const getMexicanHolidays = (year: number): Date[] => {
  const holidays: Date[] = [
    new Date(year, 0, 1),   // Año Nuevo
    new Date(year, 1, 5),   // Día de la Constitución (primer lunes de febrero - fijo para simplificar)
    new Date(year, 2, 21),  // Natalicio de Benito Juárez (tercer lunes de marzo - fijo para simplificar)
    new Date(year, 4, 1),   // Día del Trabajo
    new Date(year, 8, 16),  // Día de la Independencia
    new Date(year, 10, 20), // Revolución Mexicana (tercer lunes de noviembre - fijo para simplificar)
    new Date(year, 11, 25), // Navidad
  ];
  return holidays;
};

// Calcula días hábiles entre dos fechas (excluyendo fines de semana y feriados mexicanos)
const calculateBusinessDays = (start: string, end: string): number => {
  const startDate = new Date(start + 'T12:00:00');
  const endDate = new Date(end + 'T12:00:00');

  if (startDate > endDate) return 0;

  const year = startDate.getFullYear();
  const holidays = getMexicanHolidays(year);
  // Si cruza años, agregar feriados del siguiente año
  if (endDate.getFullYear() !== year) {
    holidays.push(...getMexicanHolidays(endDate.getFullYear()));
  }

  let businessDays = 0;
  const current = new Date(startDate);

  while (current <= endDate) {
    const dayOfWeek = current.getDay();
    // Excluir sábado (6) y domingo (0)
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      // Verificar si no es feriado
      const isHoliday = holidays.some(
        (h) => h.getDate() === current.getDate() &&
               h.getMonth() === current.getMonth() &&
               h.getFullYear() === current.getFullYear()
      );
      if (!isHoliday) {
        businessDays++;
      }
    }
    current.setDate(current.getDate() + 1);
  }

  return businessDays;
};

interface Employee {
  id: string;
  nombre: string;
  apellido: string;
  puesto: string;
  sucursal: string;
  fecha_ingreso: string;
  salario_mensual: number;
}

interface VacationSummary {
  employee: Employee;
  diasCorrespondientes: number;
  diasTomados: number;
  diasDisponibles: number;
  antiguedadAnios: number;
  esProporcional: boolean;
  diasMesesTrabajados: number;
  cycles: VacationCycle[];
  reviewDays: number;
  advanceDays: number;
}

type EstadoKey = 'all' | 'aprobado' | 'pendiente' | 'rechazado';
const ESTADOS: [EstadoKey, string][] = [['all', 'Todas'], ['aprobado', 'Aprobadas'], ['pendiente', 'Pendientes'], ['rechazado', 'Rechazadas']];
const estadoOf = (v: Vacation): EstadoKey => ((v as any).estado === 'pendiente' || (v as any).estado === 'rechazado') ? (v as any).estado : 'aprobado';
const estadoInfo = (e: EstadoKey): { tone: 'primary' | 'warm' | 'destructive'; label: string } =>
  e === 'pendiente' ? { tone: 'warm', label: 'Pendiente' } : e === 'rechazado' ? { tone: 'destructive', label: 'Rechazada' } : { tone: 'primary', label: 'Aprobada' };
const rango = (v: Vacation) => {
  const f = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('es-MX', { day: '2-digit', month: 'short' });
  return `${f(v.fecha_inicio)} – ${f(v.fecha_fin)}`;
};
type BalanceKey = 'nombre' | 'sucursal' | 'antiguedad' | 'corresponden' | 'tomados' | 'disponibles';

const Vacations = () => {
  const [estadoFilter, setEstadoFilter] = useState<EstadoKey>('all');
  const [quickVacation, setQuickVacation] = useState<Vacation | null>(null);
  const [sort, setSort] = useState<SortState<BalanceKey>>({ key: 'nombre', direction: 'asc' });
  const onSort = (k: BalanceKey) => setSort(x => toggleSort(x, k));
  const reduced = useReducedMotion();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [selectedSucursal, setSelectedSucursal] = useState<string>('all');
  const [formData, setFormData] = useState({
    employee_id: '',
    fecha_inicio: '',
    fecha_fin: '',
    comentarios: '',
  });

  const currentYear = new Date().getFullYear();

  const vacationsQuery = useQuery({
    ...SCREEN_QUERY,
    queryKey: ['admin', 'vacations', currentYear],
    queryFn: async () => {
      const [vacationsRes, employeesRes] = await Promise.all([
        readVacationHistory(supabase, undefined, `*, employees!inner (nombre, apellido, puesto, sucursal, fecha_ingreso, salario_mensual, activo)`),
        supabase
          .from('employees')
          .select('id, nombre, apellido, puesto, sucursal, fecha_ingreso, salario_mensual')
          .eq('activo', true)
          .order('nombre'),
      ]);

      if (vacationsRes.error) throw vacationsRes.error;
      if (employeesRes.error) throw employeesRes.error;

      return { vacations: (vacationsRes.data || []) as Vacation[], employees: (employeesRes.data || []) as Employee[] };
    },
  });
  useEffect(() => {
    if (!vacationsQuery.isError) return;
    console.error('Error loading data:', vacationsQuery.error);
    toast.error('Error al cargar los datos');
  }, [vacationsQuery.isError, vacationsQuery.error]);
  const vacations = useMemo(() => vacationsQuery.data?.vacations ?? [], [vacationsQuery.data]);
  const employees = useMemo(() => vacationsQuery.data?.employees ?? [], [vacationsQuery.data]);
  const loading = vacationsQuery.isPending && !vacationsQuery.isError;
  const sucursales = Array.from(new Set(employees.map((e) => e.sucursal))).sort();
  const loadData = () => queryClient.invalidateQueries({ queryKey: ['admin', 'vacations'] });

  const calculateDays = (start: string, end: string) => {
    return calculateBusinessDays(start, end);
  };


  // Vacaciones del año en curso indexadas por empleado (una sola pasada),
  // para no recorrer toda la lista por cada empleado en cada render.
  const vacationsByEmployee = useMemo(() => {
    const map = new Map<string, Vacation[]>();
    vacations.forEach((v) => {
      const list = map.get(v.employee_id);
      if (list) list.push(v);
      else map.set(v.employee_id, [v]);
    });
    return map;
  }, [vacations, currentYear]);

  // Resúmenes memorizados: solo se recalculan si cambian empleados o vacaciones,
  // no al escribir en los campos del formulario.
  const vacationSummaries = useMemo((): VacationSummary[] => {
    const today = new Date();

    return employees.map((emp) => {
      const balance = vacationBalance(emp.fecha_ingreso, vacationsByEmployee.get(emp.id) || [], mexicoToday());
      const antiguedadAnios = balance.years;
      const diasCorrespondientes = balance.entitled;
      const diasTomados = balance.used;
      const diasDisponibles = balance.available;
      const esProporcional = balance.years < 1;
      const diasMesesTrabajados = Math.max(0, Math.floor((today.getTime() - new Date(emp.fecha_ingreso + 'T12:00:00').getTime()) / (86400000 * 30)));

      return {
        employee: emp,
        diasCorrespondientes,
        diasTomados,
        diasDisponibles,
        antiguedadAnios,
        esProporcional,
        diasMesesTrabajados,
        cycles: balance.cycles,
        reviewDays: balance.reviewDays,
        advanceDays: balance.advanceDays,
      };
    });
  }, [employees, vacationsByEmployee]);


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formData.employee_id || !formData.fecha_inicio || !formData.fecha_fin) {
      toast.error('Por favor completa todos los campos requeridos');
      return;
    }

    const dias = calculateDays(formData.fecha_inicio, formData.fecha_fin);

    const summary = vacationSummaries.find(
      (s) => s.employee.id === formData.employee_id
    );

    // Determinar si es un adelanto (sin derecho aún o excede balance)
    const esAdelanto = summary && (summary.antiguedadAnios < 1 || dias > summary.diasDisponibles);

    setSubmitting(true);

    try {
      // Obtener el usuario actual y verificar rol
      const { data: { user } } = await supabase.auth.getUser();

      let isAdminUser = false;
      if (user) {
        const { data: rolesData } = await supabase
          .from('user_roles')
          .select('role')
          .eq('user_id', user.id);

        const roles = rolesData?.map(r => r.role) || [];
        isAdminUser = roles.includes('admin');
      }

      // Estado inicial según el rol
      const estado = isAdminUser ? 'aprobado' : 'pendiente';

      // Insertar vacaciones
      const { error: vacError } = await supabase.from('vacations').insert({
        employee_id: formData.employee_id,
        fecha_inicio: formData.fecha_inicio,
        fecha_fin: formData.fecha_fin,
        dias,
        pagadas: false,
        comentarios: formData.comentarios,
        estado: estado,
        aprobado_por: isAdminUser && user ? user.id : null,
        aprobado_at: isAdminUser ? new Date().toISOString() : null,
      });

      if (vacError) throw vacError;

      // Si fue aprobado por admin, crear prima vacacional
      if (isAdminUser && user) {
        const emp = employees.find(e => e.id === formData.employee_id);
        if (emp) {
          const salarioDiario = emp.salario_mensual / 30;
          const primaVacacional = Math.round(salarioDiario * dias * 0.25);

          if (primaVacacional > 0) {
            await supabase.from('bonuses').insert({
              employee_id: formData.employee_id,
              monto: primaVacacional,
              concepto: `[VACACIONES] Prima vacacional (${dias} días)${esAdelanto ? ' — adelanto' : ''}`,
              fecha: formData.fecha_inicio,
              aplicado: false,
              created_by: user.id,
            });

            // Trigger payroll recalculation for prima vacacional bonus
            await supabase.functions.invoke('update-payroll-after-change', {
              body: {
                changeType: 'bonus',
                employeeId: formData.employee_id,
                changeDate: formData.fecha_inicio,
              },
            });
          }

          // CRITICAL: Restore worked days for any payroll affected by vacation dates.
          // Vacation days count as worked — they should NOT be deducted from salario_quincenal.
          // Recalculate for both fecha_inicio and fecha_fin (in case they span periods).
          await supabase.functions.invoke('update-payroll-after-change', {
            body: {
              changeType: 'vacation_approved',
              employeeId: formData.employee_id,
              changeDate: formData.fecha_inicio,
            },
          });
          if (formData.fecha_fin !== formData.fecha_inicio) {
            await supabase.functions.invoke('update-payroll-after-change', {
              body: {
                changeType: 'vacation_approved',
                employeeId: formData.employee_id,
                changeDate: formData.fecha_fin,
              },
            });
          }
        }
        const adelantoMsg = esAdelanto ? ' Se descontarán del próximo periodo vacacional.' : '';
        toast.success(`Vacaciones registradas y aprobadas — prima vacacional agregada a nómina.${adelantoMsg}`);
      } else {
        toast.success('Vacaciones registradas. Pendiente de aprobación por administrador.');
      }

      setDialogOpen(false);
      setFormData({
        employee_id: '',
        fecha_inicio: '',
        fecha_fin: '',
        comentarios: '',
      });
      loadData();
    } catch (error) {
      console.error('Error creating vacation:', error);
      toast.error('Error al registrar las vacaciones');
    } finally {
      setSubmitting(false);
    }
  };

  // vacationSummaries ya viene memorizado del useMemo de arriba
  const filteredSummaries = selectedSucursal === 'all'
    ? vacationSummaries
    : vacationSummaries.filter((s) => s.employee.sucursal === selectedSucursal);

  const totalDiasDisponibles = filteredSummaries.reduce(
    (sum, s) => sum + s.diasDisponibles,
    0
  );
  const totalDiasTomados = filteredSummaries.reduce(
    (sum, s) => sum + s.diasTomados,
    0
  );



  const branchVacations = vacations.filter(v => selectedSucursal === 'all' || v.employees.sucursal === selectedSucursal);
  const visibleVacations = sortVacationsNewestFirst(branchVacations.filter(v => estadoFilter === 'all' || estadoOf(v) === estadoFilter));
  const todayStr = new Date().toISOString().slice(0, 10);
  const upcomingByMonth = (() => {
    const groups = new Map<string, Vacation[]>();
    [...visibleVacations].filter(v => v.fecha_fin >= todayStr).sort((x, y) => x.fecha_inicio.localeCompare(y.fecha_inicio)).forEach(v => {
      const key = new Date(v.fecha_inicio + 'T12:00:00').toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
      groups.set(key, [...(groups.get(key) || []), v]);
    });
    return Array.from(groups.entries());
  })();
  const sortedSummaries = (() => {
    const val = (x: VacationSummary) => ({ nombre: `${x.employee.nombre} ${x.employee.apellido}`, sucursal: x.employee.sucursal, antiguedad: x.antiguedadAnios, corresponden: x.diasCorrespondientes, tomados: x.diasTomados, disponibles: x.diasDisponibles })[sort.key];
    const dir = sort.direction === 'asc' ? 1 : -1;
    return [...filteredSummaries].sort((x, y) => dir * compareValues(val(x), val(y)));
  })();

  if (loading) return <PageSkeleton />;

  return (
    <TooltipProvider>
      <div className="min-w-0 space-y-6 pb-8">
        {/* Header */}
        <PageHeader title={<><Palmtree className="h-8 w-8 text-primary" />Vacaciones
            </>} description={<>Control de días según LFT Art. 76-81
            </>} actions={<><Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button className="admin-touch min-h-11 w-full rounded-lg lg:w-auto">
                <Plus className="mr-2 h-4 w-4" />
                Registrar Vacaciones
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md rounded-xl shadow-elev-lg">
              <DialogHeader>
                <DialogTitle>Registrar Vacaciones</DialogTitle>
                <DialogDescription>
                  Solo se cuentan días hábiles (excluye fines de semana y feriados oficiales de México). Saldos por aniversario: concesión en 6 meses y plazo ordinario de reclamación de 18 meses.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="employee">Empleado</Label>
                  <Select
                    value={formData.employee_id}
                    onValueChange={(value) =>
                      setFormData({ ...formData, employee_id: value })
                    }
                  >
                    <SelectTrigger className="admin-field rounded-lg">
                      <SelectValue placeholder="Seleccionar empleado" />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl shadow-elev-lg">
                      {employees.map((emp) => {
                        const summary = vacationSummaries.find(
                          (s) => s.employee.id === emp.id
                        );
                        return (
                          <SelectItem key={emp.id} value={emp.id}>
                            {emp.nombre} {emp.apellido} - {summary?.diasDisponibles || 0} días
                          </SelectItem>
                        );
                      })}
                    </SelectContent>
                  </Select>
                </div>

                {formData.employee_id && (
                  <Card className="bg-muted/30 border-muted rounded-xl shadow-elev-sm">
                    <CardContent className="p-4 space-y-2 text-sm">
                      {(() => {
                        const summary = vacationSummaries.find(
                          (s) => s.employee.id === formData.employee_id
                        );
                        const emp = employees.find((e) => e.id === formData.employee_id);
                        if (!summary || !emp) return null;

                        const diasPreview = formData.fecha_inicio && formData.fecha_fin
                          ? calculateDays(formData.fecha_inicio, formData.fecha_fin)
                          : 0;

                        return (
                          <>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Antigüedad:</span>
                              <span className="font-medium">{summary.antiguedadAnios} año(s)</span>
                            </div>
                            {summary.antiguedadAnios < 1 && (
                              <div className="p-2 bg-primary/10 rounded-lg text-primary text-xs">
                                ℹ️ Aún no cumple 1 año. Los días se descontarán del próximo periodo vacacional.
                              </div>
                            )}
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Días correspondientes:</span>
                              <span className="font-medium">
                                {summary.diasCorrespondientes}
                              </span>
                            </div>
                            <div className="flex justify-between">
                              <span className="text-muted-foreground">Días tomados:</span>
                              <span className="font-medium">{summary.diasTomados}</span>
                            </div>
                            <div className="flex justify-between text-primary font-semibold">
                              <span>Días disponibles:</span>
                              <span>{summary.diasDisponibles}</span>
                            </div>
                            {diasPreview > 0 && diasPreview > summary.diasDisponibles && summary.antiguedadAnios >= 1 && (
                              <div className="p-2 bg-primary/10 rounded-lg text-primary text-xs">
                                ℹ️ Excede el balance actual ({diasPreview - summary.diasDisponibles} días extra). Se descontarán del próximo periodo.
                              </div>
                            )}
                            {diasPreview > 0 && (
                              <Badge variant="outline" className="mt-2">
                                Seleccionando {diasPreview} días
                              </Badge>
                            )}
                          </>
                        );
                      })()}
                    </CardContent>
                  </Card>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="fecha_inicio">Fecha Inicio</Label>
                    <Input className="admin-field rounded-lg"
                      id="fecha_inicio"
                      type="date"
                      value={formData.fecha_inicio}
                      onChange={(e) =>
                        setFormData({ ...formData, fecha_inicio: e.target.value })
                      }
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="fecha_fin">Fecha Fin</Label>
                    <Input className="admin-field rounded-lg"
                      id="fecha_fin"
                      type="date"
                      value={formData.fecha_fin}
                      onChange={(e) =>
                        setFormData({ ...formData, fecha_fin: e.target.value })
                      }
                      required
                    />
                  </div>
                </div>
                {formData.fecha_inicio && formData.fecha_fin && (
                  <Badge variant="secondary" className="text-sm">
                    {calculateDays(formData.fecha_inicio, formData.fecha_fin)} días hábiles seleccionados
                  </Badge>
                )}
                <Button type="submit" className="w-full admin-touch" disabled={submitting}>
                  {submitting ? 'Registrando...' : 'Registrar Vacaciones'}
                </Button>
              </form>
            </DialogContent>
          </Dialog></>} />

        {/* Dashboard de resumen */}
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-0 shadow-elev-sm bg-gradient-to-br from-primary to-accent text-primary-foreground rounded-xl">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-xl bg-white/20 flex items-center justify-center backdrop-blur-sm">
                  <Sun className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-primary-foreground/80 text-sm font-medium">Días por tomar</p>
                  <p className="text-4xl font-bold tabular-nums">
                    {totalDiasDisponibles}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-0 shadow-elev-sm rounded-xl">
            <CardContent className="p-6">
              <div className="flex items-center gap-4">
                <div className="h-14 w-14 rounded-xl bg-primary/10 flex items-center justify-center">
                  <Palmtree className="h-7 w-7 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground font-medium">Días usados / reservados en ciclos vigentes</p>
                  <p className="text-3xl font-bold tabular-nums text-foreground">
                    {totalDiasTomados}
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-primary/20 bg-gradient-to-r from-primary/5 to-transparent rounded-xl shadow-elev-sm">
          <CardContent className="p-4">
            <div className="flex items-start gap-3">
              <div className="h-8 w-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Info className="h-4 w-4 text-primary" />
              </div>
              <div className="text-sm">
                <p className="font-semibold text-foreground mb-1">
                  Reglas de Vacaciones
                </p>
                <p className="text-muted-foreground leading-relaxed">
                  <strong>Por aniversario:</strong> El saldo no se reinicia en enero. Conceder dentro de 6 meses; plazo ordinario de 18 meses. Los ciclos fuera de plazo requieren revisión individual, sin borrar el historial ni liquidar días automáticamente.{' '}
                  <strong>Mínimo 1 año:</strong> El derecho a vacaciones inicia al cumplir 1 año. Se pueden otorgar vacaciones anticipadas que se descontarán del próximo periodo.{' '}
                  <strong>Escala LFT:</strong> 1° año: 12 · 2°: 14 · 3°: 16 · 4°: 18 · 5°: 20 · 6°+: +2 cada 5 años.
                </p>
              </div>
            </div>
        </CardContent>
        </Card>

        <div className="flex min-w-0 flex-col gap-2">
          <FilterChips label="Sucursal" value={selectedSucursal} onChange={setSelectedSucursal}
            options={[{ value: 'all', label: 'Todas las sucursales' }, ...sucursales.map((s) => ({ value: s, label: s }))]} />
          <FilterChips<EstadoKey> label="Estado" value={estadoFilter} onChange={setEstadoFilter}
            options={ESTADOS.map(([value, label]) => ({ value, label, count: value === 'all' ? branchVacations.length : branchVacations.filter(v => estadoOf(v) === value).length }))} />
        </div>

        {/* Gantt solo en escritorio */}
        <div className="hidden min-w-0 lg:block">
          <VacationGanttChart vacations={vacations as any} selectedSucursal={selectedSucursal} />
        </div>

        {/* Agenda móvil */}
        <Card className="rounded-xl shadow-elev-sm lg:hidden">
          <CardContent className="p-4">
            <h2 className="mb-3 text-base font-semibold">Próximas vacaciones</h2>
            {upcomingByMonth.length === 0 ? <EmptyState className="py-6" icon={Palmtree} text="No hay vacaciones próximas" /> : (
              <div className="space-y-4">
                {upcomingByMonth.map(([month, list]) => (
                  <section key={month}>
                    <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{month}</h3>
                    <ul className="divide-y divide-border">
                      {list.map(v => (
                        <li key={v.id}>
                          <button type="button" onClick={() => setQuickVacation(v)} className="flex min-h-14 w-full min-w-0 items-center gap-3 py-2 text-left">
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-semibold">{v.employees.nombre} {v.employees.apellido}</span>
                              <span className="block text-xs text-muted-foreground tabular-nums">{rango(v)}</span>
                            </span>
                            <span className="shrink-0 text-sm font-semibold tabular-nums">{v.dias} d</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Solicitudes y periodos */}
        <section className="min-w-0 space-y-3">
          <h2 className="px-1 text-xl font-bold text-foreground">Solicitudes y periodos — historial</h2>
          <Card className="overflow-hidden rounded-xl shadow-elev-sm">
            {visibleVacations.length === 0 ? <EmptyState icon={Plane} text="No hay vacaciones con estos filtros" /> : (
              <ul className="divide-y divide-border">
                <AnimatePresence initial={false}>
                {visibleVacations.map(v => {
                  const st = estadoInfo(estadoOf(v));
                  return (
                    <motion.li key={v.id} layout={!reduced && visibleVacations.length <= 80} exit={{ opacity: 0 }}>
                      <button type="button" onClick={() => setQuickVacation(v)} className="flex min-h-16 w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                        <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">{v.employees.nombre.charAt(0).toUpperCase()}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{v.employees.nombre} {v.employees.apellido}</span>
                          <span className="block truncate text-xs text-muted-foreground tabular-nums">{rango(v)} · {v.employees.sucursal}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end gap-1">
                          <span className="text-sm font-semibold tabular-nums">{v.dias} días</span>
                          <StatusIndicator tone={st.tone}>{st.label}</StatusIndicator>
                        </span>
                      </button>
                    </motion.li>
                  );
                })}
                </AnimatePresence>
              </ul>
            )}
          </Card>
        </section>

        {/* Saldos por empleado */}
        <section className="min-w-0 space-y-3">
          <h2 className="px-1 text-xl font-bold text-foreground">Días por empleado — ciclos de aniversario</h2>
          <Card className="overflow-hidden rounded-xl shadow-elev-sm">
            <ul className="divide-y divide-border lg:hidden">
              {sortedSummaries.map(s => (
                <li key={s.employee.id} className="flex min-h-16 min-w-0 items-center gap-3 px-4 py-3">
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{s.employee.nombre} {s.employee.apellido}</span>
                    <span className="block truncate text-xs text-muted-foreground">{s.employee.puesto} · {s.employee.sucursal}</span>
                    {visibleVacationCycles(s.cycles).map(c => <span key={c.year} className="block text-xs text-muted-foreground">{c.earnedOn}: {c.available} días · {c.status === 'revisar' ? 'Revisión legal' : `Límite ${c.expiresOn}`}</span>)}
                    {s.advanceDays > 0 && <span className="block text-xs text-warm">{s.advanceDays} días adelantados del próximo ciclo</span>}
                    {s.antiguedadAnios < 1 && <span className="block text-xs text-muted-foreground">Aún no cumple 1 año</span>}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-lg font-bold tabular-nums text-primary">{s.diasDisponibles}</span>
                    <span className="block text-[11px] text-muted-foreground tabular-nums">{s.diasTomados}/{s.diasCorrespondientes} usados</span>
                  </span>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto lg:block">
              <table className="w-full text-sm">
                <thead className="border-b border-border">
                  <tr>
                    <SortHeader sort={sort} sortKey="nombre" onSort={onSort}>Empleado</SortHeader>
                    <SortHeader sort={sort} sortKey="sucursal" onSort={onSort}>Sucursal</SortHeader>
                    <SortHeader sort={sort} sortKey="antiguedad" onSort={onSort} className="text-right">Antigüedad</SortHeader>
                    <SortHeader sort={sort} sortKey="corresponden" onSort={onSort} className="text-right">Corresponden</SortHeader>
                    <SortHeader sort={sort} sortKey="tomados" onSort={onSort} className="text-right">Tomados</SortHeader>
                    <SortHeader sort={sort} sortKey="disponibles" onSort={onSort} className="text-right">Disponibles</SortHeader>
                  </tr>
                </thead>
                <tbody>
                  {sortedSummaries.map(s => (
                    <tr key={s.employee.id} className="border-b border-border last:border-0">
                      <td className="px-3 py-3"><div className="font-medium">{s.employee.nombre} {s.employee.apellido}</div><div className="text-xs text-muted-foreground">{s.employee.puesto}</div>{s.advanceDays > 0 && <div className="text-xs text-warm">{s.advanceDays} días adelantados del próximo ciclo</div>}{visibleVacationCycles(s.cycles).map(c => <div key={c.year} className="text-xs text-muted-foreground">{c.earnedOn}: {c.available} días · Conceder {c.grantBy} · {c.status === 'revisar' ? 'Revisión legal' : `Límite ${c.expiresOn}`}</div>)}</td>
                      <td className="px-3 py-3">{s.employee.sucursal}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{s.antiguedadAnios > 0 ? `${s.antiguedadAnios} año${s.antiguedadAnios > 1 ? 's' : ''}` : `${s.diasMesesTrabajados} meses`}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{s.diasCorrespondientes}</td>
                      <td className="px-3 py-3 text-right tabular-nums">{s.diasTomados}</td>
                      <td className="px-3 py-3 text-right font-semibold tabular-nums text-primary">{s.diasDisponibles}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </section>

        <QuickSheet open={!!quickVacation} onClose={() => setQuickVacation(null)}
          title={quickVacation ? `${quickVacation.employees.nombre} ${quickVacation.employees.apellido}` : ''}
          description={quickVacation ? `${quickVacation.employees.puesto} · ${quickVacation.employees.sucursal}` : undefined}>
          {quickVacation && <QuickDetails items={[
            ['Estado', <StatusIndicator tone={estadoInfo(estadoOf(quickVacation)).tone}>{estadoInfo(estadoOf(quickVacation)).label}</StatusIndicator>],
            ['Del – al', <span className="tabular-nums">{rango(quickVacation)}</span>],
            ['Días hábiles', <span className="tabular-nums">{quickVacation.dias}</span>],
            ['Pagadas', quickVacation.pagadas ? 'Sí' : 'No'],
            ['Comentarios', quickVacation.comentarios || 'Sin comentarios'],
          ]} />}
        </QuickSheet>

        {employees.length === 0 && (
          <Card className="border-dashed border-2 rounded-xl shadow-elev-sm">
            <EmptyState icon={Plane} title={<>No hay empleados activos</>} text={<>
                Agrega empleados para comenzar el seguimiento de vacaciones
              </>} />
          </Card>
        )}
      </div>
    </TooltipProvider>
  );
};

export default Vacations;
