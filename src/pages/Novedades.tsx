import { StatusIndicator } from '@/components/admin/StatusIndicator';
import { PageHeader } from '@/components/admin/PageHeader';
import { Fragment, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SCREEN_QUERY } from '@/lib/queryKeys';

const NOVEDADES_KEY = ['admin', 'novedades'] as const;
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { QuickSheet, FilterChips, SortHeader, toggleSort, compareValues, type SortState } from '@/components/admin/QuickSheet';
import { EmptyState } from '@/components/admin/EmptyState';
import { ErrorState } from '@/components/admin/ErrorState';
import { PageSkeleton } from '@/components/admin/PageSkeleton';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { EmployeeSearchSelect } from '@/components/EmployeeSearchSelect';
import { Badge } from '@/components/ui/badge';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, DollarSign, TrendingDown, TrendingUp, CalendarIcon, Calendar as CalendarIconSolid, Pencil, Trash2, User, Gift, RotateCcw, Banknote, HandCoins, ListFilter, Search, ChevronDown } from 'lucide-react';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import { cn } from '@/lib/utils';
import { fechaEnMes, fechaEnPeriodo } from '@/lib/novedadesPeriod';

// Helper to parse date strings without timezone conversion issues
const parseDateString = (dateStr: string): Date => {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
};

const formatDateDisplay = (dateStr: string, formatStr: string = "d 'de' MMM"): string => {
  const date = parseDateString(dateStr);
  return format(date, formatStr, { locale: es });
};

interface Novedad {
  id: string;
  monto: number;
  fecha: string;
  motivo?: string;
  concepto?: string;
  aplicado?: boolean;
  aplicado_en_quincena?: boolean;
  created_by?: string;
  created_by_email?: string;
  created_at?: string;
  advance_id?: string;
  metodo_entrega?: string;
  employee_id?: string;
  employees: {
    nombre: string;
    apellido: string;
    puesto: string;
    sucursal: string;
  };
}

interface Adelanto {
  id: string;
  monto: number;
  fecha: string;
  motivo?: string;
  aplicado_en_quincena?: boolean;
  employee_id: string;
  employees: {
    nombre: string;
    apellido: string;
  };
}

interface Employee {
  id: string;
  nombre: string;
  apellido: string;
  puesto: string;
}

type NovedadType = 'adelanto' | 'descuento' | 'bono' | 'compensacion';
type FilterType = 'todos' | NovedadType;
type NovedadSortKey = 'empleado' | 'tipo' | 'fecha' | 'monto';

// Unified item for the combined list
interface UnifiedNovedad {
  id: string;
  type: NovedadType;
  monto: number;
  fecha: string;
  label: string;
  aplicado: boolean;
  employee: { nombre: string; apellido: string; puesto: string; sucursal: string };
  employee_id: string;
  created_by_email?: string;
  metodo_entrega?: string;
  advance_id?: string;
  raw: Novedad;
}

const TYPE_CONFIG: Record<NovedadType, { label: string; color: string; bgColor: string; borderColor: string; icon: typeof DollarSign }> = {
  adelanto: { label: 'Adelanto', color: 'text-destructive dark:text-destructive', bgColor: 'bg-destructive/10 dark:bg-destructive/10', borderColor: 'border-l-destructive/30', icon: DollarSign },
  descuento: { label: 'Descuento', color: 'text-warm dark:text-warm', bgColor: 'bg-warm/10 dark:bg-warm/10', borderColor: 'border-l-warm/30', icon: TrendingDown },
  bono: { label: 'Bono', color: 'text-primary dark:text-primary', bgColor: 'bg-primary/10 dark:bg-primary/10', borderColor: 'border-l-primary/30', icon: TrendingUp },
  compensacion: { label: 'Compensación', color: 'text-purple-600 dark:text-purple-400', bgColor: 'bg-purple-50 dark:bg-purple-950/20', borderColor: 'border-l-purple-500', icon: Gift },
};

