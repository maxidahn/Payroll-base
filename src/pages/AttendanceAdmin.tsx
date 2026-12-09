import { PageHeader } from '@/components/admin/PageHeader';
import { QuickSheet, QuickDetails, FilterChips } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { EmptyState } from '@/components/admin/EmptyState';
import { ErrorState } from '@/components/admin/ErrorState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { supabase } from '@/integrations/supabase/client';
import { getSucursalesActivas } from '@/lib/appCache';
import { toast } from 'sonner';
import { CheckCircle, XCircle, Users, LogIn, LogOut, Trash2, Plus, ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { cn } from '@/lib/utils';
import { DeleteConfirmationDialog } from '@/components/DeleteConfirmationDialog';
import { EmployeeSearchSelect, EmployeeOption } from '@/components/EmployeeSearchSelect';
import ScheduleChart from '@/components/ScheduleChart';
import { AttendanceEditDialog } from '@/components/AttendanceEditDialog';
import { recalcPayrollForAttendance } from '@/lib/recalcPayrollForAttendance';
import MissingAttendanceCard from '@/components/MissingAttendanceCard';
import AbsenceReport from '@/components/AbsenceReport';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { format, addDays, subDays } from 'date-fns';
import { es } from 'date-fns/locale';

const AttendanceAdmin = () => {
  const [sucursales, setSucursales] = useState<any[]>([]);
  const [records, setRecords] = useState<any[]>([]);
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [recordsError, setRecordsError] = useState(false);
  const recordsRequestId = useRef(0);
  const [selectedSucursal, setSelectedSucursal] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [deleteTarget, setDeleteTarget] = useState<{ empId: string; nombre: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [quickId, setQuickId] = useState<string | null>(null);
  const [editTarget, setEditTarget] = useState<{ empId: string; nombre: string; entrada: any; salida: any } | null>(null);

  // Manual registration state
  const [manualOpen, setManualOpen] = useState(false);
  const [allEmployees, setAllEmployees] = useState<EmployeeOption[]>([]);
  const [holidays, setHolidays] = useState<Array<{ fecha: string; nombre: string }>>([]);
  const [manualEmpId, setManualEmpId] = useState('');
  const [manualType, setManualType] = useState<string>('entrada');
  const [manualTime, setManualTime] = useState('');
  const [manualSucursal, setManualSucursal] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const fetchSucursales = useCallback(async () => {
    setSucursales(await getSucursalesActivas());
  }, []);

  const fetchRecords = useCallback(async () => {
    // Guarda contra respuestas fuera de orden: si cambias fecha/sucursal rápido,
    // una respuesta vieja no sobrescribe la selección más reciente.
    const requestId = ++recordsRequestId.current;
    setLoadingRecords(true);
    setRecordsError(false);
    const dateStr = format(selectedDate, 'yyyy-MM-dd');
    let query = supabase
      .from('attendance_records')
      .select('*, employees(nombre, apellido, sucursal, hora_entrada, horarios_por_dia), sucursales(nombre)')
      .gte('recorded_at', `${dateStr}T00:00:00-06:00`)
      .lte('recorded_at', `${dateStr}T23:59:59-06:00`)
      .order('recorded_at', { ascending: true });

    if (selectedSucursal !== 'all') {
      query = query.eq('sucursal_id', selectedSucursal);
    }

    const { data, error } = await query;
    if (requestId !== recordsRequestId.current) return; // respuesta obsoleta
    if (error) {
      console.error('Error loading attendance:', error);
      setRecordsError(true);
      setRecords([]);
    } else {
      setRecords(data || []);
    }
    setLoadingRecords(false);
  }, [selectedDate, selectedSucursal]);

  const fetchAllEmployees = useCallback(async () => {
    const { data } = await supabase
      .from('employees')
      .select('id, nombre, apellido, employee_number, puesto, sucursal')
      .eq('activo', true)
      .order('nombre');
    setAllEmployees(data || []);
  }, []);

  useEffect(() => {
    fetchSucursales();
    fetchAllEmployees();
    supabase.from('holidays').select('fecha, nombre').then(({ data }) => setHolidays(data || []));
  }, [fetchSucursales, fetchAllEmployees]);
  useEffect(() => { fetchRecords(); }, [fetchRecords]);

  const selectedDateStr = format(selectedDate, 'yyyy-MM-dd');
  const currentHoliday = holidays.find(h => h.fecha === selectedDateStr);

  // Group records by employee for the day view
  const dayKeys = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const fullDayKeys = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const dayIndex = selectedDate.getDay();
  const employeeMap = new Map<string, { nombre: string; horaProgramada: string | null; entrada: any; salida: any; ausencia: boolean }>();
  records.forEach((r) => {
    const empId = r.employee_id;
    if (!employeeMap.has(empId)) {
      const schedules = r.employees?.horarios_por_dia;
      const daySchedule = schedules?.[dayKeys[dayIndex]] ?? schedules?.[fullDayKeys[dayIndex]];
      const scheduledEntry = daySchedule?.activo === false
        ? null
        : daySchedule?.entrada || r.employees?.hora_entrada;
      employeeMap.set(empId, {
        nombre: `${r.employees?.nombre || ''} ${r.employees?.apellido || ''}`.trim(),
        horaProgramada: scheduledEntry ? scheduledEntry.slice(0, 5) : null,
        entrada: null,
        salida: null,
        ausencia: false,
      });
    }
    const emp = employeeMap.get(empId);
    if (!emp) return;
    if (r.type === 'entrada') emp.entrada = r;
    if (r.type === 'salida') emp.salida = r;
    if (r.type === 'ausencia') emp.ausencia = true;
  });

  const employeeList = Array.from(employeeMap.entries()).sort((a, b) =>
    a[1].nombre.localeCompare(b[1].nombre)
  );

  const statusOf = (emp: { entrada: any; salida: any; ausencia: boolean }): { tone: 'primary' | 'warm' | 'destructive' | 'muted'; label: string } =>
    emp.ausencia ? { tone: 'destructive', label: 'Falta' }
      : emp.entrada?.is_late ? { tone: 'warm', label: 'Retardo' }
      : emp.entrada ? { tone: 'primary', label: emp.salida ? 'Presente' : 'Presente · sin salida' }
      : { tone: 'muted', label: 'Sin entrada' };
  const counts = employeeList.reduce((acc, [, emp]) => {
    if (emp.ausencia) acc.faltas++; else if (emp.entrada?.is_late) acc.retardos++; else if (emp.entrada) acc.presentes++;
    return acc;
  }, { presentes: 0, retardos: 0, faltas: 0 });
  const quick = quickId ? employeeMap.get(quickId) : undefined;

  const handleDeleteRecords = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const ids = records.filter(r => r.employee_id === deleteTarget.empId).map(r => r.id);
    const { error } = await supabase.from('attendance_records').delete().in('id', ids);
    if (!error) {
      await recalcPayrollForAttendance(deleteTarget.empId, format(selectedDate, 'yyyy-MM-dd'));
    }
    setDeleting(false);
    if (error) {
      toast.error('Error al eliminar registros');
    } else {
      toast.success(`Registros de ${deleteTarget.nombre} eliminados`);
      setDeleteTarget(null);
      fetchRecords();
    }
  };

  const openManualDialog = (prefilledEmpId?: string, prefilledSucursalName?: string) => {
    setManualEmpId(prefilledEmpId || '');
    setManualType('entrada');
    setManualTime(format(new Date(), 'HH:mm'));
    // Try to match sucursal name to id for prefill
    const matchedSuc = prefilledSucursalName
      ? sucursales.find(s => s.nombre === prefilledSucursalName)
      : null;
    setManualSucursal(matchedSuc?.id || (sucursales.length > 0 ? sucursales[0].id : ''));
    setManualOpen(true);
  };

  const employeeIdsWithRecords = new Set(records.map(r => r.employee_id));

  const handleManualSubmit = async () => {
    if (!manualEmpId || !manualSucursal || !manualTime) {
      toast.error('Completa todos los campos');
      return;
    }

    setSubmitting(true);
    const recordedAt = `${format(selectedDate, 'yyyy-MM-dd')}T${manualTime}:00-06:00`;

    const { error } = await supabase.from('attendance_records').insert({
      employee_id: manualEmpId,
      sucursal_id: manualSucursal,
      type: manualType,
      recorded_at: recordedAt,
      verified: false,
      is_late: false,
      is_early_departure: false,
    });

    if (!error) {
      await recalcPayrollForAttendance(manualEmpId, format(selectedDate, 'yyyy-MM-dd'));
    }

    setSubmitting(false);
    if (error) {
      toast.error('Error al registrar asistencia');
    } else {
      toast.success(`${manualType === 'entrada' ? 'Entrada' : 'Salida'} registrada manualmente`);
      setManualOpen(false);
      fetchRecords();
    }
  };

  return (
    <div className="min-w-0 space-y-6">
      <PageHeader title={<>Control de Asistencia</>} description={<>Revisa los registros de asistencia</>} actions={<><Button className="admin-touch rounded-lg" variant="outline" size="sm" onClick={() => fetchRecords()}>
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>
          Actualizar
        </Button></>} />

      <Tabs defaultValue="diario" className="w-full">
        <TabsList className="h-auto">
          <TabsTrigger className="admin-touch rounded-lg" value="diario">Hoy</TabsTrigger>
          <TabsTrigger className="admin-touch rounded-lg" value="reporte">Reporte de faltas</TabsTrigger>
        </TabsList>

        <TabsContent value="diario" className="space-y-6 mt-4">

      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex min-w-0 items-center justify-between gap-2 lg:justify-start">
          <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-lg lg:h-9 lg:w-9" aria-label="Día anterior" onClick={() => setSelectedDate(d => subDays(d, 1))}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-0 flex-1 truncate text-center text-sm font-medium capitalize lg:w-[240px] lg:flex-none">
            {format(selectedDate, "EEEE d 'de' MMMM yyyy", { locale: es })}
          </span>
          <Button variant="outline" size="icon" className="h-11 w-11 shrink-0 rounded-lg lg:h-9 lg:w-9" aria-label="Día siguiente" onClick={() => setSelectedDate(d => addDays(d, 1))}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <FilterChips label="Sucursal" value={selectedSucursal} onChange={setSelectedSucursal}
          options={[{ value: 'all', label: 'Todas' }, ...sucursales.map((s) => ({ value: s.id as string, label: s.nombre }))]} />
      </div>

      <div className="grid grid-cols-3 gap-2 lg:gap-4">
        {([['Presentes', counts.presentes, 'text-primary'], ['Retardos', counts.retardos, 'text-warm'], ['Faltas', counts.faltas, 'text-destructive']] as const).map(([label, n, tone]) => (
          <Card key={label} className="rounded-xl shadow-elev-sm">
            <CardContent className="p-3 lg:p-4">
              <p className="text-xs text-muted-foreground">{label}</p>
              <p className={cn('text-2xl font-bold tabular-nums lg:text-3xl', tone)}>{loadingRecords ? '–' : n}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {currentHoliday && (
        <div className="rounded-xl border border-primary/30 bg-primary/10 p-4 flex items-center gap-3">
          <span className="text-2xl">🎉</span>
          <div>
            <p className="font-semibold text-primary">Día Feriado: {currentHoliday.nombre}</p>
            <p className="text-sm text-primary/80">No se requiere asistencia. No se registran faltas ni se descuenta bono de puntualidad.</p>
          </div>
        </div>
      )}

      <Card className="overflow-hidden rounded-xl shadow-elev-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2">
            <Users className="h-5 w-5" />
            Registros del día
          </CardTitle>
          <CardDescription><span className="tabular-nums">{employeeList.length}</span> empleados con registros</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          {loadingRecords ? (
            <div className="p-4"><PageSkeleton rows={4} /></div>
          ) : recordsError ? (
            <ErrorState message="No se pudo cargar la asistencia de esta fecha." onRetry={() => fetchRecords()} />
          ) : employeeList.length === 0 ? (
            <EmptyState icon={Users} text="Sin registros para esta fecha" />
          ) : (
            <ul className="divide-y divide-border border-t border-border">
              {employeeList.map(([empId, emp]) => {
                const st = statusOf(emp);
                return (
                <li key={empId}>
                  <button type="button" onClick={() => setQuickId(empId)}
                    className="flex min-h-16 w-full min-w-0 items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
                    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-secondary-foreground">{emp.nombre.charAt(0).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-foreground">{emp.nombre}</span>
                      <span className="block text-xs text-muted-foreground tabular-nums">
                        {emp.ausencia ? 'Ausencia' : <>{emp.entrada ? format(new Date(emp.entrada.recorded_at), 'HH:mm') : '--:--'} – {emp.salida ? format(new Date(emp.salida.recorded_at), 'HH:mm') : '--:--'}</>}
                        {emp.horaProgramada && <> · programada {emp.horaProgramada}</>}
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <StatusIndicator tone={st.tone}>{st.label}</StatusIndicator>
                      {emp.salida?.is_early_departure && <Badge variant="info" className="text-[10px] px-1.5 h-4">Temprano</Badge>}
                    </span>
                  </button>
                </li>
              ); })}
            </ul>
          )}
        </CardContent>
      </Card>

      <QuickSheet open={!!quick} onClose={() => setQuickId(null)} title={quick?.nombre || ''}
        description={<span className="capitalize">{format(selectedDate, "EEEE d 'de' MMMM", { locale: es })}</span>}>
        {quick && quickId && <>
          <QuickDetails items={[
            ['Estado', <StatusIndicator tone={statusOf(quick).tone}>{statusOf(quick).label}</StatusIndicator>],
            ['Horario programado', quick.horaProgramada || 'Sin horario'],
            ['Entrada', <span className="tabular-nums">{quick.entrada ? <>{format(new Date(quick.entrada.recorded_at), 'HH:mm')}{quick.entrada.verified ? ' · verificada' : ''}{quick.entrada.is_late ? ' · tarde' : ''}</> : '--:--'}</span>],
            ['Salida', <span className="tabular-nums">{quick.salida ? <>{format(new Date(quick.salida.recorded_at), 'HH:mm')}{quick.salida.verified ? ' · verificada' : ''}{quick.salida.is_early_departure ? ' · temprano' : ''}</> : '--:--'}</span>],
            ['Registros del día', <span className="tabular-nums">{records.filter(r => r.employee_id === quickId).length}</span>],
          ]} />
          <div className="mt-6 flex flex-col gap-3">
            {!quick.ausencia && (quick.entrada || quick.salida) && (
              <Button className="min-h-11 rounded-lg" onClick={() => { const t = { empId: quickId, nombre: quick.nombre, entrada: quick.entrada, salida: quick.salida }; setQuickId(null); setEditTarget(t); }}>
                <Pencil className="mr-1 h-4 w-4" />Editar registros
              </Button>
            )}
            <Button variant="outline" className="min-h-11 rounded-lg text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { const t = { empId: quickId, nombre: quick.nombre }; setQuickId(null); setDeleteTarget(t); }}>
              <Trash2 className="mr-1 h-4 w-4" />Eliminar registros del día
            </Button>
          </div>
        </>}
      </QuickSheet>

      <MissingAttendanceCard
        selectedDate={selectedDate}
        selectedSucursal={selectedSucursal}
        employeeIdsWithRecords={employeeIdsWithRecords}
        onRegisterManual={(empId, _empName, sucursalName) => openManualDialog(empId, sucursalName)}
      />

      <ScheduleChart />
        </TabsContent>

        <TabsContent value="reporte" className="mt-4">
          <AbsenceReport />
        </TabsContent>
      </Tabs>



      <DeleteConfirmationDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Eliminar registros de asistencia"
        description={`¿Estás seguro de eliminar los registros de asistencia de ${deleteTarget?.nombre || ''} para este día?`}
        onConfirm={handleDeleteRecords}
        loading={deleting}
      />
      <AttendanceEditDialog
        open={!!editTarget}
        onOpenChange={(open) => !open && setEditTarget(null)}
        employeeName={editTarget?.nombre || ''}
        employeeId={editTarget?.empId || ''}
        entrada={editTarget?.entrada}
        salida={editTarget?.salida}
        selectedDate={selectedDate}
        onSaved={fetchRecords}
      />

      <Dialog open={manualOpen} onOpenChange={setManualOpen}>
        <DialogContent className="sm:max-w-md rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Registrar asistencia manualmente</DialogTitle>
            <DialogDescription>
              Registra entrada o salida para un empleado en la fecha seleccionada ({format(selectedDate, "d 'de' MMMM", { locale: es })})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <EmployeeSearchSelect
              employees={allEmployees}
              value={manualEmpId}
              onValueChange={setManualEmpId}
              label="Empleado"
              placeholder="Buscar empleado..."
            />

            <div>
              <Label className="text-sm">Tipo de registro</Label>
              <Select value={manualType} onValueChange={setManualType}>
                <SelectTrigger className="mt-1.5 admin-touch admin-field">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">
                  <SelectItem value="entrada">
                    <span className="flex items-center gap-2"><LogIn className="h-4 w-4" /> Entrada</span>
                  </SelectItem>
                  <SelectItem value="salida">
                    <span className="flex items-center gap-2"><LogOut className="h-4 w-4" /> Salida</span>
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label className="text-sm">Hora</Label>
              <Input
                type="time"
                value={manualTime}
                onChange={(e) => setManualTime(e.target.value)}
                className="mt-1.5 admin-field"
              />
            </div>

            <div>
              <Label className="text-sm">Sucursal</Label>
              <Select value={manualSucursal} onValueChange={setManualSucursal}>
                <SelectTrigger className="mt-1.5 admin-touch admin-field">
                  <SelectValue placeholder="Seleccionar sucursal" />
                </SelectTrigger>
                <SelectContent className="rounded-xl shadow-elev-lg">
                  {sucursales.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.nombre}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <DialogFooter>
            <Button className="admin-touch rounded-lg" variant="outline" onClick={() => setManualOpen(false)}>Cancelar</Button>
            <Button className="admin-touch rounded-lg" onClick={handleManualSubmit} disabled={submitting || !manualEmpId || !manualSucursal}>
              {submitting ? 'Registrando...' : 'Registrar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default AttendanceAdmin;
