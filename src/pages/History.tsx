import { SalaryItem, SalaryRow, VacationItem, VacationRow } from '@/components/history/HistoryRows';
import { useStableCallback } from '@/hooks/useStableCallback';
import { salaryDiff, estadoTone, estadoLabel, vacationStatus, vacationRange } from '@/lib/historyView';
import { EmptyState } from '@/components/admin/EmptyState';
import { ErrorState } from '@/components/admin/ErrorState';
import { PageHeader } from '@/components/admin/PageHeader';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { QuickSheet, QuickDetails, FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import EmployerPayments from '@/pages/EmployerPayments';
import HistoryPayments from '@/components/history/HistoryPayments';
import HistoryPagination from '@/components/history/HistoryPagination';
import { TableSkeleton } from '@/components/skeletons/CommonSkeletons';
import { HISTORY_PAGE_SIZE, historySection, periodLabel, historyMoney, historyDate, collectHistoryRows } from '@/lib/historyView';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { DollarSign, TrendingUp, Info, Plane, Calendar as CalendarIcon, CheckCircle, XCircle, Pencil, UserMinus, Trash2, Eye } from 'lucide-react';
import { PayrollDetailDialog } from '@/components/PayrollDetailDialog';
import { SalaryAdjustmentDialog } from '@/components/SalaryAdjustmentDialog';
import { SalaryAdjustmentDetailDialog } from '@/components/SalaryAdjustmentDetailDialog';
import { ApprovalStatusBadge } from '@/components/ApprovalStatusBadge';
import { ApprovalDialog } from '@/components/ApprovalDialog';
import { DeleteConfirmationDialog } from '@/components/DeleteConfirmationDialog';
import { SalaryAdjustmentEditDialog } from '@/components/SalaryAdjustmentEditDialog';
import LiquidacionesList from '@/components/LiquidacionesList';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import HistoryEmployeeFilter from '@/components/history/HistoryEmployeeFilter';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { format } from 'date-fns';
import { cn } from '@/lib/utils';
import { useAuth } from '@/contexts/AuthContext';
import { toast } from 'sonner';
import { printPayrollReceipts } from '@/lib/generatePayrollReceipts';
import { fetchEmployerContributions } from '@/lib/employerContributions';
import { buildReceiptMaps } from '@/lib/payrollReceiptBuilder';
import { logoClaroUrl } from '@/lib/empresa';
import { Printer } from 'lucide-react';

interface PayrollHistory {
  id: string;
  periodo: string;
  fecha_pago: string;
  total_pagar: number;
  pagado: boolean;
  pagado_por: string | null;
  pagado_por_email: string | null;
  employees: {
    nombre: string;
    apellido: string;
    sucursal?: string;
  };
  [key: string]: any;
}

interface SalaryHistory {
  id: string;
  fecha: string;
  created_at: string | null;
  salario_anterior: number;
  salario_nuevo: number;
  motivo: string;
  aprobado_por: string | null;
  aprobado_por_id: string | null;
  aprobado_at: string | null;
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  rechazado_motivo: string | null;
  employee_id: string;
  bono_puntualidad_anterior: number;
  bono_productividad_anterior: number;
  bono_ventas_anterior: boolean;
  bono_ventas_porcentaje_anterior: number;
  bono_puntualidad_nuevo: number;
  bono_productividad_nuevo: number;
  bono_ventas_nuevo: boolean;
  bono_ventas_porcentaje_nuevo: number;
  employees: {
    nombre: string;
    apellido: string;
  };
}

interface VacationHistory {
  id: string;
  employee_id: string;
  fecha_inicio: string;
  fecha_fin: string;
  dias: number;
  pagadas: boolean;
  comentarios: string;
  estado: 'pendiente' | 'aprobado' | 'rechazado';
  aprobado_por: string | null;
  aprobado_at: string | null;
  rechazado_motivo: string | null;
  employees: {
    nombre: string;
    apellido: string;
    puesto: string;
    sucursal: string;
    salario_mensual: number;
  };
}

interface EmployeeFilter {
  id: string;
  nombre: string;
  apellido: string;
}

const History = () => {
  const { user, isAdmin } = useAuth();
  const [params, setParams] = useSearchParams();
  const activeTab = historySection(params.get('section'));
  const selectedEmployeeId = params.get('employee') || 'all';
  const receiptPeriod = params.get('period') || '';
  const statusFilter = params.get(`${activeTab}_status`) || 'all';
  const startValue = params.get(`${activeTab}_from`) || '';
  const endValue = params.get(`${activeTab}_to`) || '';
  const fechaInicio = startValue ? new Date(`${startValue}T12:00:00`) : undefined;
  const fechaFin = endValue ? new Date(`${endValue}T12:00:00`) : undefined;
  const page = Math.max(0, Number(params.get(`${activeTab}_page`)) || 0);
  const updateParams = (values: Record<string, string | undefined>, reset = true) => {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      Object.entries(values).forEach(([key, value]) => { if (value) next.set(key, value); else next.delete(key); });
      if (reset) ['payroll', 'salary', 'vacations', 'liquidaciones'].forEach(section => next.delete(`${section}_page`));
      return next;
    });
  };
  const setSelectedEmployeeId = (value: string) => updateParams({ employee: value === 'all' ? undefined : value });
  const setReceiptPeriod = (value: string) => updateParams({ period: value });
  const setStatusFilter = (value: string) => updateParams({ [`${activeTab}_status`]: value === 'all' ? undefined : value });
  const setFechaInicio = (value: Date | undefined) => updateParams({ [`${activeTab}_from`]: value ? format(value, 'yyyy-MM-dd') : undefined });
  const setFechaFin = (value: Date | undefined) => updateParams({ [`${activeTab}_to`]: value ? format(value, 'yyyy-MM-dd') : undefined });
  const setPage = (value: number) => updateParams({ [`${activeTab}_page`]: String(value) }, false);
  const [printingKey, setPrintingKey] = useState<string | null>(null);

  const [detailPayroll, setDetailPayroll] = useState<PayrollHistory | null>(null);
  // Solo presentación: ficha rápida y orden de la página ya cargada.
  const [sheet, setSheet] = useState<{ kind: 'payment'; item: PayrollHistory } | { kind: 'salary'; item: SalaryHistory } | { kind: 'vacation'; item: VacationHistory } | null>(null);
  const [salarySort, setSalarySort] = useState<SortState<'empleado' | 'fecha' | 'anterior' | 'nuevo' | 'diferencia' | 'estado'>>({ key: 'fecha', direction: 'desc' });
  const [vacationSort, setVacationSort] = useState<SortState<'empleado' | 'sucursal' | 'inicio' | 'dias' | 'estado'>>({ key: 'inicio', direction: 'desc' });


  const [pendingLiquidaciones, setPendingLiquidaciones] = useState(0);
  const [pendingSalary, setPendingSalary] = useState(0);
  const [pendingVacations, setPendingVacations] = useState(0);

  const [approvalLoading, setApprovalLoading] = useState(false);

  // Filtros
  const [employees, setEmployees] = useState<EmployeeFilter[]>([]);





  // Detalle de ajuste
  const [selectedAdjustment, setSelectedAdjustment] = useState<SalaryHistory | null>(null);
  const [detailDialogOpen, setDetailDialogOpen] = useState(false);

  // Aprobación
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false);
  const [approvalType, setApprovalType] = useState<'salary' | 'vacation'>('salary');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [selectedItemData, setSelectedItemData] = useState<SalaryHistory | VacationHistory | null>(null);

  // Edición de ajuste salarial
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [adjustmentToEdit, setAdjustmentToEdit] = useState<SalaryHistory | null>(null);

  // Eliminación de vacaciones
  const [deleteVacationDialogOpen, setDeleteVacationDialogOpen] = useState(false);
  const [vacationToDelete, setVacationToDelete] = useState<VacationHistory | null>(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  useEffect(() => { loadEmployees(); loadPendingLiquidaciones(); }, []);

  const payrollSelect = `*, employees(nombre, apellido, puesto, rfc, sucursal, tipo_contratacion, bono_puntualidad, bono_productividad, asistencia_requerida)`;
  const periodsQuery = useQuery({
    queryKey: ['history-periods'],
    staleTime: 5 * 60_000,
    queryFn: async () => {
      // Función ligera en BD: devuelve los períodos pagados distintos
      // sin recorrer todos los recibos.
      const { data, error } = await supabase.rpc('get_paid_payroll_periods');
      if (error) throw error;
      return (data ?? []).map((row: { periodo: string }) => row.periodo);
    },
  });
  const payrollPeriods = periodsQuery.data ?? [];
  useEffect(() => {
    if (!receiptPeriod && payrollPeriods[0]) setParams(previous => { const next = new URLSearchParams(previous); next.set('period', payrollPeriods[0]); return next; }, { replace: true });
  }, [receiptPeriod, payrollPeriods[0]]);

  const paymentQuery = () => {
    let query = supabase.from('payroll').select(payrollSelect, { count: 'exact' }).eq('pagado', true);
    if (selectedEmployeeId !== 'all') query = query.eq('employee_id', selectedEmployeeId);
    if (receiptPeriod && receiptPeriod !== 'all') query = query.eq('periodo', receiptPeriod);
    return query.order('periodo', { ascending: false }).order('fecha_pago', { ascending: false }).order('id');
  };
  const results = useQuery({
    queryKey: ['history-records', activeTab, selectedEmployeeId, activeTab === 'payroll' ? receiptPeriod : statusFilter, startValue, endValue, page],
    enabled: activeTab !== 'liquidaciones' && activeTab !== 'patronales' && (activeTab !== 'payroll' || !!receiptPeriod || (periodsQuery.isSuccess && payrollPeriods.length === 0)),
    queryFn: async () => {
      const from = page * HISTORY_PAGE_SIZE;
      if (activeTab === 'payroll') {
        const { data, count, error } = await paymentQuery().range(from, from + HISTORY_PAGE_SIZE - 1);
        if (error) throw error;
        const rows = (data ?? []) as unknown as PayrollHistory[];
        const ids = Array.from(new Set(rows.map(row => row.pagado_por).filter((id): id is string => !!id)));
        const entries = await Promise.all(ids.map(async id => { const { data } = await supabase.rpc('get_user_email', { _user_id: id }); return [id, data] as const; }));
        const emails = new Map(entries);
        return { rows: rows.map(row => ({ ...row, pagado_por_email: row.pagado_por ? emails.get(row.pagado_por) ?? null : null })), count: count ?? 0 };
      }
      if (activeTab === 'salary') {
        let query = supabase.from('salary_history').select('*, employees(nombre, apellido)', { count: 'exact' });
        if (selectedEmployeeId !== 'all') query = query.eq('employee_id', selectedEmployeeId);
        if (statusFilter !== 'all') query = query.eq('estado', statusFilter);
        if (startValue) query = query.gte('fecha', startValue);
        if (endValue) query = query.lte('fecha', endValue);
        const { data, count, error } = await query.order('fecha', { ascending: false }).order('id').range(from, from + HISTORY_PAGE_SIZE - 1);
        if (error) throw error;
        return { rows: data ?? [], count: count ?? 0 };
      }
      let query = supabase.from('vacations').select('*, employees(nombre, apellido, puesto, sucursal, salario_mensual)', { count: 'exact' });
      if (selectedEmployeeId !== 'all') query = query.eq('employee_id', selectedEmployeeId);
      if (statusFilter !== 'all') query = query.eq('estado', statusFilter);
      if (startValue) query = query.gte('fecha_inicio', startValue);
      if (endValue) query = query.lte('fecha_inicio', endValue);
      const { data, count, error } = await query.order('fecha_inicio', { ascending: false }).order('id').range(from, from + HISTORY_PAGE_SIZE - 1);
      if (error) throw error;
      return { rows: data ?? [], count: count ?? 0 };
    },
  });
  const summaryQuery = useQuery({
    queryKey: ['history-payment-summary', selectedEmployeeId, receiptPeriod],
    enabled: activeTab === 'payroll' && !!receiptPeriod,
    queryFn: async ({ signal }) => {
      const rows = await collectHistoryRows<{ total_pagar: number }>((from, to) => {
        let query = supabase.from('payroll').select('total_pagar').eq('pagado', true);
        if (selectedEmployeeId !== 'all') query = query.eq('employee_id', selectedEmployeeId);
        if (receiptPeriod !== 'all') query = query.eq('periodo', receiptPeriod);
        return query.order('id').range(from, to).abortSignal(signal);
      });
      return { count: rows.length, total: rows.reduce((sum, row) => sum + Number(row.total_pagar || 0), 0) };
    },
  });
  const payrollHistory = activeTab === 'payroll' ? (results.data?.rows ?? []) as PayrollHistory[] : [];
  const salaryHistory = activeTab === 'salary' ? (results.data?.rows ?? []) as SalaryHistory[] : [];
  const vacationHistory = activeTab === 'vacations' ? (results.data?.rows ?? []) as VacationHistory[] : [];
  const loading = activeTab !== 'liquidaciones' && activeTab !== 'patronales' && (results.isLoading || (activeTab === 'payroll' && periodsQuery.isLoading));
  const filtered = selectedEmployeeId !== 'all' || statusFilter !== 'all' || !!startValue || !!endValue;
  const loadHistory = () => { if (activeTab !== 'liquidaciones') void results.refetch(); if (activeTab === 'payroll') void summaryQuery.refetch(); void loadPendingLiquidaciones(); };

  // Identidades fijas para que las filas memoizadas no se vuelvan a dibujar al filtrar o abrir un detalle.
  const openPayment = useCallback((item: PayrollHistory) => setSheet({ kind: 'payment', item }), []);
  const openSalary = useCallback((item: SalaryHistory) => setSheet({ kind: 'salary', item }), []);
  const openVacation = useCallback((item: VacationHistory) => setSheet({ kind: 'vacation', item }), []);
  const printOne = useStableCallback((payment: PayrollHistory) => handlePrintReceipts([payment]));
  const bySort = <T,>(rows: T[], sort: SortState<string>, get: (r: T) => unknown) => [...rows].sort((a, b) => compareValues(get(a), get(b)) * (sort.direction === 'asc' ? 1 : -1));
  const sortedSalary = bySort(salaryHistory, salarySort, c => ({ empleado: `${c.employees.nombre} ${c.employees.apellido}`, fecha: c.fecha, anterior: salaryDiff(c).totalAnterior, nuevo: salaryDiff(c).totalNuevo, diferencia: salaryDiff(c).diferencia, estado: c.estado })[salarySort.key]);
  const sortedVacations = bySort(vacationHistory, vacationSort, v => ({ empleado: `${v.employees.nombre} ${v.employees.apellido}`, sucursal: v.employees.sucursal, inicio: v.fecha_inicio, dias: v.dias, estado: v.estado })[vacationSort.key]);
  const recentPeriods = payrollPeriods.slice(0, 6);
  const olderPeriods = payrollPeriods.slice(6);

  const loadEmployees = async () => {
    try {
      const { data, error } = await supabase
        .from('employees')
        .select('id, nombre, apellido')
        .eq('activo', true)
        .order('nombre');

      if (error) throw error;
      setEmployees(data || []);
    } catch (error) {
      console.error('Error loading employees:', error);
    }
  };

  const loadPendingLiquidaciones = async () => {
    try {
      const [liquidaciones, salary, vacations] = await Promise.all([
        supabase.from('liquidaciones').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabase.from('salary_history').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
        supabase.from('vacations').select('id', { count: 'exact', head: true }).eq('estado', 'pendiente'),
      ]);
      if (liquidaciones.error || salary.error || vacations.error) throw liquidaciones.error || salary.error || vacations.error;
      setPendingLiquidaciones(liquidaciones.count || 0);
      setPendingSalary(salary.count || 0);
      setPendingVacations(vacations.count || 0);
    } catch (error) {
      console.error('Error loading pending liquidaciones:', error);
    }
  };

  const clearFilters = () => updateParams({ employee: undefined, [`${activeTab}_status`]: undefined, [`${activeTab}_from`]: undefined, [`${activeTab}_to`]: undefined });

  const handleShowDetail = (adjustment: SalaryHistory) => {
    setSelectedAdjustment(adjustment);
    setDetailDialogOpen(true);
  };

  const openApprovalDialog = (type: 'salary' | 'vacation', id: string, item: SalaryHistory | VacationHistory) => {
    setApprovalType(type);
    setSelectedItemId(id);
    setSelectedItemData(item);
    setApprovalDialogOpen(true);
  };

  const handleApproveSalary = async () => {
    if (!user || !selectedItemData) return;
    setApprovalLoading(true);

    try {
      const salaryItem = selectedItemData as SalaryHistory;

      // 1. Actualizar estado del ajuste salarial
      const { error: updateError } = await supabase
        .from('salary_history')
        .update({
          estado: 'aprobado',
          aprobado_por: user.email,
          aprobado_por_id: user.id,
          aprobado_at: new Date().toISOString(),
        })
        .eq('id', selectedItemId);

      if (updateError) throw updateError;

      // 2. Aplicar cambios al empleado
      const { error: empError } = await supabase
        .from('employees')
        .update({
          salario_mensual: salaryItem.salario_nuevo,
          bono_puntualidad: salaryItem.bono_puntualidad_nuevo || 0,
          bono_productividad: salaryItem.bono_productividad_nuevo || 0,
          bono_ventas: salaryItem.bono_ventas_nuevo,
          bono_ventas_porcentaje: salaryItem.bono_ventas_porcentaje_nuevo || 0,
        })
        .eq('id', salaryItem.employee_id);

      if (empError) throw empError;

      // 3. Actualizar nóminas futuras
      await supabase.functions.invoke('update-payroll-after-change', {
        body: {
          changeType: 'salary_adjustment',
          employeeId: salaryItem.employee_id,
          changeDate: salaryItem.fecha,
          salaryHistoryId: selectedItemId,
        }
      });

      toast.success('Ajuste salarial aprobado y aplicado');
      loadHistory();
    } catch (error) {
      console.error('Error approving salary adjustment:', error);
      toast.error('Error al aprobar el ajuste salarial');
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleRejectSalary = async (motivo: string) => {
    if (!user) return;
    setApprovalLoading(true);

    try {
      const { error } = await supabase
        .from('salary_history')
        .update({
          estado: 'rechazado',
          rechazado_motivo: motivo,
          aprobado_por: user.email,
          aprobado_por_id: user.id,
          aprobado_at: new Date().toISOString(),
        })
        .eq('id', selectedItemId);

      if (error) throw error;

      toast.success('Ajuste salarial rechazado');
      loadHistory();
    } catch (error) {
      console.error('Error rejecting salary adjustment:', error);
      toast.error('Error al rechazar el ajuste salarial');
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleApproveVacation = async () => {
    if (!user || !selectedItemData) return;
    setApprovalLoading(true);

    try {
      const vacationItem = selectedItemData as VacationHistory;

      // 1. Actualizar estado de las vacaciones
      const { error: updateError } = await supabase
        .from('vacations')
        .update({
          estado: 'aprobado',
          aprobado_por: user.id,
          aprobado_at: new Date().toISOString(),
        })
        .eq('id', selectedItemId);

      if (updateError) throw updateError;

      // 2. Crear bono de prima vacacional (25% del salario diario × días de vacaciones)
      const salarioDiario = vacationItem.employees.salario_mensual / 30;
      const primaVacacional = Math.round(salarioDiario * vacationItem.dias * 0.25);

      if (primaVacacional > 0) {
        const bonoFecha = vacationItem.fecha_inicio;

        const { error: bonusError } = await supabase.from('bonuses').insert({
          employee_id: vacationItem.employee_id,
          monto: primaVacacional,
          concepto: `[VACACIONES] Prima vacacional (${vacationItem.dias} días)`,
          fecha: bonoFecha,
          aplicado: false,
          created_by: user.id,
        });

        if (bonusError) {
          console.error('Error creating prima vacacional bonus:', bonusError);
        } else {
          // Trigger payroll recalculation
          await supabase.functions.invoke('update-payroll-after-change', {
            body: {
              changeType: 'bonus',
              employeeId: vacationItem.employee_id,
              changeDate: bonoFecha,
            },
          });
        }
      }

      toast.success('Vacaciones aprobadas — prima vacacional agregada a nómina');
      loadHistory();
    } catch (error) {
      console.error('Error approving vacation:', error);
      toast.error('Error al aprobar las vacaciones');
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleRejectVacation = async (motivo: string) => {
    if (!user) return;
    setApprovalLoading(true);

    try {
      const { error } = await supabase
        .from('vacations')
        .update({
          estado: 'rechazado',
          rechazado_motivo: motivo,
          aprobado_por: user.id,
          aprobado_at: new Date().toISOString(),
        })
        .eq('id', selectedItemId);

      if (error) throw error;

      toast.success('Vacaciones rechazadas');
      loadHistory();
    } catch (error) {
      console.error('Error rejecting vacation:', error);
      toast.error('Error al rechazar las vacaciones');
    } finally {
      setApprovalLoading(false);
    }
  };

  const handleDeleteVacation = async () => {
    if (!vacationToDelete) return;
    setDeleteLoading(true);

    try {
      const { error } = await supabase
        .from('vacations')
        .delete()
        .eq('id', vacationToDelete.id);

      if (error) throw error;

      toast.success('Registro de vacaciones eliminado');
      setDeleteVacationDialogOpen(false);
      setVacationToDelete(null);
      loadHistory();
    } catch (error) {
      console.error('Error deleting vacation:', error);
      toast.error('Error al eliminar el registro de vacaciones');
    } finally {
      setDeleteLoading(false);
    }
  };

  // ── Recibos de nómina de quincenas pasadas ──────────────────────────────


  const buildExcludedMap = (items: PayrollHistory[]) => {
    const map: Record<string, any> = {};
    items.forEach(i => {
      map[i.employee_id] = {
        puntualidad: !i.bono_puntualidad_excluido,
        productividad: !i.bono_productividad_excluido,
        puntualidadPct: i.bono_puntualidad_descuento_pct ?? 100,
        productividadPct: i.bono_productividad_descuento_pct ?? 100,
        puntualidadComentario: i.bono_puntualidad_comentario ?? undefined,
        productividadComentario: i.bono_productividad_comentario ?? undefined,
      };
    });
    return map;
  };

  const handlePrintReceipts = async (items: PayrollHistory[]) => {
    if (items.length === 0) return;
    setPrintingKey(items.length === 1 ? items[0].id : items[0].periodo);
    try {
      const { novedadesMap, incidentsMap } = await buildReceiptMaps(items as any, items[0].periodo);
      const contributionsMap = await fetchEmployerContributions(items[0].periodo).catch(() => ({}));
      await printPayrollReceipts(
        items as any,
        (item: any) => Number(item.total_pagar) || 0,
        items[0].periodo,
        logoClaroUrl(),
        buildExcludedMap(items),
        novedadesMap,
        incidentsMap,
        true,
        contributionsMap,
      );
    } catch (e: any) {
      toast.error('No se pudo generar el recibo', { description: e?.message });
    } finally {
      setPrintingKey(null);
    }
  };



  return (
    <div className="space-y-4">
      {/* Header */}
      <PageHeader title={<>Historial</>} description={<>Pagos y recibos, ajustes salariales, vacaciones, bajas de empleados y pagos patronales</>} />

      {activeTab !== 'patronales' && <div className="flex flex-col sm:flex-row sm:items-end gap-3 border-b border-border pb-4">
        <div className="w-full lg:max-w-sm space-y-2"><p className="text-xs font-medium text-muted-foreground">Empleado</p>
          <HistoryEmployeeFilter employees={employees} value={selectedEmployeeId} onChange={setSelectedEmployeeId} />
        </div>
        {filtered && <div className="flex flex-wrap items-center gap-2"><Badge variant="secondary">{selectedEmployeeId === 'all' ? 'Filtros activos' : employees.find(employee => employee.id === selectedEmployeeId)?.nombre || 'Empleado seleccionado'}</Badge><Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={clearFilters}>Limpiar filtros</Button></div>}
      </div>}
      <Tabs value={activeTab} onValueChange={value => updateParams({ section: value }, false)} className="space-y-4">
        <TabsList className="-mx-4 flex h-auto w-[calc(100%+2rem)] justify-start gap-1 overflow-x-auto rounded-none border-b border-border bg-transparent px-4 pb-1 lg:mx-0 lg:w-full lg:px-0">
          <TabsTrigger value="payroll" className="shrink-0 rounded-lg text-sm min-h-11">Pagos y recibos</TabsTrigger>
          <TabsTrigger value="salary" className="relative shrink-0 rounded-lg text-sm min-h-11">
            Ajustes salariales
            {pendingSalary > 0 && isAdmin && (
              <Badge variant="destructive" className="ml-1 sm:ml-2 h-4 w-4 sm:h-5 sm:w-5 p-0 flex items-center justify-center text-[10px] sm:text-xs">
                {pendingSalary}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="vacations" className="relative shrink-0 rounded-lg text-sm min-h-11">
            Vacaciones
            {pendingVacations > 0 && isAdmin && (
              <Badge variant="destructive" className="ml-1 sm:ml-2 h-4 w-4 sm:h-5 sm:w-5 p-0 flex items-center justify-center text-[10px] sm:text-xs">
                {pendingVacations}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="liquidaciones" className="relative shrink-0 rounded-lg text-sm min-h-11">
            Bajas de Empleados
            {pendingLiquidaciones > 0 && isAdmin && (
              <Badge variant="destructive" className="ml-1 sm:ml-2 h-4 w-4 sm:h-5 sm:w-5 p-0 flex items-center justify-center text-[10px] sm:text-xs">
                {pendingLiquidaciones}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="patronales" className="shrink-0 rounded-lg text-sm min-h-11">Pagos patronales</TabsTrigger>
        </TabsList>

        {activeTab !== 'payroll' && activeTab !== 'liquidaciones' && activeTab !== 'patronales' && <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center">
          <FilterChips<string> label="Estado" value={statusFilter} onChange={setStatusFilter} options={[{ value: 'all', label: 'Todos' }, { value: 'pendiente', label: 'Pendientes' }, { value: 'aprobado', label: 'Aprobados' }, { value: 'rechazado', label: 'Rechazados' }]} />
          <div className="flex gap-2">{([{ label: 'Desde', date: fechaInicio, onSelect: setFechaInicio }, { label: 'Hasta', date: fechaFin, onSelect: setFechaFin }]).map(filter => <Popover key={filter.label}><PopoverTrigger asChild><Button variant="outline" className="gap-2 font-normal admin-touch"><CalendarIcon className="h-4 w-4" />{filter.date ? `${filter.label}: ${format(filter.date, 'dd/MM/yy')}` : filter.label}</Button></PopoverTrigger><PopoverContent className="w-auto p-0 rounded-xl shadow-elev-lg" align="start"><Calendar mode="single" selected={filter.date} onSelect={filter.onSelect} initialFocus /></PopoverContent></Popover>)}</div>
        </div>}
        {activeTab !== 'liquidaciones' && activeTab !== 'patronales' && (results.isError || (activeTab === 'payroll' && periodsQuery.isError)) && <ErrorState message={<>No se pudo cargar el historial.</>} onRetry={() => { void results.refetch(); void periodsQuery.refetch(); }} />}
        {loading && activeTab !== 'payroll' && <TableSkeleton rows={5} />}
        <TabsContent value="payroll" className="space-y-5">
          <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="min-w-0 space-y-2"><p className="text-xs font-medium text-muted-foreground">Quincena pagada</p>
              <FilterChips<string> label="Quincena pagada" value={recentPeriods.includes(receiptPeriod) || receiptPeriod === 'all' ? receiptPeriod : ''} onChange={setReceiptPeriod} options={[...(selectedEmployeeId !== 'all' || receiptPeriod === 'all' ? [{ value: 'all', label: 'Todas' }] : []), ...recentPeriods.map(period => ({ value: period, label: periodLabel(period) }))]} />
              {olderPeriods.length > 0 && <Select value={olderPeriods.includes(receiptPeriod) ? receiptPeriod : ''} onValueChange={setReceiptPeriod}><SelectTrigger aria-label="Quincenas anteriores" className="admin-field h-11 w-full rounded-lg text-base lg:h-9 lg:w-64 lg:text-sm"><SelectValue placeholder="Quincenas anteriores…" /></SelectTrigger><SelectContent className="rounded-xl shadow-elev-lg">{olderPeriods.map(period => <SelectItem key={period} value={period}>{periodLabel(period)}</SelectItem>)}</SelectContent></Select>}
            </div>
            <Button variant="outline" className="admin-touch w-full shrink-0 gap-2 rounded-lg lg:w-auto" disabled={!receiptPeriod || receiptPeriod === 'all' || printingKey !== null || !summaryQuery.data?.count} onClick={async () => {
              setPrintingKey(receiptPeriod);
              try { const rows = await collectHistoryRows<PayrollHistory>((from, to) => paymentQuery().range(from, to) as any); await handlePrintReceipts(rows); }
              catch { toast.error('No se pudieron cargar todos los recibos'); }
              finally { setPrintingKey(null); }
            }}><Printer className="h-4 w-4" />{printingKey ? 'Preparando recibos…' : selectedEmployeeId === 'all' ? 'Imprimir quincena completa' : 'Imprimir recibo del empleado'}</Button>
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4 border-y border-border bg-primary/[0.04] px-4 py-5">
            <div className="min-w-0"><p className="text-xs text-muted-foreground mb-1">{selectedEmployeeId === 'all' ? 'Total pagado' : 'Total pagado · empleado seleccionado'}</p><p className="text-2xl font-bold tabular-nums">{summaryQuery.isLoading ? '…' : summaryQuery.isError ? '—' : historyMoney(summaryQuery.data?.total ?? 0)}</p>{summaryQuery.isError && <Button className="admin-touch rounded-lg" variant="ghost" size="sm" onClick={() => void summaryQuery.refetch()}>Reintentar resumen</Button>}</div>
            <div className="text-sm sm:text-right"><p className="font-medium">{receiptPeriod === 'all' ? 'Todas las quincenas' : periodLabel(receiptPeriod)}</p><p className="text-xs text-muted-foreground mt-1">{summaryQuery.data?.count ?? 0} pagos registrados</p></div>
          </div>
          {loading && <TableSkeleton rows={5} />}
          {!loading && !results.isError && <HistoryPayments<PayrollHistory> payments={payrollHistory} grouped={receiptPeriod === 'all'} printing={printingKey} onDetail={setDetailPayroll} onPrint={printOne} onOpen={openPayment} />}
          {!loading && !results.isError && payrollHistory.length === 0 && <EmptyState icon={DollarSign} text={<>{filtered ? 'No hay pagos con estos filtros' : 'No hay pagos registrados en esta quincena'}</>} action={<>{filtered && <Button className="admin-touch rounded-lg" variant="ghost" onClick={clearFilters}>Limpiar filtros</Button>}</>} />}
        </TabsContent>

        <TabsContent value="salary" className="space-y-2">
          {salaryHistory.length > 0 && <>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">{salaryHistory.map(change => <SalaryItem key={change.id} item={change} onOpen={openSalary} />)}</ul>
            <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block"><table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40"><tr>
                <SortHeader sort={salarySort} sortKey="empleado" onSort={k => setSalarySort(x => toggleSort(x, k))} className="pl-4">Empleado</SortHeader>
                <SortHeader sort={salarySort} sortKey="fecha" onSort={k => setSalarySort(x => toggleSort(x, k))}>Fecha</SortHeader>
                <SortHeader sort={salarySort} sortKey="anterior" onSort={k => setSalarySort(x => toggleSort(x, k))} className="text-right">Anterior</SortHeader>
                <SortHeader sort={salarySort} sortKey="nuevo" onSort={k => setSalarySort(x => toggleSort(x, k))} className="text-right">Nuevo</SortHeader>
                <SortHeader sort={salarySort} sortKey="diferencia" onSort={k => setSalarySort(x => toggleSort(x, k))} className="text-right">Diferencia</SortHeader>
                <SortHeader sort={salarySort} sortKey="estado" onSort={k => setSalarySort(x => toggleSort(x, k))}>Estado</SortHeader>
              </tr></thead>
              <tbody className="divide-y divide-border">{sortedSalary.map(change => <SalaryRow key={change.id} item={change} onOpen={openSalary} />)}</tbody>
            </table></div>
          </>}
          {!loading && !results.isError && salaryHistory.length === 0 && (
            <EmptyState icon={TrendingUp} text={<>{filtered ? 'No hay ajustes con estos filtros' : 'No hay ajustes salariales'}</>} action={<>{filtered && <Button className="admin-touch rounded-lg" variant="ghost" onClick={clearFilters}>Limpiar filtros</Button>}</>} />
          )}
        </TabsContent>

        <TabsContent value="vacations" className="space-y-2">
          {vacationHistory.length > 0 && <>
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">{vacationHistory.map(vacation => <VacationItem key={vacation.id} item={vacation} onOpen={openVacation} />)}</ul>
            <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block"><table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/40"><tr>
                <SortHeader sort={vacationSort} sortKey="empleado" onSort={k => setVacationSort(x => toggleSort(x, k))} className="pl-4">Empleado</SortHeader>
                <SortHeader sort={vacationSort} sortKey="sucursal" onSort={k => setVacationSort(x => toggleSort(x, k))}>Sucursal</SortHeader>
                <SortHeader sort={vacationSort} sortKey="inicio" onSort={k => setVacationSort(x => toggleSort(x, k))}>Fechas</SortHeader>
                <SortHeader sort={vacationSort} sortKey="dias" onSort={k => setVacationSort(x => toggleSort(x, k))} className="text-right">Días</SortHeader>
                <SortHeader sort={vacationSort} sortKey="estado" onSort={k => setVacationSort(x => toggleSort(x, k))}>Estado</SortHeader>
              </tr></thead>
              <tbody className="divide-y divide-border">{sortedVacations.map(vacation => <VacationRow key={vacation.id} item={vacation} onOpen={openVacation} />)}</tbody>
            </table></div>
          </>}
          {!loading && !results.isError && vacationHistory.length === 0 && (
            <EmptyState icon={Plane} text={<>{filtered ? 'No hay vacaciones con estos filtros' : 'No hay vacaciones registradas'}</>} action={<>{filtered && <Button className="admin-touch rounded-lg" variant="ghost" onClick={clearFilters}>Limpiar filtros</Button>}</>} />
          )}
        </TabsContent>

        <TabsContent value="patronales" className="space-y-4">
          {activeTab === 'patronales' && <EmployerPayments historyMode />}
        </TabsContent>
        <TabsContent value="liquidaciones" className="space-y-4">
          <LiquidacionesList employeeId={selectedEmployeeId} page={page} onPageChange={setPage} onClearFilters={clearFilters} onUpdate={loadHistory} />
        </TabsContent>
        {activeTab !== 'liquidaciones' && activeTab !== 'patronales' && !results.isError && !loading && <HistoryPagination page={page} count={results.data?.count ?? 0} onChange={setPage} loading={results.isFetching} />}
      </Tabs>

      <QuickSheet open={!!sheet} onClose={() => setSheet(null)}
        title={sheet ? `${sheet.item.employees?.nombre ?? ''} ${sheet.item.employees?.apellido ?? ''}` : ''}
        description={sheet?.kind === 'payment' ? periodLabel(sheet.item.periodo) : sheet?.kind === 'salary' ? 'Ajuste salarial' : sheet?.kind === 'vacation' ? 'Vacaciones' : undefined}>
        {sheet?.kind === 'payment' && <>
          <QuickDetails items={[
            ['Pago neto', <span className="font-semibold tabular-nums">{historyMoney(Number(sheet.item.total_pagar))}</span>],
            ['Sucursal', sheet.item.employees?.sucursal ?? '—'],
            ['Fecha de pago', historyDate(sheet.item.fecha_pago)],
            ['Estado', <StatusIndicator tone="primary">Pagado</StatusIndicator>],
            ...(sheet.item.pagado_por_email ? [['Pagado por', sheet.item.pagado_por_email] as [string, string]] : []),
          ]} />
          <div className="mt-5 space-y-2 rounded-xl border border-border bg-muted/30 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Documentos</p>
            <Button variant="outline" className="admin-touch w-full justify-start gap-2 rounded-lg" onClick={() => { const p = sheet.item; setSheet(null); setDetailPayroll(p); }}><Eye className="h-4 w-4" />Ver detalle del recibo</Button>
            <Button className="admin-touch w-full justify-start gap-2 rounded-lg" disabled={printingKey !== null} onClick={() => void handlePrintReceipts([sheet.item])}><Printer className="h-4 w-4" />{printingKey === sheet.item.id ? 'Preparando recibo…' : 'Imprimir recibo'}</Button>
          </div>
        </>}
        {sheet?.kind === 'salary' && (() => { const c = sheet.item; const d = salaryDiff(c); return <>
          <QuickDetails items={[
            ['Fecha', historyDate(c.fecha)],
            ['Anterior', <span className="tabular-nums">{historyMoney(d.totalAnterior)}</span>],
            ['Nuevo', <span className="font-semibold tabular-nums text-primary">{historyMoney(d.totalNuevo)}</span>],
            ['Diferencia', <span className={cn('tabular-nums', d.diferencia >= 0 ? 'text-primary' : 'text-destructive')}>{d.diferencia >= 0 ? '+' : ''}{historyMoney(d.diferencia)}</span>],
            ['Estado', <StatusIndicator tone={estadoTone(c.estado)}>{estadoLabel(c.estado)}</StatusIndicator>],
            ...(c.motivo ? [['Motivo', c.motivo] as [string, string]] : []),
            ...(c.estado === 'rechazado' && c.rechazado_motivo ? [['Rechazo', <span className="text-destructive">{c.rechazado_motivo}</span>] as [string, ReactNode]] : []),
          ]} />
          <div className="mt-5 grid gap-2">
            {isAdmin && c.estado === 'pendiente' && <Button className="admin-touch gap-2 rounded-lg" onClick={() => { setSheet(null); openApprovalDialog('salary', c.id, c); }}><CheckCircle className="h-4 w-4" />Revisar</Button>}
            {isAdmin && c.estado === 'aprobado' && <Button variant="outline" className="admin-touch gap-2 rounded-lg" onClick={() => { setSheet(null); setAdjustmentToEdit(c); setEditDialogOpen(true); }}><Pencil className="h-4 w-4" />Editar</Button>}
            <Button variant="ghost" className="admin-touch gap-2 rounded-lg" onClick={() => { setSheet(null); handleShowDetail(c); }}><Info className="h-4 w-4" />Ver información completa</Button>
          </div>
        </>; })()}
        {sheet?.kind === 'vacation' && (() => { const v = sheet.item; return <>
          <QuickDetails items={[
            ['Puesto', v.employees.puesto], ['Sucursal', v.employees.sucursal],
            ['Fechas', vacationRange(v)], ['Días', <span className="tabular-nums">{v.dias}</span>],
            ['Estado', <StatusIndicator tone={estadoTone(v.estado)}>{vacationStatus(v)}</StatusIndicator>],
            ...(v.comentarios ? [['Comentarios', v.comentarios] as [string, string]] : []),
            ...(v.estado === 'rechazado' && v.rechazado_motivo ? [['Rechazo', <span className="text-destructive">{v.rechazado_motivo}</span>] as [string, ReactNode]] : []),
          ]} />
          {isAdmin && <div className="mt-5 grid gap-2">
            {v.estado === 'pendiente' && <Button className="admin-touch gap-2 rounded-lg" onClick={() => { setSheet(null); openApprovalDialog('vacation', v.id, v); }}><CheckCircle className="h-4 w-4" />Revisar</Button>}
            <Button variant="outline" className="admin-touch gap-2 rounded-lg text-destructive hover:text-destructive" onClick={() => { setSheet(null); setVacationToDelete(v); setDeleteVacationDialogOpen(true); }}><Trash2 className="h-4 w-4" />Eliminar registro</Button>
          </div>}
        </>; })()}
      </QuickSheet>

      {selectedAdjustment && (
        <SalaryAdjustmentDetailDialog
          open={detailDialogOpen}
          onOpenChange={setDetailDialogOpen}
          adjustment={selectedAdjustment}
        />
      )}

      <PayrollDetailDialog
        payroll={detailPayroll}
        open={!!detailPayroll}
        onOpenChange={(open) => { if (!open) setDetailPayroll(null); }}
      />

      <ApprovalDialog
        open={approvalDialogOpen}
        onOpenChange={setApprovalDialogOpen}
        title={approvalType === 'salary' ? 'Aprobar Ajuste Salarial' : 'Aprobar Vacaciones'}
        description={
          approvalType === 'salary'
            ? `¿Deseas aprobar este ajuste salarial para ${(selectedItemData as SalaryHistory)?.employees?.nombre || ''}?`
            : `¿Deseas aprobar estas vacaciones para ${(selectedItemData as VacationHistory)?.employees?.nombre || ''}?`
        }
        onApprove={approvalType === 'salary' ? handleApproveSalary : handleApproveVacation}
        onReject={approvalType === 'salary' ? handleRejectSalary : handleRejectVacation}
        loading={approvalLoading}
      />

      {adjustmentToEdit && (
        <SalaryAdjustmentEditDialog
          open={editDialogOpen}
          onOpenChange={setEditDialogOpen}
          adjustment={adjustmentToEdit}
          onSuccess={loadHistory}
        />
      )}

      {/* Diálogo de confirmación para eliminar vacaciones */}
      <DeleteConfirmationDialog
        open={deleteVacationDialogOpen}
        onOpenChange={(open) => {
          setDeleteVacationDialogOpen(open);
          if (!open) setVacationToDelete(null);
        }}
        title="Eliminar Registro de Vacaciones"
        description={`¿Estás seguro de eliminar el registro de vacaciones de ${vacationToDelete?.employees?.nombre || ''} ${vacationToDelete?.employees?.apellido || ''}? Esta acción no se puede deshacer.`}
        onConfirm={handleDeleteVacation}
        loading={deleteLoading}
      />
    </div>
  );
};

export default History;