const Novedades = () => {
  const { user, isAdmin } = useAuth();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [typeSelectOpen, setTypeSelectOpen] = useState(false);
  const [currentType, setCurrentType] = useState<NovedadType>('adelanto');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [activeFilter, setActiveFilter] = useState<FilterType>('todos');
  const [formData, setFormData] = useState({
    employee_id: '',
    monto: '',
    motivo: '',
    fecha: new Date(),
    cuotas: '1',
    esDevolucionAdelanto: false,
    adelantoSeleccionado: '',
    metodoEntrega: 'efectivo' as 'efectivo' | 'nomina',
  });

  const [adelantosDisponibles, setAdelantosDisponibles] = useState<Adelanto[]>([]);
  const [planDialogOpen, setPlanDialogOpen] = useState(false);
  const [editingPlan, setEditingPlan] = useState<GroupedNovedad | null>(null);
  const [planFormData, setPlanFormData] = useState<{ selectedDates: string[]; montoTotal: string }>({ selectedDates: [], montoTotal: '' });
  // Solo presentación: filtros, orden, grupos plegados y ficha rápida.
  const [search, setSearch] = useState('');
  const [sucursalFilter, setSucursalFilter] = useState('todas');
  const [sort, setSort] = useState<SortState<NovedadSortKey>>({ key: 'fecha', direction: 'desc' });
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const reduced = useReducedMotion();


  // ====== ALL EXISTING BUSINESS LOGIC (loadData, submit, edit, delete, etc.) ======

  // Solo lectura: mismas consultas y derivaciones; tras una escritura se invalida y se vuelve a leer.
  const fetchNovedades = async () => {
    {
      const [adelantosRes, descuentosRes, bonosRes, employeesRes] = await Promise.all([
        supabase
          .from('advances')
          .select(`*, employees!inner (nombre, apellido, puesto, sucursal, activo)`)
          .eq('employees.activo', true)
          .eq('aplicado_en_quincena', false)
          .order('fecha', { ascending: false }),
        supabase
          .from('deductions')
          .select(`*, employees!inner (nombre, apellido, puesto, sucursal, activo)`)
          .eq('employees.activo', true)
          .eq('aplicado', false)
          .order('fecha', { ascending: false }),
        supabase
          .from('bonuses')
          .select(`*, employees!inner (nombre, apellido, puesto, sucursal, activo)`)
          .eq('employees.activo', true)
          .eq('aplicado', false)
          .order('fecha', { ascending: false }),
        supabase
          .from('employees')
          .select('id, nombre, apellido, puesto')
          .eq('activo', true)
          .order('nombre'),
      ]);

      if (adelantosRes.error) throw adelantosRes.error;
      if (descuentosRes.error) throw descuentosRes.error;
      if (bonosRes.error) throw bonosRes.error;
      if (employeesRes.error) throw employeesRes.error;

      const pendingAdvances = adelantosRes.data || [];

      // Also fetch multi-cuota advances regardless of aplicado_en_quincena flag,
      // because plan installments are inserted with aplicado_en_quincena=true from the start.
      // We need them visible in Novedades to allow editing the active payment plan.
      // Se limita a los últimos 12 meses: un plan activo nunca dura más que eso
      // (máx. ~24 cuotas quincenales), así no se descarga historial viejo.
      const twelveMonthsAgo = new Date();
      twelveMonthsAgo.setMonth(twelveMonthsAgo.getMonth() - 12);
      const planCutoff = twelveMonthsAgo.toISOString().split('T')[0];
      const { data: allCuotaPlans } = await supabase
        .from('advances')
        .select(`*, employees!inner (nombre, apellido, puesto, sucursal, activo)`)
        .eq('employees.activo', true)
        .ilike('motivo', '%[Cuota %')
        .gte('fecha', planCutoff)
        .order('fecha', { ascending: false });

      const seenIds = new Set<string>();
      const mergedAdvances: any[] = [];
      for (const adv of [...pendingAdvances, ...(allCuotaPlans || [])]) {
        if (!seenIds.has(adv.id)) {
          seenIds.add(adv.id);
          mergedAdvances.push(adv);
        }
      }

      // Determine which cuotas are already "cobradas" (their payroll period is paid).
      // Override aplicado_en_quincena flag: a cuota is cobrada only if the corresponding
      // payroll fortnight has pagado=true. Future/unpaid cuotas should appear as pending.
      const cuotaAdvances = mergedAdvances.filter((a: any) => /\[Cuota \d+\/\d+\]/.test(a.motivo || ''));
      if (cuotaAdvances.length > 0) {
        const empIds = Array.from(new Set(cuotaAdvances.map((a: any) => a.employee_id)));
        // Solo las quincenas que se solapan con las fechas de las cuotas,
        // no todo el historial de nómina del empleado.
        const minCuotaFecha = cuotaAdvances.reduce((m: string, a: any) => a.fecha < m ? a.fecha : m, cuotaAdvances[0].fecha);
        const maxCuotaFecha = cuotaAdvances.reduce((m: string, a: any) => a.fecha > m ? a.fecha : m, cuotaAdvances[0].fecha);
        const { data: payrollsData } = await supabase
          .from('payroll')
          .select('employee_id, fecha_inicio, fecha_fin, pagado')
          .in('employee_id', empIds)
          .lte('fecha_inicio', maxCuotaFecha)
          .gte('fecha_fin', minCuotaFecha);
        // Indexar por empleado para no recorrer todo el historial por cada cuota
        const paidByEmp = new Map<string, any[]>();
        (payrollsData || []).filter((p: any) => p.pagado).forEach((p: any) => {
          const list = paidByEmp.get(p.employee_id);
          if (list) list.push(p);
          else paidByEmp.set(p.employee_id, [p]);
        });
        for (const adv of cuotaAdvances) {
          const isPaid = (paidByEmp.get(adv.employee_id) || []).some((p: any) =>
            adv.fecha >= p.fecha_inicio &&
            adv.fecha <= p.fecha_fin
          );
          adv.aplicado_en_quincena = isPaid;
        }
      }

      const now = new Date();

      const filteredAdelantos = mergedAdvances.filter((adelanto: any) => {
        if (fechaEnMes(adelanto.fecha, now)) return true;
        const motivo = adelanto.motivo || '';
        if (/\[Cuota \d+\/\d+\]/.test(motivo)) return true;
        return false;
      });

      const allCreatedByIds = new Set<string>();
      [...mergedAdvances, ...(descuentosRes.data || []), ...(bonosRes.data || [])].forEach((item: any) => {
        if (item.created_by) allCreatedByIds.add(item.created_by);
      });

      const emailMap: Record<string, string> = {};
      if (allCreatedByIds.size > 0) {
        const emailPromises = Array.from(allCreatedByIds).map(async (userId) => {
          const { data } = await supabase.rpc('get_user_email', { _user_id: userId });
          if (data) emailMap[userId] = data;
        });
        await Promise.all(emailPromises);
      }

      const enrichWithEmail = (items: any[]) => items.map(item => ({
        ...item,
        created_by_email: item.created_by ? emailMap[item.created_by] : undefined
      }));

      const allBonos = enrichWithEmail(bonosRes.data || []);
      const regularBonos = allBonos.filter((b: any) => !b.concepto?.startsWith('[COMPENSACIÓN]'));
      const compExtras = allBonos.filter((b: any) => b.concepto?.startsWith('[COMPENSACIÓN]') && !b.advance_id);
      return {
        adelantos: enrichWithEmail(filteredAdelantos) as Novedad[],
        descuentos: enrichWithEmail(descuentosRes.data || []) as Novedad[],
        bonos: regularBonos as Novedad[],
        compensaciones: compExtras as Novedad[],
        employees: (employeesRes.data || []) as Employee[],
      };
    }
  };
  const novedadesQuery = useQuery({ ...SCREEN_QUERY, queryKey: NOVEDADES_KEY, queryFn: fetchNovedades });
  useEffect(() => {
    if (!novedadesQuery.isError) return;
    console.error('Error loading data:', novedadesQuery.error);
    toast.error('Error al cargar los datos');
  }, [novedadesQuery.isError, novedadesQuery.errorUpdatedAt]);
  const loadError = novedadesQuery.isError && !novedadesQuery.isFetching;
  const loading = novedadesQuery.isPending && !novedadesQuery.isError;
  const novedadesData = novedadesQuery.data;
  const adelantos = useMemo(() => novedadesData?.adelantos ?? [], [novedadesData]);
  const descuentos = useMemo(() => novedadesData?.descuentos ?? [], [novedadesData]);
  const bonos = useMemo(() => novedadesData?.bonos ?? [], [novedadesData]);
  const compensaciones = useMemo(() => novedadesData?.compensaciones ?? [], [novedadesData]);
  const employees = useMemo(() => novedadesData?.employees ?? [], [novedadesData]);
  const loadData = () => queryClient.invalidateQueries({ queryKey: NOVEDADES_KEY });

  const getCurrentPeriod = () => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const period = day <= 15 ? 1 : 2;
    return `${year}-${String(month).padStart(2, '0')}-Q${period}`;
  };

  const getPayrollDateForQuincena = (year: number, month: number, quincena: 1 | 2): Date => {
    const payrollDate = quincena === 1
      ? new Date(year, month, 15)
      : new Date(year, month + 1, 0);

    const dayOfWeek = payrollDate.getDay();
    if (dayOfWeek === 6) payrollDate.setDate(payrollDate.getDate() - 1);
    if (dayOfWeek === 0) payrollDate.setDate(payrollDate.getDate() - 2);

    return payrollDate;
  };

  const getFuturePeriodDate = (baseDate: Date, periodsAhead: number): Date => {
    const anchorDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate(), 12, 0, 0);
    let targetMonth = anchorDate.getMonth();
    let targetYear = anchorDate.getFullYear();
    let targetQuincena: 1 | 2 = anchorDate.getDate() <= 15 ? 1 : 2;

    const moveToNextPayrollPeriod = () => {
      if (targetQuincena === 1) {
        targetQuincena = 2;
        return;
      }

      targetQuincena = 1;
      targetMonth += 1;

      if (targetMonth > 11) {
        targetMonth = 0;
        targetYear += 1;
      }
    };

    const currentPeriodPayrollDate = getPayrollDateForQuincena(targetYear, targetMonth, targetQuincena);
    if (anchorDate.getTime() > currentPeriodPayrollDate.getTime()) {
      moveToNextPayrollPeriod();
    }

    for (let i = 0; i < periodsAhead; i++) {
      moveToNextPayrollPeriod();
    }

    return getPayrollDateForQuincena(targetYear, targetMonth, targetQuincena);
  };

  const loadAdelantosDisponibles = async (employeeId: string) => {
    if (!employeeId || currentType !== 'descuento') { setAdelantosDisponibles([]); return; }
    try {
      const { data: allAdelantos, error } = await supabase
        .from('advances')
        .select(`id, monto, fecha, motivo, aplicado_en_quincena, employee_id, employees (nombre, apellido)`)
        .eq('employee_id', employeeId)
        .order('fecha', { ascending: false });
      if (error) throw error;
      const { data: devolucionesExistentes } = await supabase
        .from('deductions')
        .select('advance_id')
        .eq('employee_id', employeeId)
        .not('advance_id', 'is', null);
      const adelantosConDevolucion = new Set((devolucionesExistentes || []).map(d => d.advance_id));
      const disponibles = (allAdelantos || []).filter(a => !adelantosConDevolucion.has(a.id)) as Adelanto[];
      setAdelantosDisponibles(disponibles);
    } catch (error) {
      console.error('Error loading adelantos disponibles:', error);
      setAdelantosDisponibles([]);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.employee_id || !formData.monto) { toast.error('Por favor completa los campos requeridos'); return; }
    if (currentType === 'bono' && !isSecondQuincena()) { toast.error('Los bonos solo se pueden registrar en la segunda quincena del mes'); return; }
    if (currentType === 'descuento' && formData.esDevolucionAdelanto && !formData.adelantoSeleccionado) { toast.error('Selecciona el adelanto que se está devolviendo'); return; }

    try {
      const numCuotas = parseInt(formData.cuotas) || 1;
      const montoTotal = parseFloat(formData.monto);
      const montoPorCuota = Math.round(montoTotal / numCuotas);
      const employeeId = formData.employee_id;
      const motivoBase = formData.motivo || '';

      if (currentType === 'bono' || currentType === 'compensacion') {
        const conceptoFinal = currentType === 'compensacion' ? `[COMPENSACIÓN] ${motivoBase}`.trim() : motivoBase;
        const result = await supabase.from('bonuses').insert({
          employee_id: employeeId, monto: montoTotal, fecha: format(formData.fecha, 'yyyy-MM-dd'),
          concepto: conceptoFinal, created_by: user?.id,
        }).select().single();
        if (result.error) throw result.error;
      } else {
        const records = [];
        const esDevolucion = currentType === 'descuento' && formData.esDevolucionAdelanto && formData.adelantoSeleccionado;
        for (let i = 0; i < numCuotas; i++) {
          const periodDate = getFuturePeriodDate(formData.fecha, i);
          const isLastCuota = i === numCuotas - 1;
          const montoAjustado = isLastCuota ? montoTotal - (montoPorCuota * (numCuotas - 1)) : montoPorCuota;
          let conceptoConCuota: string;
          if (numCuotas > 1) {
            const cuotaInfo = `[Cuota ${i + 1}/${numCuotas}]`;
            const baseText = esDevolucion ? `[DEVOLUCIÓN ADELANTO] ${motivoBase}`.trim() : motivoBase;
            conceptoConCuota = baseText ? `${baseText} ${cuotaInfo}` : cuotaInfo;
          } else {
            conceptoConCuota = esDevolucion ? `[DEVOLUCIÓN ADELANTO] ${motivoBase}`.trim() : motivoBase;
          }
          const record: Record<string, unknown> = {
            employee_id: employeeId, monto: montoAjustado, fecha: format(periodDate, 'yyyy-MM-dd'), created_by: user?.id,
          };
          if (currentType === 'adelanto') { record.motivo = conceptoConCuota; record.metodo_entrega = formData.metodoEntrega; }
          else { record.concepto = conceptoConCuota; if (esDevolucion && i === 0) record.advance_id = formData.adelantoSeleccionado; }
          records.push(record);
        }
        if (currentType === 'adelanto') {
          const result = await supabase.from('advances').insert(records).select();
          if (result.error) throw result.error;
          if (formData.metodoEntrega === 'nomina' && result.data && result.data.length > 0) {
            const firstAdvance = result.data[0];
            await supabase.from('bonuses').insert({
              employee_id: employeeId, monto: montoTotal, fecha: format(formData.fecha, 'yyyy-MM-dd'),
              concepto: `[COMPENSACIÓN] Préstamo entregado vía nómina`, created_by: user?.id, advance_id: firstAdvance.id,
            });
          }
        } else {
          const result = await supabase.from('deductions').insert(records);
          if (result.error) throw result.error;
          if (esDevolucion) {
            await supabase.from('advances').update({ aplicado_en_quincena: true }).eq('id', formData.adelantoSeleccionado);
          }
        }
      }

      const cuotasMsg = parseInt(formData.cuotas) > 1 ? ` en ${formData.cuotas} cuotas` : '';
      toast.success(`Novedad registrada correctamente${cuotasMsg}`);
      setDialogOpen(false);
      setFormData({ employee_id: '', monto: '', motivo: '', fecha: new Date(), cuotas: '1', esDevolucionAdelanto: false, adelantoSeleccionado: '', metodoEntrega: 'efectivo' });
      await loadData();

      try {
        const numCuotasForUpdate = parseInt(formData.cuotas) || 1;
        const updatePromises = [];
        for (let i = 0; i < numCuotasForUpdate; i++) {
          const periodDate = getFuturePeriodDate(formData.fecha, i);
          updatePromises.push(supabase.functions.invoke('update-payroll-after-change', {
            body: { changeType: currentType === 'adelanto' ? 'advance' : currentType === 'descuento' ? 'deduction' : 'bonus', employeeId: formData.employee_id, changeDate: format(periodDate, 'yyyy-MM-dd') }
          }));
        }
        await Promise.all(updatePromises);
      } catch (payrollError) { console.error('Error updating payroll:', payrollError); }
    } catch (error) { console.error('Error creating novedad:', error); toast.error('Error al registrar la novedad'); }
  };

  const openDialog = (type: NovedadType, novedad?: Novedad) => {
    setSelectedKey(null);
    setCurrentType(type);
    if (novedad) {
      setEditingId(novedad.id);
      setFormData({ employee_id: '', monto: String(novedad.monto), motivo: (type === 'adelanto' ? novedad.motivo : novedad.concepto) || '', fecha: parseDateString(novedad.fecha), cuotas: '0', esDevolucionAdelanto: false, adelantoSeleccionado: '', metodoEntrega: 'efectivo' });
    } else {
      setEditingId(null);
      setFormData({ employee_id: '', monto: '', motivo: '', fecha: new Date(), cuotas: '1', esDevolucionAdelanto: false, adelantoSeleccionado: '', metodoEntrega: 'efectivo' });
    }
    setTypeSelectOpen(false);
    setDialogOpen(true);
  };

  const handleEdit = (novedad: Novedad, type: NovedadType) => { openDialog(type, novedad); };

  const handleDelete = async (id: string, type: NovedadType) => {
    try {
      const table = type === 'adelanto' ? 'advances' : type === 'descuento' ? 'deductions' : 'bonuses';
      const { data: record, error: fetchError } = await supabase.from(table).select('employee_id, fecha').eq('id', id).single();
      if (fetchError) throw fetchError;
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw error;
      const typeLabel = type === 'adelanto' ? 'adelanto' : type === 'descuento' ? 'descuento' : type === 'bono' ? 'bono' : 'compensación';
      toast.success(`${typeLabel.charAt(0).toUpperCase() + typeLabel.slice(1)} eliminado correctamente`);
      await loadData();
      if (record) {
        try {
          await supabase.functions.invoke('update-payroll-after-change', {
            body: { changeType: type === 'adelanto' ? 'advance' : type === 'descuento' ? 'deduction' : 'bonus', employeeId: record.employee_id, changeDate: record.fecha }
          });
        } catch (payrollError) { console.error('Error updating payroll after delete:', payrollError); }
      }
    } catch (error: any) {
      console.error('Error deleting:', error);
      if (error?.code === '42501' || error?.message?.includes('policy')) {
        toast.error('No tienes permisos para eliminar registros. Solo los administradores pueden hacerlo.');
      } else { toast.error('Error al eliminar el registro'); }
    }
  };

  const handleUpdate = async () => {
    if (!editingId) return;
    try {
      const table = currentType === 'adelanto' ? 'advances' : currentType === 'descuento' ? 'deductions' : 'bonuses';
      const numCuotas = parseInt(formData.cuotas) || 1;
      const montoTotal = parseFloat(formData.monto);
      const motivoBase = formData.motivo || '';
      const { data: originalRecord, error: fetchError } = await supabase.from(table).select('employee_id, fecha').eq('id', editingId).single();
      if (fetchError || !originalRecord) throw fetchError || new Error('Record not found');
      const oldDate = originalRecord.fecha;
      const newDate = format(formData.fecha, 'yyyy-MM-dd');
      const employeeId = originalRecord.employee_id;

      if (numCuotas === 1) {
        const updateData: Record<string, unknown> = { monto: montoTotal, fecha: newDate };
        if (currentType === 'adelanto') updateData.motivo = motivoBase; else updateData.concepto = motivoBase;
        const { error } = await supabase.from(table).update(updateData as never).eq('id', editingId);
        if (error) throw error;
        toast.success('Registro actualizado correctamente');
      } else {
        const montoPorCuota = Math.round(montoTotal / numCuotas);
        const records = [];
        for (let i = 0; i < numCuotas; i++) {
          const periodDate = getFuturePeriodDate(formData.fecha, i);
          const isLastCuota = i === numCuotas - 1;
          const montoAjustado = isLastCuota ? montoTotal - (montoPorCuota * (numCuotas - 1)) : montoPorCuota;
          const cuotaInfo = `[Cuota ${i + 1}/${numCuotas}]`;
          const conceptoConCuota = motivoBase ? `${motivoBase} ${cuotaInfo}` : cuotaInfo;
          records.push({
            employee_id: employeeId, monto: montoAjustado, fecha: format(periodDate, 'yyyy-MM-dd'), created_by: user?.id,
            ...(currentType === 'adelanto' ? { motivo: conceptoConCuota } : { concepto: conceptoConCuota }),
          });
        }
        const { error: deleteError } = await supabase.from(table).delete().eq('id', editingId);
        if (deleteError) throw deleteError;
        const { error: insertError } = await supabase.from(table).insert(records);
        if (insertError) throw insertError;
        toast.success(`Dividido en ${numCuotas} cuotas de $${montoPorCuota.toLocaleString('es-MX')} c/u`);
      }

      setDialogOpen(false);
      setEditingId(null);
      await loadData();

      try {
        const changeType = currentType === 'adelanto' ? 'advance' : currentType === 'descuento' ? 'deduction' : 'bonus';
        const updatePromises = [supabase.functions.invoke('update-payroll-after-change', { body: { changeType, employeeId, changeDate: newDate } })];
        if (oldDate !== newDate) updatePromises.push(supabase.functions.invoke('update-payroll-after-change', { body: { changeType, employeeId, changeDate: oldDate } }));
        if (numCuotas > 1) {
          for (let i = 1; i < numCuotas; i++) {
            const periodDate = getFuturePeriodDate(formData.fecha, i);
            updatePromises.push(supabase.functions.invoke('update-payroll-after-change', { body: { changeType, employeeId, changeDate: format(periodDate, 'yyyy-MM-dd') } }));
          }
        }
        await Promise.all(updatePromises);
      } catch (payrollError) { console.error('Error updating payroll:', payrollError); }
    } catch (error) { console.error('Error updating:', error); toast.error('Error al actualizar el registro'); }
  };

  const getCurrentPeriodInfo = () => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() + 1, quincena: now.getDate() <= 15 ? 1 : 2 };
  };

  const isSecondQuincena = () => getCurrentPeriodInfo().quincena === 2;

  const getCurrentPeriodDates = () => {
    const { year, month, quincena } = getCurrentPeriodInfo();
    let startDate, endDate;
    if (quincena === 1) { startDate = new Date(year, month - 1, 1); endDate = new Date(year, month - 1, 15); }
    else { startDate = new Date(year, month - 1, 16); endDate = new Date(year, month, 0); }
    return { startDate, endDate };
  };

  // ====== CUOTA GROUPING LOGIC ======

  const extractCuotaInfo = (text: string | undefined): { cuotaNum: number; totalCuotas: number; cleanText: string } | null => {
    if (!text) return null;
    const match = text.match(/\[Cuota (\d+)\/(\d+)\]/);
    if (match) return { cuotaNum: parseInt(match[1]), totalCuotas: parseInt(match[2]), cleanText: text.replace(/\s*\[Cuota \d+\/\d+\]/, '').trim() };
    return null;
  };

  interface GroupedNovedad {
    key: string;
    employee: Novedad['employees'];
    employee_id: string;
    cleanText: string;
    totalAmount: number;
    totalCuotas: number;
    created_by_email?: string;
    type: NovedadType;
    items: Array<Novedad & { cuotaNum: number }>;
  }

  const groupNovedades = (novedades: Novedad[], type: NovedadType): (Novedad | GroupedNovedad)[] => {
    const groups: Map<string, GroupedNovedad> = new Map();
    const singles: Novedad[] = [];
    novedades.forEach(novedad => {
      const label = type === 'adelanto' ? novedad.motivo : novedad.concepto;
      const cuotaInfo = extractCuotaInfo(label);
      if (cuotaInfo && cuotaInfo.totalCuotas > 1) {
        const groupKey = `${(novedad as any).employee_id}-${cuotaInfo.cleanText}-${cuotaInfo.totalCuotas}`;
        if (!groups.has(groupKey)) {
          groups.set(groupKey, { key: groupKey, employee: novedad.employees, employee_id: (novedad as any).employee_id, cleanText: cuotaInfo.cleanText, totalAmount: 0, totalCuotas: cuotaInfo.totalCuotas, created_by_email: novedad.created_by_email, type, items: [] });
        }
        const group = groups.get(groupKey)!;
        group.totalAmount += Number(novedad.monto);
        group.items.push({ ...novedad, cuotaNum: cuotaInfo.cuotaNum });
      } else { singles.push(novedad); }
    });
    groups.forEach(group => { group.items.sort((a, b) => a.cuotaNum - b.cuotaNum); });
    return [...groups.values(), ...singles];
  };

  const isGroupedNovedad = (item: Novedad | GroupedNovedad): item is GroupedNovedad => 'items' in item;

  // ====== COMPUTED VALUES ======

  const { startDate, endDate } = getCurrentPeriodDates();
  const { year, month, quincena } = getCurrentPeriodInfo();
  const monthNames = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  const quincenaText = quincena === 1 ? 'Primera' : 'Segunda';

  const totalAdelantosPending = adelantos
    .filter((a) => { if (a.aplicado_en_quincena) return false; return fechaEnPeriodo(a.fecha, startDate, endDate); })
    .reduce((sum, a) => sum + Number(a.monto), 0);
  const totalDescuentosPending = descuentos
    .filter((d) => { return fechaEnPeriodo(d.fecha, startDate, endDate); })
    .reduce((sum, d) => sum + Number(d.monto), 0);
  const totalBonosPending = isSecondQuincena()
    ? bonos.filter((b) => { return fechaEnPeriodo(b.fecha, startDate, endDate); }).reduce((sum, b) => sum + Number(b.monto), 0)
    : 0;
  const totalCompensacionesPending = compensaciones
    .filter((c) => { return fechaEnPeriodo(c.fecha, startDate, endDate); })
    .reduce((sum, c) => sum + Number(c.monto), 0);

  // Build unified list
  const buildUnifiedList = (): (UnifiedNovedad | GroupedNovedad)[] => {
    const items: (UnifiedNovedad | GroupedNovedad)[] = [];

    const addGrouped = (novedades: Novedad[], type: NovedadType) => {
      const grouped = groupNovedades(novedades, type);
      grouped.forEach(item => {
        if (isGroupedNovedad(item)) {
          // Skip groups where all cuotas are actually applied
          const allCobradas = item.items.every(i => {
            if (item.type === 'adelanto') return !!i.aplicado_en_quincena;
            return !!i.aplicado;
          });
          if (allCobradas) return;
          items.push({ ...item, type });
        } else {
          let label = type === 'adelanto' ? item.motivo || '' : item.concepto || '';
          if (type === 'compensacion' && label.startsWith('[COMPENSACIÓN]')) label = label.replace('[COMPENSACIÓN]', '').trim();
          items.push({
            id: item.id, type, monto: Number(item.monto), fecha: item.fecha,
            label, aplicado: type === 'adelanto' ? !!item.aplicado_en_quincena : !!item.aplicado,
            employee: item.employees, employee_id: (item as any).employee_id,
            created_by_email: item.created_by_email, metodo_entrega: item.metodo_entrega,
            advance_id: item.advance_id, raw: item,
          });
        }
      });
    };

    addGrouped(adelantos, 'adelanto');
    addGrouped(descuentos, 'descuento');
    addGrouped(bonos, 'bono');
    addGrouped(compensaciones, 'compensacion');

    // Sort by date descending
    items.sort((a, b) => {
      const dateA = 'items' in a ? a.items[0]?.fecha || '' : (a as UnifiedNovedad).fecha;
      const dateB = 'items' in b ? b.items[0]?.fecha || '' : (b as UnifiedNovedad).fecha;
      return dateB.localeCompare(dateA);
    });

    return items;
  };

  const unifiedList = buildUnifiedList();
  const filteredList = activeFilter === 'todos' ? unifiedList : unifiedList.filter(item => {
    if ('items' in item) return (item as GroupedNovedad).type === activeFilter;
    return (item as UnifiedNovedad).type === activeFilter;
  });

  const totalItems = adelantos.length + descuentos.length + bonos.length + compensaciones.length;

  const canRegisterBono = isSecondQuincena();

  const handleOpenNewNovedad = () => { setTypeSelectOpen(true); };

  const generateNext20Fortnights = (): { date: string; label: string }[] => {
    const today = new Date();
    const fortnights: { date: string; label: string }[] = [];
    let month = today.getMonth();
    let year = today.getFullYear();
    let quincena: 1 | 2 = today.getDate() <= 15 ? 1 : 2;

    // Check if current period already passed
    const currentPayDate = getPayrollDateForQuincena(year, month, quincena);
    if (today.getTime() > currentPayDate.getTime()) {
      if (quincena === 1) { quincena = 2; }
      else { quincena = 1; month++; if (month > 11) { month = 0; year++; } }
    }

    for (let i = 0; i < 20; i++) {
      const payDate = getPayrollDateForQuincena(year, month, quincena);
      const dateStr = format(payDate, 'yyyy-MM-dd');
      const label = `${quincena === 1 ? '1ª' : '2ª'} Quincena ${format(payDate, "MMM yyyy", { locale: es })} — ${format(payDate, "d MMM", { locale: es })}`;
      fortnights.push({ date: dateStr, label });
      if (quincena === 1) { quincena = 2; }
      else { quincena = 1; month++; if (month > 11) { month = 0; year++; } }
    }
    return fortnights;
  };

  const openPlanDialog = (group: GroupedNovedad) => {
    setSelectedKey(null);
    const pendientes = group.items.filter(item => {
      if (group.type === 'adelanto') return !item.aplicado_en_quincena;
      return !item.aplicado;
    });
    const montoPendiente = pendientes.reduce((sum, item) => sum + Number(item.monto), 0);
    // Pre-select next N fortnights matching number of pending cuotas
    const fortnights = generateNext20Fortnights();
    const preSelected = fortnights.slice(0, pendientes.length).map(f => f.date);
    setEditingPlan(group);
    setPlanFormData({ selectedDates: preSelected, montoTotal: String(montoPendiente) });
    setPlanDialogOpen(true);
  };

  const handleUpdatePlan = async () => {
    if (!editingPlan) return;
    try {
      const pendientes = editingPlan.items.filter(item => {
        if (editingPlan.type === 'adelanto') return !item.aplicado_en_quincena;
        return !item.aplicado;
      });
      if (pendientes.length === 0) { toast.error('No hay cuotas pendientes para modificar'); return; }

      const selectedDates = planFormData.selectedDates.sort();
      const newNumCuotas = selectedDates.length;
      if (newNumCuotas === 0) { toast.error('Selecciona al menos una quincena'); return; }
      const newMontoTotal = parseFloat(planFormData.montoTotal);
      if (isNaN(newMontoTotal) || newMontoTotal <= 0) { toast.error('El monto debe ser mayor a 0'); return; }

      const table = editingPlan.type === 'adelanto' ? 'advances' : 'deductions';
      const montoPorCuota = Math.round(newMontoTotal / newNumCuotas);
      const employeeId = editingPlan.employee_id;
      const cleanText = editingPlan.cleanText;
      const cobradas = editingPlan.items.filter(item => {
        if (editingPlan.type === 'adelanto') return !!item.aplicado_en_quincena;
        return !!item.aplicado;
      });
      const cobradasCount = cobradas.length;
      const newTotalCuotas = cobradasCount + newNumCuotas;

      // Delete all pending cuotas en una sola operación
      const pendingIds = pendientes.map(p => p.id);
      if (pendingIds.length > 0) {
        const { error } = await supabase.from(table).delete().in('id', pendingIds);
        if (error) throw error;
      }

      // Create new cuotas using selected dates
      const records = [];
      for (let i = 0; i < newNumCuotas; i++) {
        const isLastCuota = i === newNumCuotas - 1;
        const montoAjustado = isLastCuota ? newMontoTotal - (montoPorCuota * (newNumCuotas - 1)) : montoPorCuota;
        const cuotaNum = cobradasCount + i + 1;
        const cuotaInfo = `[Cuota ${cuotaNum}/${newTotalCuotas}]`;
        const label = cleanText ? `${cleanText} ${cuotaInfo}` : cuotaInfo;
        const record: Record<string, unknown> = {
          employee_id: employeeId, monto: montoAjustado, fecha: selectedDates[i], created_by: user?.id,
        };
        if (editingPlan.type === 'adelanto') {
          record.motivo = label;
          record.metodo_entrega = editingPlan.items[0]?.metodo_entrega || 'efectivo';
        } else {
          record.concepto = label;
        }
        records.push(record);
      }

      const { error: insertError } = await supabase.from(table).insert(records);
      if (insertError) throw insertError;

      // Also update cobrada cuotas labels to reflect new total (en paralelo)
      await Promise.all(cobradas.map((cobrada) => {
        const cuotaInfo = `[Cuota ${cobrada.cuotaNum}/${newTotalCuotas}]`;
        const label = cleanText ? `${cleanText} ${cuotaInfo}` : cuotaInfo;
        const updateData: Record<string, unknown> = {};
        if (editingPlan.type === 'adelanto') updateData.motivo = label;
        else updateData.concepto = label;
        return supabase.from(table).update(updateData as never).eq('id', cobrada.id);
      }));

      toast.success(`Plan actualizado: ${newNumCuotas} cuota${newNumCuotas > 1 ? 's' : ''} pendiente${newNumCuotas > 1 ? 's' : ''} de ~$${montoPorCuota.toLocaleString('es-MX')}`);
      setPlanDialogOpen(false);
      setEditingPlan(null);
      await loadData();

      // Update payrolls — recalculate for BOTH old (deleted) and new cuota dates
      try {
        const changeType = editingPlan.type === 'adelanto' ? 'advance' : 'deduction';
        const oldDates = pendientes.map(p => p.fecha).filter(Boolean);
        const newDates = records.map(r => r.fecha as string);
        const allDates = [...new Set([...oldDates, ...newDates])];
        const updatePromises = allDates.map(fecha =>
          supabase.functions.invoke('update-payroll-after-change', {
            body: { changeType, employeeId, changeDate: fecha }
          })
        );
        await Promise.all(updatePromises);
      } catch (payrollError) { console.error('Error updating payroll:', payrollError); }
    } catch (error) { console.error('Error updating plan:', error); toast.error('Error al actualizar el plan de cuotas'); }
  };

  const handleSelectType = (type: NovedadType) => {
    if (type === 'bono' && !canRegisterBono) { toast.error('Los bonos solo se pueden registrar en la segunda quincena del mes'); return; }
    openDialog(type);
  };

  const dialogLabels = {
    adelanto: { title: 'Registrar Adelanto', description: 'El adelanto se restará de la nómina del periodo actual', placeholder: 'Razón del adelanto...', buttonText: 'Registrar Adelanto' },
    descuento: { title: 'Registrar Descuento', description: 'El descuento se restará de la nómina del periodo actual', placeholder: 'Concepto del descuento...', buttonText: 'Registrar Descuento' },
    bono: { title: 'Registrar Bono', description: 'Los bonos solo se pagan en la segunda quincena del mes', placeholder: 'Concepto del bono...', buttonText: 'Registrar Bono' },
    compensacion: { title: 'Registrar Compensación Extra', description: 'La compensación se sumará a la nómina del periodo actual', placeholder: 'Concepto de la compensación...', buttonText: 'Registrar Compensación' },
  };

  // ====== RENDER ======

  if (loading) return <PageSkeleton rows={6} />;

  const renderGroupedCard = (group: GroupedNovedad) => {
    const getCuotaStatus = (item: Novedad & { cuotaNum: number }) => {
      // Use actual payment status, not date
      if (group.type === 'adelanto') return !!item.aplicado_en_quincena;
      return !!item.aplicado;
    };
    const cobradas = group.items.filter(getCuotaStatus);
    const pendientes = group.items.filter(item => !getCuotaStatus(item));
    const allCobradas = pendientes.length === 0;
    const montoCobrado = cobradas.reduce((sum, item) => sum + Number(item.monto), 0);
    const montoPendiente = pendientes.reduce((sum, item) => sum + Number(item.monto), 0);
    const nextCuota = pendientes.length > 0 ? pendientes[0] : null;
    const config = TYPE_CONFIG[group.type];

    return (
      <Card key={group.key} className={"rounded-xl shadow-elev-sm " + (cn("shadow-elev-sm border-l-4", config.borderColor))}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base">{group.employee.nombre} {group.employee.apellido}</CardTitle>
                <Badge variant="outline" className={cn("text-xs font-semibold", config.bgColor, config.color)}>
                  {config.label}
                </Badge>
                <Badge variant="outline" className="text-xs font-semibold bg-primary/10 text-primary border-primary/30">
                  {group.totalCuotas} cuotas
                </Badge>
                {group.items[0]?.metodo_entrega === 'nomina' ? (
                  <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-800"><Banknote className="h-3 w-3 mr-1" />Vía nómina</Badge>
                ) : group.type === 'adelanto' ? (
                  <Badge variant="outline" className="text-xs bg-warm/10 text-warm border-warm/30"><HandCoins className="h-3 w-3 mr-1" />Efectivo</Badge>
                ) : null}
              </div>
              <CardDescription className="text-xs">{group.employee.puesto} · {group.employee.sucursal}</CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {allCobradas ? <Badge className="bg-primary text-xs">Completado</Badge> : <Badge className="bg-warm text-xs">Faltan {pendientes.length} cuota{pendientes.length !== 1 ? 's' : ''}</Badge>}
            </div>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3 text-center">
              <div><p className="text-xs text-muted-foreground">Total</p><p className="text-sm font-bold">${group.totalAmount.toLocaleString('es-MX')}</p></div>
              <div><p className="text-xs text-muted-foreground">Cobrado</p><p className="text-sm font-bold text-primary">${montoCobrado.toLocaleString('es-MX')}</p></div>
              <div><p className="text-xs text-muted-foreground">Pendiente</p><p className="text-sm font-bold text-warm">${montoPendiente.toLocaleString('es-MX')}</p></div>
            </div>
            {nextCuota && (
              <div className="flex items-center gap-2 text-warm bg-warm/10 p-2 rounded-lg">
                <CalendarIcon className="h-3.5 w-3.5" />
                <span className="text-sm"><span className="font-medium">Próxima cuota:</span> {formatDateDisplay(nextCuota.fecha, "d 'de' MMMM yyyy")} — ${Number(nextCuota.monto).toLocaleString('es-MX')}</span>
              </div>
            )}
            {group.cleanText && <div className="pb-2 border-b"><p className="text-sm text-muted-foreground">{group.cleanText}</p></div>}
            {group.created_by_email && <div className="flex items-center gap-2 text-xs text-muted-foreground"><User className="h-3 w-3" /><span>Registrado por: {group.created_by_email}</span></div>}
            {group.items[0]?.created_at && <div className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarIcon className="h-3 w-3" /><span>Registrado el: {format(new Date(group.items[0].created_at), "d 'de' MMM yyyy, HH:mm", { locale: es })}</span></div>}
            <div className="space-y-2">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Desglose de cuotas</span>
              <div className="grid gap-2">
                {group.items.map((item) => {
                  const isCobrada = getCuotaStatus(item);
                  return (
                    <div key={item.id} className={cn("flex items-center justify-between p-2 rounded-lg border", isCobrada ? "bg-primary/10 border-primary/30" : "bg-muted/50")}>
                      <div className="flex items-center gap-2">
                        <Badge variant={isCobrada ? "default" : "outline"} className={cn("text-xs", isCobrada && "bg-primary")}>{item.cuotaNum}/{group.totalCuotas}</Badge>
                        <span className="text-sm">{formatDateDisplay(item.fecha, "d 'de' MMM yyyy")}</span>
                        {isCobrada && <span className="text-[10px] text-primary">✓ Cobrada</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium">${Number(item.monto).toLocaleString('es-MX')}</span>
                        {!isCobrada && (
                          <div className="flex gap-1 items-center">
                            <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleEdit(item, group.type)}><Pencil className="h-3 w-3" /></Button>
                            {isAdmin && (
                              <AlertDialog>
                                <AlertDialogTrigger asChild><Button variant="ghost" size="icon" className="h-6 w-6 text-destructive hover:text-destructive"><Trash2 className="h-3 w-3" /></Button></AlertDialogTrigger>
                                <AlertDialogContent className="rounded-xl shadow-elev-lg">
                                  <AlertDialogHeader><AlertDialogTitle>¿Eliminar esta cuota?</AlertDialogTitle><AlertDialogDescription>Se eliminará la cuota {item.cuotaNum}/{group.totalCuotas} de ${Number(item.monto).toLocaleString('es-MX')}.</AlertDialogDescription></AlertDialogHeader>
                                  <AlertDialogFooter><AlertDialogCancel className="admin-touch rounded-lg">Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => handleDelete(item.id, group.type)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 admin-touch">Eliminar</AlertDialogAction></AlertDialogFooter>
                                </AlertDialogContent>
                              </AlertDialog>
                            )}
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
          {/* Edit plan button */}
          {!allCobradas && (
            <div className="pt-3 border-t">
              <Button variant="outline" size="sm" className="w-full admin-touch" onClick={() => openPlanDialog(group)}>
                <Pencil className="h-3 w-3 mr-2" />Editar plan de cuotas
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  const renderSingleCard = (item: UnifiedNovedad) => {
    const config = TYPE_CONFIG[item.type];
    return (
      <Card key={item.id} className={"rounded-xl shadow-elev-sm " + (cn("shadow-elev-sm border-l-4", config.borderColor))}>
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <CardTitle className="text-base">{item.employee.nombre} {item.employee.apellido}</CardTitle>
                <Badge variant="outline" className={cn("text-xs font-semibold", config.bgColor, config.color)}>{config.label}</Badge>
                {item.type === 'adelanto' && (
                  item.metodo_entrega === 'nomina' ? (
                    <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/20 dark:text-blue-400 dark:border-blue-800"><Banknote className="h-3 w-3 mr-1" />Nómina</Badge>
                  ) : (
                    <Badge variant="outline" className="text-xs bg-warm/10 text-warm border-warm/30"><HandCoins className="h-3 w-3 mr-1" />Efectivo</Badge>
                  )
                )}
              </div>
              <CardDescription className="text-xs">{item.employee.puesto} · {item.employee.sucursal}</CardDescription>
            </div>
            <StatusIndicator tone="warm">Pendiente</StatusIndicator>
          </div>
        </CardHeader>
        <CardContent className="pt-0">
          <div className="space-y-2">
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Monto</span>
              <span className="text-lg font-semibold">${item.monto.toLocaleString('es-MX')}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-sm text-muted-foreground">Fecha aplicación</span>
              <span className="text-sm">{formatDateDisplay(item.fecha, "d 'de' MMM yyyy")}</span>
            </div>
            {item.label && <div className="pt-2 border-t"><p className="text-sm text-muted-foreground">{item.label}</p></div>}
            {item.created_by_email && <div className="flex items-center gap-2 text-xs text-muted-foreground pt-2"><User className="h-3 w-3" /><span>Registrado por: {item.created_by_email}</span></div>}
            {item.raw.created_at && <div className="flex items-center gap-2 text-xs text-muted-foreground"><CalendarIcon className="h-3 w-3" /><span>Registrado el: {format(new Date(item.raw.created_at), "d 'de' MMM yyyy, HH:mm", { locale: es })}</span></div>}
            <div className="space-y-2 pt-2 border-t">
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className={"admin-touch " + (isAdmin ? "flex-1" : "w-full")} onClick={() => handleEdit(item.raw, item.type)}><Pencil className="h-3 w-3 mr-1" />Editar</Button>
                {isAdmin && (
                  <AlertDialog>
                    <AlertDialogTrigger asChild><Button variant="outline" size="sm" className="flex-1 text-destructive hover:text-destructive admin-touch"><Trash2 className="h-3 w-3 mr-1" />Eliminar</Button></AlertDialogTrigger>
                    <AlertDialogContent className="rounded-xl shadow-elev-lg">
                      <AlertDialogHeader><AlertDialogTitle>¿Eliminar este registro?</AlertDialogTitle><AlertDialogDescription>El {config.label.toLowerCase()} de ${item.monto.toLocaleString('es-MX')} será eliminado.</AlertDialogDescription></AlertDialogHeader>
                      <AlertDialogFooter><AlertDialogCancel className="admin-touch rounded-lg">Cancelar</AlertDialogCancel><AlertDialogAction onClick={() => handleDelete(item.id, item.type)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90 admin-touch">Eliminar</AlertDialogAction></AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
              {!isAdmin && <p className="text-xs text-muted-foreground text-center">Para eliminar, contacta a un administrador.</p>}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  };

  const filterChips: { key: FilterType; label: string; count: number }[] = [
    { key: 'todos', label: 'Todos', count: totalItems },
    { key: 'adelanto', label: 'Adelantos', count: adelantos.length },
    { key: 'descuento', label: 'Descuentos', count: descuentos.length },
    { key: 'bono', label: 'Bonos', count: bonos.length },
    { key: 'compensacion', label: 'Extras', count: compensaciones.length },
  ];

  type Row = UnifiedNovedad | GroupedNovedad;
  const itemKey = (i: Row) => 'items' in i ? i.key : i.id;
  const itemAmount = (i: Row) => 'items' in i ? i.totalAmount : i.monto;
  const itemLabel = (i: Row) => 'items' in i ? i.cleanText : i.label;
  const itemDate = (i: Row) => 'items' in i ? (i.items.find(c => !(i.type === 'adelanto' ? c.aplicado_en_quincena : c.aplicado)) ?? i.items[0])?.fecha ?? '' : i.fecha;
  const money = (v: number) => `$${v.toLocaleString('es-MX')}`;
  const isPercepcion = (t: NovedadType) => t === 'bono' || t === 'compensacion';
  const amountTone = (t: NovedadType) => isPercepcion(t) ? 'text-primary' : 'text-destructive';
  const signedMoney = (t: NovedadType, v: number) => `${isPercepcion(t) ? '+' : '−'}${money(v)}`;
  const toggleExpanded = (key: string) => setExpanded(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const onSort = (key: NovedadSortKey) => setSort(s => toggleSort(s, key));
  const norm = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const sucursales = Array.from(new Set(unifiedList.map(i => i.employee.sucursal).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es'));
  const employeesWithNovedades = new Set(unifiedList.map(i => i.employee_id)).size;
  const terms = norm(search).split(/\s+/).filter(Boolean);
  const sortValue = (i: Row) => sort.key === 'empleado' ? `${i.employee.nombre} ${i.employee.apellido}` : sort.key === 'tipo' ? TYPE_CONFIG[i.type].label : sort.key === 'monto' ? itemAmount(i) : itemDate(i);
  const visibleList = filteredList
    .filter(i => sucursalFilter === 'todas' || i.employee.sucursal === sucursalFilter)
    .filter(i => { const hay = norm(`${i.employee.nombre} ${i.employee.apellido} ${i.employee.puesto}`); return terms.every(t => hay.includes(t)); })
    .map((i, index) => ({ i, index }))
    .sort((a, b) => (compareValues(sortValue(a.i), sortValue(b.i)) * (sort.direction === 'asc' ? 1 : -1)) || a.index - b.index)
    .map(x => x.i);
  const selectedItem = selectedKey ? unifiedList.find(i => itemKey(i) === selectedKey) ?? null : null;
  const cuotaLines = (group: GroupedNovedad) => <ul className="mx-4 mb-3 divide-y divide-border rounded-lg border border-border bg-muted/30 text-sm lg:mx-0 lg:mb-0">
    {group.items.map(c => { const cobrada = group.type === 'adelanto' ? !!c.aplicado_en_quincena : !!c.aplicado; return <li key={c.id} className="flex items-center justify-between gap-3 px-3 py-2">
      <span className="tabular-nums">{c.cuotaNum}/{group.totalCuotas} · {formatDateDisplay(c.fecha, "d 'de' MMM yyyy")}</span>
      <span className="flex items-center gap-3"><StatusIndicator tone={cobrada ? 'primary' : 'warm'}>{cobrada ? 'Cobrada' : 'Pendiente'}</StatusIndicator><span className="font-medium tabular-nums">{money(Number(c.monto))}</span></span>
    </li>; })}
  </ul>;

  return (
    <div className="space-y-4 sm:space-y-6">
      <PageHeader title={<>Novedades</>} description={<>{quincenaText} quincena · {monthNames[month - 1]} {year}</>} actions={
        <Button onClick={handleOpenNewNovedad} className="admin-touch w-full gap-2 lg:w-auto"><Plus className="h-4 w-4" />Registrar novedad</Button>
      } />

      {loadError && <ErrorState message={<>No se pudieron cargar las novedades.</>} onRetry={() => { void loadData(); }} />}

      {/* Resumen del período (totales ya calculados por la pantalla) */}
      <div className="grid grid-cols-3 divide-x divide-border rounded-xl border border-border bg-card shadow-elev-sm">
        <div className="min-w-0 p-3 lg:p-4"><p className="truncate text-xs text-muted-foreground">Percepciones</p><p className="text-base font-bold tabular-nums text-primary lg:text-xl">{money(totalBonosPending + totalCompensacionesPending)}</p><p className="mt-0.5 hidden text-xs tabular-nums text-muted-foreground sm:block">Bonos {money(totalBonosPending)} · Extras {money(totalCompensacionesPending)}</p></div>
        <div className="min-w-0 p-3 lg:p-4"><p className="truncate text-xs text-muted-foreground">Descuentos</p><p className="text-base font-bold tabular-nums text-destructive lg:text-xl">{money(totalAdelantosPending + totalDescuentosPending)}</p><p className="mt-0.5 hidden text-xs tabular-nums text-muted-foreground sm:block">Adelantos {money(totalAdelantosPending)} · Descuentos {money(totalDescuentosPending)}</p></div>
        <div className="min-w-0 p-3 lg:p-4"><p className="truncate text-xs text-muted-foreground">Empleados</p><p className="text-base font-bold tabular-nums lg:text-xl">{employeesWithNovedades}</p><p className="mt-0.5 hidden text-xs text-muted-foreground sm:block">con novedades activas</p></div>
      </div>

      <div className="space-y-3">
        <div className="relative w-full lg:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar empleado…" aria-label="Buscar empleado" className="admin-field h-11 rounded-lg pl-9 text-base lg:h-10 lg:text-sm" />
        </div>
        <FilterChips<FilterType> label="Tipo de novedad" value={activeFilter} onChange={setActiveFilter} options={filterChips.map(c => ({ value: c.key, label: c.label, count: c.count }))} />
        {sucursales.length > 1 && <FilterChips<string> label="Sucursal" value={sucursalFilter} onChange={setSucursalFilter} options={[{ value: 'todas', label: 'Todas las sucursales' }, ...sucursales.map(s => ({ value: s, label: s }))]} />}
      </div>

      {visibleList.length === 0 ? (
        <div className="rounded-xl border border-border bg-card shadow-elev-sm">
          <EmptyState icon={ListFilter} text={<>{search || sucursalFilter !== 'todas' ? 'No hay novedades con estos filtros' : activeFilter === 'todos' ? 'No hay novedades activas' : `No hay ${TYPE_CONFIG[activeFilter as NovedadType]?.label.toLowerCase() || ''} activos`}</>}
            action={<Button variant="outline" className="admin-touch rounded-lg" onClick={handleOpenNewNovedad}><Plus className="mr-2 h-4 w-4" />Registrar novedad</Button>} />
        </div>
      ) : (<>
        {/* Móvil: filas-tarjeta */}
        <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:hidden">
          <AnimatePresence initial={false}>
            {visibleList.map(item => {
              const key = itemKey(item); const grouped = 'items' in item; const open = expanded.has(key);
              return <motion.li key={key} layout={!reduced} initial={reduced ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: -24, transition: { duration: 0.18 } }}>
                <div className="flex items-stretch">
                  <button type="button" onClick={() => setSelectedKey(key)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold">{item.employee.nombre} {item.employee.apellido}</p>
                      <p className="truncate text-sm text-muted-foreground">{TYPE_CONFIG[item.type].label}{grouped ? ` · ${item.totalCuotas} cuotas` : ''}{itemLabel(item) ? ` · ${itemLabel(item)}` : ''}</p>
                      <p className="text-xs text-muted-foreground">{formatDateDisplay(itemDate(item), "d 'de' MMM yyyy")}</p>
                    </div>
                    <span className={cn('shrink-0 text-base font-semibold tabular-nums', amountTone(item.type))}>{signedMoney(item.type, itemAmount(item))}</span>
                  </button>
                  {grouped && <button type="button" onClick={() => toggleExpanded(key)} aria-expanded={open} aria-label={open ? 'Ocultar cuotas' : 'Mostrar cuotas'} className="flex w-11 shrink-0 items-center justify-center text-muted-foreground hover:bg-muted/40"><ChevronDown className={cn('h-4 w-4 transition-transform motion-reduce:transition-none', open && 'rotate-180')} /></button>}
                </div>
                {grouped && open && cuotaLines(item)}
              </motion.li>;
            })}
          </AnimatePresence>
        </ul>

        {/* Escritorio: tabla ordenable */}
        <div className="hidden overflow-hidden rounded-xl border border-border bg-card shadow-elev-sm lg:block">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40"><tr>
              <th className="w-11" aria-label="Expandir" />
              <SortHeader sort={sort} sortKey="empleado" onSort={onSort}>Empleado</SortHeader>
              <SortHeader sort={sort} sortKey="tipo" onSort={onSort}>Tipo</SortHeader>
              <th scope="col" className="h-11 px-3 text-left text-xs font-medium text-muted-foreground">Concepto</th>
              <SortHeader sort={sort} sortKey="fecha" onSort={onSort}>Fecha</SortHeader>
              <SortHeader sort={sort} sortKey="monto" onSort={onSort} className="text-right">Monto</SortHeader>
            </tr></thead>
            <tbody className="divide-y divide-border">
              {visibleList.map(item => {
                const key = itemKey(item); const grouped = 'items' in item; const open = expanded.has(key);
                return <Fragment key={key}>
                  <tr onClick={() => setSelectedKey(key)} className="cursor-pointer hover:bg-muted/40">
                    <td className="px-1">{grouped && <button type="button" onClick={e => { e.stopPropagation(); toggleExpanded(key); }} aria-expanded={open} aria-label={open ? 'Ocultar cuotas' : 'Mostrar cuotas'} className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"><ChevronDown className={cn('h-4 w-4 transition-transform motion-reduce:transition-none', open && 'rotate-180')} /></button>}</td>
                    <td className="px-3 py-3"><p className="font-semibold">{item.employee.nombre} {item.employee.apellido}</p><p className="text-xs text-muted-foreground">{item.employee.puesto} · {item.employee.sucursal}</p></td>
                    <td className="px-3 py-3"><span className={cn('font-medium', TYPE_CONFIG[item.type].color)}>{TYPE_CONFIG[item.type].label}</span>{grouped && <span className="block text-xs text-muted-foreground">{item.totalCuotas} cuotas</span>}</td>
                    <td className="max-w-xs truncate px-3 py-3 text-muted-foreground">{itemLabel(item) || '—'}</td>
                    <td className="whitespace-nowrap px-3 py-3 text-muted-foreground">{formatDateDisplay(itemDate(item), "d 'de' MMM yyyy")}</td>
                    <td className={cn('whitespace-nowrap px-3 py-3 text-right font-semibold tabular-nums', amountTone(item.type))}>{signedMoney(item.type, itemAmount(item))}{grouped && <span className="block text-xs font-normal text-muted-foreground">Subtotal</span>}</td>
                  </tr>
                  {grouped && open && <tr><td /><td colSpan={5} className="pb-3 pr-3">{cuotaLines(item)}</td></tr>}
                </Fragment>;
              })}
            </tbody>
          </table>
        </div>
      </>)}

      <QuickSheet open={!!selectedItem} onClose={() => setSelectedKey(null)}
        title={selectedItem ? `${selectedItem.employee.nombre} ${selectedItem.employee.apellido}` : ''}
        description={selectedItem ? `${TYPE_CONFIG[selectedItem.type].label} · ${selectedItem.employee.puesto} · ${selectedItem.employee.sucursal}` : undefined}>
        {selectedItem && <div className="mt-5">{'items' in selectedItem ? renderGroupedCard(selectedItem) : renderSingleCard(selectedItem)}</div>}
      </QuickSheet>

      {/* Type Selection Dialog */}
      <Dialog open={typeSelectOpen} onOpenChange={setTypeSelectOpen}>
        <DialogContent className="sm:max-w-md rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Nueva Novedad</DialogTitle>
            <DialogDescription>¿Qué tipo de novedad deseas registrar?</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 py-2">
            {([
              { type: 'adelanto' as NovedadType, icon: DollarSign, label: 'Adelanto', desc: 'Préstamo al empleado', color: 'text-destructive dark:text-destructive', bg: 'hover:bg-destructive/10 dark:hover:bg-destructive/10 border-destructive/30 dark:border-destructive/30' },
              { type: 'descuento' as NovedadType, icon: TrendingDown, label: 'Descuento', desc: 'Deducción de nómina', color: 'text-warm dark:text-warm', bg: 'hover:bg-warm/10 dark:hover:bg-warm/10 border-warm/30 dark:border-warm/30' },
              { type: 'bono' as NovedadType, icon: TrendingUp, label: 'Bono por Venta', desc: canRegisterBono ? 'Bono de la quincena' : 'Solo en 2da quincena', color: 'text-primary dark:text-primary', bg: canRegisterBono ? 'hover:bg-primary/10 dark:hover:bg-primary/10 border-primary/30 dark:border-primary/30' : 'opacity-50 cursor-not-allowed border-muted' },
              { type: 'compensacion' as NovedadType, icon: Gift, label: 'Compensación', desc: 'Extra para nómina', color: 'text-purple-600 dark:text-purple-400', bg: 'hover:bg-purple-50 dark:hover:bg-purple-950/20 border-purple-200 dark:border-purple-900' },
            ]).map(opt => (
              <button
                key={opt.type}
                onClick={() => handleSelectType(opt.type)}
                disabled={opt.type === 'bono' && !canRegisterBono}
                className={cn("flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all text-center", opt.bg)}
              >
                <div className={cn("h-10 w-10 rounded-full flex items-center justify-center bg-muted", opt.color)}>
                  <opt.icon className="h-5 w-5" />
                </div>
                <span className="text-sm font-semibold text-foreground">{opt.label}</span>
                <span className="text-[11px] text-muted-foreground leading-tight">{opt.desc}</span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Form Dialog */}
      <Dialog open={dialogOpen} onOpenChange={(open) => { setDialogOpen(open); if (!open) setEditingId(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Registro' : dialogLabels[currentType].title}</DialogTitle>
            <DialogDescription>{editingId ? 'Modifica los datos del registro' : dialogLabels[currentType].description}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {!editingId && (
              <EmployeeSearchSelect
                employees={employees}
                value={formData.employee_id}
                onValueChange={(value) => {
                  setFormData({ ...formData, employee_id: value, esDevolucionAdelanto: false, adelantoSeleccionado: '' });
                  loadAdelantosDisponibles(value);
                }}
                label="Empleado"
                placeholder="Buscar empleado..."
              />
            )}

            {currentType === 'descuento' && !editingId && formData.employee_id && (
              <div className="space-y-3 p-3 border rounded-lg bg-muted/30">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <RotateCcw className="h-4 w-4 text-warm" />
                    <Label htmlFor="esDevolucion" className="text-sm font-medium cursor-pointer">¿Es devolución de un adelanto?</Label>
                  </div>
                  <Switch id="esDevolucion" checked={formData.esDevolucionAdelanto} onCheckedChange={(checked) => setFormData({ ...formData, esDevolucionAdelanto: checked, adelantoSeleccionado: '', monto: checked ? '' : formData.monto })} />
                </div>
                {formData.esDevolucionAdelanto && (
                  <>
                    {adelantosDisponibles.length > 0 ? (
                      <div className="space-y-2">
                        <Label>Selecciona el adelanto a devolver</Label>
                        <Select value={formData.adelantoSeleccionado} onValueChange={(value) => {
                          const adelanto = adelantosDisponibles.find(a => a.id === value);
                          setFormData({ ...formData, adelantoSeleccionado: value, monto: adelanto ? String(adelanto.monto) : formData.monto, motivo: adelanto?.motivo || '' });
                        }}>
                          <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar adelanto..." /></SelectTrigger>
                          <SelectContent className="rounded-xl shadow-elev-lg">
                            {adelantosDisponibles.map((adelanto) => (
                              <SelectItem key={adelanto.id} value={adelanto.id}>
                                <div className="flex flex-col">
                                  <span>${Number(adelanto.monto).toLocaleString('es-MX')} - {formatDateDisplay(adelanto.fecha)}</span>
                                  {adelanto.motivo && <span className="text-xs text-muted-foreground">{adelanto.motivo}</span>}
                                </div>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground">Al vincular, el adelanto original no se sumará como descuento adicional en la nómina.</p>
                      </div>
                    ) : (
                      <p className="text-sm text-muted-foreground">Este empleado no tiene adelantos pendientes de devolución.</p>
                    )}
                  </>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="monto">Monto</Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">$</span>
                <Input id="monto" type="number" step="0.01" placeholder="0.00" className="pl-7 admin-field" value={formData.monto} onChange={(e) => setFormData({ ...formData, monto: e.target.value })} required />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="fecha">Fecha</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className={"admin-touch " + (cn("w-full justify-start text-left font-normal", !formData.fecha && "text-muted-foreground"))}>
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {formData.fecha ? format(formData.fecha, "PPP") : <span>Seleccionar fecha</span>}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0 rounded-xl shadow-elev-lg" align="start">
                  <Calendar mode="single" selected={formData.fecha} onSelect={(date) => date && setFormData({ ...formData, fecha: date })} initialFocus className={cn("p-3 pointer-events-auto")} />
                </PopoverContent>
              </Popover>
            </div>

            {currentType === 'adelanto' && !editingId && (
              <div className="space-y-2">
                <Label>¿Cómo se entregará el dinero?</Label>
                <div className="grid grid-cols-2 gap-2">
                  <Button type="button" variant={formData.metodoEntrega === 'efectivo' ? 'default' : 'outline'} className={"admin-touch " + (cn("h-auto py-3 flex flex-col gap-1", formData.metodoEntrega === 'efectivo' && "ring-2 ring-primary"))} onClick={() => setFormData({ ...formData, metodoEntrega: 'efectivo' })}><HandCoins className="h-5 w-5" /><span className="text-xs">En efectivo</span></Button>
                  <Button type="button" variant={formData.metodoEntrega === 'nomina' ? 'default' : 'outline'} className={"admin-touch " + (cn("h-auto py-3 flex flex-col gap-1", formData.metodoEntrega === 'nomina' && "ring-2 ring-primary"))} onClick={() => setFormData({ ...formData, metodoEntrega: 'nomina' })}><Banknote className="h-5 w-5" /><span className="text-xs">Vía nómina</span></Button>
                </div>
                {formData.metodoEntrega === 'nomina' && (
                  <p className="text-xs text-muted-foreground bg-blue-50 dark:bg-blue-950/20 p-2 rounded-lg border border-blue-200 dark:border-blue-800">
                    💡 Se creará automáticamente una compensación extra vinculada al adelanto para incluirla en la nómina.
                  </p>
                )}
              </div>
            )}

            {(currentType === 'adelanto' || currentType === 'descuento') && (
              <div className="space-y-2">
                <Label htmlFor="cuotas">{editingId ? '¿En cuántas quincenas dividir?' : currentType === 'adelanto' ? '¿En cuántas quincenas se devolverá?' : '¿En cuántas quincenas se descontará?'}</Label>
                <Select value={formData.cuotas} onValueChange={(value) => setFormData({ ...formData, cuotas: value })}>
                  <SelectTrigger className="admin-field rounded-lg"><SelectValue placeholder="Seleccionar cuotas" /></SelectTrigger>
                  <SelectContent className="rounded-xl shadow-elev-lg">
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(n => (
                      <SelectItem key={n} value={String(n)}>{n} quincena{n > 1 ? 's' : ''}{n === 1 ? ' (actual)' : ''}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {parseInt(formData.cuotas) > 1 && formData.monto && (
                  <p className="text-sm text-muted-foreground">Cada cuota: ~${Math.round(parseFloat(formData.monto) / parseInt(formData.cuotas)).toLocaleString('es-MX')}</p>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="motivo">{currentType === 'adelanto' ? 'Motivo' : 'Concepto'} (opcional)</Label>
              <Textarea className="admin-field rounded-lg" id="motivo" placeholder={dialogLabels[currentType].placeholder} value={formData.motivo} onChange={(e) => setFormData({ ...formData, motivo: e.target.value })} />
            </div>

            <div className="sticky -bottom-6 -mx-6 -mb-6 border-t border-border bg-background px-6 pb-6 pt-3">
            {editingId ? (
              <Button type="button" onClick={handleUpdate} className="w-full admin-touch">Guardar Cambios</Button>
            ) : (
              <Button type="submit" className="w-full admin-touch">{dialogLabels[currentType].buttonText}</Button>
            )}
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Plan Edit Dialog */}
      <Dialog open={planDialogOpen} onOpenChange={(open) => { setPlanDialogOpen(open); if (!open) setEditingPlan(null); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md rounded-xl shadow-elev-lg">
          <DialogHeader>
            <DialogTitle>Editar Plan de Cuotas</DialogTitle>
            <DialogDescription>
              {editingPlan && (
                <>
                  {editingPlan.employee.nombre} {editingPlan.employee.apellido} — {editingPlan.items.filter(i => editingPlan.type === 'adelanto' ? !!i.aplicado_en_quincena : !!i.aplicado).length} cuota{editingPlan.items.filter(i => editingPlan.type === 'adelanto' ? !!i.aplicado_en_quincena : !!i.aplicado).length !== 1 ? 's' : ''} ya cobrada{editingPlan.items.filter(i => editingPlan.type === 'adelanto' ? !!i.aplicado_en_quincena : !!i.aplicado).length !== 1 ? 's' : ''}
                </>
              )}
            </DialogDescription>
          </DialogHeader>
          {editingPlan && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="planMonto">Monto pendiente total</Label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-medium">$</span>
                  <Input id="planMonto" type="number" step="0.01" className="pl-7 admin-field" value={planFormData.montoTotal} onChange={(e) => setPlanFormData({ ...planFormData, montoTotal: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label>Selecciona las quincenas de cobro</Label>
                <div className="max-h-64 overflow-y-auto border rounded-lg divide-y">
                  {generateNext20Fortnights().map((fortnight) => {
                    const isChecked = planFormData.selectedDates.includes(fortnight.date);
                    return (
                      <label key={fortnight.date} className="flex items-center gap-3 px-3 py-2.5 cursor-pointer hover:bg-muted/50 transition-colors">
                        <Checkbox className="admin-checkbox"
                          checked={isChecked}
                          onCheckedChange={(checked) => {
                            setPlanFormData(prev => ({
                              ...prev,
                              selectedDates: checked
                                ? [...prev.selectedDates, fortnight.date]
                                : prev.selectedDates.filter(d => d !== fortnight.date),
                            }));
                          }}
                        />
                        <span className="text-sm">{fortnight.label}</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-xs text-muted-foreground">{planFormData.selectedDates.length} quincena{planFormData.selectedDates.length !== 1 ? 's' : ''} seleccionada{planFormData.selectedDates.length !== 1 ? 's' : ''}</p>
                {planFormData.selectedDates.length > 0 && planFormData.montoTotal && parseFloat(planFormData.montoTotal) > 0 && (
                  <p className="text-sm text-muted-foreground">Cada cuota: ~${Math.round(parseFloat(planFormData.montoTotal) / planFormData.selectedDates.length).toLocaleString('es-MX')}</p>
                )}
              </div>
              <div className="sticky -bottom-6 -mx-6 -mb-6 border-t border-border bg-background px-6 pb-6 pt-3"><Button className="w-full admin-touch" onClick={handleUpdatePlan}>Guardar Plan</Button></div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Novedades;
